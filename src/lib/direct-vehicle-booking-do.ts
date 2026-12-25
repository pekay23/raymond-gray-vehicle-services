import type { DurableObjectState, DurableObjectNamespace } from "@cloudflare/workers-types";
import { isBookingOutcome, type BookingRecord, type DurableBookingStore } from "./direct-vehicle-service";
type Config={BOOKING_RETENTION_DAYS?:string; BOOKING_MAX_DELIVERIES?:string; BOOKING_MAX_TRACK_PER_MINUTE?:string; BOOKING_MAX_SOURCE_PER_MINUTE?:string};
const limit=(input:string|undefined,fallback:number,min:number,max:number)=>{
  if(input===undefined)return fallback;
  if(!/^\d+$/.test(input))throw Error("Invalid limit configuration");
  const n=Number(input);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error("Invalid limit configuration");return n;
};
type Row={id:string; token_hash:string; payload:string; delivery_id:string; reference:string|null; outcome:string|null; status:string; created:number; expires:number; attempts:number; track_start:number; track_count:number};
const toRecord=(r:Row):BookingRecord=>({bookingId:r.id,tokenHash:r.token_hash,payload:r.payload,deliveryId:r.delivery_id,...(r.reference?{reference:r.reference}:{}),...(isBookingOutcome(r.outcome)?{outcome:r.outcome}:{})});
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
const hashOkay=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const uuid=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);
/** One SQLite-backed DO per booking ID. Separate source buckets avoid a global queue. */
export class VehicleBookingDO {
  private readonly days:number;private readonly maxDeliveries:number;private readonly maxTrack:number;private readonly maxSource:number;
  constructor(private state:DurableObjectState,env:Config,private now:()=>number=Date.now){
    this.days=limit(env.BOOKING_RETENTION_DAYS,30,1,90);this.maxDeliveries=limit(env.BOOKING_MAX_DELIVERIES,8,1,20);this.maxTrack=limit(env.BOOKING_MAX_TRACK_PER_MINUTE,10,1,60);this.maxSource=limit(env.BOOKING_MAX_SOURCE_PER_MINUTE,12,1,60);
    state.storage.sql.exec("CREATE TABLE IF NOT EXISTS booking(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL,payload TEXT NOT NULL,delivery_id TEXT NOT NULL,reference TEXT,outcome TEXT,status TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL,track_start INTEGER NOT NULL,track_count INTEGER NOT NULL)");
    state.storage.sql.exec("CREATE TABLE IF NOT EXISTS source_limit(id INTEGER PRIMARY KEY CHECK(id=1),window_start INTEGER NOT NULL,count INTEGER NOT NULL)");
  }
  async fetch(request:Request):Promise<Response>{
    // Internal binding only. No externally routed endpoint. Never log input or errors.
    if(request.method!=="POST"||new URL(request.url).origin!=="https://vehicle-booking-do.internal")return json(null,404);
    try{
      const action=new URL(request.url).pathname, input=await request.json() as Partial<BookingRecord>;
      const now=this.now(), sql=this.state.storage.sql;
      if(action==="/source"){
        const allowed= this.state.storage.transactionSync(()=>{
          const r=sql.exec<{window_start:number;count:number}>("SELECT window_start,count FROM source_limit WHERE id=1").toArray()[0];
          if(!r||now-r.window_start>=60000){sql.exec("INSERT OR REPLACE INTO source_limit VALUES(1,?,1)",now);return true}
          if(r.count>=this.maxSource)return false;
          sql.exec("UPDATE source_limit SET count=count+1 WHERE id=1");return true;
        });
        await this.state.storage.setAlarm(now+120000);return json(allowed);
      }
      if(!uuid(input.bookingId)||!hashOkay(input.tokenHash))return json(null,400);
      const id=input.bookingId,hash=input.tokenHash;
      const result=this.state.storage.transactionSync(()=>{
        let row=sql.exec<Row>("SELECT * FROM booking WHERE id=?",id).toArray()[0];
        if(row&&row.expires<=now){
          // Expired requests cannot be automatically reassigned. Erase sensitive facts,
          // leave a bounded tombstone through a separate retention window.
          if(row.status!=="expired"){sql.exec("UPDATE booking SET payload='',reference=NULL,outcome=NULL,status='expired',expires=? WHERE id=?",now+this.days*86400000,id);row={...row,payload:"",reference:null,outcome:null,status:"expired",expires:now+this.days*86400000}}
          return {status:409,value:null,alarm:row.expires};
        }
        if(action==="/reserve"){
          if(typeof input.payload!=="string"||input.payload.length>12000||!uuid(input.deliveryId))return {status:400,value:null};
          if(!row){
            const expires=now+this.days*86400000;
            sql.exec("INSERT INTO booking VALUES(?,?,?,?,NULL,NULL,'pending',?,?,1,?,0)",id,hash,input.payload,input.deliveryId,now,expires,now);
            return {status:200,value:{bookingId:id,tokenHash:hash,payload:input.payload,deliveryId:input.deliveryId},alarm:expires};
          }
          if(row.token_hash!==hash||row.payload!==input.payload||row.status==="conflict"||row.status==="expired")return {status:409,value:null};
          if(row.status==="confirmed")return {status:200,value:toRecord(row)};
          if(row.attempts>=this.maxDeliveries)return {status:429,value:null};
          sql.exec("UPDATE booking SET attempts=attempts+1 WHERE id=?",id);
          return {status:200,value:toRecord(row)};
        }
        if(!row||row.token_hash!==hash||row.status==="expired")return {status:403,value:null};
        if(action==="/complete"){
          if(typeof input.reference!=="string"||!/^RGVS-[0-9]{12}$/.test(input.reference)||!isBookingOutcome(input.outcome)||row.status==="conflict"||(row.reference&&(row.reference!==input.reference||row.outcome!==input.outcome)))return {status:409,value:false};
          sql.exec("UPDATE booking SET status='confirmed',reference=?,outcome=? WHERE id=?",input.reference,input.outcome,id);return {status:200,value:true};
        }
        if(action==="/conflict"){
          if(row.status==="pending")sql.exec("UPDATE booking SET status='conflict' WHERE id=?",id);
          return {status:200,value:true};
        }
        if(action==="/track"){
          if(row.status!=="confirmed")return {status:403,value:null};
          if(now-row.track_start>=60000){sql.exec("UPDATE booking SET track_start=?,track_count=1 WHERE id=?",now,id)}
          else{if(row.track_count>=this.maxTrack)return {status:429,value:null};sql.exec("UPDATE booking SET track_count=track_count+1 WHERE id=?",id)}
          // Return only data needed by transport; never payload to tracking.
          return {status:200,value:{bookingId:id,tokenHash:hash,payload:"",deliveryId:row.delivery_id,reference:row.reference}};
        }
        return {status:404,value:null};
      });
      if(result.alarm)await this.state.storage.setAlarm(result.alarm);
      return json(result.value,result.status);
    }catch{return json(null,503)}
  }
  async alarm(){
    const sql=this.state.storage.sql, now=this.now();
    const next=this.state.storage.transactionSync(()=>{
      sql.exec("DELETE FROM source_limit WHERE window_start<=?",now-120000);
      sql.exec("DELETE FROM booking WHERE status='expired' AND expires<=?",now);
      sql.exec("UPDATE booking SET payload='',reference=NULL,outcome=NULL,status='expired',expires=? WHERE status!='expired' AND expires<=?",now+this.days*86400000,now);
      const r=sql.exec<{expiry:number|null}>("SELECT MIN(expires) AS expiry FROM booking").toArray()[0];return r?.expiry;
    });
    if(next)await this.state.storage.setAlarm(next);
  }
}
export function bookingStore(namespace:DurableObjectNamespace):DurableBookingStore{
  async function call(id:string,route:string,body:unknown){
    const stub=namespace.get(namespace.idFromName("booking:"+id));
    const r=await stub.fetch("https://vehicle-booking-do.internal/"+route,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(r.status===429)throw new Error("rate");if(r.status===503)throw new Error("storage unavailable");
    return r.ok?await r.json():null;
  }
  return {
    reserve:r=>call(r.bookingId,"reserve",r) as Promise<BookingRecord|null>,
    complete:async(bookingId,tokenHash,reference,outcome)=>await call(bookingId,"complete",{bookingId,tokenHash,reference,outcome})===true,
    readByTokenHash:(bookingId,tokenHash)=>call(bookingId,"track",{bookingId,tokenHash}) as Promise<BookingRecord|null>,
    conflict:async(bookingId,tokenHash)=>{await call(bookingId,"conflict",{bookingId,tokenHash})},
  };
}
/** Source IP is accepted only from production Worker ingress, never browser headers or URL. */
export function sourceLimiter(namespace:DurableObjectNamespace){
  return async(request:Request):Promise<boolean>=>{
    const ip=request.headers.get("cf-connecting-ip");if(!ip||ip.length>64)return false;
    const data=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip));
    const hash=Array.from(new Uint8Array(data),x=>x.toString(16).padStart(2,"0")).join("");
    const stub=namespace.get(namespace.idFromName("source:"+hash));
    const r=await stub.fetch("https://vehicle-booking-do.internal/source",{method:"POST",body:"{}"});
    return r.ok&&await r.json()===true;
  };
}
