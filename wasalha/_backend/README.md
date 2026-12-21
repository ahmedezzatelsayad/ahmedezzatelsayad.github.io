# wasalha/_backend — الـbackend على Cloudflare

## المنشور حاليًا (٢١ ديسمبر ٢٠٢٦)
| الخدمة | العنوان | ملاحظات |
|---|---|---|
| Worker المزامنة | https://wasalha-sync.awn-chat-eg.workers.dev | cron `0 * * * *` (ينفّذ ٩ص/٩م القاهرة)، مربوط بـD1 `wasalha` |
| Worker الـAPI | https://wasalha-api.awn-chat-eg.workers.dev | أوردرات + لوحة + تتبع server-side |
| لوحة التحكم | https://ahmedezzatelsayad.github.io/wasalha/dashboard.html | دخول الفريق (owner/manager/orders/viewer) |
| قاعدة البيانات | D1 `wasalha` | id: bdce0118-9bcc-429f-bf71-c1953869a5a4 |

### الأسرار المطلوبة على الـWorker
- `wasalha-sync`: `KSADROP_EMAIL` (متغير)، `KSADROP_PASSWORD` (سر)، `GITHUB_TOKEN` (سر، Contents: read/write)، اختياري `SYNC_KEY` و`TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`.
- `wasalha-api`: `META_CAPI_TOKEN`، `TIKTOK_EVENTS_TOKEN`، `GA4_API_SECRET` (كلها اختيارية لحد ما تتوفر)، و`SMS_WEBHOOK_URL` لو حبيت تبعت OTP حقيقي.

### أول تشغيل للوحة
أول زيارة للوحة بتظهر شاشة «إنشاء حساب المالك» وتشتغل مرة واحدة بس (لحد ما يبقى فيه حساب فريق واحد).
بعدها كل مستخدم جديد بيتضاف من تاب «المستخدمون» (owner فقط).

# wasalha/_backend — الـbackend على Cloudflare

| ملف | الوظيفة |
|---|---|
| `schema.sql` | جداول D1: حسابات، جلسات، أوردرات، بنود، سجل تغييرات، إعدادات، OTP، سجل المزامنة. |
| `api-worker.js` | Worker الـAPI: أوردرات، دخول الفريق، الأدوار الأربعة، سجل تغييرات، حسابات عملاء بالـOTP، وتتبع server-side (Meta CAPI / TikTok Events / GA4). |
| `wrangler-api.toml` | إعداد نشر الـAPI worker. |
| `sync-worker.js` | Worker المزامنة: cron كل ساعة، يتحقق من ٩ص/٩م القاهرة، يسحب KSA Drop، يحدّث `stock.json` في الريبو عبر GitHub API، يسجّل في D1، ويبعت تيليجرام لو فشل. |

## النشر
```bash
cd wasalha/_backend
npx wrangler d1 create wasalha                      # مرة واحدة، خد database_id
npx wrangler d1 execute wasalha --file=./schema.sql --remote
# حط database_id في wrangler.toml
npx wrangler secret put KSADROP_EMAIL
npx wrangler secret put KSADROP_PASSWORD
npx wrangler secret put GITHUB_TOKEN               # fine-grained: Contents: read/write على ريبو الموقع
npx wrangler secret put SYNC_KEY                   # مفتاح تشغيل يدوي: POST /run
npx wrangler secret put TELEGRAM_BOT_TOKEN         # اختياري
npx wrangler secret put TELEGRAM_CHAT_ID           # اختياري
npx wrangler deploy
```

## التشغيل اليدوي
```bash
curl -X POST https://wasalha-sync.<account>.workers.dev/run -H "x-sync-key: $SYNC_KEY"
curl https://wasalha-sync.<account>.workers.dev/runs   # آخر ٢٠ تشغيل من D1
```

## ملاحظات
- مفيش أي سر في الريبو: كل الكريدنشالز والـtokens على الـWorker كـsecrets.
- الـcron في Cloudflare بتوقيت UTC، فمكتوب `0 * * * *` والـworker نفسه بيتحقق من ساعة القاهرة قبل التنفيذ — كده التوقيت الصيفي مش بيزحّ المزامنة.
- لو `stock.json` ما اتغيّرش، مفيش commit ومفيش بناء.

## الـAPI worker
```bash
npx wrangler deploy -c wrangler-api.toml
npx wrangler secret put META_CAPI_TOKEN -c wrangler-api.toml      # اختياري
npx wrangler secret put TIKTOK_EVENTS_TOKEN -c wrangler-api.toml  # اختياري
npx wrangler secret put GA4_API_SECRET -c wrangler-api.toml       # اختياري
npx wrangler secret put SMS_WEBHOOK_URL -c wrangler-api.toml      # اختياري (OTP)
```

### أول مستخدم (owner)
```bash
# بعد النشر، اعمل hash للباسورد محليًا وبعدها:
npx wrangler d1 execute wasalha --command "INSERT INTO accounts (id,kind,name,email,password_hash,role) VALUES ('acc_owner','staff','أحمد','ahmedezzatelsayad@gmail.com','<HASH>','owner')" --remote
```

### الأدوار
| الدور | الأوردرات | الإعدادات | المستخدمين | السجل |
|---|---|---|---|---|
| owner | كل حاجة | ✔ | ✔ | ✔ |
| manager | ✔ | ✔ | قراءة | ✔ |
| orders | ✔ (تغيير حالة) | ✘ | ✘ | ✘ |
| viewer | قراءة | ✘ | ✘ | ✘ |

كل تغيير حالة أوردر أو إعداد أو مستخدم بيتسجل في `audit_log` باسم الفاعل والوقت والـIP.
