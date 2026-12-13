import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { luzRequest } from "@/lib/luzpay";
const schema=z.object({items:z.array(z.object({productId:z.string().uuid(),quantity:z.number().int().min(1).max(20)})).min(1),method:z.enum(["wallet","moncash","moncash_ussd","natcash","natcash_ussd","carte"]),phoneNumber:z.string().optional()});
export async function POST(req:Request){
 const session=await auth();if(!session?.user?.email)return NextResponse.json({error:"AUTH_REQUIRED"},{status:401});
 const parsed=schema.safeParse(await req.json());if(!parsed.success)return NextResponse.json({error:"INVALID_CART"},{status:400});
 if(parsed.data.method.endsWith("_ussd")&&!/^509\d{8}$/.test(parsed.data.phoneNumber||""))return NextResponse.json({error:"PHONE_REQUIRED"},{status:400});
 const client=await pool.connect();let orderId="",total=0;
 try{
  await client.query("BEGIN");
  const user=await client.query("SELECT id FROM users WHERE email=$1 FOR UPDATE",[session.user.email]);if(!user.rowCount)throw new Error("USER_NOT_FOUND");
  const ids=parsed.data.items.map(x=>x.productId);const products=await client.query("SELECT id,name,price_htg FROM products WHERE active=true AND id=ANY($1::uuid[]) FOR SHARE",[ids]);
  if(products.rows.length!==new Set(ids).size)throw new Error("PRODUCT_UNAVAILABLE");
  const byId=new Map(products.rows.map((p:any)=>[p.id,p]));
  const lines=parsed.data.items.map(i=>{const p=byId.get(i.productId) as any;total+=Number(p.price_htg)*i.quantity;return {...i,p};});if(total<20)throw new Error("INVALID_AMOUNT");
  const order=await client.query("INSERT INTO orders(user_id,customer_email,total_htg,payment_method,status,paid_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",[user.rows[0].id,session.user.email,total,parsed.data.method,parsed.data.method==="wallet"?"paid":"pending",parsed.data.method==="wallet"?new Date():null]);orderId=order.rows[0].id;
  for(const l of lines)await client.query("INSERT INTO order_items(order_id,product_id,product_name,quantity,unit_price_htg) VALUES($1,$2,$3,$4,$5)",[orderId,l.p.id,l.p.name,l.quantity,l.p.price_htg]);
  if(parsed.data.method==="wallet"){
   const b=await client.query("SELECT COALESCE(SUM(amount_htg),0)::bigint AS balance FROM wallet_ledger WHERE user_id=$1",[user.rows[0].id]);const balance=Number(b.rows[0].balance);if(balance<total)throw new Error("WALLET_INSUFFICIENT_FUNDS");
   await client.query("INSERT INTO wallet_ledger(user_id,order_id,amount_htg,kind,description,idempotency_key) VALUES($1,$2,$3,'debit',$4,$5)",[user.rows[0].id,orderId,-total,"Achat DARK",`wallet-order-${orderId}`]);
   await client.query("COMMIT");return NextResponse.json({orderId,status:"paid",paidWithWallet:true});
  }
  await client.query("COMMIT");
 }catch(e:any){await client.query("ROLLBACK").catch(()=>{});return NextResponse.json({error:e.message||"CHECKOUT_FAILED"},{status:400});}finally{client.release();}
 try{
  const body:any={amount:total,method:parsed.data.method,external_reference:`DARK-${orderId}`,return_url:`${process.env.APP_URL}/payment/return`};if(parsed.data.method.endsWith("_ussd"))body.phone_number=parsed.data.phoneNumber;
  const payment=await luzRequest("/payments",{method:"POST",headers:{"Idempotency-Key":`dark-order-${orderId}`},body:JSON.stringify(body)});await pool.query("UPDATE orders SET payment_reference=$1 WHERE id=$2",[payment.reference,orderId]);return NextResponse.json({orderId,reference:payment.reference,checkoutUrl:payment.checkout_url,status:payment.status});
 }catch(e:any){await pool.query("UPDATE orders SET status='failed' WHERE id=$1 AND status='pending'",[orderId]);return NextResponse.json({error:e.message||"CHECKOUT_FAILED"},{status:400});}
}
