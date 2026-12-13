import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { pool } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";
const schema = z.object({ name:z.string().trim().min(2).max(80), email:z.string().trim().email().max(254), password:z.string().min(10).max(128) });
export async function POST(req:Request) {
  const parsed=schema.safeParse(await req.json().catch(()=>null));
  if(!parsed.success) return NextResponse.json({error:"Vérifiez le nom, l'adresse e-mail et le mot de passe (10 caractères minimum)."},{status:400});
  const {name,email,password}=parsed.data;
  try {
    const id=randomUUID(), passwordHash=await hashPassword(password);
    await pool.query("INSERT INTO users(id,name,email,password_hash) VALUES($1,$2,lower($3),$4)",[id,name,email,passwordHash]);
    await createSession(id);
    return NextResponse.json({ok:true});
  } catch(e:any) {
    if(e.code==="23505") return NextResponse.json({error:"Cette adresse e-mail possède déjà un compte."},{status:409});
    return NextResponse.json({error:"Création du compte impossible."},{status:500});
  }
}
