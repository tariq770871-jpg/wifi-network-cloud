# نشر نسخة السحابة (GitHub + Vercel + Supabase)

> **الحالة: MAIN / PRODUCTION** — تاريخ الاعتماد: **2026-11-29**
>
> | العنصر | القيمة |
> |---|---|
> | الواجهة الرسمية | `https://wifi-cloud-web.vercel.app` |
> | الـ API الرسمي | `https://wifi-cloud-api.vercel.app` |
> | فحص الصحة | `GET https://wifi-cloud-api.vercel.app/health` — على الجذر، و`/api/health` يعيد 404 بحكم التصميم |
> | قاعدة البيانات | Supabase — **Transaction pooler** (المنفذ `6543`) |
> | مصدر التطوير الوحيد | `C:\wifi-network-cloud` ← GitHub `wifi-network-cloud` / `wifi-network-web` ← Vercel (نشر تلقائي) |
> | النسخة المحلية | احتياطية للقراءة فقط — خدماتها على `3000/5173` متوقفة، ولا يُعدَّل أي ملف فيها |

هذا المستند هو المرجع الرسمي لحالة النشر. النسخة المحلية (`C:\Users\lenovo\wifi-network-system`) لم تعد بيئة تشغيل: تُحفظ كنسخة احتياطية فقط، وتُشغَّل عند الحاجة بإذن صريح وبعد التحقق من عدم تعارض المنافذ.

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
جهة النقل المستخدمة فعلياً: **Supabase Transaction pooler على المنفذ 6543** (مع تعطيل الترحيل التلقائي: `migration: disabled`).

## 4) Vercel — الخادم (Backend)
- New Project ← استورد الـ repo.
- **Root Directory**: `backend`
- **Framework Preset**: Other
- Build Command: فارغ — Start Command: فارغ (يوجد `api/index.js` و`vercel.json`)
- Environment Variables:
  - `DATABASE_URL` = رابط Supabase أعلاه
  - `JWT_SECRET` = كلمة عشوائية طويلة تولّدها أنت (لا تشاركها)
  - `NODE_ENV` = `production`
  - `ALLOWED_ORIGINS` = `https://wifi-cloud-web.vercel.app` (الأصل الرسمي الوحيد المسموح)
- Deploy ← الرابط النهائي للخادم: `https://wifi-cloud-api.vercel.app`

## 5) Vercel — الواجهة (Web)
- New Project ← نفس الـ repo.
- **Root Directory**: `web`
- **Framework Preset**: Vite
- Environment Variables:
  - `VITE_API_URL` = `https://wifi-cloud-api.vercel.app/api`
  - `VITE_REALTIME` = `false`
  - `VITE_TILES_URL` = `/map-tiles` (موجود مسبقاً في `.env.production` — لا حاجة لإضافته)
- Deploy ← الرابط النهائي للواجهة: `https://wifi-cloud-web.vercel.app` (وهو نفسه قيمة `ALLOWED_ORIGINS` عند الخادم).

## 6) متغيرات البيئة — أسماء فقط
القيم السرية لا تُكتب هنا ولا في الـ repo، بل في لوحة Vercel فقط:

| المتغير | المشروع | ملاحظات |
|---|---|---|
| `DATABASE_URL` | backend | رابط Supabase pooler |
| `JWT_SECRET` | backend | سرّي، لا يُشارك |
| `NODE_ENV` | backend | `production` |
| `ALLOWED_ORIGINS` | backend | `https://wifi-cloud-web.vercel.app` |
| `VITE_API_URL` | web | `https://wifi-cloud-api.vercel.app/api` |
| `VITE_REALTIME` | web | `false` (serverless بدون WebSocket) |
| `VITE_TILES_URL` | web | `/map-tiles` (مثبّت في `.env.production`) |

## 7) نقل البيانات
بعد توفّر رابط Supabase، ننقل المخطط والبيانات من قاعدة الرئيسية **قراءة فقط**:
6 مستخدمون / 22 شبكة / 573 جهازاً.
الرئيسي لا يُكتب عليه، ولا تُحذف منه بيانات.

