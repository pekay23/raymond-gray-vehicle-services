// REVIEW ONLY. This stage gate is not used by the existing production entrypoint.
import type { DurableObjectNamespace } from "@cloudflare/workers-types";
import { bookingStore,sourceLimiter } from "./direct-vehicle-booking-do";
import { directVehicleFacade } from "./direct-vehicle-service";
import {authorizedSmoke,stageOrigin,smokeHeader,type SmokeEnv} from "./staging-smoke-gate";
import {authorizeVehicleFixture,writeHeader,type VehicleFixtureEnv} from "./stage-fixture-write-policy";
export type StageDirectEnv=SmokeEnv&VehicleFixtureEnv&{
 STAGING_ACCESS_TOKEN?:string;
 VEHICLE_SERVICES_DIRECT_ENABLED?:string;
 VEHICLE_SERVICES_STAGE_SYNTHETIC_ONLY?:string;
 VEHICLE_SERVICES_INTAKE_KEY_ID?:string;
 VEHICLE_SERVICES_INTAKE_HMAC_SECRET?:string;
 VEHICLE_BOOKINGS_STAGE?:DurableObjectNamespace;
 VMMS_VEHICLE_SERVICES_API?:{fetch(request:Request):Promise<Response>};
 RG_GLOBAL_CSS_PATH?:string;
 ASSETS:{fetch(request:Request):Promise<Response>};
};
function protect(response:Response){
 const headers=new Headers(response.headers);
 headers.set("cache-control","private, no-store");
 headers.set("x-robots-tag","noindex, nofollow");
 headers.set("x-content-type-options","nosniff");
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
const denied=(status=404)=>protect(new Response(null,{status}));
async function authorized(request:Request,env:StageDirectEnv){
 const expected=env.STAGING_ACCESS_TOKEN, submitted=request.headers.get("x-rg-staging-token");
 if(!expected||!submitted||submitted.length>256)return false;
 const enc=new TextEncoder();
 const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(expected)),crypto.subtle.digest("SHA-256",enc.encode(submitted))]);
 const aa=new Uint8Array(a),bb=new Uint8Array(b);let difference=0;
 for(let i=0;i<aa.length;i++)difference|=aa[i]^bb[i];
 return difference===0;
}
export async function stageDirectGate(request:Request,env:StageDirectEnv,servePage:(request:Request)=>Promise<Response>){
 const url=new URL(request.url);
 if(url.origin!==stageOrigin)return denied();
 const ownerAuthorized=await authorized(request,env);
 const api=url.pathname==="/api/booking"||url.pathname==="/api/booking/track";
 if(!api&&!ownerAuthorized&&!await authorizedSmoke(request,env))return denied();
 const headers=new Headers(request.headers);
 headers.delete("x-rg-staging-token");
 headers.delete(smokeHeader);
 headers.delete(writeHeader);
 const clean=api?undefined:new Request(request,{headers});
 if(url.pathname==="/api/booking"||url.pathname==="/api/booking/track"){
   // Temporary smoke credential never authorizes API calls; owner remains separate.
   if(request.method!=="POST"||url.search)return ownerAuthorized?denied(405):denied();
   // Closed until BOTH stage-only controls have been explicitly approved.

   if(env.VEHICLE_SERVICES_DIRECT_ENABLED!=="true"||env.VEHICLE_SERVICES_STAGE_SYNTHETIC_ONLY!=="true")return ownerAuthorized?denied(503):denied();
   const accepted=await authorizeVehicleFixture(request,env);
   if(!accepted)return denied();
   if(!env.VEHICLE_BOOKINGS_STAGE||!env.VMMS_VEHICLE_SERVICES_API||!env.VEHICLE_SERVICES_INTAKE_KEY_ID||!env.VEHICLE_SERVICES_INTAKE_HMAC_SECRET)return denied(503);
   const result=await directVehicleFacade(accepted,{enabled:true,store:bookingStore(env.VEHICLE_BOOKINGS_STAGE),allowRequest:sourceLimiter(env.VEHICLE_BOOKINGS_STAGE),VMMS_VEHICLE_SERVICES_API:env.VMMS_VEHICLE_SERVICES_API,keyId:env.VEHICLE_SERVICES_INTAKE_KEY_ID,secret:env.VEHICLE_SERVICES_INTAKE_HMAC_SECRET});
   return protect(result);
 }
 // No legacy application APIs or arbitrary writes even when the stage token is valid.
 if(!["GET","HEAD"].includes(request.method)||url.pathname==="/api"||url.pathname.startsWith("/api/"))return denied(405);
 return protect(await servePage(clean!));
}
