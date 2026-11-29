# AGENTS.md — قواعد الوكلاء / Agent Rules

هذا المستودع هو **المصدر الوحيد للتطوير** بعد الانتقال للسحابة.
This repository is the **single source of development** after the cloud migration.

- الواجهة الرسمية: `https://wifi-cloud-web.vercel.app` — الـ API: `https://wifi-cloud-api.vercel.app`
- Production UI: `https://wifi-cloud-web.vercel.app` — API: `https://wifi-cloud-api.vercel.app`
- النشر: GitHub (`master`) ← Vercel تلقائياً. / Deploy: GitHub `master` → Vercel automatically.

---

## 1) النطاق وممنوعات لمس النظام المحلي / Scope & local system

- **ممنوع** تعديل أو حذف أو نقل أي ملف داخل `C:\Users\lenovo\wifi-network-system`.
  **Never** modify, delete, or move files under `C:\Users\lenovo\wifi-network-system`.
- **ممنوع** تعديل نسخ سطح المكتب الاحتياطية (مثل `C:\Users\lenovo\Desktop\نسخه اصليه لنضام الشبكه`).
  **Never** touch desktop backup copies (e.g. `C:\Users\lenovo\Desktop\نسخه اصليه لنضام الشبكه`).
- النسخة المحلية **للقراءة فقط**، وتُشغَّل فقط بإذن صريح من المستخدم.
  The local system is **read-only** and runs only with explicit user approval.
- لا تشغّل خدمات على المنفذين `3000` / `5173` إلا بطلب صريح.
  Do not start services on ports `3000` / `5173` without an explicit request.
- لإيقاف النسخة الاحتياطية استخدم `scripts\stop-backup.ps1` (ابدأ بـ `-DryRun`).
  To stop the backup instance use `scripts\stop-backup.ps1` (start with `-DryRun`).

## 2) الأسرار / Secrets

- **ممنوع** كتابة أي سر (كلمة مرور، `DATABASE_URL`, `JWT_SECRET`, مفاتيح API) في الكود أو الملفات أو الـ repo أو الشات.
  **Never** write any secret (password, `DATABASE_URL`, `JWT_SECRET`, API key) into code, files, the repo, or chat.
- الأسرار تُضبط في لوحة Vercel فقط. / Secrets live only in the Vercel dashboard.
- `.env` و`.env.*` مستثناة من Git؛ الاستثناء الوحيد هو `web/.env.production` لأنه بلا أسرار.
  `.env` / `.env.*` are git-ignored; the only exception is `web/.env.production`, which holds no secrets.

## 3) التبعيات والاختبارات / Dependencies & tests

- **لا حزم npm جديدة** بدون إذن صريح من المستخدم.
  **No new npm packages** without explicit user approval.
- **لا اختبارات E2E** (Playwright/Cypress أو ما شابه) بدون إذن صريح.
  **No E2E tests** (Playwright/Cypress etc.) without explicit approval.
- اختبارات الوحدة/التكامل الموجودة تُشغَّل قبل أي دفع.
  Existing unit/integration tests must pass before any push.

## 4) قيود Serverless / Serverless constraints

- النشر على Vercel Functions: بلا Socket.IO، بلا عمليات طويلة، بلا كتابة على نظام الملفات.
  Deployed to Vercel Functions: no Socket.IO, no long-running jobs, no filesystem writes.
- لا تفترض وجود عملية خلفية دائمة أو cron بدون إعداد صريح.
  Do not assume a persistent background worker or cron unless explicitly configured.
- أي منطق يحتاج حالة دائمة يجب أن يمر عبر قاعدة البيانات.
  Any stateful logic must go through the database.

## 5) الخرائط / Maps

- الخرائط **ثابتة**: تُقدَّم من `web/public/map-tiles` على المسار `/map-tiles`.
  Maps are **static**: served from `web/public/map-tiles` at `/map-tiles`.
- **ممنوع** إضافة تنزيل تلقائي للبلاطات أثناء التشغيل (نظام الملفات للقراءة فقط).
  **No** runtime tile downloading (read-only filesystem).
- بلاطات جديدة تُضاف يدوياً إلى المستودع فقط.
  New tiles are added to the repo manually only.

## 6) الواجهة / Frontend

- `VITE_REALTIME=false` على السحابة؛ الواجهة تعتمد **polling** للتحديثات.
  `VITE_REALTIME=false` in production; the UI relies on **polling** for updates.
- لا تعِد تفعيل Socket.IO في مسار الإنتاج.
  Do not re-enable Socket.IO on the production path.
- `VITE_API_URL` يُضبط في Vercel فقط، ولا يُثبَّت في الكود.
  `VITE_API_URL` is set in Vercel only, never hardcoded.

## 7) التحقق قبل أي دفع / Pre-push checks

1. `npm run build` ناجح في `web` — Build succeeds in `web`.
2. `GET https://wifi-cloud-api.vercel.app/health` → `status: ok, db: ok`.
3. CORS: الأصل الوحيد المسموح هو `https://wifi-cloud-web.vercel.app`.
   CORS: the only allowed origin is `https://wifi-cloud-web.vercel.app`.
4. لا تعديل في `C:\Users\lenovo\wifi-network-system` (`git diff --name-only` فارغ).
   No changes in the local backup (`git diff --name-only` must be empty).

## 8) الترميز / Encoding

- الملفات العربية تُحفظ **UTF-8 بدون BOM**. لا تعِد كتابتها بترميز ANSI/CP1256.
  Arabic files must stay **UTF-8 without BOM**. Never rewrite them as ANSI/CP1256.
- عند تعديل ملف عربي استخدم أدوات تحافظ على الترميز، ولا تنسخ نصاً من طرفية مشوّهة.
  When editing Arabic files, use encoding-safe tools and never copy text from a garbled terminal.

## 9) git

- الفرع الرسمي: `master`. لا قوة دفع (`force push`) ولا إعادة كتابة تاريخ بدون إذن.
  Official branch: `master`. No force push and no history rewrite without approval.
- رسائل commit واضحة بالإنجليزية أو العربية، وبدون أسرار.
  Clear commit messages in English or Arabic, never containing secrets.
