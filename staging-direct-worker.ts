// Disabled-by-default staging candidate only. Never wired into production.
import handler from "vinext/server/fetch-handler";
import { stageDirectGate,type StageDirectEnv } from "./src/lib/staging-direct-gate";
export { VehicleBookingDO } from "./src/lib/direct-vehicle-booking-do";
type ExecutionContext=Parameters<typeof handler.fetch>[2];
declare const HTMLRewriter:{new():{on(selector:string,handlers:{element:(element:{append(content:string,options:{html:boolean}):void})=>void}):{transform(response:Response):Response}}};
const worker={async fetch(request:Request,env:StageDirectEnv,ctx:ExecutionContext){
 return stageDirectGate(request,env,async clean=>{
  const pathname=new URL(clean.url).pathname;
  if(pathname.startsWith("/_next/static/")||/\/_next\/static\//.test(pathname))return env.ASSETS.fetch(clean);
  const result=await handler.fetch(clean,env,ctx);
  if(clean.method==="GET"&&result.headers.get("content-type")?.includes("text/html")){
    const css=env.RG_GLOBAL_CSS_PATH;
    if(!css||!/^\/_next\/static\/css\/[A-Za-z0-9_-]+\.css$/.test(css))return new Response("Stylesheet configuration unavailable",{status:503});
    return new HTMLRewriter().on("head",{element(head){head.append(`<link rel="stylesheet" href="${css}" data-rg-global-css="true">`,{html:true});}}).transform(result);
  }
  return result;
 });
}};
export default worker;
