// Separate, temporary staging-only read-only smoke access. Never a production or owner token.
export const stageOrigin="https://raymond-gray-vehicle-services-staging.mazisiparkes.workers.dev";
export const smokeHeader="x-rg-stage-smoke-token";
export type SmokeEnv={
 VEHICLE_STAGE_SMOKE_TOKEN?:string;
 VEHICLE_STAGE_SMOKE_ISSUED_AT?:string;
 VEHICLE_STAGE_SMOKE_EXPIRES_AT?:string;
};
const durationLimit=2*60*60*1000;
const tokenFormat=/^[A-Za-z0-9_-]{64}$/;
const explicitPages=new Set(["/","/book","/track"]);
const explicitRootAssets=new Set(["/RaymondGray.svg","/raymond-gray-logo.webp","/favicon.ico","/favicon-16x16.png","/favicon-32x32.png","/android-chrome-192x192.png","/android-chrome-512x512.png","/apple-touch-icon.png","/site.webmanifest"]);
const staticAsset=/^\/_next\/static\/[A-Za-z0-9_~@.\/-]+\.(?:css|js|mjs|woff|woff2|ttf|svg|png|webp|ico)$/;
const publicAsset=/^\/images\/[A-Za-z0-9_.\/-]+\.(?:svg|png|webp|jpg|jpeg|ico)$/;
function exactInstant(value:string|undefined):number|undefined{
 if(!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return;
 const ms=Date.parse(value);
 if(!Number.isFinite(ms)||new Date(ms).toISOString()!==value)return;
 return ms;
}
function permitted(request:Request):boolean{
 const url=new URL(request.url);
 if(url.origin!==stageOrigin||!["GET","HEAD"].includes(request.method)||url.search||url.username||url.password)return false;
 const path=url.pathname;
 return explicitPages.has(path)||explicitRootAssets.has(path)||staticAsset.test(path)||publicAsset.test(path);
}
export async function authorizedSmoke(request:Request,env:SmokeEnv,now=Date.now()):Promise<boolean>{
 if(!permitted(request))return false;
 const supplied=request.headers.get(smokeHeader),expected=env.VEHICLE_STAGE_SMOKE_TOKEN;
 if(!supplied||!expected||!tokenFormat.test(supplied)||!tokenFormat.test(expected))return false;
 const start=exactInstant(env.VEHICLE_STAGE_SMOKE_ISSUED_AT),end=exactInstant(env.VEHICLE_STAGE_SMOKE_EXPIRES_AT);
 if(start===undefined||end===undefined||start>now||end<=now||end-start>durationLimit||end<=start)return false;
 const enc=new TextEncoder(),[a,b]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(supplied)),crypto.subtle.digest("SHA-256",enc.encode(expected))]);
 const aa=new Uint8Array(a),bb=new Uint8Array(b);let difference=0;
 for(let i=0;i<aa.length;i++)difference|=aa[i]^bb[i];
 return difference===0;
}
