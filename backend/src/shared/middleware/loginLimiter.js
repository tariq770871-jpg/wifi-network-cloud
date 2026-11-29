/**
 * SECURITY (A4): حماة معدل مخصصة لمسار تسجيل الدخول — ضد التخمين المتكرر.
 * عدّاد محاولات فاشلة لكل مزيج (اسم المستخدم + عنوان IP): بعد 5 محاولات فاشلة
 * في نافذة 15 دقيقة تُرفض المحاولات بـ 429 حتى تنقضي النافذة، والدخول الناجح
 * يصفّر عدّاد المستخدم فوراً.
 * المخزن في الذاكرة يكفي لحجم هذا النظام على Vercel (كل نسخة دالة تعدّ مستقلة،
 * والفعالية الفعلية مجموع النسخ) — يُرقّى لمخزن مشترك عند الحاجة فقط.
 * تعطيل كامل في بيئة الاختبار NODE_ENV=test كي لا تتعطل اختبارات الدخول المتكررة.
 * الضبط الاختياري عبر متغيرات البيئة: LOGIN_RATE_LIMIT_MAX (افتراضي 5)
 * و LOGIN_RATE_LIMIT_WINDOW_MS (افتراضي 900000).
 */
const WINDOW_MS = parseInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000;
const MAX_FAILURES = parseInt(process.env.LOGIN_RATE_LIMIT_MAX, 10) || 5;
const MAX_KEYS = 5000; // سقف وقائي ضد تضخم الذاكرة بعناوين مزيفة

const attempts = new Map(); // key -> { count, firstAt }

const pruneExpired = (now) => {
    for (const [key, rec] of attempts) {
        if (now - rec.firstAt > WINDOW_MS) attempts.delete(key);
    }
};

const loginRateLimit = (req, res, next) => {
    if (process.env.NODE_ENV === 'test') return next();

    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const ip = req.ip || 'unknown';
    const key = `${username}|${ip}`;
    const now = Date.now();

    if (attempts.size > MAX_KEYS) pruneExpired(now);

    const rec = attempts.get(key);
    if (rec && rec.count >= MAX_FAILURES && now - rec.firstAt <= WINDOW_MS) {
        return res.status(429).json({
            success: false,
            error: 'تم تجاوز عدد محاولات تسجيل الدخول المسموح. انتظر 15 دقيقة ثم حاول مجدداً.',
        });
    }

    // نحصي الفشل (401) بعد اكتمال الاستجابة، والنجاح (200) يصفّر العدّاد
    res.on('finish', () => {
        if (res.statusCode === 401) {
            const r = attempts.get(key);
            const expired = !r || now - r.firstAt > WINDOW_MS;
            attempts.set(key, { count: expired ? 1 : r.count + 1, firstAt: expired ? now : r.firstAt });
        } else if (res.statusCode === 200) {
            attempts.delete(key);
        }
    });

    next();
};

module.exports = { loginRateLimit };
