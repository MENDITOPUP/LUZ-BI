import { Pool } from "pg";
const globalForPg = globalThis as unknown as { pgPool?: Pool };
export const pool = globalForPg.pgPool ?? new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined,
  max: 5
});
if (process.env.NODE_ENV !== "production") globalForPg.pgPool = pool;
export async function query<T=any>(sql:string, params:any[]=[]):Promise<T[]> {
 const r = await pool.query(sql,params); return r.rows as T[];
}
