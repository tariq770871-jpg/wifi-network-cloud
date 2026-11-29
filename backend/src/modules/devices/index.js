const devicesRoutes = require('./devices.routes');
const discovery = require('./discovery.service');

// FEATURE: بدء المجدول التلقائي لجلب الأجهزة من MikroTik عند إقلاع خادم دائم.
// Vercel Serverless لا يضمن بقاء setInterval؛ discovery.service يحمي أيضاً
// استدعاءات الإعدادات من تشغيل مجدول داخل Serverless.
if (process.env.NODE_ENV !== 'test' && process.env.VERCEL !== '1' && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
    discovery.startScheduler().catch((e) =>
        console.warn('[Discovery] تعذر بدء مجدول المزامنة:', e.message)
    );
}

module.exports = { devicesRoutes };
