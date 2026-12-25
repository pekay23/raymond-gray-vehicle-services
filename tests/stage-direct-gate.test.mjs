import {test,expect} from "bun:test";
import {stageDirectGate} from "../src/lib/staging-direct-gate.ts";
const origin="https://raymond-gray-vehicle-services-staging.mazisiparkes.workers.dev";
test("stage header and origin gate before any page/asset/api; disabled direct routes and no fallback",async()=>{
 const token="synthetic-fixture-only-stage-token";
 const env={STAGING_ACCESS_TOKEN:token,ASSETS:{fetch:()=>{throw Error("must not call assets")}}};
 let pages=0;
 const page=async r=>{pages++;expect(r.headers.has("x-rg-staging-token")).toBe(false);return new Response("fixture page")};
 const req=(path,method="GET",auth=token,host=origin)=>new Request(host+path,{method,headers:auth?{"x-rg-staging-token":auth}:{}});
 for(const path of ["/","/book","/_next/static/test.css","/api/booking","/api/booking/track"]){
  expect((await stageDirectGate(req(path,"GET",""),env,page)).status).toBe(404);
  expect((await stageDirectGate(req(path,"GET","wrong"),env,page)).status).toBe(404);
 }
 expect(pages).toBe(0);
 expect((await stageDirectGate(req("/","GET",token,"https://vehicleservices.raymond-gray.org"),env,page)).status).toBe(404);
 const ok=await stageDirectGate(req("/"),env,page);
 expect(ok.status).toBe(200);expect(ok.headers.get("cache-control")).toBe("private, no-store");expect(ok.headers.get("x-robots-tag")).toBe("noindex, nofollow");
 for(const path of ["/api/booking","/api/booking/track"]){
  expect((await stageDirectGate(req(path,"POST"),env,page)).status).toBe(503);
  expect((await stageDirectGate(req(path,"POST"),{...env,VEHICLE_SERVICES_DIRECT_ENABLED:"true"},page)).status).toBe(503);
  expect((await stageDirectGate(req(path,"POST"),{...env,VEHICLE_SERVICES_STAGE_SYNTHETIC_ONLY:"true"},page)).status).toBe(503);
  expect((await stageDirectGate(req(path,"POST"),{...env,VEHICLE_SERVICES_DIRECT_ENABLED:"true",VEHICLE_SERVICES_STAGE_SYNTHETIC_ONLY:"true"},page)).status).toBe(503);
  expect((await stageDirectGate(req(path+"?x=1","POST"),env,page)).status).toBe(405);
  expect((await stageDirectGate(req(path),env,page)).status).toBe(405);
 }
 expect((await stageDirectGate(req("/api/other","POST"),env,page)).status).toBe(405);
 expect((await stageDirectGate(req("/api/other"),env,page)).status).toBe(405);
 expect(pages).toBe(1);
});
