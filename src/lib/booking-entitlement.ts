// Private code only, never log or place in URLs. Derive stable external ID from
// 256-bit secret; a known booking ID cannot be rebound to another code.
export async function bookingIdFromEntitlement(code:unknown):Promise<string|null>{
  if(typeof code!=="string"||! /^[A-Za-z0-9_-]{43}$/.test(code))return null;
  try{
    const raw=atob(code.replaceAll("-","+").replaceAll("_","/")+"=");
    const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
    if(bytes.length!==32||btoa(raw).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"")!==code)return null;
    const data=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)).slice(0,16);
    data[6]=(data[6]&15)|64;data[8]=(data[8]&63)|128;
    const hex=Array.from(data,b=>b.toString(16).padStart(2,"0")).join("");
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
  }catch{return null}
}
export async function createBookingEntitlement(){
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  const trackingToken=btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  const bookingId=await bookingIdFromEntitlement(trackingToken);
  if(!bookingId)throw Error("Could not create private tracking code");
  return {bookingId,trackingToken};
}
