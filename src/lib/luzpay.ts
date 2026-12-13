import crypto from "node:crypto";
const base = (process.env.LUZPAY_BASE_URL || "https://luz-pay.vercel.app").replace(/\/$/,"");
export async function luzRequest(path:string, init:RequestInit={}) {
 const key=process.env.LUZPAY_PUBLIC_KEY, secret=process.env.LUZPAY_SECRET_KEY;
 if(!key || !secret) throw new Error("LUZ PAY keys are not configured");
 const isTest=process.env.LUZPAY_ENV==="test";
 const apiPath = path.startsWith("/sandbox/") || path.startsWith("/v1/") ? path : `${isTest?"/sandbox/v1":"/v1"}${path}`;
 const response=await fetch(base+apiPath,{
   ...init, cache:"no-store",
   headers:{"Content-Type":"application/json","Accept":"application/json","x-luz-public-key":key,"x-luz-secret":secret,...(init.headers||{})}
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok) throw new Error(data.error || `LUZ PAY HTTP ${response.status}`);
 return data;
}
export function safeEqual(a:string,b:string) {
 const x=Buffer.from(a), y=Buffer.from(b);
 return x.length===y.length && crypto.timingSafeEqual(x,y);
}
export function verifyWebhook(raw:Buffer, signature:string, timestamp:string, secret:string) {
 if(!secret || !signature) return false;
 const age=Math.abs(Date.now()/1000-Number(timestamp));
 if(timestamp && (!Number.isFinite(age)||age>300)) return false;
 const v2="sha256="+crypto.createHmac("sha256",secret).update(`${timestamp}.${raw.toString("utf8")}`).digest("hex");
 const v1="sha256="+crypto.createHmac("sha256",secret).update(raw).digest("hex");
 return safeEqual(v2,signature) || safeEqual(v1,signature);
}
export function verifyReturn(reference:string,status:string,external:string,signature:string,secret:string) {
 const expected=crypto.createHmac("sha256",secret).update(`${reference}|${status}|${external}`).digest("hex");
 return safeEqual(expected,signature);
}
