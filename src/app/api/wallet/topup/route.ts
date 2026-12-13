import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { luzRequest } from "@/lib/luzpay";
const schema=z.object({amount:z.number().int().min(20).max(1000000),method:z.enum(["moncash","natcash","carte","moncash_ussd","natcash_ussd"]),phoneNumber:z.string().optional()});
export async function POST(req:Request){
 const session=await auth(); if(!session?.user?.email) return NextResponse.json({error:"AUTH_REQUIRED"},{status:401});
 const parsed=schema.safeParse(await req.json()); if(!parsed.success) return NextResponse.json({error:"INVALID_TOPUP"},{status:400});
 const {amount,method,phoneNumber}=parsed.data;
 if(method.endsWith("_ussd")&&!/^509\d{8}$/.test(phoneNumber||"")) return NextResponse.json({error:"PHONE_REQUIRED"},{status:400});
 const user=await pool.query("SELECT id FROM users WHERE email=$1",[session.user.email]); if(!user.rowCount) return NextResponse.json({error:"USER_NOT_FOUND"},{status:404});
 const topup=await pool.query("INSERT INTO wallet_topups(user_id,amount_htg,payment_method) VALUES($1,$2,$3) RETURNING id",[user.rows[0].id,amount,method]);
 try{
  const body:any={amount,method,external_reference:`DARK-WALLET-${topup.rows[0].id}`,return_url:`${process.env.APP_URL}/account?wallet=return`};
  if(method.endsWith("_ussd")) body.phone_number=phoneNumber;
  const payment=await luzRequest("/payments",{method:"POST",headers:{"Idempotency-Key":`dark-wallet-${topup.rows[0].id}`},body:JSON.stringify(body)});
  await pool.query("UPDATE wallet_topups SET payment_reference=$1 WHERE id=$2",[payment.reference,topup.rows[0].id]);
  return NextResponse.json({reference:payment.reference,checkoutUrl:payment.checkout_url,status:payment.status});
 }catch(e:any){await pool.query("UPDATE wallet_topups SET status='failed' WHERE id=$1",[topup.rows[0].id]);return NextResponse.json({error:e.message||"TOPUP_FAILED"},{status:400});}
}
