import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { luzRequest } from "@/lib/luzpay";
export async function POST(req:Request) {
 const session=await auth(); if(!session?.user?.email) return NextResponse.json({error:"AUTH_REQUIRED"},{status:401});
 const {reference}=await req.json();
 if(typeof reference!=="string"||!reference.startsWith("LUZ-")) return NextResponse.json({error:"INVALID_REFERENCE"},{status:400});
 const rows=await pool.query("SELECT * FROM orders WHERE payment_reference=$1 AND customer_email=$2",[reference,session.user.email]);
 if(!rows.rowCount) return NextResponse.json({error:"ORDER_NOT_FOUND"},{status:404});
 const result=process.env.LUZPAY_ENV==="test"
  ? await luzRequest(`/payments/${encodeURIComponent(reference)}`,{method:"GET"})
  : await luzRequest(`/payments/${encodeURIComponent(reference)}/verify`,{method:"POST",body:"{}"});
 if(result.status==="succeeded") {
   const c=await pool.connect();
   try {
    await c.query("BEGIN");
    const locked=await c.query("SELECT id,total_htg,status FROM orders WHERE payment_reference=$1 FOR UPDATE",[reference]);
    if(locked.rows[0]?.status!=="paid") {
      if(Number(result.amount_g)!==Number(locked.rows[0].total_htg)) throw new Error("PAYMENT_AMOUNT_MISMATCH");
      await c.query("UPDATE orders SET status='paid',paid_at=now() WHERE id=$1",[locked.rows[0].id]);
    }
    await c.query("COMMIT");
   } catch(e){await c.query("ROLLBACK");throw e;} finally{c.release();}
 }
 if(result.status==="failed") await pool.query("UPDATE orders SET status='failed' WHERE payment_reference=$1 AND status='pending'",[reference]);
 return NextResponse.json({status:result.status});
}
