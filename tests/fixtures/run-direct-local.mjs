import { Miniflare } from "miniflare";
import { createHash,createHmac,randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
const bundleDir=mkdtempSync(join(tmpdir(),"vehicle-direct-fixture-"));
const bundlePath=join(bundleDir,"worker.js");
execFileSync("bun",["build","tests/fixtures/direct-local-worker.ts","--target=browser","--outfile="+bundlePath],{stdio:"inherit"});
const secret="synthetic-fixture-only-secret-value-0000";
const incoming=new Map(); let calls=0, lost=true, conflictNext=false, malformedNext=null;
const ref="RGVS-123456789012";
const text=value=>({type:"text",value});
const mf=new Miniflare({workers:[{config:{name:"vehicle-local",compatibilityDate:"2026-12-23",
  manifest:{mainModule:"index.js",modulesRoot:process.cwd(),modules:{"index.js":{type:"esm",contents:readFileSync(bundlePath,"utf8")}}},
  exports:{FixtureBookingDO:{type:"durable-object",storage:"sqlite"}},
  env:{BOOKINGS:{type:"durable-object",worker:"vehicle-local",exportName:"FixtureBookingDO"},TEST_HMAC_SECRET:text(secret),TEST_ENABLED:text("true"),BOOKING_MAX_DELIVERIES:text("4"),BOOKING_MAX_TRACK_PER_MINUTE:text("2"),BOOKING_MAX_SOURCE_PER_MINUTE:text("8"),BOOKING_RETENTION_DAYS:text("1"),
  VMMS_VEHICLE_SERVICES_API:{type:"fetcher",handler:async req=>{
    calls++;const url=new URL(req.url);assert.equal(url.origin,"https://vmms-vehicle-services.internal");
    const data=await req.json();assert.deepEqual(Object.keys(data),["payloadBase64"]);
    const raw=Buffer.from(data.payloadBase64,"base64"),body=JSON.parse(raw);
    const h=k=>req.headers.get("x-vehicle-services-"+k);
    assert.equal(h("body-sha256"),createHash("sha256").update(raw).digest("hex"));
    assert.equal(h("signature"),createHmac("sha256",secret).update(["POST",url.pathname,h("timestamp"),h("delivery-id"),h("body-sha256")].join("\n")).digest("hex"));
    if(url.pathname.endsWith("/tracking")){assert.deepEqual(Object.keys(body).sort(),["bookingId","bookingReference"]);return Response.json({bookingReference:ref,status:"open",requestId:"not-public",pricing:{state:"unavailable"}})}
    assert.equal(url.pathname,"/api/v1/integrations/vehicle-services/requests");
    assert.equal(body.bookingReference,undefined);assert.equal(body.sourceSystem,"raymond-gray-vehicle-services");if(body.concern==="Missing email"||body.concern==="Blank email")assert.equal(Object.hasOwn(body,"reportedContactEmail"),false);else assert.equal(body.reportedContactEmail,"Fixture@Example.invalid");
    const delivery=h("delivery-id");if(incoming.has(delivery)){assert.equal(incoming.get(delivery),raw.toString())}else incoming.set(delivery,raw.toString());
    if(lost){lost=false;return new Response(null,{status:502})}
    if(malformedNext){const bad=malformedNext;malformedNext=null;return Response.json(bad.body,{status:bad.status})}
    if(conflictNext){conflictNext=false;return Response.json({error:{code:"BOOKING_CONFLICT"}},{status:409})}
    const outcome=["routine-service","repair"].includes(body.serviceKind)?"created":"needs-review";
    return Response.json({bookingReference:ref,revision:1,outcome,requestId:"not-public"},{status:outcome==="created"?201:200})
  }}}}}]});
function identity(){
 const bytes=randomBytes(32), token=bytes.toString("base64url"),d=createHash("sha256").update(bytes).digest().subarray(0,16);d[6]=d[6]&15|64;d[8]=d[8]&63|128;const hex=d.toString("hex");return {clientRequestId:[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-"),trackingToken:token};
}
const first=identity(),other=identity();
const body={...first,journey:"roadside",fullName:"Synthetic",whatsappNumber:"0000000000",email:" Fixture@Example.invalid ",vehicleMake:"Synthetic",vehicleModel:"Fixture",regNumber:"TEST",description:"Synthetic concern",consent:true,honeypot:"",formLoadedAt:Date.now()-5000,requestedRecovery:false,diagnosticEquipmentRequested:false,mobility:"immobilised",safetyConcerns:"safe",location:"Synthetic location"};
const req=(b,track=false,ip="192.0.2.1")=>mf.dispatchFetch("https://vehicleservices.raymond-gray.org/api/booking"+(track?"/track":""),{method:"POST",headers:{"Content-Type":"application/json","cf-connecting-ip":ip},body:JSON.stringify(b)});
try{
 assert.equal((await req(body)).status,502);
 const replies=await Promise.all([req(body),req(body)]);
 for(const r of replies){assert.equal(r.status,200);assert.deepEqual(await r.json(),{persisted:true,bookingReference:ref,reviewRequired:true})}
 assert.equal(incoming.size,1);
 assert.equal((await req({...body,email:"changed@example.invalid"})).status,409);
 assert.equal((await req({...body,trackingToken:other.trackingToken})).status,400);
 assert.equal((await req({...body,email:"incorrect"})).status,400);
 assert.equal((await req({bookingReference:ref,trackingToken:other.trackingToken},true)).status,403);
 const tr=await req({bookingReference:ref,trackingToken:first.trackingToken},true);
 assert.equal(tr.status,200);assert.deepEqual(await tr.json(),{bookingReference:ref,serviceRequestStatus:"open"});
 assert.equal((await req(body)).status,429); // per source limit
 const tr2=await req({bookingReference:ref,trackingToken:first.trackingToken},true,"192.0.2.2");assert.equal(tr2.status,200);
 assert.equal((await req({bookingReference:ref,trackingToken:first.trackingToken},true,"192.0.2.2")).status,429); // per-booking track limit
 conflictNext=true;
 const foreign={...body,...other};
 assert.equal((await req(foreign,false,"192.0.2.3")).status,409);
 const before=calls;assert.equal((await req(foreign,false,"192.0.2.3")).status,409);assert.equal(calls,before);
 const missing={...body,...identity(),description:"Missing email"};delete missing.email;assert.equal((await req(missing,false,"192.0.2.4")).status,200);
 const blank={...body,...identity(),description:"Blank email",email:"  "};assert.equal((await req(blank,false,"192.0.2.4")).status,200);
 const overlong={...body,...identity(),email:"x".repeat(255)+"@example.invalid"};assert.equal((await req(overlong,false,"192.0.2.4")).status,400);
 const ns=await mf.getDurableObjectNamespace("BOOKINGS","vehicle-local");const stub=ns.get(ns.idFromName("booking:"+first.clientRequestId));
 assert.equal((await stub.fetch("https://vehicle-booking-do.internal/fixture-expire",{method:"POST"})).status,204);
 assert.equal((await req({bookingReference:ref,trackingToken:first.trackingToken},true,"192.0.2.5")).status,403);
 assert.equal((await req(body,false,"192.0.2.5")).status,409);
 assert.equal((await stub.fetch("https://vehicle-booking-do.internal/fixture-expire",{method:"POST"})).status,204);
 // After the bounded tombstone is removed, the same opaque code is still
 // cryptographically bound to the original stable booking ID; no rebind.
 const wrong={...body,trackingToken:other.trackingToken};assert.equal((await req(wrong,false,"192.0.2.5")).status,400);
 for(const bad of [
 {status:201,body:{bookingReference:ref,revision:1,outcome:"needs-review"}},
 {status:200,body:{bookingReference:ref,revision:2,outcome:"needs-review"}},
 {status:200,body:{bookingReference:"RGVS-99999",revision:1,outcome:"needs-review"}},
 {status:200,body:{bookingReference:ref,revision:1,outcome:"unexpected"}},
 ]){
   malformedNext=bad;const b={...body,...identity()};assert.equal((await req(b,false,"192.0.2.6")).status,502);
 }
 malformedNext={status:200,body:{bookingReference:ref,revision:1,outcome:"already-applied"}};
 const replay=await req({...body,...identity()},false,"192.0.2.7");assert.equal(replay.status,200);assert.deepEqual(await replay.json(),{persisted:true,bookingReference:ref,reviewRequired:false});
 console.log("Actual local Workerd SQLite DO fixture: immutable lost delivery, concurrent retry, exact signature+email, invalid email, collision, source and tracking rate limits, entitlement, missing/blank email, expiry/tombstone, redacted output");
}finally{await mf.dispose();rmSync(bundleDir,{recursive:true,force:true})}
