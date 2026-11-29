/** قراءة فقط: يعرض جداول قاعدة الرئيسية وعدد صفوفها. لا يطبع أي بيانات حساسة. */
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { Client } = require('pg');

const envPath = 'C:\\Users\\lenovo\\wifi-network-system\\backend\\.env';
const parsed = dotenv.config({ path: envPath }).parsed || {};
if (!parsed.DATABASE_URL) {
  console.error('DATABASE_URL غير موجود في ملف الرئيسية');
  process.exit(1);
}

(async () => {
  const client = new Client({
    connectionString: parsed.DATABASE_URL,
    ssl: false,
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  try {
    const tables = await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name"
    );
    for (const row of tables.rows) {
      const name = row.table_name.replace(/"/g, '""');
      const count = await client.query(`SELECT count(*)::int AS n FROM "${name}"`);
      console.log(`${row.table_name}: ${count.rows[0].n}`);
    }
  } finally {
    await client.end();
  }
})().catch((err) => {
  console.error('فشل:', err.message);
  process.exit(1);
});
