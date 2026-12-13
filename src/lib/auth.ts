import { cookies } from "next/headers";
import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { pool } from "@/lib/db";
const scrypt = promisify(scryptCallback);
const COOKIE = "dark_session";
const SESSION_DAYS = 30;
function digest(value: string) {
  const secret = process.env.AUTH_SECRET || "";
  if (secret.length < 32) throw new Error("AUTH_SECRET doit contenir au moins 32 caractères");
  return createHmac("sha256", secret).update(value).digest("hex");
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const actual = await scrypt(password, salt, 64) as Buffer;
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = digest(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  await pool.query("INSERT INTO sessions(session_token,user_id,expires) VALUES($1,$2,$3)", [tokenHash, userId, expires]);
  const jar = await cookies();
  jar.set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires });
}
export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await pool.query("DELETE FROM sessions WHERE session_token=$1", [digest(token)]);
  jar.delete(COOKIE);
}
export async function auth() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const result = await pool.query(
    "SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.session_token=$1 AND s.expires>now() LIMIT 1",
    [digest(token)]
  );
  if (!result.rowCount) return null;
  return { user: result.rows[0] as {id:string;name:string|null;email:string;role:string} };
}
