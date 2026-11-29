# نشر نسخة السحابة (GitHub + Vercel + Supabase)

هذه نسخة منفصلة تماماً عن النظام الرئيسي. الرئيسي يبقى شغالاً على `3000/5173` ولا يُلمس.

## 1) الحسابات المطلوبة (مجانية بدون بطاقة)
- GitHub
- Supabase
- Vercel

أنشئ الحسابات أنت بنفسك. لا تضع كلمات المرور داخل الملفات.

## 2) GitHub
أنشئ repositori جديداً (مثلاً `wifi-network-cloud`) وارفع محتوى هذا المجلد إليه.
ملف `.gitignore` يمنع رفع `.env` و`node_modules` والسجلات.

## 3) Supabase
أنشئ مشروع PostgreSQL جديداً. من `Project Settings → Database` انسخ **Transaction pooler** connection string:
```
postgresql://postgres.<project>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
```
احتفظ بهذا الرابط سرياً — سيوضع في إعدادات Vercel فقط.

## 4) Vercel — الخادم (Backend)
- New Project ← استورد الـ repo.
- **Root Directory**: `backend`
- **Framework Preset**: Other
- Build Command: فارغ — Start Command: فارغ (يوجد `api/index.js` و`vercel.json`)
- Environment Variables:
  - `DATABASE_URL` = رابط Supabase أعلاه
  - `JWT_SECRET` = كلمة عشوائية طويلة تولّدها أنت (لا تشاركها)
  - `NODE_ENV` = `production`
  - `ALLOWED_ORIGINS` = رابط الواجهة لاحقاً، مثال `https://wifi-cloud.vercel.app`
- Deploy ← انسخ الرابط النهائي للخادم: `https://<backend>.vercel.app`

## 5) Vercel — الواجهة (Web)
- New Project ← نفس الـ repo.
- **Root Directory**: `web`
- **Framework Preset**: Vite
- Environment Variables:
  - `VITE_API_URL` = `https://<backend>.vercel.app/api`
  - `VITE_REALTIME` = `false`
  - `VITE_TILES_URL` = `/map-tiles` (موجود مسبقاً في `.env.production` — لا حاجة لإضافته)
- Deploy ← انسخ رابط الواجهة وضعه في `ALLOWED_ORIGINS` عند الخادم ثم أعد النشر.

## 6) نقل البيانات
بعد توفّر رابط Supabase، ننقل المخطط والبيانات من قاعدة الرئيسية **قراءة فقط**:
6 مستخدمون / 22 شبكة / 573 جهازاً.
الرئيسي لا يُكتب عليه، ولا تُحذف منه بيانات.

الأمر (بعد وضع رابط Supabase في ملف خارج الـ repo):
```
node scripts\migrate-data.cjs "C:\Users\lenovo\AppData\Local\Temp\opencode\supabase-target.env"
```

## 7) التحقق
- `GET https://<backend>.vercel.app/health` → `ok`
- تسجيل الدخول من رابط الواجهة
- مقارنة أعداد المستخدمين والشبكات والأجهزة

## ملاحظات
- التحديثات اللحظية (Socket.IO) غير متاحة على serverless؛ الواجهة تستخدم polling بديلاً.
- بلاطات الخريطة المحفوظة (2٬581 ملفاً) تُقدَّم كملفات ثابتة من `web/public/map-tiles`. إضافة بلاطات جديدة تلقائياً غير متاحة على serverless لأن نظام ملفات الدالة للقراءة فقط.
- عمليات فحص الشبكات الطويلة قد تصطدم بحد زمن الدالة المجاني؛ تُختبر بعد النشر.
