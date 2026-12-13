import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { verifyWebhook, luzRequest } from "@/lib/luzpay";
export async function POST(req:Request) {
 const raw=Buffer.from(await req.arrayBuffer());
 const secret=process.env.LUZPAY_WEBHOOK_SECRET||"";
 const signature=req.headers.get("x-luz-signature-v2")||req.headers.get("x-luz-signature")||"";
 const timestamp=req.headers.get("x-luz-timestamp")||"";
 if(!verifyWebhook(raw,signature,timestamp,secret)) return NextResponse.json({error:"INVALID_SIGNATURE"},{status:401});
 let event:any; try{event=JSON.parse(raw.toString("utf8"));}catch{return NextResponse.json({error:"INVALID_JSON"},{status:400});}
 const delivery=String(event.delivery_id||req.headers.get("x-luz-delivery")||"");
 if(!delivery) return NextResponse.json({error:"MISSING_DELIVERY_ID"},{status:400});
 const inserted=await pool.query("INSERT INTO webhook_events(delivery_id,event_type,payload) VALUES($1,$2,$3) ON CONFLICT(delivery_id) DO NOTHING RETURNING id",[delivery,event.event||"unknown",event]);
 if(!inserted.rowCount) return NextResponse.json({received:true,duplicate:true});
 try {
  const data=event.data||{}, reference=data.reference;
  if(event.event==="payment.succeeded" && reference) {
    const verified=process.env.LUZPAY_ENV==="test"
      ? await luzRequest(`/payments/${encodeURIComponent(reference)}`,{method:"GET"})
      : await luzRequest(`/payments/${encodeURIComponent(reference)}/verify`,{method:"POST",body:"{}"});
    const order=await pool.query("SELECT id,total_htg,status FROM orders WHERE payment_reference=$1",[reference]);
    if(order.rowCount && verified.status==="succeeded" && Number(verified.amount_g)===Number(order.rows[0].total_htg)) {
      await pool.query("UPDATE orders SET status='paid',paid_at=COALESCE(paid_at,now()) WHERE id=$1 AND status='pending'",[order.rows[0].id]);
    }
  } else if(event.event==="payment.failed" && reference) {
    await pool.query("UPDATE orders SET status='failed' WHERE payment_reference=$1 AND status='pending'",[reference]);
  }
  await pool.query("UPDATE webhook_events SET processed_at=now() WHERE delivery_id=$1",[delivery]);
  return NextResponse.json({received:true});
 } catch(e:any) {
  return NextResponse.json({error:"PROCESSING_RETRY",detail:e.message},{status:503});
 }
}
