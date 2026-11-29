const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../db');
const config = require('../config');

// SECURITY (A5): بصمة كلمة المرور داخل التوكن — نفس الحساب في auth.service.login
const passwordFingerprint = (hashedPassword) =>
    crypto.createHash('sha256').update(hashedPassword).digest('hex').slice(0, 12);

const authenticate = async (req, res, next) => {
    try {
        // يدعم: ترويسة Authorization (تطبيق الجوال/الاختبارات) أو كوكي HttpOnly (الواجهة)
        const headerToken = req.headers.authorization?.split(' ')[1];
        const token = headerToken || req.cookies?.token;
        if (!token) {
            return res.status(401).json({ success: false, error: 'لم يتم توفير رمز المصادقة' });
        }

        const decoded = jwt.verify(token, config.jwt.secret);
        const result = await query(
            // SECURITY (A5): نجلب بصمة كلمة المرور للتحقق من صلاحية التوكن عند كل طلب
            'SELECT id, username, full_name, role, tracking_enabled, tracking_veto, hashed_password FROM users WHERE id = $1',
            [decoded.userId]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({ success: false, error: 'المستخدم غير موجود' });
        }

        // SECURITY (A5): توكن صادر قبل آخر تغيير لكلمة المرور يُرفض فوراً
        // (التوكنات القديمة بلا بصمة تُرفض أيضاً — يتطلب تسجيل دخول واحد بعد النشر)
        const { hashed_password, ...safeUser } = result.rows[0];
        if (!decoded.pwv || decoded.pwv !== passwordFingerprint(hashed_password)) {
            return res.status(401).json({ success: false, error: 'انتهت صلاحية الجلسة — سجّل الدخول من جديد' });
        }

        req.user = safeUser;
        next();
    } catch {
        return res.status(401).json({ success: false, error: 'رمز المصادقة غير صالح' });
    }
};

const authorize = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ success: false, error: 'ليس لديك صلاحية للوصول' });
        }
        next();
    };
};

module.exports = { authenticate, authorize };
