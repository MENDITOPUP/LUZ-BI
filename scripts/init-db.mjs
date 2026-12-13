import pg from "pg"; import fs from "node:fs"; import path from "node:path";
try { process.loadEnvFile(".env.local"); } catch {}
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:false}});
try { const sql=fs.readFileSync(path.join(process.cwd(),"db/schema.sql"),"utf8"); await pool.query(sql); console.log("DARK schema initialized"); }
finally { await pool.end(); }