الأمر (بعد وضع رابط Supabase في ملف خارج الـ repo):
```
node scripts\migrate-data.cjs "C:\Users\lenovo\AppData\Local\Temp\opencode\supabase-target.env"
```

## 8) التحقق
- `GET https://wifi-cloud-api.vercel.app/health` → `{"status":"ok","db":"ok"}`
- تسجيل الدخول من رابط الواجهة
- مقارنة أعداد المستخدمين والشبكات والأجهزة: 6 / 22 / 573
- فحص CORS: الطلب من أصل غير الأصل الرسمي يجب ألا يحمل `Access-Control-Allow-Origin`

## 9) سير العمل المعتمد
1. أي تعديل يُنفّذ في `C:\wifi-network-cloud` فقط.
2. المستودعان: الكود الخلفي في `wifi-network-cloud` (Root: `backend`)، والواجهة في `wifi-network-web` (جذر المستودع = تطبيق الواجهة). تعديلات `web` تُدفع إلى `web-origin` بعد اختبار البناء.
3. يُرفع إلى GitHub على فرع `master`.
4. Vercel ينشر تلقائياً (backend من `wifi-network-cloud`، web من `wifi-network-web`).
5. التحقق بعد النشر: `build` ناجح + `/health` + تسجيل الدخول.
6. النسخة المحلية تبقى للقراءة فقط كنسخة احتياطية عند الحاجة.

## ملاحظات
- التحديثات اللحظية (Socket.IO) غير متاحة على serverless؛ الواجهة تستخدم polling بديلاً.
- بلاطات الخريطة المحفوظة (2٬581 ملفاً) تُقدَّم كملفات ثابتة من `web/public/map-tiles`. إضافة بلاطات جديدة تلقائياً غير متاحة على serverless لأن نظام ملفات الدالة للقراءة فقط.
- عمليات فحص الشبكات الطويلة قد تصطدم بحد زمن الدالة المجاني؛ تُختبر بعد النشر.
- النفق المحلي (`cloudflared` → `127.0.0.1:5173`) أُوقف مع النسخة الاحتياطية؛ لا حاجة له بعد الانتقال للسحابة.
- إيقاف/تشغيل النسخة الاحتياطية يتم عبر `scripts\stop-backup.ps1` (يدعم `-DryRun`).

## 10) مفتاح تشفير MikroTik — حرج

كلمات مرور الراوترات مخزّنة مشفّرة (AES) بمفتاح `MIKROTIK_ENCRYPTION_KEY` الموجود في Vercel فقط.

الحالة الفعلية المعتمدة (2026-11-29):
- مفتاح السحابة **مستقل** عن مفتاح النسخة المحلية (طول السحابة 33 حرفًا، المحلي 41).
- القيم في Supabase أُعيد تشفيرها من الواجهة السحابية بمفتاح السحابة، لذلك فك التشفير يعمل.
- **قاعدة ذهبية: لا تُغيَّر قيمة `MIKROTIK_ENCRYPTION_KEY` بعد الآن.** أي تغيير يجعل كل كلمات المرور المخزّنة غير قابلة للفك.

الأعراض والتشخيص:
- `Username or password is invalid` من الراوتر = كلمة المرور فُكّت إلى فراغ (مفتاح مختلف) أو غير مطابقة للراوتر.
- إذا تغيّر المفتاح بالخطأ: أعد إدخال كلمة مرور كل شبكة من الواجهة؛ ستُشفَّر بالمفتاح الجديد فورًا.

قيود الشبكة:
- عناوين `192.168.x.x` و`10.x.x.x` الخاصة لا يمكن الوصول إليها من Vercel إطلاقًا.
  الربط السحابي يتطلب اسم DDNS عام (مثل `*.sn.mynetname.net`) مع منفذ API/SSH مفتوح، أو نفق/VPN.
- رسالة `409` على `/api/devices/discovery/sync` ليست عطلًا: تعني «توجد مزامنة قيد التنفيذ».
  سببها عادةً نقر مزدوج على زر المزامنة.
