const { Pool } = require('pg');
const config = require('../config');

// SECURITY (A3): الاتصال بالقاعدة مشفر دائماً في الإنتاج؛ يبقى التحقق من شهادة
// الخادم معطلاً افتراضياً (شهادة Supabase موقعة من CA خاص غير موجود في مخزن Node).
// لتفعيل التحقق الكامل (verify-full): ضع شهادة الجذر من Supabase في متغير البيئة
// DATABASE_SSL_CA مُرمّزة base64 (PEM) — عندها يتحقق pg من هوية الخادم فعلياً.
// بلا هذا المتغير يبقى السلوك الحالي كما هو — لا تغيير أي شيء حتى التفعيل.
const buildSslConfig = () => {
    if (!config.database.ssl) return false;
    const caBase64 = process.env.DATABASE_SSL_CA;
    if (caBase64) {
        const ca = Buffer.from(caBase64, 'base64').toString('utf8');
        return { rejectUnauthorized: true, ca };
    }
    return { rejectUnauthorized: false };
};

const pool = new Pool({
    connectionString: config.database.url,
    ssl: buildSslConfig(),
    max: config.database.pool.max,
    idleTimeoutMillis: config.database.pool.idleTimeoutMillis,
    connectionTimeoutMillis: config.database.pool.connectionTimeoutMillis,
});

pool.on('error', (err) => {
    // STABILITY: لا نقتل العملية على خطأ عميل خامل — نسجل ونستمر
    // (الـ Pool سيعيد إنشاء اتصالات جديدة تلقائياً)
    console.error('[db] Unexpected error on idle client:', err.message);
});

// Graceful shutdown
process.on('SIGINT', async () => {
    await pool.end();
    process.exit(0);
});

module.exports = {
    query: (text, params) => pool.query(text, params),
    pool,
};
