import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pool } from "@/lib/db";
import { luzRequest } from "@/lib/luzpay";
export async function POST(req:Request){
 const session=await auth();if(!session?.user?.email)return NextResponse.json({error:"AUTH_REQUIRED"},{status:401});
 const {reference}=await req.json();if(typeof reference!=="string"||!reference.startsWith("LUZ-"))return NextResponse.json({error:"INVALID_REFERENCE"},{status:400});
 const top=await pool.query("SELECT t.id,t.user_id,t.amount_htg,t.status FROM wallet_topups t JOIN users u ON u.id=t.user_id WHERE t.payment_reference=$1 AND u.email=$2",[reference,session.user.email]);
 const order=top.rowCount?null:await pool.query("SELECT * FROM orders WHERE payment_reference=$1 AND customer_email=$2",[reference,session.user.email]);
 if(!top.rowCount&&!order?.rowCount)return NextResponse.json({error:"PAYMENT_NOT_FOUND"},{status:404});
 const result=process.env.LUZPAY_ENV==="test"?await luzRequest(`/payments/${encodeURIComponent(reference)}`,{method:"GET"}):await luzRequest(`/payments/${encodeURIComponent(reference)}/verify`,{method:"POST",body:"{}"});
 if(result.status==="succeeded"){
  const c=await pool.connect();try{await c.query("BEGIN");
   if(top.rowCount){const t=await c.query("SELECT * FROM wallet_topups WHERE id=$1 FOR UPDATE",[top.rows[0].id]);if(Number(result.amount_g)!==Number(t.rows[0].amount_htg))throw new Error("PAYMENT_AMOUNT_MISMATCH");if(t.rows[0].status!=="succeeded"){await c.query("SELECT id FROM users WHERE id=$1 FOR UPDATE",[t.rows[0].user_id]);await c.query("UPDATE wallet_topups SET status='succeeded',paid_at=COALESCE(paid_at,now()) WHERE id=$1",[t.rows[0].id]);await c.query("INSERT INTO wallet_ledger(user_id,amount_htg,kind,description,idempotency_key) VALUES($1,$2,'credit',$3,$4) ON CONFLICT(idempotency_key) DO NOTHING",[t.rows[0].user_id,t.rows[0].amount_htg,"Rechargement du portefeuille",`wallet-topup-${t.rows[0].id}`]);}}
   else{const o=await c.query("SELECT * FROM orders WHERE payment_reference=$1 FOR UPDATE",[reference]);if(Number(result.amount_g)!==Number(o.rows[0].total_htg))throw new Error("PAYMENT_AMOUNT_MISMATCH");await c.query("UPDATE orders SET status='paid',paid_at=COALESCE(paid_at,now()) WHERE id=$1 AND status='pending'",[o.rows[0].id]);}
   await c.query("COMMIT");
  }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
 }
 if(result.status==="failed"){await pool.query("UPDATE wallet_topups SET status='failed' WHERE payment_reference=$1 AND status='pending'",[reference]);await pool.query("UPDATE orders SET status='failed' WHERE payment_reference=$1 AND status='pending'",[reference]);}
 return NextResponse.json({status:result.status});
}
