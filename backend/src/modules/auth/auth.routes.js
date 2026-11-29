const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { register, login, logout, me, changePassword, updateProfile } = require('./auth.controller');
const { authenticate, authorize } = require('../../shared/middleware/auth');
const { loginRateLimit } = require('../../shared/middleware/loginLimiter');
const { validateRequest } = require('../../shared/middleware/validate');

// SECURITY (A7): سياسة كلمات مرور موحّدة — 8 أحرف كحد أدنى + أحرف مع أرقام أو رموز
const passwordRules = (field = 'password') => [
    body(field).isLength({ min: 8 }).withMessage('كلمة المرور 8 أحرف على الأقل'),
    body(field).custom((v) => /[A-Za-z\u0600-\u06FF]/.test(String(v)) && /[\d\W]/.test(String(v)))
        .withMessage('كلمة المرور يجب أن تجمع أحرفاً مع أرقام أو رموز'),
];

// SECURITY: التسجيل العام مغلق — إنشاء الحسابات من المدير فقط (صفحة المستخدمين أو POST /users).
// كان التسجيل مكشوفاً لأي زائر فينشئ حساب فني ويدخل ليرى التتبع والأجهزة والتذاكر.
router.post('/register',
    authenticate,
    authorize('admin'),
    [
        body('username').trim().isLength({ min: 3, max: 50 }).withMessage('اسم المستخدم بين 3 و 50 حرف'),
        ...passwordRules('password'),
        body('full_name').trim().notEmpty().withMessage('الاسم الكامل مطلوب'),
        body('email').optional().isEmail().withMessage('بريد إلكتروني غير صالح'),
        body('phone').optional().isString().trim(),
        // SECURITY: لا يُقبل role من العميل إطلاقاً — يُفرض technician من الخادم
        body('role').not().exists({ checkFalsy: true }).withMessage('لا يمكن تحديد الدور عند التسجيل - استخدم POST /api/users لاختيار الدور'),
    ],
    validateRequest,
    register
);

router.post('/login',
    // SECURITY (A4): حماة معدل مستقلة لمسار الدخول — 5 محاولات فاشلة/15د لكل مستخدم وعنوان
    loginRateLimit,
    [
        body('username').trim().notEmpty().withMessage('اسم المستخدم مطلوب'),
        body('password').notEmpty().withMessage('كلمة المرور مطلوبة'),
    ],
    validateRequest,
    login
);

router.post('/logout', logout);

router.get('/me', authenticate, me);
router.put('/password', authenticate, changePassword);
router.put('/profile', authenticate, updateProfile);

module.exports = router;
