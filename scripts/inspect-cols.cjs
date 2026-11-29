/** قراءة فقط: مقارنة أعمدة جدول في الرئيسية والهدف المحلي. */
const dotenv = require('dotenv');
const { Client } = require('pg');
const fs = require('fs');
const srcUrl = dotenv.config({ path: 'C:\\Users\\lenovo\\wifi-network-system\\backend\\.env' }).parsed.DATABASE_URL;
const envFile = 'C:\\Users\\lenovo\\AppData\\Local\\Temp\\opencode\\supabase-target-test.env';
const targetUrl = fs.readFileSync(envFile, 'utf8').match(/=(.*)/)[1].trim();

async function cols(url, ssl) {
  const c = new Client({ connectionString: url, ssl });
  await c.connect();
  try {
    const r = await c.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position",
      ['devices']
    );
    return r.rows.map((x) => x.column_name);
  } finally { await c.end(); }
}

(async () => {
  const source = await cols(srcUrl, false);
  const target = await cols(targetUrl, false);
  console.log('SOURCE_ONLY:', source.filter((c) => !target.includes(c)).join(', ') || '(none)');
  console.log('TARGET_ONLY:', target.filter((c) => !source.includes(c)).join(', ') || '(none)');
})().catch((e) => { console.error(e.message); process.exit(1); });
