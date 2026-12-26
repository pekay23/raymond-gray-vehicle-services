// Local mock of VMMS persistence ONLY: real finite stage gate, exact HMAC and stable reference;
// previous restricted PG proof is separate; no real DB or production.
import {authorizeVmmsFixture,hashBytes} from "../../src/lib/stage-fixture-write-policy";
const records=new Map<string,string>();let calls=0;
const reference=async(id:string)=>"RGVS-"+(BigInt("0x"+(await hashBytes(new TextEncoder().encode(id))).slice(0,12))%BigInt("1000000000000")).toString().padStart(12,"0");
export default {async fetch(request:Request,env:any){
 if(request.url==="https://fixture-vmms.invalid/fixture-count"&&request.method==="GET")return Response.json({calls,records:records.size});
 const accepted=await authorizeVmmsFixture(request,env);if(!accepted)return new Response(null,{status:404});
 const h=accepted.headers,p=new URL(accepted.url).pathname;
 if(h.get("x-vehicle-services-key-id")!=="synthetic")return new Response(null,{status:401});
 const enc=new TextEncoder(),canonical=["POST",p,h.get("x-vehicle-services-timestamp"),h.get("x-vehicle-services-delivery-id"),h.get("x-vehicle-services-body-sha256")].join("\n");
 const key=await crypto.subtle.importKey("raw",enc.encode(env.TEST_HMAC),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const sig=[...new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(canonical)))].map(x=>x.toString(16).padStart(2,"0")).join("");
 if(sig!==h.get("x-vehicle-services-signature"))return new Response(null,{status:401});calls++;
 const {payloadBase64}=await accepted.json() as {payloadBase64:string};const body=JSON.parse(atob(payloadBase64)),id=body.bookingId,ref=await reference(id);
 if(p.endsWith("/tracking"))return records.has(id)&&body.bookingReference===ref?Response.json({bookingReference:ref,status:"open",requestId:"not-public"}):new Response(null,{status:404});
 if(body.sourceSystem!=="raymond-gray-vehicle-services"||!String(body.reportedContactName).startsWith("Synthetic stage fixture")||body.reportedContactPhone!=="0000000000"||body.reportedContactEmail&&!body.reportedContactEmail.endsWith(".invalid"))return new Response(null,{status:400});
 const prior=records.get(id);if(prior&&prior!==payloadBase64)return new Response(null,{status:409});records.set(id,payloadBase64);
 const outcome=prior?"already-applied":["routine-service","repair"].includes(body.serviceKind)?"created":"needs-review";
 return Response.json({bookingReference:ref,revision:1,outcome,requestId:"not-public"}, {status:outcome==="created"?201:200});
}};
