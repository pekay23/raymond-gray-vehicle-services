// Local review boundary only: no public API, Platform fallback, or provisioning.
import { bookingIdFromEntitlement } from "./booking-entitlement";
const paths = {
  intake: "/api/v1/integrations/vehicle-services/requests",
  tracking: "/api/v1/integrations/vehicle-services/requests/tracking",
} as const;
const internal = "https://vmms-vehicle-services.internal";
const encoder = new TextEncoder();
const refPattern = /^RGVS-[0-9]{5,12}$/;
const newRefPattern = /^RGVS-[0-9]{12}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type Binding = { fetch(request: Request): Promise<Response> };
export type BookingOutcome = "created" | "already-applied" | "needs-review";
export const isBookingOutcome = (value:unknown):value is BookingOutcome => value==="created"||value==="already-applied"||value==="needs-review";
export type BookingRecord = { bookingId: string; tokenHash: string; payload: string; deliveryId: string; reference?: string; outcome?: BookingOutcome };
/** Must atomically persist exact payload + token hash before delivery. No in-memory production store. */
export interface DurableBookingStore {
  reserve(record: BookingRecord): Promise<BookingRecord | null>;
  complete(bookingId: string, tokenHash: string, reference: string, outcome:BookingOutcome): Promise<boolean>;
  readByTokenHash(bookingId:string, tokenHash: string): Promise<BookingRecord | null>;
  conflict?(bookingId:string,tokenHash:string):Promise<void>;
}
export interface DirectEnvironment {
  enabled: boolean;
  VMMS_VEHICLE_SERVICES_API?: Binding;
  keyId?: string;
  secret?: string;
  store?: DurableBookingStore;
  allowRequest?: (request:Request,track:boolean)=>Promise<boolean>;
}
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
const digest = async (s: string) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(s)));
const b64 = (bytes: Uint8Array) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(""));
const response = (status: number, body: unknown) => Response.json(body, {status,headers:{"Cache-Control":"no-store"}});
const denied = () => response(403,{error:"Access could not be verified."});
const unavailable = () => response(503,{outcome:"unavailable",error:"Online booking is unavailable."});
const invalid = () => response(400,{outcome:"invalid",error:"Please review the booking details."});
const unknown = () => response(502,{outcome:"unknown"});
const kinds = {service:"routine-service",repair:"repair",roadside:"roadside",recovery:"recovery",diagnostics:"diagnostics",assessment:"insurer-assessment"} as const;
type Values = { [key: string]: unknown };
function map(b:Values) {
  const text=(k:string,max:number,required=false):string|null => {
    const value=b[k]; if (value===undefined||value===null||value==="") {if(required)throw Error("invalid");return null}
    if(typeof value!=="string"||value.trim().length>max||(required&&!value.trim()))throw Error("invalid");
    return value.trim()||null;
  };
  const number=(k:string,min:number,max:number)=>{const t=text(k,12);if(t===null)return null;if(!/^\d+$/.test(t))throw Error("invalid");const n=Number(t);if(n<min||n>max)throw Error("invalid");return n};
  const bool=(k:string)=>{if(typeof b[k]!=="boolean")throw Error("invalid");return b[k]};
  const id=text("clientRequestId",36,true)!; if(!uuidPattern.test(id)||b.bookingReference!==undefined||b.consent!==true||b.honeypot!==""||typeof b.formLoadedAt!=="number"||!Number.isFinite(b.formLoadedAt)||Date.now()-b.formLoadedAt<1000)throw Error("invalid");
  const journey=text("journey",40,true)!;if(!Object.hasOwn(kinds,journey))throw Error("invalid");
  const serviceKind=kinds[journey as keyof typeof kinds];
  const packageName=text("servicePackage",2); if((journey==="service"&&!packageName)||(packageName&&!["A1","A2","B1","B2"].includes(packageName)))throw Error("invalid");
  const attendance=text("attendance",160);const mobile=text("mobility",40);
  if(mobile&&!["drivable","limited","immobilised","unknown"].includes(mobile))throw Error("invalid");
  const location=text("location",500), safety=text("safetyConcerns",2000), urgent=journey==="roadside"||journey==="recovery";
  if((urgent||attendance==="on_site")&&!location||urgent&&(!mobile||!safety))throw Error("invalid");
  const date=text("preferredDate",10),time=text("preferredTime",5);
  if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)||time&&!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time))throw Error("invalid");
  const vehicle=[text("vehicleMake",160,true),text("vehicleModel",160,true),text("regNumber",100,true)].join(" / ");
  // Exact VMMS optional nullable field. Trim but preserve case; blank is omitted.
  const email=text("email",254);
  if(email&&!/^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/.test(email))throw Error("invalid email");
  return {sourceSystem:"raymond-gray-vehicle-services",bookingId:id,revision:1,serviceKind,concern:text("description",4000,true),reportedContactName:text("fullName",160,true),reportedContactPhone:text("whatsappNumber",80,true),...(email?{reportedContactEmail:email}:{}),reportedVehicle:vehicle,reportedServicePackage:packageName,reportedAttendance:attendance,reportedRecoveryRequested:bool("requestedRecovery"),reportedRecoveryDestination:text("recoveryDestination",500),reportedPayerType:text("payerType",80),reportedPayerName:text("payerName",500),reportedClaimReference:text("claimReference",160),reportedPreferredDate:date,reportedPreferredTime:time,reportedDiagnosticEquipmentRequested:bool("diagnosticEquipmentRequested"),reportedIncidentType:text("incidentType",80),reportedVin:text("vin",32),reportedYear:number("vehicleYear",1886,2200),reportedPowertrain:text("powertrain",80),reportedMileageKm:number("mileage",0,10000000),reportedMobility:mobile==="immobilised"?"immobile":mobile==="drivable"||mobile==="limited"?"mobile":mobile,reportedSafetyRisks:safety,reportedLocation:location,reportedConsentScope:"Service enquiry contact and review only"};
}
async function readBody(request:Request,max:number):Promise<Values> {
  if(request.method!=="POST"||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||Number(request.headers.get("content-length")||0)>max||!request.body)throw Error("invalid");
  const reader=request.body.getReader(), chunks:Uint8Array[]=[];let length=0;
  while(true){const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>max){await reader.cancel();throw Error("invalid")}chunks.push(r.value)}
  const bytes=new Uint8Array(length);let i=0;for(const chunk of chunks){bytes.set(chunk,i);i+=chunk.length}
  const data:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));if(!data||typeof data!=="object"||Array.isArray(data))throw Error("invalid");return data as Values;
}
async function transfer(env:DirectEnvironment,path:typeof paths[keyof typeof paths],payload:string,deliveryId:string){
  // Exact VMMS canonical contract at 2d5c2439; no extra headers, redirect or arbitrary URL.
  const timestamp=new Date().toISOString(),bodyDigest=await digest(payload);
  const canonical=["POST",path,timestamp,deliveryId,bodyDigest].join("\n");
  const key=await crypto.subtle.importKey("raw",encoder.encode(env.secret!),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const signature=hex(await crypto.subtle.sign("HMAC",key,encoder.encode(canonical)));
  const payloadBase64=b64(encoder.encode(payload));if(payloadBase64.length>(path===paths.intake?12000:3000))throw Error("invalid payload size");
  return env.VMMS_VEHICLE_SERVICES_API!.fetch(new Request(internal+path,{method:"POST",redirect:"error",signal:AbortSignal.timeout(15000),headers:{"Content-Type":"application/json","x-vehicle-services-key-id":env.keyId!,"x-vehicle-services-timestamp":timestamp,"x-vehicle-services-delivery-id":deliveryId,"x-vehicle-services-body-sha256":bodyDigest,"x-vehicle-services-signature":signature},body:JSON.stringify({payloadBase64})}));
}
export async function directVehicleFacade(request:Request,env:DirectEnvironment):Promise<Response> {
  const url=new URL(request.url), track=url.pathname==="/api/booking/track";
  if(url.search||(!track&&url.pathname!=="/api/booking"))return denied();
  if(!env.enabled||!env.store||!env.allowRequest||!env.VMMS_VEHICLE_SERVICES_API||!env.keyId||!/^[A-Za-z0-9._-]{1,80}$/.test(env.keyId)||!env.secret||env.secret.length<32)return unavailable();
  try{if(!await env.allowRequest(request,track))return response(429,{error:"Please try again later."})}catch{return unavailable()}
  let body:Values;try{body=await readBody(request,track?1024:64000)}catch{return track?denied():invalid()}
  const token=body.trackingToken;const tokenBookingId=await bookingIdFromEntitlement(token);if(typeof token!=="string"||!tokenBookingId)return track?denied():invalid();
  const tokenHash=await digest(token);
  if(track){
    if(Object.keys(body).some(k=>k!=="bookingReference"&&k!=="trackingToken")||typeof body.bookingReference!=="string"||!refPattern.test(body.bookingReference))return denied();
    try{
      const record=await env.store.readByTokenHash(tokenBookingId,tokenHash);
      if(!record?.reference||record.reference!==body.bookingReference)return denied();
      const result=await transfer(env,paths.tracking,JSON.stringify({bookingId:record.bookingId,bookingReference:record.reference}),crypto.randomUUID());
      if([400,401,403,404].includes(result.status))return denied();if(!result.ok)return unknown();
      const value=await result.json() as {bookingReference?:unknown;status?:unknown};
      if(value.bookingReference!==record.reference||!["open","converted","closed"].includes(String(value.status)))return unknown();
      return response(200,{bookingReference:record.reference,serviceRequestStatus:value.status});
    }catch(error){return error instanceof Error&&error.message==="rate"?response(429,{error:"Please try again later."}):unknown()}
  }
  let mapped:ReturnType<typeof map>;try{mapped=map(body)}catch{return invalid()}
  if(mapped.bookingId!==tokenBookingId)return invalid();
  const payload=JSON.stringify(mapped);
  if(b64(encoder.encode(payload)).length>12000)return invalid();
  try{
    const record=await env.store.reserve({bookingId:mapped.bookingId,tokenHash,payload,deliveryId:crypto.randomUUID()});
    if(!record||record.bookingId!==mapped.bookingId||record.payload!==payload||record.tokenHash!==tokenHash)return response(409,{outcome:"conflict",error:"This request needs review."});
    if(record.reference)return newRefPattern.test(record.reference)&&isBookingOutcome(record.outcome)?response(200,{persisted:true,bookingReference:record.reference,reviewRequired:record.outcome==="needs-review"}):unknown();
    const result=await transfer(env,paths.intake,record.payload,record.deliveryId);
    if(result.status===409){await env.store.conflict?.(record.bookingId,tokenHash);return response(409,{outcome:"conflict",error:"This request needs review."});}
    if(result.status!==200&&result.status!==201)return unknown();
    const value=await result.json() as {bookingReference?:unknown;outcome?:unknown;revision?:unknown};
    if(typeof value.bookingReference!=="string"||!newRefPattern.test(value.bookingReference)||value.revision!==1||!isBookingOutcome(value.outcome)||result.status!==(value.outcome==="created"?201:200))return unknown();
    if(!await env.store.complete(record.bookingId,tokenHash,value.bookingReference,value.outcome))return unknown();
    return response(200,{persisted:true,bookingReference:value.bookingReference,reviewRequired:value.outcome==="needs-review"});
  }catch(error){return error instanceof Error&&error.message==="rate"?response(429,{error:"Please try again later."}):unknown()}
}
