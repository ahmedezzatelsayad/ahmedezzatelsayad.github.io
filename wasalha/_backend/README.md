# wasalha/_backend — الـbackend على Cloudflare

| ملف | الوظيفة |
|---|---|
| `schema.sql` | جداول D1: حسابات، جلسات، أوردرات، بنود، سجل تغييرات، إعدادات، OTP، سجل المزامنة. |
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
