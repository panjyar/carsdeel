const { Pool } = require("pg");
require("dotenv/config");

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const tables = await pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
    const migrations = await pool.query("SELECT id,name,run_on FROM pgmigrations ORDER BY id");
    const columns = await pool.query("SELECT table_name,column_name,data_type,is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('users','dealer_profiles','sessions','otp_challenges','verification_records','terms_acceptances') ORDER BY table_name,ordinal_position");
    process.stdout.write(JSON.stringify({ tables: tables.rows, migrations: migrations.rows, columns: columns.rows }, null, 2) + "\n");
  } finally { await pool.end(); }
}
main().catch((error) => { process.stderr.write(`Database inspection failed: ${error.code ?? error.name}\n`); process.exitCode = 1; });
