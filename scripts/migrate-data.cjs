/**
 * نقل بيانات قاعدة النظام الرئيسية إلى Supabase.
 * - الرئيسية تُقرأ فقط عبر معاملات READ ONLY، ولا تُكتب عليها أي بيانات.
 * - رابط الهدف يُقرأ من متغير البيئة SUPABASE_DATABASE_URL أو من ملف محلي خارج المستودع.
 * - لا تُطبع أبداً روابط الاتصال أو كلمات المرور أو صفوف البيانات.
 *
 * الاستخدام:
 *   node scripts\migrate-data.cjs [path-to-target-env-file] [--force]
 */
const fs = require('fs');
const dotenv = require('dotenv');
const { Client } = require('pg');

const SOURCE_ENV = 'C:\\Users\\lenovo\\wifi-network-system\\backend\\.env';
const DEFAULT_TARGET_ENV = 'C:\\Users\\lenovo\\AppData\\Local\\Temp\\opencode\\supabase-target.env';

function readEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) out[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const targetEnvPath = args.find((a) => !a.startsWith('--')) || DEFAULT_TARGET_ENV;

const sourceUrl = dotenv.config({ path: SOURCE_ENV }).parsed?.DATABASE_URL;
const targetUrl = process.env.SUPABASE_DATABASE_URL || readEnvFile(targetEnvPath).SUPABASE_DATABASE_URL;

if (!sourceUrl) {
  console.error('لم أجد DATABASE_URL في ملف الرئيسية.');
  process.exit(1);
}
if (!targetUrl) {
  console.error(`لم أجد رابط Supabase. ضعه في ${targetEnvPath} كسطر SUPABASE_DATABASE_URL=...`);
  process.exit(1);
}

// إعداد بيئة الهدف قبل تحميل وحدة قاعدة البيانات (تقرأ DATABASE_URL عند الاستيراد).
// Supabase يتطلب SSL؛ القاعدة المحلية للتجربة لا تدعمه.
const isLocalTarget = /@(?:localhost|127\.0\.0\.1|\[::1\])/i.test(targetUrl);
process.env.DATABASE_URL = targetUrl;
process.env.NODE_ENV = isLocalTarget ? 'development' : 'production';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'migration-only-placeholder-not-used';
process.env.RUN_MIGRATIONS = 'false';

const q = (name) => `"${String(name).replace(/"/g, '""')}"`;

(async () => {
  // 1) إنشاء المخطط على الهدف (idempotent) عبر migrations الموجودة في النظام.
  const { migrate } = require('../backend/src/shared/db/migrate');
  await migrate();
  console.log('تم تجهيز مخطط Supabase.');

  // 2) قراءة فقط من الرئيسية.
  const source = new Client({ connectionString: sourceUrl, ssl: false, connectionTimeoutMillis: 10000 });
  const target = new Client({
    connectionString: targetUrl,
    ssl: isLocalTarget ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });
  await source.connect();
  await target.connect();

  try {
    await source.query('BEGIN READ ONLY');

    // تعطيل قيود المفاتيح الخارجية داخل معاملة النقل فقط (SET LOCAL) حتى لا
    // تتأثر جلسات أخرى على مجمّع اتصالات Supabase. الرئيسية فيها دورات
    // (devices <-> network_routes) لا يمكن ترتيبها ببساطة.
    await target.query('BEGIN');
    let targetTxOpen = true;
    await target.query('SET LOCAL session_replication_role = replica');

    const tablesResult = await source.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name"
    );
    const tables = tablesResult.rows.map((r) => r.table_name);

    // نسخ الجداول على دفعات من الرئيسية (قراءة فقط) إلى الهدف.
    const copyTable = async (table) => {
      const existing = await target.query(`SELECT count(*)::int AS n FROM ${q(table)}`);
      if (existing.rows[0].n > 0 && !force) {
        console.log(`${table}: موجود مسبقاً (${existing.rows[0].n}) — تم التخطي`);
        return;
      }
      if (existing.rows[0].n > 0 && force) {
        await target.query(`TRUNCATE TABLE ${q(table)} CASCADE`);
      }

      const { rows, fields } = await source.query(`SELECT * FROM ${q(table)}`);
      if (!rows.length) {
        console.log(`${table}: 0 صف`);
        return;
      }

      // انسخ الأعمدة الموجودة في الهدف فقط. قد تحتوي الرئيسية على أعمدة أُضيفت
      // يدوياً ولم تصل إلى ملفات الـ migration (مثل is_duplicate في devices).
      const targetColsResult = await target.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1",
        [table]
      );
      const targetCols = new Set(targetColsResult.rows.map((r) => r.column_name));
      const sourceCols = fields.map((f) => f.name);
      const columns = sourceCols.filter((c) => targetCols.has(c));
      const skippedCols = sourceCols.filter((c) => !targetCols.has(c));
      if (skippedCols.length) {
        console.log(`${table}: أعمدة غير موجودة في الهدف (تُخطّى): ${skippedCols.join(', ')}`);
      }
      const jsonCols = new Set(fields.filter((f) => f.dataTypeID === 114 || f.dataTypeID === 3802).map((f) => f.name));
      const columnList = columns.map(q).join(',');
      const batchSize = 100;

      for (let start = 0; start < rows.length; start += batchSize) {
        const batch = rows.slice(start, start + batchSize);
        const values = [];
        const placeholders = batch.map((row) => {
          const cells = columns.map((col) => {
            const value = row[col];
            values.push(jsonCols.has(col) && value !== null && typeof value === 'object' ? JSON.stringify(value) : value);
            return `$${values.length}`;
          });
          return `(${cells.join(',')})`;
        });
        await target.query(
          `INSERT INTO ${q(table)} (${columnList}) VALUES ${placeholders.join(',')} ON CONFLICT DO NOTHING`,
          values
        );
      }

      // إعادة ضبط التسلسلات إلى آخر معرّف منقول.
      const seqResult = await target.query(
        `SELECT a.attname AS col, pg_get_serial_sequence($1, a.attname) AS seq
         FROM pg_attribute a
         WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped`,
        [table]
      );
      for (const seqRow of seqResult.rows) {
        if (!seqRow.seq) continue;
        await target.query(
          `SELECT setval($1, COALESCE((SELECT max(${q(seqRow.col)}) FROM ${q(table)}), 1), (SELECT count(*) FROM ${q(table)}) > 0)`,
          [seqRow.seq]
        );
      }
      console.log(`${table}: ${rows.length} صف`);
    };

    try {
      for (const table of tables) await copyTable(table);

      // مقارنة أعداد الجداول الأساسية للتأكد من اكتمال النقل.
      for (const table of ['users', 'networks', 'devices', 'sites', 'map_points']) {
        const s = await source.query(`SELECT count(*)::int AS n FROM ${q(table)}`);
        const t = await target.query(`SELECT count(*)::int AS n FROM ${q(table)}`);
        console.log(`CHECK ${table}: ${s.rows[0].n} → ${t.rows[0].n}`);
        if (s.rows[0].n !== t.rows[0].n) throw new Error(`عدد ${table} غير مطابق`);
      }

      await target.query('COMMIT');
      targetTxOpen = false;
    } catch (err) {
      if (targetTxOpen) await target.query('ROLLBACK').catch(() => {});
      throw err;
    }

    await source.query('ROLLBACK'); // لا شيء ليُتراجع فعلياً — تأكيد قراءة فقط
    console.log('اكتمل النقل. الرئيسية لم تُكتب عليها.');
  } finally {
    await source.end();
    await target.end();
  }
})().catch((err) => {
  console.error('فشل النقل:', err.message);
  process.exit(1);
});
