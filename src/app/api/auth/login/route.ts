import { NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
const schema=z.object({email:z.string().email().max(254),password:z.string().min(1).max(128)});
export async function POST(req:Request){
 const parsed=schema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:"Identifiants invalides."},{status:400});
 const r=await pool.query("SELECT id,password_hash FROM users WHERE email=lower($1) LIMIT 1",[parsed.data.email]);
 if(!r.rowCount||!r.rows[0].password_hash||!(await verifyPassword(parsed.data.password,r.rows[0].password_hash)))return NextResponse.json({error:"E-mail ou mot de passe incorrect."},{status:401});
 await createSession(r.rows[0].id);
 return NextResponse.json({ok:true});
}
