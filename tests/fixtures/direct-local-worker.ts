import { VehicleBookingDO,bookingStore,sourceLimiter } from "../../src/lib/direct-vehicle-booking-do";
import { directVehicleFacade } from "../../src/lib/direct-vehicle-service";
import type { DurableObjectNamespace } from "@cloudflare/workers-types";
// Test-only clock control, reachable solely via a local DO stub, not the Worker.
export class FixtureBookingDO extends VehicleBookingDO {
  private clock:{offset:number};
  constructor(state:ConstructorParameters<typeof VehicleBookingDO>[0],env:ConstructorParameters<typeof VehicleBookingDO>[1]){
    const clock={offset:0};super(state,env,()=>Date.now()+clock.offset);this.clock=clock;
  }
  async fetch(request:Request){
    if(new URL(request.url).pathname==="/fixture-expire"){
      this.clock.offset+=86400001;await this.alarm();return new Response(null,{status:204});
    }
    return super.fetch(request);
  }
}
type Env={BOOKINGS:DurableObjectNamespace; VMMS_VEHICLE_SERVICES_API:{fetch(request:Request):Promise<Response>}; TEST_HMAC_SECRET:string; TEST_ENABLED:string};
export default {fetch(request:Request,env:Env){
 return directVehicleFacade(request,{enabled:env.TEST_ENABLED==="true",VMMS_VEHICLE_SERVICES_API:env.VMMS_VEHICLE_SERVICES_API,keyId:"synthetic",secret:env.TEST_HMAC_SECRET,store:bookingStore(env.BOOKINGS),allowRequest:sourceLimiter(env.BOOKINGS)});
}};
