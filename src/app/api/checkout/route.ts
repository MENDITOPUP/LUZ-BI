import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { luzRequest } from "@/lib/luzpay";
const schema=z.object({
 items:z.array(z.object({productId:z.string().uuid(),quantity:z.number().int().min(1).max(20)})).min(1),
 method:z.enum(["moncash","moncash_ussd","natcash","natcash_ussd","carte"]),
 phoneNumber:z.string().optional()
});
export async function POST(req:Request) {
 const session=await auth();
 if(!session?.user?.email) return NextResponse.json({error:"AUTH_REQUIRED"},{status:401});
 const parsed=schema.safeParse(await req.json());
 if(!parsed.success) return NextResponse.json({error:"INVALID_CART"},{status:400});
 const client=await pool.connect();
 try {
  await client.query("BEGIN");
  const ids=parsed.data.items.map(x=>x.productId);
  const products=await client.query("SELECT id,name,price_htg FROM products WHERE active=true AND id=ANY($1::uuid[]) FOR SHARE",[ids]);
  if(products.rows.length!==new Set(ids).size) throw new Error("PRODUCT_UNAVAILABLE");
  const byId=new Map(products.rows.map((p:any)=>[p.id,p]));
  let total=0;
  const lines=parsed.data.items.map(i=>{const p=byId.get(i.productId) as any; total+=p.price_htg*i.quantity; return {...i,p};});
  if(total<20) throw new Error("INVALID_AMOUNT");
  const order=await client.query("INSERT INTO orders(user_id,customer_email,total_htg,payment_method) VALUES($1,$2,$3,$4) RETURNING id",
   [(session.user as any).id,session.user.email,total,parsed.data.method]);
  const orderId=order.rows[0].id;
  for(const l of lines) await client.query("INSERT INTO order_items(order_id,product_id,product_name,quantity,unit_price_htg) VALUES($1,$2,$3,$4,$5)",[orderId,l.p.id,l.p.name,l.quantity,l.p.price_htg]);
  await client.query("COMMIT");
  const body:any={amount:total,method:parsed.data.method,external_reference:`DARK-${orderId}`,return_url:`${process.env.APP_URL}/payment/return`};
  if(parsed.data.method.endsWith("_ussd")) {
    if(!/^509\d{8}$/.test(parsed.data.phoneNumber||"")) throw new Error("PHONE_REQUIRED");
    body.phone_number=parsed.data.phoneNumber;
  }
  const payment=await luzRequest("/payments",{method:"POST",headers:{"Idempotency-Key":`dark-order-${orderId}`},body:JSON.stringify(body)});
  await pool.query("UPDATE orders SET payment_reference=$1 WHERE id=$2",[payment.reference,orderId]);
  return NextResponse.json({orderId,reference:payment.reference,checkoutUrl:payment.checkout_url,status:payment.status});
 } catch(e:any) {
  await client.query("ROLLBACK").catch(()=>{});
  return NextResponse.json({error:e.message||"CHECKOUT_FAILED"},{status:400});
 } finally {client.release();}
}
