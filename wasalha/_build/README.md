# wasalha/_build — بناء المتجر ومزامنة المخزون

## الملفات
| ملف | الوظيفة |
|---|---|
| `build.py` | يبني كل صفحات المتجر (رئيسية، أقسام، منتجات، سلة، شكر، سياسات، sitemap، llms.txt) ويطبّق قاعدة التسعير. |
| `expand.py` | يوسّع الكتالوج من بيانات KSA Drop (يولّد `extra.json`). |
| `landing.py` | صفحات هبوط للمنتجات المعلَّنة. |
| `sync.py` | **مزامنة المخزون وسعر الجملة** من KSA Drop، ثم إعادة البناء والـpush. |
| `stock.json` | آخر مخزون/تكلفة اتقروا من KSA Drop (يكتبه `sync.py` ويقرأه `build.py`). |
| `comp_verified.json` | أسعار منافسين متحقَّقة من صفحات نون (تُستخدم في تسعير السوق). |
| `sync.log` | لوج كل عملية مزامنة: عدد المنتجات، المتغيّر، والنتيجة. |

## تشغيل البناء
```bash
cd <repo root>
python3 wasalha/_build/build.py        # يكتب الملفات داخل wasalha/
```

## تشغيل المزامنة (طريقتان)

### ١) بكريدنشالز KSA Drop (سيرفر/كرون عادي)
```bash
export KSADROP_EMAIL='...'
export KSADROP_PASSWORD='...'
export GITHUB_TOKEN='...'              # اختياري، للـpush
python3 wasalha/_build/sync.py
```
`sync.py` بيعمل: GET /login (كوكيز + XSRF) → POST /login → GET /portal/api/products?per_page=200&page=N
→ يكتب `stock.json` → يشغّل `build.py` → commit → push على `main`.

### ٢) من غير باسورد — بملف JSON من المتصفح (المسار المستخدم في المهام المجدولة)
لو الجلسة مفتوحة أصلًا في متصفح فيه تسجيل دخول KSA Drop:
1. افتح `https://portal.ksadrop.com` في المتصفح.
2. نفّذ في الصفحة:
   ```js
   const all=[]; for(let p=1;p<=10;p++){const r=await fetch(`/portal/api/products?per_page=200&page=${p}`,{headers:{Accept:'application/json'}});const j=await r.json();const rows=j.data||j;if(!rows.length)break;all.push(...rows);} return JSON.stringify(all);
   ```
3. احفظ الناتج في ملف (مثال `/tmp/ksadrop.json`) وشغّل:
   ```bash
   python3 wasalha/_build/sync.py --from-json /tmp/ksadrop.json
   ```

### خيارات
- `--dry-run` — يجيب البيانات ويكتب `stock.json` من غير build ولا push.
- `--no-push` — build + commit محلي بس.
- `--force` — يعمل commit حتى لو مفيش تغيير.

### الجدولة
يوميًا ٩:٠٠ ص و٩:٠٠ م بتوقيت القاهرة. المنتج اللي مخزونه يوصل صفر بيتحوّل تلقائيًا
لـ«قيد المراجعة» ويخرج من البيع في البناء الجاي، واللي مخزونه ≤ ١٠ بتظهر له شارة
«باقي N قطعة» على صفحة المنتج.

### ملاحظات أمان
- مفيش باسورد ولا توكن في الريبو. كلهم من متغيرات البيئة.
- `sync.log` فيه عدّادات وأسماء SKU بس — مفيش أي بيانات دخول.
