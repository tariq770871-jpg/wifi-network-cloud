/** قراءة فقط: عرض علاقات المفاتيح الخارجية في الرئيسية. */
const dotenv = require('dotenv');
const { Client } = require('pg');
const url = dotenv.config({ path: 'C:\\Users\\lenovo\\wifi-network-system\\backend\\.env' }).parsed?.DATABASE_URL;
if (!url) process.exit(1);
(async () => {
  const c = new Client({ connectionString: url, ssl: false });
  await c.connect();
  try {
    const r = await c.query(`
      SELECT conrelid::regclass::text AS child, confrelid::regclass::text AS parent, conname
      FROM pg_constraint
      WHERE contype='f' AND connamespace='public'::regnamespace
      ORDER BY 1,2
    `);
    for (const row of r.rows) console.log(`${row.child} -> ${row.parent} (${row.conname})`);
  } finally { await c.end(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
