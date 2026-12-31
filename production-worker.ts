import handler from "vinext/server/fetch-handler";
import { installCustomerRuntime, type CustomerRuntime } from "./src/lib/customer/runtime";
type ExecutionContext = Parameters<typeof handler.fetch>[2];
declare const HTMLRewriter: { new(): { on(selector: string, handlers: {element: (element: {append(content: string, options: {html: boolean}): void}) => void}): {transform(response: Response): Response} } };
const origin = "https://vehicleservices.raymond-gray.org";
type Env = CustomerRuntime & { RG_GLOBAL_CSS_PATH?:string; ASSETS: { fetch(request: Request): Promise<Response> } };
const productionWorker = { async fetch(request:Request,env:Env,ctx:ExecutionContext):Promise<Response>{
 installCustomerRuntime(env);
 const url=new URL(request.url);if(url.origin!==origin)return new Response(null,{status:403,headers:{"cache-control":"no-store"}});
 // Only Cloudflare ingress-provided IP may populate proxy hints to the existing parent API.
 if(url.pathname==="/api/booking" && request.method==="POST"){
   const headers=new Headers(request.headers);const trusted=headers.get("cf-connecting-ip");headers.delete("x-forwarded-for");headers.delete("x-real-ip");if(trusted){headers.set("x-forwarded-for",trusted);headers.set("x-real-ip",trusted);}request=new Request(request,{headers});
 }
 if(url.pathname.startsWith("/_next/static/")||/\/_next\/static\//.test(url.pathname))return env.ASSETS.fetch(request);
 const response=await handler.fetch(request,env,ctx);
 // vinext emits the root Tailwind CSS asset but omits its link in this app's HTML.
 // Inject the exact content-hashed build artifact, never a handwritten restyling.
 if(request.method==="GET"&&response.headers.get("content-type")?.includes("text/html")){
  const css=env.RG_GLOBAL_CSS_PATH;
  if(!css||!/^\/_next\/static\/css\/[A-Za-z0-9_-]+\.css$/.test(css))return new Response("Stylesheet configuration unavailable",{status:503,headers:{"cache-control":"no-store"}});
  return new HTMLRewriter().on("head",{element(head){head.append(`<link rel="stylesheet" href="${css}" data-rg-global-css="true">`,{html:true});}}).transform(response);
 }
 return response;
}};

export default productionWorker;
