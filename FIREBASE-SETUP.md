# فعال‌سازی ذخیره‌سازی دائمی (Firestore)

## چرا این لازم است؟

روی Vercel (و هر هاست serverless دیگر) **دیسک دائمی وجود ندارد**. نسخهٔ قبلی تنظیمات را در `/tmp` می‌نوشت؛ آن پوشه مخصوص همان نمونه (instance) است و با هر cold start پاک می‌شود. نتیجه: مقدارها واقعاً ذخیره می‌شدند، ولی چند دقیقه بعد که نمونهٔ تازه بالا می‌آمد، همه‌چیز به حالت اولیه برمی‌گشت.

از این نسخه، برنامه اول Firestore را امتحان می‌کند و فقط اگر در دسترس نبود به ذخیره‌سازی محلی برمی‌گردد.

---

## تنها کاری که باید انجام بدهی

### ۱. ساخت Service Account

1. برو به [Firebase Console](https://console.firebase.google.com/) و پروژهٔ `gen-lang-client-0956530531` را باز کن.
2. ⚙️ **Project settings** → تب **Service accounts**.
3. دکمهٔ **Generate new private key** را بزن → یک فایل `.json` دانلود می‌شود.

> این فایل کلید محرمانهٔ کامل پروژه است. آن را در گیت commit نکن، در چت نفرست، و در هیچ جای سمت کلاینت استفاده نکن.

### ۲. افزودن آن به Vercel

> **آسان‌ترین راه:** مقدار آمادهٔ یک‌خطی از قبل ساخته شده است. در سندباکس باز کن:
> `FIREBASE_SERVICE_ACCOUNT_JSON_BASE64.txt` (یا `FIREBASE_SERVICE_ACCOUNT_JSON.txt`)
> و کل محتوای فایل را کپی کن. برنامه هر دو شکل را می‌پذیرد.

1. **Project Settings** → **Environment Variables**.
2. یک متغیر بساز:
   - **Name:** `FIREBASE_SERVICE_ACCOUNT_JSON_BASE64` (یا `FIREBASE_SERVICE_ACCOUNT_JSON`)
   - **Value:** کل محتوای فایل JSON، به‌صورت **یک خط**.
   - **Environments:** هر دو `Production` و `Preview`.
3. با این دستور محتوا را به یک خط تبدیل کن:

```bash
# macOS / Linux
python3 -c "import json,sys;print(json.dumps(json.load(open('serviceAccount.json'))))"

# یا با jq
jq -c . serviceAccount.json
```

4. **Redeploy** کن (Deployments → ⋯ → Redeploy) تا متغیر جدید خوانده شود.

### ۳. فعال کردن Firestore

اگر قبلاً فعال نشده: **Build** → **Firestore Database** → **Create database**. حالت Native و یک منطقهٔ نزدیک (مثلاً `europe-west3`) کافی است.

---

## چطور مطمئن شوم کار می‌کند؟

پنل مدیریت → صفحهٔ ورود. یکی از دو پیام را می‌بینی:

- **سبز:** «ذخیره‌سازی دائمی فعال است (Firestore)» — تمام. تنظیمات، حساب مدیر، گالری، فروشگاه و کتاب مهمان پایدارند.
- **زرد:** «فضای ذخیره‌سازی موقت است…» — یعنی متغیر خوانده نشده یا کلید نامعتبر است.

بررسی سریع‌تر از سمت API:

```bash
curl -s https://<your-domain>/api/auth/status | jq '{storageBackend, storageEphemeral}'
```

باید `storageBackend: "firestore"` و `storageEphemeral: false` باشد.

---

## چرا `api/index.ts` یک فایل غول‌آسا است؟

عمداً. Vercel فایل `api/index.ts` را به `api/index.js` کامپایل می‌کند و **فقط
همان یک فایل** را آپلود می‌کند؛ ماژول‌های کمکی هرگز به باندل نمی‌رسند. نتیجه:

```
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/var/task/api/firestoreAdapter.ts'
```

و چون این خطا در **بارگذاری ماژول** رخ می‌دهد، هیچ هندلری اجرا نمی‌شود و مرورگر
فقط `500 FUNCTION_INVOCATION_FAILED` بدون بدنه می‌بیند.

برای همین helpers داخل خودِ `api/index.ts` inline می‌شوند. کد اصلی در
`api/firestoreStore.ts` و `api/firestoreAdapter.ts` می‌ماند (قابل تست و خواندن)،
و با این دستور داخل فایل اصلی تزریق می‌شود:

```bash
npm run api:build          # بازسازی api/index.ts
npm run build              # بررسی می‌کند که عقب نمانده باشد
```

بلوک بین `// <<< generated:inlined-helpers >>>` و پایانش **دستکاری نکن**؛
با بازسازی بعدی بازنویسی می‌شود. `scripts/build-api.mjs` اگر فایل اصلی
`import './...'` نسبی داشته باشد، با خطا متوقف می‌شود.

## چطور Firestore خوانده می‌شود (مهم برای استقرار)

دو مسیر وجود دارد و برنامه **اول REST** را امتحان می‌کند:

1. **REST (پیش‌فرض)** — با `fetch` و یک JWT که با همان `private_key` امضا
   می‌شود. **هیچ پکیجی لازم ندارد**، پس وابسته به این نیست که Vercel بستهٔ
   `firebase-admin` را در باندل تابع بگذارد یا نه.
2. **SDK** — فقط اگر REST به هر دلیل در دسترس نبود.

این تفکیک به‌خاطر یک شکست واقعی اضافه شد: تنظیمات ذخیره نمی‌شد چون SDK در
باندل تابع نبود و برنامه بی‌صدا به `/tmp` برمی‌گشت. `storage.transport` در
`/api/diagnostics` می‌گوید کدام مسیر فعال است؛ `"rest"` یعنی همان چیزی که
می‌خواهیم.

## عیب‌یابی: `500 FUNCTION_INVOCATION_FAILED`

این خطا **بدنهٔ JSON ندارد** و یعنی تابع پیش از اجرای هر روتی کرش کرده یا
invocation از سمت پلتفرم kill شده است. دو علت واقعی که داشتیم:

1. **warm-up بدون سقف زمانی.** اگر Firestore پاسخ نمی‌داد یا SDK در حال retry
   بود، هیچ پاسخی فرستاده نمی‌شد و Vercel تابع را می‌کشت. حالا سقف ۳.۵ ثانیه
   دارد و در صورت گذشتن، با ذخیره‌سازی محلی پاسخ می‌دهد (`storage.issue:
   "unreachable"`).
2. **کرش در بارگذاری ماژول.** حالا خطا گرفته می‌شود و پاسخ JSON با `hint`
   برمی‌گردد، نه ۵۰۰ خالی.

سقف زمان و منابع هم در `vercel.json` تنظیم شده: `memory: 1024` (پیش‌فرض Vercel
۵۱۲ مگابایت است و firebase-admin + express می‌تواند از آن رد شود) و
`maxDuration: 30`.

**تست سریع:**

```bash
curl -s https://<domain>/api/diagnostics | jq
```

اگر این هم `FUNCTION_INVOCATION_FAILED` داد، یعنی همچنان کرش در بارگذاری است —
در آن حالت لاگ Vercel → Deployments → Functions → Logs خط `[api] FATAL:` را
نشان می‌دهد.

## عیب‌یابی: خطای 500 هنگام ورود

اول این را باز کن:

```
https://<domain>/api/diagnostics
```

خروجی به تنهایی می‌گوید مشکل کجاست:

| خروجی | معنی | راه‌حل |
| --- | --- | --- |
| `firestore.adminSdkInstalled: false` | پکیج `firebase-admin` در باندل سرور نیست | `npm install` و redeploy |
| `firestore.hasServiceAccountEnv: false` | متغیر تنظیم نشده | متغیر را در Vercel بگذار (Production **و** Preview) |
| `storage.issue: "invalid-key"` | JSON خراب یا `private_key` ناقص | مقدار را با base64 دوباره بساز |
| `storage.issue: "unreachable"` | کلید معتبر است ولی Firestore پاسخ نداد | Firestore را در پروژه فعال کن / دسترسی را بررسی کن |
| `storage.backend: "firestore"` | همه‌چیز درست است | — |

اگر ورود همچنان 500 داد، حالا پاسخ JSON شامل `hint` است که پیام واقعی خطا را
نشان می‌دهد، و لاگ کامل با `[api] POST /api/auth/login failed:` در
Vercel → Deployments → Functions → Logs نوشته می‌شود.

## اگر نسخهٔ دیگری از دیتابیس را می‌خواهی

به‌صورت پیش‌فرض از مقدار `firestoreDatabaseId` داخل `firebase-applet-config.json` استفاده می‌شود. برای override:

```
FIREBASE_FIRESTORE_DATABASE_ID=(default)
```

---

## ساختار داده

هر مجموعه یک collection در Firestore است و برای اینکه با دادهٔ دیگر پروژه قاطی نشود، همه پیشوند `pv_` دارند:

| Collection | محتوا |
| --- | --- |
| `pv_site_settings` | همهٔ تنظیمات پنل (یک سند به نام `main`) |
| `pv_admin_credential` | حساب مدیر |
| `pv_session_meta` | نسخهٔ نشست‌ها و کلید امضا |
| `pv_login_attempts` | قفل ورود بعد از تلاش‌های ناموفق |
| `pv_cms_items` | گالری / پروژه‌ها / تجربه‌ها |
| `pv_shop_products` | محصولات فروشگاه و موجودی |
| `pv_shop_orders` | سفارش‌ها |
| `pv_guestbook` | پیام‌های کتاب مهمان |
| `pv_admin_notify_config` | تنظیمات تلگرام/ایمیل |

---

## سلامت کلید

کلیدی که تأمین شد بررسی شد و معتبر است: RSA 2048، قابل parse و sign/verify.
اگر کلید را در جایی به‌صورت متن گذاشتی (چت، ایمیل، تیکت)، بعد از راه‌اندازی
یک کلید جدید بساز و کلید قبلی را در Google Cloud → IAM → Service Accounts →
Keys **حذف (revoke)** کن.

## محدودیت‌ها

- سقف هر سند در Firestore حدود **۱ مگابایت** است. برنامه پیش از نوشتن حجم را بررسی می‌کند و به‌جای شکست خاموش، خطای روشن (`413`) برمی‌گرداند.
- رسید پرداخت داخل سند سفارش ذخیره می‌شود (نه در Storage)، پس برای رسیدهای بزرگ محدودیت حجم وجود دارد.
- تا وقتی متغیر تنظیم نشده، برنامه کاملاً کار می‌کند — فقط ناپایدار. هیچ چیزی نمی‌شکند.
