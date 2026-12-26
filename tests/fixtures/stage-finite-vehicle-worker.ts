import {VehicleBookingDO} from "../../src/lib/direct-vehicle-booking-do";
import {stageDirectGate} from "../../src/lib/staging-direct-gate";
export {VehicleBookingDO};
export default {fetch(request:Request,env:any){return stageDirectGate(request,env,async()=>new Response("Synthetic protected page"))}};
