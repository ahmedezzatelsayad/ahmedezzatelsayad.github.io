import sys
# -*- coding: utf-8 -*-
"""وصلها — static store builder.
Reads the product catalogue (catalog.json), applies the pricing rule, and writes
the storefront into ./wasalha/.

Pricing rule (from main):
    net(r) = (1-r)*(P - C) - 30 (shipping) - 19 (ad) - 10*r (returns)
    require net(0.25) >= 15  and  net(0.15) >= 30, and P <= cheapest competitor.
"""
import hashlib
import verified_specs
import checkout_districts
import json, os, re, math, shutil, html

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(ROOT)                     # .../wasalha

# أوصاف المنتجات — بتتحمّل قبل بناء الصفحات عشان تظهر في صفحة المنتج
try:
    DESC = json.load(open(os.path.join(ROOT, 'descriptions.json'), encoding='utf-8'))
except Exception:
    DESC = {}

# مواصفات المنتجات (sku -> {label: value}) — بتيجي من وكيل المحتوى؛ الصف الفاضي بيتشال
try:
    SPECS = json.load(open(os.path.join(ROOT, 'specs.json'), encoding='utf-8'))
except Exception:
    SPECS = {}
SPEC_ORDER = ['المقاس', 'الوزن', 'المادة', 'اللون', 'المحتوى', 'الطاقة', 'السعة', 'الضمان']
SPEC_SKIP = {'الفئة', 'التصنيف', 'الماركة', 'العلامة التجارية', 'الحالة', 'الشحن', 'الدفع', 'السعر', 'SKU', 'الكود'}


# جاليري الصور النضيفة (دفعات وكيل الصور) — مفتاحها SKU من غير رموز
try:
    GAL = json.load(open(os.path.join(OUT, 'assets', 'gallery', 'manifest.json'), encoding='utf-8'))
except Exception:
    GAL = {}


def _gal_key(p):
    return re.sub(r'[^A-Z0-9]', '', str(p.get('sku') or p.get('key') or '').upper())


GALLERY_ON = True    # الصورة الأساسية النضيفة (-01) تظهر كصورة رئيسية
GALLERY_THUMBS = False  # شريط الجاليري نفسه مقفول بأمر المستخدم


def _gal_ok(p, fname):
    """حماية: ملف الجاليري لازم يكون بتاع نفس الـSKU بالظبط (اسم الملف من غير -NN)."""
    key = _gal_key(p)
    if not key or not fname:
        return False
    base = re.sub(r'\.jpg$', '', str(fname), flags=re.I)
    base = re.sub(r'-\d{2}$', '', base)
    return re.sub(r'[^A-Z0-9]', '', base.upper()) == key


def gal_primary(p):
    if not GALLERY_ON:
        return ''
    g = GAL.get(_gal_key(p))
    if not g:
        return ''
    f = g.get('primary')
    if f and f in g.get('files', []) and _gal_ok(p, f):
        return 'assets/gallery/' + _gal_key(p) + '/' + f
    return ''


def gal_of(p, depth=1):
    if not (GALLERY_ON and GALLERY_THUMBS):
        return []
    g = GAL.get(_gal_key(p))
    pre = '../' * depth if depth else ''
    if g:
        return [pre + 'assets/gallery/' + _gal_key(p) + '/' + f
                for f in g.get('gallery', []) if f in g.get('files', []) and _gal_ok(p, f)]
    return []


def specs_of(p):
    """صفوف المواصفات للعرض: مفتاح->قيمة من specs.json، بدون أي صف فاضي."""
    key = _gal_key(p)
    rows = SPECS.get(key) or SPECS.get(str(p.get('sku') or '').strip()) or {}
    if not isinstance(rows, dict):
        return []
    out = []
    for k in SPEC_ORDER:
        v = rows.get(k)
        if v not in (None, '', '-'):
            out.append((k, str(v)))
    for k, v in rows.items():
        if k in SPEC_ORDER or k in SPEC_SKIP or v in (None, '', '-'):
            continue
        out.append((str(k), str(v)))
    return out[:8]


def specs_block(p):
    rows = specs_of(p)
    if len(rows) < 2:      # صف واحد مش جدول — القسم يتشال
        return ''
    body = ''.join('<tr><th scope="row">' + e(k) + '</th><td>' + e(v) + '</td></tr>' for k, v in rows)
    return ('<section class="block tight" id="specs"><div class="sec-head"><h2>المواصفات</h2></div>'
            '<div class="specs-wrap"><table class="specs-table"><tbody>' + body + '</tbody></table></div></section>')


def desc_of(p):
    item = verified_specs.record(p.get('sku'))
    if item:
        return item['summary']
    try:
        return (p.get('desc_ar') or DESC.get(p.get('key') or '') or '').strip()
    except Exception:
        return ''
CAT = json.load(open('/workspace/catalog.json', encoding='utf-8'))
IMG_SRC = '/workspace/newimg'
SITE = 'https://ahmedezzatelsayad.github.io/wasalha/'

SHIP, AD, RET = 30.0, 11.0, 10.0
R1, R2 = 0.25, 0.15
MIN1, MIN2 = 5.0, 15.0


def net(P, C, r):
    return (1 - r) * (P - C) - SHIP - AD - RET * r


SHIP_SMALL = 11.0
SHIP_LARGE = 30.0
FREE_AT = 149.0


def floor_for(C, price_guess):
    fixed = SHIP_SMALL if price_guess < FREE_AT else SHIP_LARGE
    return C + fixed + RET * R1 + MIN1


def ad_floor(C, price_guess):
    fixed = SHIP_SMALL if price_guess < FREE_AT else SHIP_LARGE
    return C + fixed + AD + RET * R2 + MIN2


def floor_price(p):
    """Lowest retail price that still clears the shipping-aware floor."""
    P = p.get('price') or 0
    fixed = SHIP_SMALL if P < FREE_AT else SHIP_LARGE
    return (p.get('C') or 0) + fixed + RET * R1 + MIN1


def headroom(p):
    return max(0.0, (p.get('price') or 0) - floor_price(p))


def bundle_off(p, n):
    """Biggest whole-percent discount on an n-unit bundle that still nets >= MIN1 at 25% returns."""
    P, C = p.get('price'), p.get('C')
    if not P or C is None:
        return 0
    best = 0
    for d in (4, 5, 6, 8, 10, 12):
        rev = n * P * (1 - d / 100.0)
        fixed = SHIP_SMALL if rev < FREE_AT else SHIP_LARGE
        if (1 - R1) * (rev - n * C) - fixed - RET * R1 >= MIN1:
            best = d
    return best


def commerce(p):
    out = {'bundles': [], 'maxoff': int(headroom(p))}
    if p['sku'] in {'KSA4156', 'KSA4175', 'KSA4149', 'KSA4151', 'KSA-205', 'S-0199', 'KSA4135'}:
        return out  # Do not advertise a quantity discount the order API does not apply.
    for n in (2, 3):
        d = bundle_off(p, n)
        if d >= 4:
            out['bundles'].append({'n': n, 'off': d})
    return out


def pick_bump(p, pool, depth=0):
    """A margin-safe add-on from the same category, offered at a real discount."""
    cands = [x for x in pool if x['key'] != p['key'] and x['sku'] != 'KSA-205' and x['cat2'] == p['cat2'] and headroom(x) >= 20]
    if not cands:
        cands = [x for x in pool if x['key'] != p['key'] and x['sku'] != 'KSA-205' and headroom(x) >= 20]
    if not cands:
        return None
    for x in sorted(cands, key=lambda q: q['price']):
        bp = int(max(floor_price(x), x['price'] - 20))
        if 29 <= bp < x['price']:
            return {'key': x['key'], 'sku': x['sku'], 'name': x['name'], 'price': bp,
                    'was': int(x['price']), 'img': img_url(x, depth)}
    return None


AR = {'1': '١', '2': '٢', '3': '٣', '4': '٤'}


def ship_progress(total=0, depth=0):
    left = max(0, int(round(FREE_AT - total)))
    if total > 0 and left == 0:
        head = 'توصيلك <b>مجاني</b> — وصلت للحد الأدنى ✓'
    else:
        head = 'باقي لك <b data-left>%d</b> ريال على التوصيل المجاني' % left
    pct = min(100, int(round(total / FREE_AT * 100))) if total else 0
    return ('<div class="shipbar" data-shipbar data-free-at="%d" data-total="%s">'
            '<div class="shipbar-top" data-shipbar-text>%s</div>'
            '<div class="shipbar-track"><span data-shipbar-fill style="width:%d%%"></span></div>'
            '<div class="shipbar-sub">الشحن ١٩ ريال — ومجاني على الطلبات من ١٤٩ ريال</div></div>'
            % (int(FREE_AT), total, head, pct))


LADDER = [39,45,49,55,59,65,69,75,79,85,89,95,99,105,109,115,119,125,129,135,139,145,149,159,169,179,189,199,219,239,259,279,299,329,349,379,399,449,499,549,599,699,799]


def nice_price(base, cap):
    """Smallest ladder price >= base, never above cap."""
    for p in LADDER:
        if p >= base - 1e-9 and p <= cap:
            return p
    return None


def decide(p):
    C, comp = p.get('C'), p.get('comp')
    if C is None:
        return 'REVIEW', 'no_cost', None
    if p.get('stock') is not None and p['stock'] <= 0:
        return 'REVIEW', 'out_of_stock', None
    guess = p.get('old_price') or (C * 2)
    floor = floor_for(C, guess)
    if floor > FREE_AT:
        floor = floor_for(C, FREE_AT)
    cap = (comp - 1) if comp else 10 ** 6
    if floor > cap:
        return 'REVIEW', 'margin', None
    price = nice_price(floor, cap)
    if price is None:
        return 'REVIEW', 'no_fit', None
    target = ad_floor(C, price)
    if target > FREE_AT:
        target = ad_floor(C, FREE_AT)
    tier = 'ads' if price >= target else 'display'
    return 'SELL', tier, price


CATMAP = {
    'عطور': 'عطور', 'ساعات': 'ساعات', 'إلكترونيات': 'إلكترونيات', 'صوت وسماعات': 'إلكترونيات',
    'سيارة': 'سيارة', 'مطبخ': 'مطبخ', 'مطبوخ': 'مطبخ', 'منزل': 'أدوات', 'منتجات متنوعة': 'أدوات',
    'عناية شخصية': 'صحة وجمال', 'أطفال ولعب': 'أطفال',
}
CATS = [('عطور', 'perfumes'), ('ساعات', 'watches'), ('إلكترونيات', 'electronics'), ('سيارة', 'car'),
        ('مطبخ', 'kitchen'), ('صحة وجمال', 'beauty'), ('أطفال', 'kids'), ('أدوات', 'tools')]
CATSLUG = dict(CATS)

RETIRED_SKUS = {'KSA-079'}
products = [p for p in CAT['products'] if str(p.get('sku') or '').upper() not in RETIRED_SKUS]
COMP_OVERRIDE = {'KSA-256': 277.0, 'KSA-205': 140.0, 'KSA-162': 379.0}
try:  # تحديث أسعار المنافسين الجماعي بيكتب هنا (apply_prices.py)
    COMP_OVERRIDE.update({str(k): float(v) for k, v in
                          json.load(open(os.path.join(ROOT, 'comp_override.json'), encoding='utf-8')).items()})
except Exception:
    pass
for p in products:
    if p['sku'] in COMP_OVERRIDE:
        p['comp'] = COMP_OVERRIDE[p['sku']]
try:
    EXTRA = json.load(open(os.path.join(ROOT, 'extra.json'), encoding='utf-8'))
except Exception:
    EXTRA = []
_idx = {p['sku']: i for i, p in enumerate(products)}
for _e in EXTRA:
    if str(_e.get('sku') or '').upper() in RETIRED_SKUS:
        continue
    i = _idx.get(_e['sku'])
    if i is None:
        _idx[_e['sku']] = len(products)
        products.append(_e)
    elif _e.get('price'):
        products[i].update({k: _e[k] for k in ('price', 'decision', 'reason', 'comp', 'C', 'imgfile', 'name') if _e.get(k)})

# live stock/cost from the last KSA Drop sync (written by _build/sync.py)
try:
    STOCK = json.load(open(os.path.join(ROOT, 'stock.json'), encoding='utf-8'))
except Exception:
    STOCK = {}
for p in products:
    _s = STOCK.get(p.get('sku'))
    if isinstance(_s, dict):
        if _s.get('stock') is not None:
            p['stock'] = _s['stock']
        if _s.get('cost'):
            p['C'] = _s['cost']

for p in products:
    p['key'] = (p.get('key') or '').lstrip("'").strip()
    p['cat2'] = CATMAP.get(p['cat']) or (p['cat'] if p['cat'] in CATSLUG else 'أدوات')
    if p.get('price') is None:
        d, r, pr = decide(p)
        p['decision'], p['reason'], p['price'] = d, r, (pr if pr else p.get('old_price'))
        if p['decision'] == 'SELL' and p['price'] is None:
            p['decision'] = 'REVIEW'
    p['decision'], p['reason'], p['price'] = decide(p)
    if p['price'] is None:
        p['price'] = p['old_price']

# شيل جملة القالب «منتج عملي مختار من وصلها…» من أي نص بيظهر للعميل
_TMPL_RE = re.compile(r'منتج عملي مختار من وصلها[^.]*\.\s*')
for p in products:
    if p.get('sub'):
        p['sub'] = _TMPL_RE.sub('', p['sub']).strip()
    if p.get('desc_ar'):
        p['desc_ar'] = _TMPL_RE.sub('', p['desc_ar']).strip()

# customer-facing copy normalisation: no stale shipping claims, nothing internal
_SUB_OLD = 'اطلبه بتوصيل مجاني لجميع مدن المملكة والدفع عند الاستلام.'
_SUB_NEW = 'اطلبه والشحن ١٩ ريال — ومجاني على الطلبات من ١٤٩ ريال — والدفع عند الاستلام.'
for p in products:
    _sub = p.get('sub') or ''
    _sub = _sub.replace(_SUB_OLD, _SUB_NEW)
    _sub = _sub.replace('بتوصيل مجاني لجميع مدن المملكة', 'بشحن ١٩ ريال ومجاني من ١٤٩')
    _sub = _sub.replace('توصيل مجاني', 'شحن ١٩ ريال — ومجاني من ١٤٩')
    _sub = _sub.replace('دون حد أدنى', '')
    p['sub'] = _sub
    p['specs'] = [kv for kv in (p.get('specs') or [])
                  if not (str(kv[0]).strip() in ('التوصيل', 'رمز المنتج', 'اسم المنتج')
                          or 'مجاني لجميع' in str(kv[1])
                          or 'دون حد أدنى' in str(kv[1]))]
    # أسماء مكتوبة يدويًا لكل SKU من بيانات المورد الحقيقية (نوع + مواصفة موجودة في البيانات)
NAME_FIX3 = {"ksa4120": "ساعة ذكية بشاشة لمس مع علبة هدايا", "ksa4461": "ساعة ذكية نسائية ذهبي وردي بشاشة صغيرة", "ksa4121": "ساعة ذكية بشاشة ٢.٣ بوصة ومكالمات بلوتوث", "ksa4115": "ساعة ذكية رياضية", "ksa4117": "ساعة ذكية بسوار سيليكون وشاشة لمس كاملة", "ksa-074": "طقم ساعة ذكية ٦ في ١ مع أساور إضافية", "ksa4466": "ساعة ذكية دائرية بشحن لاسلكي", "ksa4122": "طقم ساعة ذكية بشاشة ٢.٢٩ بوصة وبطارية ٥٠٠ مللي", "ksa4116": "ساعة ذكية بشاشة AMOLED", "ksa-133": "ساعة ذكية مع سماعات لاسلكية ٢ في ١", "ksa-306": "ساعة ذكية رياضية بشاشة كبيرة", "ksa4460": "ساعة ذكية خفيفة بشاشة لمس", "ksa4542": "ساعة ستانلس بمينا دوّار", "ksa-234": "ساعة رجالية بقداحة USB مقاومة للرياح", "ksa4464": "ساعة ذكية A29 بشاشة لمس", "q1-1-4-3-m": "ساعة نسائية ستانلس مقاومة للماء", "ksa4465": "طقم ساعة وإسوارة وسلسلة", "ksa4128": "ساعة كوارتز مقاومة للماء", "ksa-002": "جهاز مساج للرقبة والكتف بشحن Type-C", "ksa4022": "جهاز مساج للقدم والساق بحرارة قابلة للتعديل", "ksa4023": "جهاز مساج للرقبة والكتف بحرارة", "ksa4208": "جهاز مساج بحرارة للركبة والكوع والكتف", "ksa-231": "جهاز مساج كهربائي لفروة الرأس", "ksa4209": "جهاز مساج ودعم للرسغ", "ksa-094": "جهاز مساج للوجه والرقبة بإضاءة LED", "ksa4533": "جهاز مساج للكتف والرقبة برؤوس دوّارة", "ksa-086": "كاميرا واي فاي صغيرة A9", "ksa4217": "كاميرا واي فاي صغيرة بدقة 1080", "ksa-165": "كاميرا لمبة واي فاي برؤية ليلية", "ksa4413": "كاميرا جسمانية بعدسة دوّارة ١٨٠°", "ksa4186": "كاميرا جيب بدقة 1080 وعدسة دوّارة ١٨٠°", "ksa-289": "كاميرا جيب صغيرة محمولة", "ksa4412": "كاميرا تصوير محمولة بطول ٥.٣٥ بوصة", "ksa-080": "مكنسة محمولة ذكية", "ksa4198": "مكنسة كهربائية متعددة الاستخدام ٦٠٠ واط", "ksa-175": "مكنسة عالية التردد لغبار المنزل", "ksa4110": "مكنسة روبوت بشفط ومسح ونظام ليزر", "ksa-038": "شاحن مفتاح صغير ١٥٠٠ مللي أمبير مقاوم للماء", "ksa-042": "شاحن لاسلكي مع سبيكر وإضاءة LED", "ksa-167": "شاحن ٤ في ١ قابل للسحب", "ksa-157": "شاحن لاسلكي متعدد الاستخدام", "ksa-250": "شاحن لاسلكي للسيارة بمشبك أوتوماتيك", "ksa4206": "درون بكاميرا 4K قابل للطي", "ksa-244": "درون للعب بشحن USB بدون كاميرا", "ksa-496": "درون بكاميرا 4K", "ksa4014": "درون بكاميرا 8K مع GPS", "ksa4207": "درون بكاميرا 4K", "ksa-279": "خلاط يدوي", "ksa-249": "ماكينة فشار", "ksa-220": "ميكروفون لاسلكي للرقبة", "ksa4475": "ناموسية سرير قابلة للطي"}
for p in products:
    if p['key'] in NAME_FIX3:
        p['name'] = NAME_FIX3[p['key']]

# ---- مراجعة إملائية + أسماء كانت كلمة واحدة (مصدرها عنوان المورد نفسه) ----
NAME_FIX4 = {
    # إملاء / همزات / شدّة
    "ksa-247": "منصة تسخين كوب القهوة الكهربائية",
    "ksa4555": "أسورة ستانلس مقاومة للماء",
    "ksa-084": "مظلة للزجاج الأمامي للسيارة",
    "ksa4018": "مطرقة متعددة الاستخدامات ١٦ في ١",
    "ksa4122": "طقم ساعة ذكية بشاشة ٢.٢٩ بوصة وبطارية ٥٠٠ مللي أمبير",
    "ksa-594": "طقم رجالي: ساعة ومسبحة وقلم",
    "ksa-205": "فرشاة هواء ساخن ٥ في ١",
    "ksa-270": "قطاعة خضار ٤ في ١",
    # أسماء كانت كلمة واحدة — من عنوان المورد
    "ksa4194": "مكيف جداري",
    "ksa4471": "حبل نشر ملابس تلسكوبي",
    "ksa-194": "فرشاة تدليك فروة الرأس",
    "ksa-263": "مشط تمليس شعر لاسلكي",
    "ksa4091": "تي في ستيك أندرويد 4K",
    "ksa4427": "عصارة كهربائية",
    "ksa4042": "إضاءة ليد للأبواب قطعتين",
    "c1 2-4-1": "صندوق هدايا روز تونيك ١٠٠ مل", "c1-2-4-1": "صندوق هدايا روز تونيك ١٠٠ مل",
    "ksa4009": "صندل رجالي جلد بدون رباط",
    "ksa4037": "ماكينة تقشير فواكه محمولة",
    "ksa023": "مروحة مكتبية ٣٦٠ درجة",
    # تمييز الأسماء المكرّرة بمواصفة من بيانات المورد
    "ksa-599": "سماعات بلوتوث M25",
    "ksa4485": "سماعات بلوتوث TS8",
    "ksa-077": "سماعات بلوتوث M10",
    "ksa-096": "سبيكر قرآن بإضاءة قمر",
    "ksa4429": "سبيكر بلوتوث صغير للخارج",
    "ksa-221": "سبيكر بلوتوث صغير مع مايك",
    "s-0239": "بروجكتر ليد محمول صغير",
    "ksa-180": "جهاز رسم بالبروجكتر للأطفال",
    "ksa4430": "كشاف ليزر تكتيكي",
    "ksa4424": "كشاف طوارئ قابل للطي",
    "ksa4416": "ماكينة حلاقة رأس لاسلكية",
    "ksa4417": "ماكينة حلاقة ٣ في ١ بشفرة مغناطيسية",
    "ksa-595": "ماكينة حلاقة نسائية",
    "ksa4448": "ماكينة ملاكمة إلكترونية",
    "mlh039f020201": "حقيبة ظهر جلد نسائية سوداء",
    "mlh039f767601": "حقيبة ظهر جلد نسائية بني وبيج",
    "ksa4119": "ساعة ذكية مع علبة هدايا",
    "ksa4123": "ساعة ذكية بشاشة ٢.٢٩ بوصة",
    "q2-8-6-6": "ساعة نسائية",
    "ksa4126": "طقم ساعة رجالية مع علبة هدايا",
    "ksa4124": "طقم ساعة رجالية",
    "ksa-10008": "ساعة بسوار جلد أسود",
    "0023-74": "محفظة رجالية جلد",
    "0023-71": "محفظة رجالية جلد",
    "0023-65": "محفظة رجالية جلد",
    "i1-6-5-15": "حلق نسائي بتصميم بيلا فيستا",
    "q1-7-2-13": "حلق نسائي بتصميم شو مي يور لاف",
    "i1-6-5-7": "حلق نسائي بتصميم ماريا",
    "mlh038f0244": "شنطة نسائية سوداء",
    "mlh061f0211": "شنطة نسائية سوداء أنيقة",
    "ksa-133": "ساعة ذكية مع سماعات لاسلكية ٢ في ١",
    "ksa-271": "قطاعة خضار كهربائية ٤ في ١",
    "ksa-270": "قطاعة خضار متعددة الاستخدام",
    "ksa4168": "طقم ساعة وعطر فرانكل عساف",
}

# أسماء المنتجات من ملف تدقيق الكلام (مقترحة ومطابقة للموديل)
try:
    _cf = json.load(open(os.path.join(ROOT, 'copy_fixes.json'), encoding='utf-8'))
    _nm = _cf.get('names') or {}
    for p in products:
        _cur = (p.get('name') or '').strip()
        if p['key'] in NAME_FIX4:
            continue
        if _cur in _nm:
            p['name'] = _nm[_cur]
except Exception as _e:
    print('copy_fixes names skipped:', _e)

# معرّف عام داخلي بدل كود المورد — بيظهر في الصفحة والبيانات المنظمة
for p in products:
    p['pubid'] = 'WS-' + hashlib.md5(str(p.get('sku') or p.get('key')).encode('utf-8')).hexdigest()[:6].upper()
    p['slug2'] = p['pubid'].lower()

# ---- category sanity check: a product whose name only matches another category is re-filed
CAT_KW = {
    'عطور': ['عطر', 'بخور', 'مسك', 'عود', 'دهن', 'كولونيا', 'برفان', 'موزع عطر', 'مبخرة'],
    'ساعات': ['ساعة', 'ساعات', 'ووتش', 'كاسيو', 'كوارتز', 'خاتم', 'إسوارة'],
    'إلكترونيات': ['سماع', 'سماعة', 'شاحن', 'باور بانك', 'كاميرا', 'درون', 'شاشة', 'سبيكر', 'مكبر', 'ميكروفون',
                   'كيبورد', 'ماوس', 'لابتوب', 'راوتر', 'بروجيكتور', 'VR', 'GPS', 'بلوتوث', 'USB', 'كيبل', 'ريموت',
                   'طابعة', 'تلفزيون', 'مثبت', 'ترايبود'],
    'سيارة': ['سيارة', 'داش كام', 'إطار', 'منفاخ', 'مساحات', 'مقعد', 'شماسة', 'غطاء', 'دراجة', 'إنفرتر'],
    'مطبخ': ['خلاط', 'قلاية', 'غلاية', 'قدر', 'طنجرة', 'طباخ', 'فرن', 'ميكروويف', 'عصارة', 'محضرة', 'مطحنة',
             'ميزان', 'قطاعة', 'فشار', 'سكين', 'أواني', 'كوب', 'ترمس', 'ثلاجة', 'صحون', 'صينية', 'مبشرة', 'حافظة طعام'],
    'صحة وجمال': ['سيروم', 'كريم', 'مرطب', 'واقي شمس', 'شامبو', 'زيت', 'ماسك', 'مساج', 'حلاقة', 'شفرة', 'أظافر',
                  'مكياج', 'فرشاة', 'مجفف شعر', 'مكواة شعر', 'تبييض', 'أسنان', 'عدسات', 'عناية', 'بلسم', 'تونر', 'مرهم'],
    'أطفال': ['لعبة', 'لعب', 'طفل', 'أطفال', 'بيبي', 'رضاعة', 'بازل', 'دمية', 'مدرسة', 'سكوتر'],
    'أدوات': ['عدة', 'مفك', 'مثقاب', 'شاكوش', 'منشار', 'مسدس', 'مفتاح', 'كشاف', 'مصباح', 'سلك', 'مكبس',
              'دباسة', 'حبل', 'قفل', 'مكنسة', 'مروحة', 'دفاية', 'سخان', 'غسالة', 'مجفف', 'منظم', 'ستاند'],
}
# names that match another category by keyword but are right where they are
CAT_KEEP = {'KSA4195': 'سيارة', 'KSA4213': 'مطبخ', 'KSA4503': 'صحة وجمال',
            'KSA4047': 'مطبخ', 'KSA-251': 'أدوات', 'KSA4098': 'سيارة'}
CAT_MOVED = []
for p in products:
    nm = p.get('name') or ''
    if p['sku'] in CAT_KEEP:
        continue
    if any(k in nm for k in CAT_KW.get(p['cat2'], [])):
        continue
    scores = sorted(((sum(1 for k in kk if k in nm), cc) for cc, kk in CAT_KW.items() if cc != p['cat2']),
                    reverse=True)
    if not scores or scores[0][0] == 0:
        continue
    CAT_MOVED.append((p['sku'], p['cat2'], scores[0][1], nm))
    p['cat2'] = scores[0][1]
try:
    os.makedirs(os.path.join(OUT, '_qa'), exist_ok=True)
    with open(os.path.join(OUT, '_qa', 'cat-flags.txt'), 'w', encoding='utf-8') as _f:
        for _s, _a, _b, _n in sorted(CAT_MOVED, key=lambda x: (x[2], x[0])):
            _f.write(f'{_s}\t{_a} -> {_b}\t{_n}\n')
except Exception:
    pass
print('category re-file:', len(CAT_MOVED))

# منتجات أطفال متصنّفة في قسم تاني — نقلها لقسم أطفال (قرار المستخدم ٢٢ ديسمبر)
CAT_FORCE = {
    'KSA4469': 'أطفال', 'KSA-166': 'أطفال',            # سلم تدريب أطفال
    'L1 5-4-7': 'أطفال', "'1837351": 'أطفال', 'FMLY CNTR 945': 'أطفال',  # سيارة لعب
    'KSA-027': 'أطفال',   # لوح رسم LCD
    'KSA-180': 'أطفال',   # جهاز رسم بالبروجكتر
    'FJY-3406152': 'أطفال',  # لعبة كرة قدم خشبية
    'KSA-092': 'أطفال',   # مسبح أطفال
}
for _p in products:
    _f = CAT_FORCE.get(_p.get('sku'))
    if _f:
        _p['cat2'] = _f


# market-anchored pricing where a live competitor price was verified
try:
    COMPV = json.load(open(os.path.join(ROOT, 'comp_verified.json'), encoding='utf-8'))
except Exception:
    COMPV = {}
MARKET = {'KSA4210': 189}
REPRICED = []
for p in products:
    if p['decision'] != 'SELL' or not p.get('price'):
        continue
    target = None
    if MARKET.get(p['sku']):
        target = MARKET[p['sku']]
    elif COMPV.get(p['sku']):
        comp = COMPV[p['sku']][0]
        cap = comp - 1
        fl = floor_price(p)
        cand = [x for x in LADDER if x >= max(fl, comp * 0.9) and x <= cap]
        if cand and cand[0] > p['price']:
            target = cand[0]
    if not target:
        continue
    if p['sku'] not in MARKET:
        # guard against a bad competitor match: never raise more than 60% in one step
        capped = [x for x in LADDER if x <= min(target, p['price'] * 1.6)]
        target = capped[-1] if capped else None
        if not target or target <= p['price']:
            continue
    fl = floor_price({'price': target, 'C': p['C']})
    if target >= fl and (p['sku'] in MARKET or not p.get('comp') or target <= p['comp'] - 1):
        REPRICED.append((p['sku'], p['price'], target))
        p['price'] = target
        p['tier'] = 'ads' if target >= ad_floor(p['C'], target) else 'display'
        p['reason'] = 'market'

# Owner-approved regular prices, applied only to live products.
REGULAR_PRICE_OVERRIDES = {'KSA4156': 119, 'KSA4175': 89, 'KSA4149': 129, 'KSA4151': 99, 'KSA-205': 109, 'S-0199': 85, 'KSA4135': 74}
for p in products:
    if p['decision'] == 'SELL' and p['sku'] in REGULAR_PRICE_OVERRIDES:
        p['price'] = REGULAR_PRICE_OVERRIDES[p['sku']]

# أسماء المنتجات مصحّحة من عنوان الفيندور نفسه (مفيش مواصفة مخترعة)
NAME_FIX = {
 "ksa-273": "سبيكر قرآن بلمسة إضاءة",
 "ksa4463": "ساعة GTS 5 الذكية مع سماعات",
 "ksa4096": "نظارة واقع افتراضي VR 3D",
 "ksa-247": "منصّة تسخين كوب القهوة الكهربائية",
 "ksa-593": "مجفف شعر Joy الاحترافي ٢ في ١",
 "ksa-596": "ماكينة حلاقة Blue Shaver",
 "ksa4474": "كرسي أطفال قابل للنفخ EKEPE",
 "ksa4125": "طقم رجالي من Carnaer",
 "ksa-252": "جهاز مساج للرقبة على شكل U",
 "ksa-006": "وسادة مساج كهربائية للرقبة والجسم",
 "ksa4211": "جهاز مساج للركبة لاسلكي",
 "ksa4322": "زيت مساج رجالي North Moon",
 "ksa4184": "خاتم بلوتوث للتمرير",
 "kd0041": "شخصية Monsters مفاجأة",
 "kd0057": "منظّم تخزين خلف مقعد السيارة",
 "kd0081": "ساعة قداحة مع كشاف",
 "kd0157": "جهاز بخار للوجه",
 "ksa-027": "لوح رسم للأطفال LCD",
 "ksa4555": "إسوارة ستانلس مقاومة للماء",
 "ksa4273": "زيت شعر للتقوية والإصلاح",
 "ksa4522": "باور بانك راوتر",
 "ksa4479": "شامبو ساكورا",
 "ksa-223": "تونر مرطب للبشرة ٧٧",
 "ksa-258": "سيروم فيتامين C10 ٣٠ مل",
 "ksa-224": "واقي شمس SPF 50",
 "ksa4066": "مكواة بخار رقمية ٢٨٠٠ واط",
 "ksa4007": "ماكينة تفريغ الهواء",
 "ksa4215": "سبيكر كاريوكي محمول",
 "ksa-281": "محضرة طعام كهربائية",
 "ksa4118": "ساعة ذكية ٢٠ في ١ مع مسبحة وسماعات",
 "ksa4089": "سماعات بلوتوث ٥.٤ بشاشة لمس",
 "ksa-090": "سماعات لاسلكية بشاشة لمس",
 "ksa4093": "سماعات لاسلكية بشاشة لمس",
 "ksa-589": "ساعة رجالية 3D بعجلة سيارة دوّارة",
 "ksa4197": "غلاية كهربائية ٢ لتر مع إبريق شاي",
 "ksa4179": "قدر كهربائي مع طبقة بخار",
 "ksa-278": "طباخ كهربائي صغير متعدد الاستخدام",
 "ksa-298": "خلاط ٤٥٠٠ واط متعدد الاستخدام",
 "ksa4038": "عصارة حمضيات ٣٥٠ واط",
 "ksa-301": "ساعة ذكية LC313",
 "ksa4451": "ساعة رجالية كوارتز",
 "ksa4167": "طقم ساعة فرانكل عساف",
 "ksa4423": "مروحة تدوير هواء صغيرة",
 "ksa4195": "مروحة سيارة ٣٦٠ درجة",
 "ksa-163": "مروحة جت صغيرة",
 "abs-4321100": "جهاز تبييض الأسنان بالضوء",
 "ksa-216": "لعبة سيارة سباق للأطفال",
 "mlh061f0211": "شنطة نسائية سوداء",
 "ksa-144": "قلادة مغناطيسية بشكل قلب",
 "ksa4004": "معجون أسنان مبيّض بالنياسيناميد",
 "ksa4085": "نظارة تكبير ثلاثي العدسات",
 "ksa4427": "عصارة Crusher",
 "ksa4490": "داش كام ٣ كاميرات",
 "ksa-184": "جهاز إزالة شعر بالليزر",
 "ksa-011": "متتبع GPS مغناطيسي صغير"
}
for p in products:
    if p['key'] in NAME_FIX:
        p['name'] = NAME_FIX[p['key']]

# names checked against the supplier catalogue title + product image (batch 2)
NAME_FIX2 = {
    "26753": "حامل جوال لمرآة السيارة",
    "32651": "شريط ليد داخلي للسيارة بالريموت",
    "c1 2-4-1": "تونر ورد روز تونيك ١٠٠ مل",
    "fjy-3406152": "لعبة كرة قدم خشبية",
    "fmly cntr 945": "لعبة تركيب سيارة ٤٥ قطعة",
    "100111009": "ساعة رقمية 3D بالريموت",
    "9090500": "ممسحة أرضيات",
    "54328": "شنطة صدر خفيفة",
    "550": "خاتم مسبحة ذكي",
    "940054": "ساعة National Day",
    "sv-101218": "مقص أظافر كهربائي ٢ في ١",
    "q2-9-1-3": "طقم نسائي كلاسيك",
    "ksa-013": "شاشة ليد خلفية للسيارة",
    "ksa-078": "عجلة تمرين بطن ٢ في ١",
    "ksa-084": "مظلة زجاج أمامي للسيارة",
    "ksa-092": "مسبح أطفال دائري",
    "ksa-099": "أداة فك انبعاجات السيارة",
    "ksa-108": "شنطة كتف بقفل رقمي",
    "ksa-118": "حامل جوال مغناطيسي للسيارة",
    "ksa-133": "ساعة ذكية مع سماعات لاسلكية",
    "ksa-135": "جهاز منع الشخير",
    "ksa-156": "منظف فرش أوتوماتيكي",
    "ksa-160": "ماكينة ملاكمة موسيقية",
    "ksa-161": "غسالة صغيرة قابلة للطي",
    "ksa-166": "سلم تدريب أطفال للحمام",
    "ksa-195": "جراب جوال NFC ذكي",
    "ksa-255": "قفاز إصبعين للجيمنج",
    "ksa-260": "وسادة تدفئة كهربائية للركبة",
    "ksa-269": "طقم مثاقب وأدوات يدوية",
    "ksa-303": "ساعة ذكية مع سماعات لاسلكية",
    "ksa-592": "شيشة سيارة محمولة",
    "ksa-594": "طقم رجالي — ساعة ومسبحة وقلم",
    "ksa4012": "طقم ساعة وإكسسوارات",
    "ksa4013": "طقم ٦ ساعات نسائية",
    "ksa4017": "قلم لحام كهربائي",
    "ksa4018": "هامر متعدد الاستخدامات ١٦ في ١",
    "ksa4026": "سبراي إصلاح خدوش السيارة",
    "ksa4027": "حامل جوال مغناطيسي للسيارة",
    "ksa4043": "حامل أكواب سيارة ٤ في ١ مع صينية",
    "ksa4060": "منشر ملابس على شكل مظلة",
    "ksa4162": "كومبو عطر جريس إيريك + وايلد كولت",
    "ksa4166": "كومبو عطر لافيرن أزرق + كينج توباكو",
    "ksa4172": "كومبو عطر بيجاسوس + جريس إيريك",
    "ksa4203": "يد تحكم ألعاب ٥٢٠+ لعبة",
    "ksa4204": "كشاف شمسي ليد",
    "ksa4216": "بخاخ ضغط ٧ أوضاع",
    "ksa4415": "خاتم مسبحة ذكي",
    "ksa4428": "بروجكتر فلكي",
    "ksa4431": "مروحة رشاشة",
    "ksa4440": "حامل جوال بسبيكر بلوتوث",
    "ksa4446": "جهاز تمرين أرجل وأذرع",
    "ksa4448": "ماكينة ملاكمة موسيقية",
    "ksa4469": "سلم تدريب أطفال للحمام",
    "ksa4483": "عداد ركعات ذكي",
    "ksa4488": "طقم كيبورد وماوس لاسلكي",
    "ksa4489": "طقم جيمنج ٤ في ١",
    "ksa4497": "حزام تدفئة كهربائي للخصر",
    "ksa4529": "منظار أذن بكاميرا",
}
for p in products:
    if p['key'] in NAME_FIX2:
        p['name'] = NAME_FIX2[p['key']]

# ---- مراجعة إملائية نهائية + أسماء كانت كلمة واحدة (تتعمل بعد كل خرائط الأسماء) ----
_AR_DIG = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')
for p in products:
    if p['key'] in NAME_FIX4:
        p['name'] = NAME_FIX4[p['key']]
    _n = (p.get('name') or '')
    _n = _n.replace('National Day', 'بشعار اليوم الوطني').replace('Crusher', '').replace(' — ', ': ')
    for _a, _b in (('منصّة', 'منصة'), ('إسوارة', 'أسورة'), ('هامر ', 'مطرقة ')):
        _n = _n.replace(_a, _b)
    _n = re.sub(r'\s+', ' ', _n).strip()
    p['name'] = re.sub(r'(?<![A-Za-z0-9])\d+(?![A-Za-z0-9])', lambda m: m.group(0).translate(_AR_DIG), _n)


# supplier title and picture contradict each other -> not sellable until the model is confirmed
DROP_IMG = {'fmly cntr 835', 'fmly-cntr-835', 'ksa4190', 'ksa4493', 'ksa4432'}
# outside the store's scope / unclear product
DROP_SCOPE = {'ksa4073', 'ksa4556', 'ksa4414', 'ksa-592'}
# اسم فاضي أو رقم أو «404» = بيانات مورد بايظة — المنتج ما ينزلش
JUNK_NAMES = {'404', 'null', 'undefined', 'none', '-', '--', '0'}
for p in products:
    _n = (p.get('name') or '').strip()
    if len(_n) < 3 or _n.lower() in JUNK_NAMES or _n.isdigit():
        p['decision'], p['reason'] = 'REVIEW', 'junk_name'

# ماركات فاخرة/أصلية بسعر دروبشيبينج = سلع مقلّدة — ممنوعة تتنشر أصلًا
DROP_BRAND = {'ksa-224', 'ksa4543', 'ksa4541', 'ksa4450', 'kd0001', 'ksa4455', 'ksa4462', 'ksa4449',
              'ksa-090', 'kd0019', 'ksa-317', 'ksa-258', 'ksa-223', 'ksa4093',
              # ماركات حقيقية ظاهرة في اسم المنتج نفسه
              'ksa4187', 'ksa4322', 'kd0041', 'ksa4131', 'ksa4125', 'ksa4474', 'ksa-596', 'ksa-593',
              # ماركات ظاهرة في الصورة نفسها
              'ver03', 'ksa-246', 'ksa-299',
              # ماركات على المنتج/العلبة
              'ksa-013', 'ksa4004', 'ksa4114', 'ksa4121'}
for p in products:
    if p['key'] in DROP_IMG:
        p['decision'], p['reason'] = 'REVIEW', 'image_model'
    elif p['key'] in DROP_SCOPE:
        p['decision'], p['reason'] = 'REVIEW', 'scope'
    elif p['key'] in DROP_BRAND:
        p['decision'], p['reason'] = 'REVIEW', 'counterfeit'

# model confirmation pending -> keep out of the live set
for p in products:
    if p['key'] == 'ksa-162':
        p['decision'], p['reason'] = 'REVIEW', 'model'

for p in products:
    if p['decision'] == 'SELL' and not p.get('price'):
        p['decision'], p['reason'] = 'REVIEW', 'no_price'

live = [p for p in products if p['decision'] == 'SELL']

live.sort(key=lambda p: -(p['price'] or 0))

# "coming soon" strip: closest to viable (positive net at competitor price)
def closeness(p):
    if not p.get('C') or not p.get('comp'):
        return -999
    return net(p['comp'], p['C'], R2)

soon = [p for p in products if p['decision'] != 'SELL' and p.get('C') and p.get('comp')]
soon.sort(key=closeness, reverse=True)
soon = [p for p in soon if closeness(p) > 0][:8]

# ---------------------------------------------------------------- assets
os.makedirs(os.path.join(OUT, 'assets', 'img'), exist_ok=True)
for p in products:
    img = CAT['images'].get(p['img'])
    p['imgfile'] = img['file'] if img else None
    if img:
        src = os.path.join(IMG_SRC, img['file'])
        dst = os.path.join(OUT, 'assets', 'img', img['file'])
        if os.path.exists(src) and not os.path.exists(dst):
            shutil.copy2(src, dst)

# ---------------------------------------------------------------- fonts
FONTS = [('IBMPlexSansArabic-Regular', 400), ('IBMPlexSansArabic-SemiBold', 600), ('IBMPlexSansArabic-Bold', 700)]
FDIR = os.path.join(OUT, 'assets', 'fonts')
os.makedirs(FDIR, exist_ok=True)
if not all(os.path.exists(os.path.join(FDIR, f + '.woff2')) for f, _ in FONTS):
    from fontTools.ttLib import TTFont
    from fontTools import subset
    UNI = ('U+0020-007E,U+00A0-00FF,U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200F,'
           'U+2010-2027,U+2030-205E,U+20AA,U+060C,U+061B,U+061F,U+0660-0669,U+06F0-06F9,'
           'U+FB50-FDFF,U+FE70-FEFF')
    for name, _w in FONTS:
        src = '/tmp/fonts/%s.ttf' % name
        f = TTFont(src)
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.desubroutinize = True
        opts.layout_features = ['*']
        opts.name_IDs = ['*']
        opts.notdef_outline = True
        sub = subset.Subsetter(options=opts)
        sub.populate(unicodes=subset.parse_unicodes(UNI))
        sub.subset(f)
        f.flavor = 'woff2'
        f.save(os.path.join(FDIR, name + '.woff2'))

FACE = """
@font-face{font-family:'IBM Plex Sans Arabic';src:url('fonts/IBMPlexSansArabic-Regular.woff2') format('woff2');font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:'IBM Plex Sans Arabic';src:url('fonts/IBMPlexSansArabic-SemiBold.woff2') format('woff2');font-weight:600;font-style:normal;font-display:swap}
@font-face{font-family:'IBM Plex Sans Arabic';src:url('fonts/IBMPlexSansArabic-Bold.woff2') format('woff2');font-weight:700;font-style:normal;font-display:swap}
"""
css_path = os.path.join(OUT, 'assets', 'style.css')
css = open(css_path, encoding='utf-8').read()
if '@font-face' not in css:
    open(css_path, 'w', encoding='utf-8').write(FACE + css)

# ---------------------------------------------------------------- helpers
def _ver(path):
    import hashlib
    try:
        return hashlib.md5(open(path, 'rb').read()).hexdigest()[:8]
    except Exception:
        return '1'


CSSV = _ver(os.path.join(OUT, 'assets', 'style.css'))
JSV = _ver(os.path.join(OUT, 'assets', 'app.js'))
AIV = _ver(os.path.join(OUT, 'assets', 'assistant.js'))


def e(s):
    return html.escape(s or '', quote=True)


def img_url(p, depth=0):
    gp = gal_primary(p)
    if gp:
        return ('../' if depth else '') + gp
    f = p.get('imgfile')
    if not f:
        base = (p.get('img') or p.get('sku') or '').strip().lower()
        if base:
            f = base + '.webp'
    if not f:
        return ''
    if not os.path.exists(os.path.join(OUT, 'assets', 'img', f)):
        return ''
    return ('../' if depth else '') + 'assets/img/' + f


# صفحات المنتجات والأقسام بتتبني من الأول كل مرة — نمسح القديم عشان منتج مش معروض
# مايفضلش متاح على لينك قديم
import glob as _glob
for _pat in ('p/*.html', 'c/*.html'):
    for _f in _glob.glob(os.path.join(OUT, _pat)):
        try:
            os.remove(_f)
        except OSError:
            pass

# لا نعرض منتج صورته مش موجودة أو تالفة — أفضل من صورة مكسورة
_noimg = []
_keep = []
for p in live:
    u = img_url(p)
    if not u:
        _noimg.append(p['sku'])
        continue
    _f = os.path.join(OUT, u)
    try:
        if os.path.getsize(_f) < 2000:
            _noimg.append(p['sku'])
            continue
    except OSError:
        _noimg.append(p['sku'])
        continue
    _keep.append(p)
live = _keep
if _noimg:
    print('hidden (no usable image):', _noimg)

def discount(p):
    # the store has no real price history yet, so no compare-at price and no discount badge
    return 0


ICONS = {
    'truck': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6h12v11H2zM14 10h4l3 3v4h-7"/><circle cx="6.5" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/></svg>',
    'cash': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5h.01M18 14.5h.01"/></svg>',
    'back': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h11a5 5 0 0 1 0 10H8M8 5 4 9l4 4"/></svg>',
    'shield': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
    'cart': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M3 3h2l2.5 12h10L20 7H6"/></svg>',
    'search': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    'check': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
    'burger': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    'user': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.6-3.6 3.7-5.6 7.5-5.6s6.9 2 7.5 5.6"/></svg>',
    'lock': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
}

LOGO_SVG = open(os.path.join(OUT, 'assets', 'logo.svg'), encoding='utf-8').read()
LOGO_INLINE = re.sub(r'^<svg[^>]*>', '<svg class="logo-mark" width="178" height="48" viewBox="0 0 236 64" aria-hidden="true">', LOGO_SVG, count=1)
LOGO_MARK_SVG = open(os.path.join(OUT, 'assets', 'logo-mark-a.svg'), encoding='utf-8').read()
LOGO_MARK = re.sub(r'^<svg[^>]*>', '<svg width="34" height="34" viewBox="0 0 64 64" aria-hidden="true">', LOGO_MARK_SVG, count=1)
# drop xml decl if any and keep gradient ids unique per page
LOGO_INLINE = LOGO_INLINE.replace('id="g"', 'id="lg"').replace('url(#g)', 'url(#lg)')


def head(title, desc, path, depth=0, extra_head='', og_type='website', schema=None):
    pre = '../' if depth else ''
    org = {
        "@context": "https://schema.org", "@type": "Organization",
        "name": "وصلها", "alternateName": "Wassalha Store", "url": SITE,
        "logo": SITE + "assets/logo.svg", "image": SITE + "assets/og.png",
        "description": "متجر سعودي للمنتجات العملية بشحن ١٩ ريال (مجاني من ١٤٩ ريال) ودفع عند الاستلام.",
        "areaServed": {"@type": "Country", "name": "SA"},
        "contactPoint": [{"@type": "ContactPoint", "contactType": "customer support",
                          "url": SITE + "contact.html", "availableLanguage": ["ar", "en"]}],
    }
    blocks = [org] + ([schema] if schema else [])
    schema_html = ''.join('<script type="application/ld+json">%s</script>\n' % json.dumps(b, ensure_ascii=False) for b in blocks)
    return f'''<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}{path}">
<meta name="theme-color" content="#0E7C66">
<link rel="icon" href="{pre}assets/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="وصلها">
<meta property="og:locale" content="ar_SA">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}{path}">
<meta property="og:image" content="{SITE}assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="{pre}assets/fonts/IBMPlexSansArabic-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{pre}assets/style.css?v={CSSV}">
<link rel="stylesheet" href="{pre}assets/card-shipping-badge.css?v=831c73b3">
{schema_html}{extra_head}</head>
<body class="{'has-sticky' if depth else ''}">
<div class="topbar"><span class="tb-m">توصيل <b>مجاني</b> من ١٤٩ ريال</span><span class="tb-d">توصيل <b>مجاني</b> على الطلبات من ١٤٩ ريال<span class="dot">·</span>الدفع عند الاستلام<span class="dot">·</span>استرجاع ١٤ يوم</span></div>
'''


def header(depth=0, active=''):
    pre = '../' if depth else ''
    def a(href, label, key):
        cls = ' class="active"' if key == active else ''
        return f'<a href="{pre}{href}"{cls}>{label}</a>'
    return f'''<header class="site"><div class="wrap header-in">
<a class="logo" href="{pre}index.html" aria-label="وصلها — الصفحة الرئيسية"><span class="logo-mark-wrap">{LOGO_MARK}</span><span class="logo-word">وصلها</span></a>
<nav class="main" aria-label="التنقل الرئيسي">
{a('index.html','الرئيسية','home')}
{a('index.html#products','المنتجات','products')}
{a('track.html','تتبع الطلب','track')}
{a('profile.html','ملفي الشخصي','profile')}
{a('contact.html','تواصل معنا','contact')}
</nav>
<div class="head-actions">
<a class="icon-btn acc-btn" href="{pre}account.html" aria-label="حسابي">{ICONS['user']}<span class="acc-tx">حسابي</span></a>
<a class="icon-btn cart-btn" href="{pre}cart.html" aria-label="سلة التسوق">
<span class="cart-ring-wrap">
<svg class="ship-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="ring-bg" cx="22" cy="22" r="19"></circle><circle class="ring-fill" data-ring-fill cx="22" cy="22" r="19"></circle></svg>
{ICONS['cart']}<span class="cart-count" hidden>0</span>
</span>
<span class="ring-label" data-ring-label hidden></span>
</a>
<button class="icon-btn burger" aria-label="القائمة">{ICONS['burger']}</button>
</div>
</div></header>
<div class="free-modal" data-free-modal hidden>
<div class="free-card" role="dialog" aria-modal="true" aria-labelledby="free-title">
<h2 id="free-title">طلبك الآن مع توصيل مجاني</h2>
<p>بلغ إجمالي سلتك ١٤٩ ريالًا أو أكثر، فأصبح الشحن مجانيًا.</p>
<div class="free-actions">
<button type="button" class="btn ghost" data-free-continue>أكمل التسوق</button>
<a class="btn" href="{pre}cart.html" data-free-checkout>إتمام الشراء</a>
</div>
</div>
</div>
'''


def customer_styles(out, depth=0):
    pre = '../' if depth else ''
    sv = _ver(os.path.join(OUT, 'assets', 'customer-flow.css'))
    return out.replace('</head>', f'<link rel="stylesheet" href="{pre}assets/customer-flow.css?v={sv}">\n</head>')


def footer(depth=0, customer_checkout=False):
    pre = '../' if depth else ''
    checkout_assets, district_asset = '', ''
    if customer_checkout:
        dv = _ver(os.path.join(OUT, 'assets', 'checkout-district-data.js'))
        district_asset = f'<script src="{pre}assets/checkout-district-data.js?v={dv}" defer></script>\n'
        cv = _ver(os.path.join(OUT, 'assets', 'checkout-profile.js'))
        checkout_assets = f'<script src="{pre}assets/checkout-profile.js?v={cv}" defer></script>'
    return f'''<footer class="site"><div class="wrap">
<div class="footer-in">
<div>
<a class="logo" href="{pre}index.html" style="color:#fff"><span class="logo-mark-wrap">{LOGO_MARK}</span><span class="logo-word">وصلها</span></a>
<p>متجر سعودي يوصّل منتجات عملية مختارة بعناية، بشحن ١٩ ريال مجاني على الطلبات من ١٤٩ ريال، والدفع عند الاستلام في كل مدن المملكة.</p>
</div>
<div><h4>تسوّق</h4><ul>
<li><a href="{pre}index.html#products">كل المنتجات</a></li>
<li><a href="{pre}cart.html">سلة التسوق</a></li>
</ul></div>
<div><h4>خدمة العملاء</h4><ul>
<li><a href="{pre}track.html">تتبع الطلب</a></li>
<li><a href="{pre}shipping.html">الشحن والتوصيل</a></li>
<li><a href="{pre}returns.html">الاسترجاع والاستبدال</a></li>
<li><a href="{pre}contact.html">تواصل معنا</a></li>
</ul></div>
<div><h4>معلومات</h4><ul>
<li><a href="{pre}privacy.html">سياسة الخصوصية</a></li>
<li><a href="{pre}terms.html">الشروط والأحكام</a></li>
</ul></div>
</div>
<section class="official-mail" style="border-top:1px solid rgba(255,255,255,.12);padding:18px 0" aria-label="البريد الإلكتروني الرسمي">
<h4>البريد الإلكتروني الرسمي</h4>
<ul style="display:flex;flex-wrap:wrap;column-gap:28px;row-gap:6px;margin:0">
<li><span>الاستفسارات العامة: </span><a href="mailto:info@wasalha.shop"><bdi dir="ltr">info@wasalha.shop</bdi></a></li>
<li><span>المبيعات: </span><a href="mailto:sales@wasalha.shop"><bdi dir="ltr">sales@wasalha.shop</bdi></a></li>
<li><span>إدارة المتجر: </span><a href="mailto:ahmed@wasalha.shop"><bdi dir="ltr">ahmed@wasalha.shop</bdi></a></li>
</ul></section>
<div style="border-top:1px solid rgba(255,255,255,.12);padding:18px 0;display:flex;gap:14px;flex-wrap:wrap;align-items:center;justify-content:space-between">
<span class="cod-badge" style="background:rgba(255,255,255,.08);color:#DFF0EA">{ICONS['cash']} الدفع عند الاستلام متاح على كل الطلبات</span>
</div>
<div class="copyright">© 2026 وصلها — جميع الحقوق محفوظة · الدفع عند الاستلام · الشحن ١٩ ريال ومجاني على الطلبات من ١٤٩ ريال داخل المملكة العربية السعودية</div>
</div></footer>
<div class="exit-modal" data-exit-modal hidden>
<div class="exit-card">
<button class="exit-x" data-exit-close aria-label="إغلاق">×</button>
<h3>لحظة — الشحن علينا</h3>
<p>خد كود <b dir="ltr">SHIP19</b> يشيل عنك الـ١٩ ريال حق الشحن على الطلب ده.</p>
<button type="button" class="btn" data-copy="SHIP19">انسخ الكود</button>
<p class="exit-fine">الكود لمرة واحدة، وصالح ٦٠ دقيقة من دلوقتي.</p>
</div>
</div>
<script>window.SA_REGIONS={REGIONS_JSON};</script>
{district_asset}<script src="{pre}assets/app.js?v={JSV}" defer></script>
<script src="{pre}assets/assistant.js?v={AIV}" defer></script>
{checkout_assets}
</body>
</html>
'''


def price_row(p, big=True):
    d = discount(p)
    before = f'<span class="before">{p["old_before"]:.0f} ريال</span>' if d else ''
    off = f'<span class="off">خصم {d}٪</span>' if d else ''
    return (f'<div class="price-row"><span class="price">{p["price"]:.0f} <small>ريال</small></span>'
            f'{before}{off}</div>')


def catbar(depth=0, active=''):
    pre = '../' * depth
    links = ''.join(
        f'<a class="catbar-link{" on" if c == active else ""}" href="{pre}c/{slug}.html">{c}</a>' for c, slug in CATS)
    return (f'<nav class="catbar" aria-label="الأقسام"><div class="wrap catbar-in">'
            f'<a class="catbar-link" href="{pre}index.html#products">كل الأقسام</a>{links}'
            f'</div></nav>')


def card(p, depth=0):
    pre = '../' if depth else ''
    d = discount(p)
    tags = ''
    if d:
        tags += f'<span class="tag off">خصم {d}٪</span>'
    if p['decision'] == 'SELL' and (p.get('price') or 0) > FREE_AT:
        tags = '<span class="tag ship-free">توصيل مجاني</span>' + tags
    img = img_url(p, depth)
    img_html = (f'<img src="{img}" alt="{e(p["name"])}" loading="lazy" decoding="async" width="600" height="600">'
                if img else '')
    if p['decision'] == 'SELL':
        action = (f'<a class="btn" href="{pre}p/{p["slug2"]}.html">اطلب الآن</a>'
                  f'<button class="add-btn" data-add data-sku="{e(p["sku"])}" data-name="{e(p["name"])}" '
                  f'data-price="{p["price"]}" data-img="{img}" data-cat="{e(p["cat"])}" aria-label="أضف للسلة">{ICONS["cart"]}</button>')
        price_html = price_row(p)
    else:
        action = f'<a class="btn ghost" href="{pre}p/{p["slug2"]}.html">التفاصيل</a>'
        price_html = ''
    return f'''<article class="card" data-sku="{e(p['sku'] or '')}" data-cat="{e(p['cat2'])}" data-search="{e(p['name'] + ' ' + p['cat'] + ' ' + (p['sku'] or ''))}">
<a href="{pre}p/{p['slug2']}.html" aria-label="{e(p['name'])}"><div class="art">{img_html}<div class="tags">{tags}</div></div></a>
<div class="body">
<span class="cat">{e(p['cat2'])}</span>
<h3><a href="{pre}p/{p['slug2']}.html">{e(p['name'])}</a></h3>
<div class="meta"><span>توصيل مجاني من ١٤٩</span><span>·</span><span>دفع عند الاستلام</span></div>
<div class="foot">{price_html}<div class="actions">{action}</div></div>
</div></article>'''


def soon_card(p, depth=0):
    pre = '../' if depth else ''
    img = img_url(p, depth)
    return (f'<a class="soon-card" href="{pre}p/{p["slug2"]}.html"><img src="{img}" alt="" loading="lazy" width="112" height="112">'
            f'<div><b>{e(p["name"])}</b><span>قريبًا</span></div></a>') if img else ''


FAQ = [
    ('كم مدة التوصيل؟ وكم رسوم الشحن؟',
     'الشحن ١٩ ريال على الطلبات الأقل من ١٤٩ ريال، ومجاني تمامًا على الطلبات من ١٤٩ ريال وأعلى. رسوم الشحن تظهر لك صريحة في صفحة المنتج وفي السلة قبل ما تأكد الطلب، وما فيه أي مبلغ يتضاف بعد كده. بعد ما نتصل فيك ونأكد الطلب، يوصلك عادة خلال ٢–٥ أيام عمل حسب مدينتك.'),
    ('كيف أدفع؟',
     'الدفع عند الاستلام نقدًا أو بالطريقة المتاحة لدى مندوب التوصيل. ما تحتاج تدفع أي مبلغ مقدمًا وقت الطلب.'),
    ('هل أقدر أسترجع المنتج؟',
     'نعم، تقدر تطلب الاسترجاع أو الاستبدال خلال ١٤ يومًا من الاستلام إذا كان المنتج بحالته الأصلية، وعيب المصنع نستبدله أو نرجعه على حسابنا.'),
    ('كيف أستخدم كوبون الخصم؟',
     'أدخل رمز الكوبون في خانة «كوبون الخصم» جوه نموذج الطلب، ويظهر لك الإجمالي قبل الخصم وبعده قبل ما تأكد الطلب.'),
]


def faq_schema():
    return {"@context": "https://schema.org", "@type": "FAQPage",
            "mainEntity": [{"@type": "Question", "name": q,
                            "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in FAQ]}


def faq_block():
    return ''.join(
        f'<details class="faq"><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>'
        for q, a in FAQ)


def trust_block():
    items = [
        ('truck', 'توصيل مجاني من ١٤٩', '١٩ ريال على الطلبات الأقل — يظهر في السلة قبل الدفع.'),
        ('cash', 'الدفع عند الاستلام', 'ما تدفع إلا لما يوصلك طلبك.'),
        ('back', 'استرجاع ١٤ يوم', 'استرجاع أو استبدال بدون تعقيد.'),
        ('shield', 'تغليف آمن', 'بنغلّف الطلب بعناية قبل الشحن.'),
    ]
    return '<div class="trust">' + ''.join(
        f'<div class="t">{ICONS[i]}<div><b>{t}</b><span>{s}</span></div></div>' for i, t, s in items) + '</div>'

SA_REGIONS = {"الرياض": ["الرياض", "الخرج", "الدوادمي", "المجمعة", "القويعية", "وادي الدواسر", "الأفلاج", "الزلفي", "شقراء", "حوطة بني تميم", "الحريق", "الغاط", "السليل", "ضرما", "المزاحمية", "ثادق", "حريملاء", "رماح", "مرات", "الدلم", "العيينة", "صلبوخ"], "مكة المكرمة": ["مكة المكرمة", "جدة", "الطائف", "رابغ", "الليث", "خليص", "الجموم", "الكامل", "الخرمة", "تربة", "رنية", "بحرة", "ميسان", "أضم", "العرضيات", "الشفا", "الهدا"], "المدينة المنورة": ["المدينة المنورة", "ينبع", "العلا", "المهد", "الحناكية", "بدر", "خيبر", "العيص", "وادي الفرع"], "القصيم": ["بريدة", "عنيزة", "الرس", "البكيرية", "المذنب", "البدائع", "الأسياح", "النبهانية", "رياض الخبراء", "عيون الجواء", "الشماسية", "ضرية", "دخنة"], "الشرقية": ["الدمام", "الخبر", "الظهران", "الأحساء", "الجبيل", "القطيف", "حفر الباطن", "الخفجي", "رأس تنورة", "بقيق", "النعيرية", "قرية العليا", "العيون", "سيهات", "صفوى", "الملاحة"], "عسير": ["أبها", "خميس مشيط", "بيشة", "محايل عسير", "ظهران الجنوب", "تثليث", "رجال ألمع", "النماص", "بلقرن", "تنومة", "المجاردة", "بارق", "البشائر", "سراة عبيدة", "أحد رفيدة"], "تبوك": ["تبوك", "ضباء", "الوجه", "حقل", "تيماء", "أملج", "البدع", "شرما"], "حائل": ["حائل", "بقعاء", "الشنان", "الغزالة", "السليمي", "موقق", "الشملي", "سميراء", "الحائط"], "الحدود الشمالية": ["عرعر", "طريف", "رفحاء", "العويقيلة", "جدعاء"], "جازان": ["جازان", "صبيا", "أبو عريش", "صامطة", "الحرث", "ضمد", "فرسان", "بيش", "الدرب", "أحد المسارحة", "العيدابي", "العارضة", "فيفا", "هروب"], "نجران": ["نجران", "شرورة", "حبونا", "بدر الجنوب", "يدمة", "ثار", "خباش", "الخرخير"], "الباحة": ["الباحة", "بلجرشي", "المندق", "المخواة", "قلوة", "العقيق", "الحجرة", "بني حسن"], "الجوف": ["سكاكا", "القريات", "دومة الجندل", "طبرجل", "اللجاة", "زلوم"]}


def addr_block(pid='a'):
    region, district = checkout_districts.extra_markup(pid)
    return f'''<div class="addr" data-addr data-single-address>
{region}<div class="field"><label for="{pid}-city">المدينة *</label><select id="{pid}-city" name="city" required data-city data-all-cities><option value="">اختر المدينة</option></select><span class="err">اختر المدينة.</span></div>
{district}<div class="field"><label for="{pid}-addr">العنوان *</label><textarea id="{pid}-addr" name="address" autocomplete="street-address" maxlength="350" required rows="2" placeholder="مثال: حي النرجس، شارع الأمير فيصل، مبنى ١٢٣٤"></textarea><span class="err">اكتب عنوان توصيل واضح، بدون روابط.</span></div>
<div class="field"><label for="{pid}-national">كود العنوان الوطني (اختياري)</label><input id="{pid}-national" name="national_code" dir="ltr" placeholder="ABCD1234" maxlength="16" aria-describedby="{pid}-national-help"><small id="{pid}-national-help">٤ حروف إنجليزية و٤ أرقام. نراجع عنوانك قبل الشحن.</small><span class="err">اكتب الكود بالشكل ABCD1234 أو اتركه فارغًا.</span></div>
</div>'''


REGIONS_JSON = json.dumps(SA_REGIONS, ensure_ascii=False)


def hero_slider():
    """سلايدر بصور حقيقية من assets/banners (ديسكتوب + موبايل) والنص HTML فوقها."""
    def pick(sku):
        return next((x for x in live if x['sku'] == sku), None)

    def prod_slide(sku, base, title, sub):
        p = pick(sku)
        return {'desk': 'assets/banners/' + base + '-1600x600.webp', 'desk2': 'assets/banners/' + base + '-1600x600@2x.webp',
                'mob': 'assets/banners/' + base + '-900x1200.webp', 'mob2': 'assets/banners/' + base + '-900x1200@2x.webp',
                'title': title, 'sub': sub,
                'sku': sku,
                'price': (p['price'] if p else None),
                'href': ('p/' + p['slug2'] + '.html' if p else '#products'), 'cta': 'اطلب الآن'}

    slides = [
        prod_slide('KSA-221', 'karaoke-KSA-221', 'سبيكر كاريوكي محمول',
                   'سبيكر بلوتوث مع ميكروفون — الحفلة في البيت أو الاستراحة.'),
        prod_slide('KSA-303', 'watch-KSA-303', 'ساعة ذكية مع سماعات لاسلكية',
                   'ساعة وسماعات في جهاز واحد — إشعارات ومكالمات من المعصم.'),
        prod_slide('KSA4198', 'vacuum-KSA4198', 'مكنسة كهربائية متعددة الاستخدام ٦٠٠ واط',
                   'تنفع للبيت والمكتب والسيارة — برؤوس متعددة.'),
        prod_slide('KSA-256', 'jumpstarter-KSA-256', 'مشغّل بطارية سيارة مع منفاخ هواء',
                   'تشغّل العربية ببطارية فاضية وتنفخ الكاوتش — في شنطة العربية.'),
        prod_slide('KSA4063', 'icemaker-KSA4063', 'ماكينة مكعبات ثلج',
                   'مكعبات ثلج جاهزة في دقايق — للبيت والاستراحة.'),

        {'desk': 'assets/banners/feature-free-shipping@1x.webp', 'desk2': 'assets/banners/feature-free-shipping@2x.webp',
         'mob': 'assets/banners/feature-free-shipping@1x.webp', 'mob2': 'assets/banners/feature-free-shipping@2x.webp',
         'title': 'شحن مجاني من ١٤٩ ريال',
         'sub': 'الشحن ١٩ ريال على الطلبات الأقل، وتوصيل ٢–٥ أيام عمل لكل مدن المملكة.',
         'price': None, 'href': 'index.html#products', 'cta': 'تسوّق الآن'},
    ]
    # شرائح المنتجات بس، وكل شريحة لازم بانر حقيقي موجود على الديسك:
    # 900×1200 للموبايل و1600×600 للديسكتوب. ممنوع صورة منتج خام في كادر بانر —
    # الشريحة اللي ملهاش بانر بتتشال خالص بدل ما تتعرض مقصوصة.
    _BAN = os.path.join(os.path.dirname(ROOT), 'assets', 'banners')
    def _has_banner(sl):
        return all(os.path.exists(os.path.join(_BAN, os.path.basename(x)))
                   for x in (sl['desk'], sl['desk2'], sl['mob'], sl['mob2']))
    slides = [s for s in slides if s.get('href', '').startswith('p/') and _has_banner(s)]
    slides = slides[:5]
    out = ['<section class="hero-slider" data-slider aria-label="عروض ومميزات وصلها"><div class="slides">']
    for i, sl in enumerate(slides):
        eager = ' loading="eager" fetchpriority="high"' if i == 0 else ' loading="lazy"'
        pic = ('<picture>'
               '<source media="(max-width:767px)" srcset="' + sl['mob'] + ' 1x, ' + sl['mob2'] + ' 2x">'
               '<img src="' + sl['desk'] + '" srcset="' + sl['desk'] + ' 1x, ' + sl['desk2'] + ' 2x"'
               ' width="1600" height="600" alt="' + e(sl['title']) + '"' + eager + '></picture>')
        price = ('<span class="slide-price">' + f"{sl['price']:.0f}" + ' <small>ريال</small></span>') if sl.get('price') else ''
        out.append('<article class="slide slide-img" data-sku="' + e(sl.get('sku') or '') + '" style="--b:url(\'' + sl['mob'] + '\')">' + pic +
                   '<div class="slide-in"><h2>' + e(sl['title']) + '</h2><p>' + e(sl['sub']) + '</p>'
                   + '<div class="slide-cta">' + price + '<a class="btn" href="' + sl['href'] + '">' + e(sl['cta']) + '</a></div></div></article>')
    out.append('</div><button class="s-nav prev" type="button" aria-label="السابق">‹</button>'
               '<button class="s-nav next" type="button" aria-label="التالي">›</button>'
               '<div class="s-dots" data-dots></div></section>')
    return ''.join(out)


def trend_products(n=4):
    """الأكثر طلبًا: فئات عليها طلب مؤكد في بحث المنافسين، بأعلى هامش وأفضل صورة."""
    hot = ['إلكترونيات', 'ساعات', 'عطور', 'صحة وجمال', 'مطبخ']
    picked, seen = [], set()
    for cat in hot:
        cands = [p for p in live if p['cat2'] == cat and p['price'] and p['key'] not in seen]
        cands.sort(key=lambda p: -(p['price'] - (p.get('C') or 0)))
        if cands:
            picked.append(cands[0])
            seen.add(cands[0]['key'])
        if len(picked) >= n:
            break
    return picked


def hrow(items, depth=0):
    pre = '../' * depth
    return '<div class="hrow">' + ''.join(card(p, depth) for p in items) + '</div>'


def cat_sections(depth=0, used=None):
    """أقسام الرئيسية: ١٢ كارت لكل قسم من اللي لسه مظهرش فوق في الصفحة.
    كل SKU يظهر مرة واحدة بس في الهوم كله."""
    pre = '../' * depth
    used = set(used or ())
    out = []
    for name, slug in CATS:
        items = [p for p in live if p['cat2'] == name and p['sku'] not in used]
        if not items:
            continue
        pick = items[:12]
        used.update(p['sku'] for p in pick)
        line = CAT_LINE.get(name, '')
        out.append(
            '<section class="block tight" id="cat-' + slug + '"><div class="wrap">'
            '<div class="sec-head"><div><h2>' + e(name) + '</h2><p>' + line + '</p></div>'
            '<a class="more" href="' + pre + 'c/' + slug + '.html">شوف الكل ←</a></div>'
            + hrow(pick, depth) + '</div></section>')
    return ''.join(out)


def promo_strip():
    items = [
        ('cash', 'الدفع عند الاستلام', 'ما تدفع إلا لما يوصلك'),
        ('truck', 'شحن مجاني من ١٤٩', '١٩ ريال على الطلبات الأقل'),
        ('back', 'استرجاع ١٤ يوم', 'بدون تعقيد'),
    ]
    return ('<div class="promo-strip">' + ''.join(
        f'<div class="promo"><span class="pi">{ICONS[i]}</span><div><b>{t}</b><span>{s}</span></div></div>'
        for i, t, s in items) + '</div>')


def deal_banner(items, depth=0):
    pre = '../' * depth
    out = []
    for p in items[:4]:
        out.append(
            f'<a class="deal-card" href="{pre}p/{p["slug2"]}.html">'
            f'<div class="dc-art"><img src="{img_url(p, depth)}" alt="{e(p["name"])}" loading="lazy" width="400" height="400"></div>'
            f'<div class="dc-body"><span class="cat">{e(p["cat2"])}</span><b>{e(p["name"])}</b>'
            f'<span class="dc-price">{p["price"]:.0f} <small>ريال</small></span>'
            f'<span class="dc-ship">{"شحن مجاني" if p["price"] >= FREE_AT else "شحن ١٩ ريال"}</span></div></a>')
    return '<div class="deal-banner">' + ''.join(out) + '</div>'


def bestsellers():
    """Real top sellers once orders exist (written by the dashboard); otherwise a curated row."""
    path = os.path.join(OUT, 'data', 'top-sellers.json')
    try:
        data = json.load(open(path, encoding='utf-8'))
        keys = [x['sku'] for x in data.get('items', []) if x.get('units', 0) > 0][:8]
    except Exception:
        keys = []
    items = [p for p in products if p['sku'] in keys and p['decision'] == 'SELL']
    if items:
        return items, 'الأكثر مبيعًا', 'المنتجات اللي طلبها العملاء أكثر من غيرها.'
    return live, 'مختارة لك', 'كل منتجات وصلها المتاحة الآن في مكان واحد.'


# ================================================================ home
def build_home():
    from home_offers import OFFERS, featured_skus, section
    featured = set(featured_skus(p['sku'] for p in live if p['sku'] in OFFERS and p['price'] == OFFERS[p['sku']][1]))
    home_offers = section(addr_block('ho'), featured)
    offer_head = ''
    if home_offers:
        _style = os.path.join(OUT, 'assets', 'home-offers.css')
        with open(_style, 'rb') as fp:
            _ver = hashlib.sha256(fp.read()).hexdigest()[:8]
        offer_head = f'<link rel="stylesheet" href="assets/home-offers.css?v={_ver}">'
    hero = live[0] if live else products[0]
    cats = []
    for p in live + soon:
        if p.get('cat2') and p['cat2'] not in cats:
            cats.append(p['cat2'])
    chips = '<button class="chip active" data-cat="الكل">الكل</button>' + ''.join(
        f'<button class="chip" data-cat="{e(c)}">{e(c)}</button>' for c in cats)
    available = [p for p in live if p['sku'] not in featured]
    deals = ([p for p in available if discount(p)] or available)[:12]
    _used = featured | {p['sku'] for p in deals}
    trend = trend_products(4)
    best, best_title, best_sub = bestsellers()
    best = [p for p in best if p['sku'] not in _used][:12]
    if len(best) < 12:
        for _p in live:
            if _p['sku'] in _used or any(_b['sku'] == _p['sku'] for _b in best):
                continue
            best.append(_p)
            if len(best) >= 12:
                break
    _used |= {p['sku'] for p in best}
    # منتجات البانرات في السلايدر ظاهرة في الصفحة كمان — متتكررش تحت
    _used |= {'KSA-221', 'KSA-303', 'KSA4198', 'KSA4432'}
    body = f'''
{catbar(0)}

<section class="block tight" id="products" style="padding-top:18px"><div class="wrap">
{hero_slider()}
{home_offers}

<div class="sec-head" style="padding-top:26px"><div><h2>عروض اليوم</h2><p>منتجات نختارها لك — شحن ١٩ ريال ومجاني من ١٤٩.</p></div><a class="more" href="index.html#products">شوف الكل ←</a></div>
{hrow(deals[:12])}
</div></section>

<section class="block tight"><div class="wrap">
<div class="sec-head"><div><h2>{best_title}</h2><p>{best_sub}</p></div><a class="more" href="index.html#cat-all">شوف الكل ←</a></div>
{hrow(best[:12])}
</div></section>

{cat_sections(0, _used)}

<div class="wrap">{promo_strip()}</div>



<section class="block tight"><div class="wrap">
<div class="sec-head"><div><h2>كيف تطلب من وصلها؟</h2></div></div>
<div class="steps">
<div class="step"><div class="n">١</div><b>اختار منتجك</b><span>اضغط «اطلب الآن» وعبّي اسمك ورقم جوالك وعنوانك — ٣ خانات وخلاص.</span></div>
<div class="step"><div class="n">٢</div><b>نتصل فيك ونأكد</b><span>بنكلمك على نفس الرقم لتأكيد الطلب والعنوان قبل الشحن.</span></div>
<div class="step"><div class="n">٣</div><b>يوصلك وتدفع</b><span>يوصلك خلال ٢–٥ أيام عمل، وتدفع عند الاستلام بدون أي مقدم.</span></div>
</div>
</div></section>

<section class="block tight"><div class="wrap" style="max-width:820px">
<div class="sec-head"><div><h2>أسئلة شائعة</h2></div></div>
{faq_block()}
</div></section>
'''
    schema = {
        "@context": "https://schema.org", "@type": "OnlineStore",
        "name": "وصلها", "url": SITE, "logo": SITE + "assets/logo.svg",
        "description": "متجر سعودي للمنتجات العملية، شحن ١٩ ريال ومجاني من ١٤٩، ودفع عند الاستلام.",
        "areaServed": "SA", "currenciesAccepted": "SAR",
        "paymentAccepted": "Cash on Delivery",
    }
    out = head('وصلها — منتجات مختارة بتوصيل لكل مدن المملكة ودفع عند الاستلام',
               'وصلها: منتجات مختارة للبيت والسيارة والإلكترونيات والعطور. شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام.',
               '', 0, extra_head=offer_head, schema={"@graph": [schema, faq_schema()]})
    if home_offers:
        out = customer_styles(out)
    out += header(0, 'home') + '<main>' + body + '</main>' + footer(0, customer_checkout=bool(home_offers))
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(out)


# ================================================================ product
def build_product(p):
    live_p = p['decision'] == 'SELL'
    # صفوف المواصفات: من بيانات المورد، بدون تكرار وبدون صفوف بتتكرر في الإضافات
    _drop = ('السعر', 'اسم المنتج', 'رمز المنتج', 'التصنيف', 'الفئة', 'البراند', 'الحالة', 'الشحن', 'الدفع')
    specs, _seen_spec = [], set()
    for _k, _v in p['specs']:
        _k, _v = str(_k).strip(), str(_v).strip()
        if not _k or not _v or _k in _drop or _v in ('None', 'null', '-'):
            continue
        if (_k, _v) in _seen_spec:
            continue
        _seen_spec.add((_k, _v))
        specs.append((_k, _v))
    specs_html = ''.join(f'<tr><th>{e(k)}</th><td>{e(v)}</td></tr>' for k, v in specs)
    _sd = (STOCK.get(p.get('sku')) or {}) if isinstance(STOCK, dict) else {}
    _extra = []
    _gr = _sd.get('grams')
    if _gr:
        _extra.append(('الوزن', ('%g كجم' % round(_gr / 1000.0, 2)) if _gr >= 1000 else ('%g جرام' % _gr)))
    for _o in (_sd.get('options') or [])[:3]:
        try:
            _extra.append((str(_o[0]), str(_o[1])))
        except Exception:
            pass
    _extra.append(('التصنيف', p['cat2']))
    _extra.append(('الماركة', 'بدون ماركة'))
    _extra.append(('الحالة', 'جديد'))
    _extra_vals = {str(v).strip() for _, v in specs}
    for _k, _v in _extra:
        if not _v or str(_v).strip() in _extra_vals:
            continue
        specs_html += '<tr><th>' + e(_k) + '</th><td>' + e(_v) + '</td></tr>'
    specs_html += '<tr><th>الشحن</th><td>١٩ ريال — مجاني على الطلبات من ١٤٩ ريال</td></tr><tr><th>الدفع</th><td>عند الاستلام</td></tr>'
    img = img_url(p, 1)
    com = commerce(p)
    bundle_attr = ''
    bundle_ui = ''
    if live_p and com['bundles']:
        btns = ['<button type="button" class="bundle on" data-bn="1"><span>قطعة واحدة</span><em>%d ريال</em></button>' % p['price']]
        for b in com['bundles']:
            tot = int(p['price'] * b['n'])
            newtot = int(round(tot * (1 - b['off'] / 100.0)))
            note = 'شحن مجاني' if newtot >= FREE_AT else 'يوصلك في نفس الشحنة'
            btns.append('<button type="button" class="bundle" data-bn="%d"><span>%s قطع — وفّر %d٪</span>'
                        '<em>%d ريال <s>%d</s></em><i>%s</i></button>'
                        % (b['n'], AR[str(b['n'])], b['off'], newtot, tot, note))
        bundle_attr = " data-bundles='%s'" % json.dumps(com['bundles'])
        bundle_ui = ('<div class="bundles" data-bundle-picker><b>اختار الكمية ووفّر</b>%s</div>' % ''.join(btns))
    bump = pick_bump(p, live, 1) if live_p else None
    bump_ui = ''
    if bump:
        bump_ui = ('<label class="bump"><input type="checkbox" name="bump" data-bump-price="%d" data-bump-sku="%s" data-bump-name="%s">'
                   '<img src="%s" alt="" width="64" height="64"><span><b>ضيف «%s» بـ %d ريال</b>'
                   '<em>بدل %d ريال — يوصلك في نفس الطلب</em></span></label>'
                   % (bump['price'], e(bump['sku']), e(bump['name']), bump['img'],
                      e(bump['name']), bump['price'], bump['was']))
    cross = [x for x in live if x['key'] != p['key'] and x['cat2'] == p['cat2']][:3]
    related = [x for x in live if x['key'] != p['key']][:3]
    _used = {p['key']} | {x['key'] for x in cross} | {x['key'] for x in related}
    seen = [x for x in live if x['key'] not in _used][:8]
    if len(related) < 3:
        related += [x for x in soon if x['key'] != p['key']][:3 - len(related)]

    if live_p:
        buy_block = f'''
<div class="order-box" id="order">
<h2>اطلب الآن — الدفع عند الاستلام</h2>
<p class="hint">٣ خانات بس: اسمك، جوالك، وعنوانك. بنتصل فيك للتأكيد قبل الشحن.</p>
{ship_progress(p['price'], 1)}
{bundle_ui}
<form data-order-form data-sku="{e(p['sku'])}" data-name="{e(p['name'])}" data-price="{p['price']}"{bundle_attr} data-track-href="../track.html" data-thanks-href="../thanks.html" novalidate>
<div class="f-row">
<div class="field"><label for="f-name">الاسم الكامل *</label><input id="f-name" name="name" autocomplete="name" placeholder="مثال: محمد عبدالله"><span class="err">فضلًا أدخل اسمك الكامل.</span></div>
<div class="field"><label for="f-phone">رقم الجوال *</label><input id="f-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="05xxxxxxxx" dir="ltr" style="text-align:right"><span class="err">أدخل رقم جوال سعودي صحيح يبدأ بـ 05 ويتكون من 10 أرقام.</span></div>
</div>
{addr_block('f')}
<div class="f-row"><div class="field" style="max-width:120px"><label>الكمية</label><div class="qty"><button type="button" data-step="down" aria-label="إنقاص">−</button><input name="qty" value="1" inputmode="numeric" aria-label="الكمية"><button type="button" data-step="up" aria-label="زيادة">+</button></div></div></div>
<div class="field"><label for="f-coupon">كوبون الخصم (اختياري)</label><input id="f-coupon" name="coupon" placeholder="أدخل كود الخصم إن وجد" dir="ltr" style="text-align:right"><span class="coupon-msg"></span></div>
<div class="totals">
<div class="row"><span>المجموع</span><span data-subtotal></span></div>
<div class="row" data-bundle-row style="display:none"><span>خصم الباقة</span><span data-bundle-discount></span></div>
<div class="row" data-discount-row style="display:none"><span>خصم الكوبون</span><span data-discount></span></div>
<div class="row"><span>الشحن</span><span class="free" data-shipping>مجاني</span></div>
<div class="row grand"><span>الإجمالي عند الاستلام</span><span data-grand></span></div>
</div>
{bump_ui}
<button type="submit" class="btn ghost block" data-label="اشتري دلوقتي — الدفع عند الاستلام" style="margin-top:10px">اشتري دلوقتي — الدفع عند الاستلام</button>
<div class="form-msg" role="status"></div>
<div class="pay-note">{ICONS['lock']} الشحن ١٩ ريال — ومجاني على الطلبات من ١٤٩ ريال</div>
</form>

</div>'''
        _st = p.get('stock')
        if _st is not None and 0 < _st <= 10:
            stock = ('<span class="stock-note low"><span class="pip"></span>باقي %d قطعة فقط في المخزون — يُشحن خلال ٢–٥ أيام</span>' % _st)
        else:
            stock = '<span class="stock-note"><span class="pip"></span>متوفر — يُشحن خلال ٢–٥ أيام</span>'
        price_html = price_row(p)
    else:
        buy_block = '''
<div class="order-box">
<h2>المنتج قيد المراجعة</h2>
<p class="hint">بنراجع سعر ومخزون هذا المنتج حاليًا قبل ما نعرضه للبيع، عشان نضمن لك سعرًا عادلًا وتسليمًا مضمونًا.</p>
<p class="hint">تحب نبلغك أول ما يتوفر؟ <a href="../contact.html" style="color:var(--green-700);text-decoration:underline">تواصل معنا</a> واذكر اسم المنتج.</p>
</div>'''
        stock = '<span class="stock-note" style="color:var(--muted)"><span class="pip" style="background:#C8A24A;box-shadow:0 0 0 4px rgba(200,162,74,.15)"></span>قيد المراجعة — غير متاح للطلب حاليًا</span>'
        price_html = '<div class="price-row"><span class="meta" style="font-weight:600;color:var(--muted);font-size:1rem">السعر قيد المراجعة</span></div>'

    schema = {
        "@context": "https://schema.org", "@type": "Product",
        "name": p['name'], "sku": p['pubid'], "category": p['cat'],
        "image": [SITE + img_url(p)] if p.get('imgfile') else [],
        "description": p['sub'], "brand": {"@type": "Brand", "name": "وصلها"},
        "offers": {
            "@type": "Offer", "priceCurrency": "SAR", "price": f"{(p['price'] or 0):.0f}",
            "availability": "https://schema.org/InStock" if live_p else "https://schema.org/PreOrder",
            "url": SITE + 'p/' + p['slug2'] + '.html',
            "seller": {"@type": "Organization", "name": "وصلها"},
        },
    }
    body = f'''
{catbar(1, p['cat2'])}
<div class="wrap">
<nav class="crumb"><a href="../index.html">الرئيسية</a><span class="sep">›</span><a href="../index.html#products">{e(p['cat'])}</a><span class="sep">›</span><span>{e(p['name'])}</span></nav>
<div class="p-hero" data-view-content data-sku="{e(p['sku'])}" data-name="{e(p['name'])}" data-price="{p['price']}">
<div class="p-art">
<div class="gal-main" data-gal-main data-zoomable><img src="{img}" alt="{e(p['name'])}" width="1000" height="1000" fetchpriority="high" data-gal-img></div>
<div class="gal-tools"><button type="button" data-gal-360>شوف المنتج ٣٦٠°</button><button type="button" data-gal-zoom>تكبير الصورة</button></div>
{('<div class="gal-thumbs" data-gal-thumbs>' + ''.join('<button type="button" data-thumb="' + gi + '"><img src="' + gi + '" alt="" loading="lazy"></button>' for gi in gal_of(p, 1)) + '</div>') if gal_of(p, 1) else ''}
</div>
<div class="p-info">
<span class="cat">{e(p['cat2'])}</span>
<h1>{e(p['name'])}</h1>
<p class="sub">{e(p['sub'])}</p>
{verified_specs.intro(verified_specs.record(p.get("sku"))) if verified_specs.record(p.get("sku")) else (f'<div class="p-desc-wrap"><div class="p-desc open" data-desc>{e(desc_of(p))}</div></div>' if desc_of(p) else '')}
{price_html}
{stock}
<div class="perks">
<span class="perk">{ICONS['truck']} توصيل مجاني من ١٤٩</span>
<span class="perk">{ICONS['cash']} الدفع عند الاستلام</span>
<span class="perk">{ICONS['back']} استرجاع ١٤ يوم</span>
</div>
<div class="cta-stack">
<button type="button" class="btn block cta-add" data-add data-sku="{e(p['sku'])}" data-name="{e(p['name'])}" data-price="{p['price']}" data-img="{img}" data-cat="{e(p['cat'])}">{ICONS['cart']} أضف إلى السلة <span class="cta-sub">(كمل تسوق)</span></button>
<div class="ship-nudge" data-ship-nudge hidden>
{ship_progress(0, 1)}
<a class="ship-nudge-link" href="../cart.html">روح للسلة ←</a>
</div>
</div>
</div>
</div>

{verified_specs.details(verified_specs.record(p.get('sku'))) if verified_specs.record(p.get('sku')) else specs_block(p) + '<section class="block tight"><div class="sec-head"><h2>تفاصيل المنتج</h2></div><table class="specs">' + specs_html + '</table></section>'}

<section class="block tight"><div class="sec-head"><h2>ليه تشتري من وصلها</h2></div>
<div class="why-buy">
<div class="why"><b>تدفع عند الاستلام</b><span>ما تدفع أي مبلغ قبل ما يوصلك الطلب في إيدك.</span></div>
<div class="why"><b>توصيل ٢–٥ أيام عمل</b><span>لكل مدن المملكة، والشحن ١٩ ريال — مجاني على الطلبات من ١٤٩ ريال.</span></div>
<div class="why"><b>استرجاع ١٤ يوم</b><span>لو المنتج مش زي المتوقع، رجّعه أو استبدله خلال ١٤ يوم من الاستلام.</span></div>
</div></section>

<section class="block tight"><div class="sec-head"><h2>الضمان والاسترجاع</h2></div>{trust_block()}</section>

<section class="block tight"><div style="max-width:820px"><div class="sec-head"><h2>أسئلة شائعة</h2></div>{faq_block()}</div></section>

{('<section class="block tight"><div class="sec-head"><div><h2>اشتري معاه</h2><p>منتجات من نفس القسم بتكمّل طلبك.</p></div></div><div class="grid">' + ''.join(card(x, 1) for x in cross) + '</div></section>') if cross else ''}

<section class="block tight"><div class="sec-head"><h2>العملاء شافوا كمان</h2></div>
<div class="hrow">{''.join(card(x, 1) for x in seen)}</div></section>

<section class="block tight"><div class="sec-head"><h2>قد يعجبك أيضًا</h2></div>
<div class="grid">{''.join(card(x, 1) for x in related)}</div></section>

<section class="block tight" id="quick-order"><div class="sec-head"><div><h2>اطلب الآن — الدفع عند الاستلام</h2><p>لو مستعجل: ٣ خانات بس وبنتصل فيك للتأكيد قبل الشحن.</p></div></div>
{buy_block}
</section>
</div>
'''
    if live_p:
        body += ('<div class="sticky-buy"><div class="price">%d <small>ريال</small></div>'
                 '<button type="button" class="btn sticky-add" data-add data-sku="%s" data-name="%s" data-price="%d" data-img="%s" data-cat="%s">'
                 '%s أضف إلى السلة <span class="cta-sub">(كمل تسوق)</span></button>'
                 '<div class="sticky-cart-actions" data-sticky-cart-actions hidden><a class="btn ghost keep-shopping" href="../#products">كمّل تسوق</a><a class="btn go-checkout" href="../cart.html#checkout">خلّص الطلب</a></div></div>'
                 % (p['price'], e(p['sku']), e(p['name']), p['price'], img, e(p['cat']), ICONS['cart']))
    title = f'{p["name"]} | وصلها' if live_p else f'{p["name"]} — قيد المراجعة | وصلها'
    crumb_schema = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "الرئيسية", "item": SITE},
        {"@type": "ListItem", "position": 2, "name": p['cat2'], "item": SITE + 'c/' + CATSLUG.get(p['cat2'], 'tools') + '.html'},
        {"@type": "ListItem", "position": 3, "name": p['name'], "item": SITE + 'p/' + p['slug2'] + '.html'}]}
    out = head(title, (p['sub'] or '')[:150], 'p/' + p['slug2'] + '.html', 1, og_type='product',
               extra_head='<link rel="stylesheet" href="../assets/product-cart-bar.css?v=04e4655e">\n<script defer src="../assets/product-cart-bar.js?v=380ad141"></script>\n' if live_p else '', schema={"@graph": [schema, crumb_schema, faq_schema()]})
    out = customer_styles(out, 1)
    if verified_specs.record(p.get('sku')):
        out = out.replace('</head>', verified_specs.STYLE + '</head>', 1)
    out += header(1, 'products') + '<main class="p-main">' + body + '</main>' + footer(1, customer_checkout=True)
    open(os.path.join(OUT, 'p', p['slug2'] + '.html'), 'w', encoding='utf-8').write(out)
    if p['key'] != p['slug2']:
        _tgt = p['slug2'] + '.html'
        _red = ('<!doctype html><html lang="ar"><meta charset="utf-8">'
                '<title>' + html.escape(p['name']) + '</title>'
                '<link rel="canonical" href="' + SITE + 'p/' + _tgt + '">'
                '<meta name="robots" content="noindex">'
                '<meta http-equiv="refresh" content="0;url=' + _tgt + '">'
                '<script>location.replace("' + _tgt + '")</script>'
                '<p><a href="' + _tgt + '">' + html.escape(p['name']) + '</a></p></html>')
        open(os.path.join(OUT, 'p', p['key'] + '.html'), 'w', encoding='utf-8').write(_red)

# ================================================================ cart
def build_cart():
    cart_bump_ui = ''
    _c = [x for x in live if headroom(x) >= 20]
    if _c:
        _b = pick_bump(_c[0], live, 0)
        if _b:
            cart_bump_ui = ('<label class="bump"><input type="checkbox" name="bump" data-bump-price="%d" data-bump-sku="%s" data-bump-name="%s">'
                            '<img src="%s" alt="" width="64" height="64"><span><b>ضيف «%s» بـ %d ريال</b>'
                            '<em>بدل %d ريال — يوصلك في نفس الطلب</em></span></label>'
                            % (_b['price'], e(_b['sku']), e(_b['name']), _b['img'], e(_b['name']), _b['price'], _b['was']))
    body = f'''
<div class="wrap">
<div class="sec-head" style="padding-top:28px"><div><h1 style="font-size:1.6rem">سلة التسوق</h1><p>الشحن ١٩ ريال، ومجاني على الطلبات من ١٤٩ ريال. الدفع عند الاستلام.</p></div></div>
<div class="layout-2">
<div>
{ship_progress(0)}
<div class="cart-list" data-cart-list></div>
</div>
<div class="order-box" data-cart-totals>
<h2>إتمام الطلب</h2>
<p class="hint">عبّي بياناتك ونتصل فيك للتأكيد قبل الشحن.</p>
<form id="checkout" style="scroll-margin-top:103px" data-cart-form novalidate>
<div class="field"><label for="c-name">الاسم الكامل *</label><input id="c-name" name="name" autocomplete="name" placeholder="مثال: محمد عبدالله"><span class="err">فضلًا أدخل اسمك الكامل.</span></div>
<div class="field"><label for="c-phone">رقم الجوال *</label><input id="c-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="05xxxxxxxx" dir="ltr" style="text-align:right"><span class="err">أدخل رقم جوال سعودي صحيح يبدأ بـ 05 ويتكون من 10 أرقام.</span></div>
{addr_block('c')}
<div class="field"><label for="c-coupon">كوبون الخصم</label><input id="c-coupon" name="coupon" placeholder="اختياري" dir="ltr" style="text-align:right"></div>
<div class="totals">
<div class="row"><span>المجموع</span><span data-subtotal></span></div>
<div class="row" data-discount-row style="display:none"><span>خصم الكوبون</span><span data-discount></span></div>
<div class="row"><span>الشحن</span><span class="free" data-shipping>مجاني</span></div>
<div class="row grand"><span>الإجمالي عند الاستلام</span><span data-grand></span></div>
</div>
{cart_bump_ui}
<button type="submit" class="btn block" data-label="تأكيد الطلب — الدفع عند الاستلام" style="margin-top:14px">تأكيد الطلب — الدفع عند الاستلام</button>
<div class="form-msg" role="status"></div>
<div class="pay-note">{ICONS['lock']} الشحن ١٩ ريال — ومجاني على الطلبات من ١٤٩ ريال</div>
</form>
</div>
</div></div>
'''
    out = head('سلة التسوق | وصلها', 'راجع سلتك وأكمل طلبك بالدفع عند الاستلام. الشحن ١٩ ريال ومجاني على الطلبات من ١٤٩ ريال.', 'cart.html', 0)
    out = customer_styles(out)
    out += header(0, '') + '<main>' + body + '</main>' + footer(0, customer_checkout=True)
    open(os.path.join(OUT, 'cart.html'), 'w', encoding='utf-8').write(out)


def build_track():
    body = f'''
<div class="wrap"><div class="prose" style="padding:36px 0 60px">
<h1 style="font-size:1.6rem;margin-bottom:8px">تتبع الطلب</h1>
<p class="updated">اكتب رقم الطلب اللي وصلك بعد الشراء، وتشوف حالته أول بأول.</p>
<form class="track-form" data-track-form novalidate>
<label for="tcode">رقم الطلب</label>
<div class="track-row"><input id="tcode" name="code" placeholder="WSH-123456" autocomplete="off" inputmode="text"><button class="btn" type="submit">تتبّع</button></div>
<p class="form-msg" data-track-msg></p>
</form>
<div data-track-result></div>
<h2>طلباتك من هذا الجهاز</h2>
<div data-my-orders style="margin-top:20px"></div>
<h2>بعد استلام طلبك</h2>
<p>بنتصل فيك للتأكيد، بعدها نشحنه ويصلك عادة خلال ٢–٥ أيام عمل. الدفع عند الاستلام.</p>
<p>لو عندك استفسار عن طلب قائم، <a href="contact.html">تواصل معنا</a> واذكر رقم الطلب.</p>
</div></div>
'''
    out = head('تتبع الطلب | وصلها', 'تتبع طلباتك من وصلها ومعرفة حالتها.', 'track.html', 0)
    out += header(0, 'track') + '<main>' + body + '</main>' + footer(0)
    out = out.replace('</body>', '<script src="assets/track.js?v=' + _ver(os.path.join(OUT, 'assets', 'track.js')) + '"></script></body>')
    open(os.path.join(OUT, 'track.html'), 'w', encoding='utf-8').write(out)


POLICY = {
    'contact.html': ('تواصل معنا', 'contact', 'تواصل معنا | وصلها'),
    'privacy.html': ('سياسة الخصوصية', '', 'سياسة الخصوصية | وصلها'),
    'terms.html': ('الشروط والأحكام', '', 'الشروط والأحكام | وصلها'),
    'returns.html': ('الاسترجاع والاستبدال', '', 'الاسترجاع والاستبدال | وصلها'),
    'shipping.html': ('الشحن والتوصيل', '', 'الشحن والتوصيل | وصلها'),
}


def build_contact():
    body = f'''
<div class="wrap"><div class="prose" style="padding:36px 0 60px;max-width:820px">
<h1 style="font-size:1.6rem">تواصل معنا</h1>
<p>يسعدنا خدمتك والإجابة عن أي استفسار عن منتج أو طلب أو استرجاع.</p>
<div class="contact-grid">
<div class="contact-card"><b>البريد الإلكتروني الرسمي</b><div style="margin:0 0 8px"><span>الاستفسارات العامة</span><br><a href="mailto:info@wasalha.shop"><bdi dir="ltr">info@wasalha.shop</bdi></a></div><div style="margin:0 0 8px"><span>المبيعات</span><br><a href="mailto:sales@wasalha.shop"><bdi dir="ltr">sales@wasalha.shop</bdi></a></div><div style="margin:0 0 8px"><span>إدارة المتجر</span><br><a href="mailto:ahmed@wasalha.shop"><bdi dir="ltr">ahmed@wasalha.shop</bdi></a></div><span>للاستفسارات والطلبات — نرد خلال يوم عمل.</span></div>
<div class="contact-card"><b>تتبع طلبك</b><a href="track.html">صفحة تتبع الطلب</a><br><span>راجع حالة طلبك بنفسك في أي وقت.</span></div>
<div class="contact-card"><b>ساعات الرد</b><span>يوميًا خلال ساعات العمل، ونتصل بكل عميل لتأكيد طلبه قبل الشحن.</span></div>
</div>
<h2>قبل ما تتواصل</h2>
<ul>
<li>للمتابعة السريعة: راجع حالة طلبك من <a href="track.html">صفحة تتبع الطلب</a>.</li>
<li>لأسئلة التوصيل: راجع <a href="shipping.html">صفحة الشحن والتوصيل</a>.</li>
<li>لأسئلة الاسترجاع: راجع <a href="returns.html">صفحة الاسترجاع والاستبدال</a>.</li>
</ul>
<h2>الدفع عند الاستلام</h2>
<p>ما تحتاج تدفع أي مبلغ مقدمًا. تدفع للمندوب عند استلام الطلب، بعد ما تتأكد إن المنتج وصل بحالة سليمة.</p>
</div></div>
'''
    out = head('تواصل معنا | وصلها', 'تواصل مع وصلها لأي استفسار عن منتج أو طلب أو استرجاع.', 'contact.html', 0)
    out += header(0, 'contact') + '<main>' + body + '</main>' + footer(0)
    open(os.path.join(OUT, 'contact.html'), 'w', encoding='utf-8').write(out)


SHIP_FIX = [
    ('توصيل مجاني لجميع مدن المملكة العربية السعودية، دون حد أدنى لقيمة الطلب، والسعر اللي تشوفه في صفحة المنتج هو اللي تدفعه عند الاستلام بعد خصم الكوبون إن وجد.',
     'الشحن ١٩ ريال على الطلبات الأقل من ١٤٩ ريال، ومجاني على الطلبات من ١٤٩ ريال وأعلى. رسوم الشحن تظهر لك صريحة في صفحة المنتج وفي السلة قبل تأكيد الطلب، والإجمالي اللي تشوفه هو اللي تدفعه عند الاستلام بعد خصم الكوبون إن وجد.'),
    ('توصيل مجاني', 'شحن ١٩ ريال — ومجاني من ١٤٩ ريال'),
]


def build_policy(name):
    old = open('/workspace/old-wasalha/' + name, encoding='utf-8').read()
    m = re.search(r'<main>(.*)</main>', old, re.S)
    inner = m.group(1) if m else ''
    for a, b in SHIP_FIX:
        inner = inner.replace(a, b)
    inner = inner.replace('class="block prose"', 'class="block prose"').replace('<div class="wrap">', '<div class="wrap">')
    title, active, doc_title = POLICY[name]
    out = head(doc_title, title + ' — وصلها', name, 0)
    out += header(0, active) + '<main>' + inner + '</main>' + footer(0)
    open(os.path.join(OUT, name), 'w', encoding='utf-8').write(out)


# ================================================================ category
CAT_LINE = {
    'عطور': 'عطور مختارة — شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام.',
    'ساعات': 'ساعات رجالية وذكية — شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام.',
    'إلكترونيات': 'إلكترونيات وأجهزة للاستخدام اليومي — شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام.',
    'سيارة': 'مستلزمات السيارة من شواحن وشاشات وأدوات — شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام.',
    'مطبخ': 'أدوات مطبخ وأجهزة طبخ — شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام.',
    'صحة وجمال': 'عناية شخصية وأجهزة مساج — شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام.',
    'أطفال': 'مستلزمات أطفال — شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام.',
    'أدوات': 'أدوات ومستلزمات للبيت والسيارة — شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام.',
}


def build_category(name, slug):
    items = [p for p in products if p['cat2'] == name]
    live_c = [p for p in items if p['decision'] == 'SELL']
    soon_c = [p for p in items if p['decision'] != 'SELL']
    deals = [p for p in live_c if discount(p)]
    body = f'''
{catbar(1, name)}
<div class="wrap">
<div class="sec-head" style="padding-top:28px"><div><h1 style="font-size:1.7rem">{e(name)}</h1>
<p>{CAT_LINE.get(name, '')}</p></div></div>
{'<div class="grid">' + ''.join(card(p, 1) for p in live_c) + '</div>' if live_c else '<p style="color:var(--muted)">ما فيه منتجات متاحة في القسم ده حاليًا — شوف <a href="../index.html#products" style="color:var(--green-700)">كل المنتجات</a>.</p>'}
{('<section class="block tight"><div class="sec-head"><h2>عروض في ' + e(name) + '</h2></div><div class="grid">' + ''.join(card(p, 1) for p in deals) + '</div></section>') if deals else ''}
</div>
'''
    title = f'{name} | وصلها'
    out = head(title, f'تسوّق {name} من وصلها — شحن ١٩ ريال ومجاني من ١٤٩، والدفع عند الاستلام في كل مدن المملكة.', 'c/' + slug + '.html', 1)
    out += header(1, 'products') + '<main class="p-main">' + body + '</main>' + footer(1)
    open(os.path.join(OUT, 'c', slug + '.html'), 'w', encoding='utf-8').write(out)


def build_free_shipping():
    from home_offers import OFFERS, COLLECTION_PATH, COLLECTION_TITLE, COLLECTION_DESC, collection_body, featured_skus
    featured = featured_skus(p['sku'] for p in live if p['sku'] in OFFERS and p['price'] == OFFERS[p['sku']][1])
    seen = set(featured)
    cards = []
    broken_legacy_cards = {'ws-8b1390', 'ws-24f305'}
    for p in live:
        if p['price'] > FREE_AT and p['sku'] not in seen and p['slug2'] not in broken_legacy_cards:
            cards.append(card(p, 1))
            seen.add(p['sku'])
    with open(os.path.join(OUT, 'assets', 'home-offers.css'), 'rb') as f:
        ver = hashlib.sha256(f.read()).hexdigest()[:8]
    css = f'<link rel="stylesheet" href="../assets/home-offers.css?v={ver}">'
    out = head(f'{COLLECTION_TITLE} | وصلها', COLLECTION_DESC, COLLECTION_PATH, 1, extra_head=css)
    body = catbar(1) + collection_body(''.join(cards), featured)
    out += header(1, 'products') + '<main class="p-main">' + body + '</main>' + footer(1)
    open(os.path.join(OUT, COLLECTION_PATH), 'w', encoding='utf-8').write(out)


# ================================================================ extras

# ================================================================ accounts
AUTH_PAGES = {
 'register.html': ("إنشاء حساب | وصلها", "أنشئ حسابك في وصلها — تابع طلبك واحفظ عنوانك.", '''
<div class="wrap"><div class="auth-card">
<h1>إنشاء حساب</h1>
<p class="muted">حسابك يحفظ عنوانك وطلباتك، والشراء كضيف يبقى شغال زي ما هو.</p>
<form data-register-form novalidate>
<a class="btn ghost block g-btn" href="https://wasalha-api.awn-chat-eg.workers.dev/api/account/google/start">الدخول بجوجل</a>
<div class="or-sep"><span>أو</span></div>
<div class="field"><label for="r-name">الاسم</label><input id="r-name" name="name" autocomplete="name" placeholder="مثال: محمد عبدالله"></div>
<div class="field"><label for="r-phone">رقم الجوال</label><input id="r-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="05xxxxxxxx" dir="ltr" style="text-align:right"></div>
<div class="field"><label for="r-pass">كلمة المرور</label><input id="r-pass" name="password" type="password" autocomplete="new-password" placeholder="٦ أحرف على الأقل"></div>
<button type="submit" class="btn block">إنشاء الحساب</button>
<div class="form-msg" role="status"></div>
</form>
<p class="auth-alt">عندك حساب؟ <a href="login.html">تسجيل الدخول</a></p>
</div></div>'''),
 'login.html': ("تسجيل الدخول | وصلها", "ادخل على حسابك في وصلها وتابع طلباتك.", '''
<div class="wrap"><div class="auth-card">
<h1>تسجيل الدخول</h1>
<form data-login-form novalidate>
<a class="btn ghost block g-btn" href="https://wasalha-api.awn-chat-eg.workers.dev/api/account/google/start">الدخول بجوجل</a>
<div class="or-sep"><span>أو</span></div>
<div class="field"><label for="l-phone">رقم الجوال</label><input id="l-phone" name="phone" inputmode="tel" autocomplete="username" placeholder="05xxxxxxxx" dir="ltr" style="text-align:right"></div>
<div class="field"><label for="l-pass">كلمة المرور</label><input id="l-pass" name="password" type="password" autocomplete="current-password"></div>
<button type="submit" class="btn block">دخول</button>
<div class="form-msg" role="status"></div>
</form>
<p class="auth-alt">ما عندك حساب؟ <a href="register.html">أنشئ حساب</a> · <a href="track.html">تتبع طلب بدون حساب</a></p>
</div></div>'''),
 'account.html': ("حسابي | وصلها", "بياناتك وطلباتك وعناوينك في وصلها.", '''
<div class="wrap"><div class="auth-card">
<h1>حسابي</h1>
<div data-account><div class="acc-tabs" role="tablist">
<button type="button" class="acc-tab is-on" data-acc-tab="orders" role="tab">طلباتي</button>
<button type="button" class="acc-tab" data-acc-tab="profile" role="tab">بياناتي</button>
<button type="button" class="acc-tab" data-acc-tab="addr" role="tab">عنواني</button>
</div>
<div data-acc-body class="acc-body"><div class="acc-pane is-on" data-acc-pane="orders"><p class="muted">جارٍ التحميل…</p></div><div class="acc-pane" data-acc-pane="profile"></div><div class="acc-pane" data-acc-pane="addr"></div></div>
<div class="acc-links"><a class="btn ghost" href="profile.html">ملفي الشخصي</a><a class="btn ghost" href="track.html">طلباتي وتتبعها</a>
<button type="button" class="btn ghost" data-logout>تسجيل خروج</button></div></div>
</div></div>'''),
}


PROFILE_BODY = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'profile_body.html'), encoding='utf-8').read()
AUTH_PAGES['profile.html'] = ("ملفي الشخصي | وصلها", "صورتك وبياناتك وعناوينك في وصلها.", PROFILE_BODY)


def build_auth():
    for fn, (title, desc, body) in AUTH_PAGES.items():
        out = head(title, desc, fn, 0)
        out += header(0, '') + '<main>' + body + '</main>' + footer(0)
        _authv = _ver(os.path.join(OUT, 'assets', 'auth.js'))
        extra = ''
        if fn == 'profile.html':
            out = customer_styles(out)
            extra = '<script>window.SA_REGIONS=' + REGIONS_JSON + ';</script>'
            extra += '<script src="assets/profile.js?v=' + _ver(os.path.join(OUT, 'assets', 'profile.js')) + '" defer></script>'
        out = out.replace('</body>', '<script src="assets/auth.js?v=' + _authv + '" defer></script>' + extra + '</body>')
        open(os.path.join(OUT, fn), 'w', encoding='utf-8').write(out)


def build_thanks():
    body = '''
<div class="wrap"><div class="thanks">
<div class="thanks-mark">✓</div>
<h1>تم استلام طلبك</h1>
<p class="thanks-code">رقم الطلب: <b dir="ltr" data-thanks-code>—</b></p>
<div class="thanks-summary" data-thanks-summary hidden></div>
<p>بنتصل فيك على نفس الرقم للتأكيد قبل الشحن، والدفع عند الاستلام.</p>
<div class="thanks-offer" data-thanks-offer hidden>
<b>هدية لطلبك الجاي</b>
<p>كود <b dir="ltr">SHIP19</b> يشيل عنك الشحن على طلبك الجاي، <span data-thanks-left>٦٠</span> دقيقة من الآن.</p>
<button type="button" class="btn ghost" data-copy="SHIP19">انسخ الكود</button>
</div>
<div class="thanks-actions"><a class="btn" href="index.html#products">كمّل تسوّق</a>
<a class="btn ghost" href="track.html">تتبع طلبك</a></div>
</div></div>
'''
    out = head('تم استلام طلبك | وصلها', 'طلبك وصل وصلها وبنكلمك للتأكيد قبل الشحن.', 'thanks.html', 0)
    out += header(0, '') + '<main>' + body + '</main>' + footer(0)
    open(os.path.join(OUT, 'thanks.html'), 'w', encoding='utf-8').write(out)


def build_sitemap():
    urls = ['', 'cart.html', 'thanks.html', 'track.html', 'contact.html', 'privacy.html', 'terms.html', 'returns.html', 'shipping.html']
    from home_offers import COLLECTION_PATH
    urls += ['c/' + slug + '.html' for _n, slug in CATS] + [COLLECTION_PATH]
    urls += ['p/' + p['slug2'] + '.html' for p in live]
    body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    for u in urls:
        body += f'  <url><loc>{SITE}{u}</loc><changefreq>weekly</changefreq></url>\n'
    body += '</urlset>\n'
    open(os.path.join(OUT, 'sitemap.xml'), 'w', encoding='utf-8').write(body)
    llms = ['# وصلها — متجر سعودي', '',
            '> متجر إلكتروني سعودي للمنتجات العملية، شحن ١٩ ريال ومجاني من ١٤٩ لكل مدن المملكة، والدفع عند الاستلام.', '',
            '## الصفحات', '', f'- [الرئيسية]({SITE}) — كل المنتجات المتاحة']
    for c, slug in CATS:
        llms.append(f'- [قسم {c}]({SITE}c/{slug}.html)')
    llms += ['', '## المنتجات المتاحة', '']
    for p in live:
        llms.append(f'- [{p["name"]}]({SITE}p/{p["slug2"]}.html) — {p["price"]:.0f} ريال، شحن ١٩ ريال (مجاني من ١٤٩)، دفع عند الاستلام')
    llms += ['', '## معلومات المتجر', '',
             '- الشحن: ١٩ ريال على الطلبات الأقل من ١٤٩ ريال، ومجاني من ١٤٩ ريال وأعلى، ٢–٥ أيام عمل.',
             '- الدفع: عند الاستلام (COD) — لا دفع مقدم.',
             '- الاسترجاع: ١٤ يومًا من الاستلام للمنتج بحالته الأصلية.',
             f'- التواصل: {SITE}contact.html', '']
    open(os.path.join(OUT, 'llms.txt'), 'w', encoding='utf-8').write('\n'.join(llms))
    open(os.path.join(OUT, 'robots.txt'), 'w', encoding='utf-8').write(
        'User-agent: *\nAllow: /\nDisallow: /p/*.html$ \n' .replace('Disallow: /p/*.html$ \n', '') +
        f'Sitemap: {SITE}sitemap.xml\n')


def main():
    os.makedirs(os.path.join(OUT, 'p'), exist_ok=True)
    os.makedirs(os.path.join(OUT, 'c'), exist_ok=True)
    build_home()
    for p in live:
        build_product(p)
    build_cart()
    build_track()
    build_thanks()
    build_auth()
    for name in POLICY:
        if name == 'contact.html':
            build_contact()
        else:
            build_policy(name)
    for name, slug in CATS:
        build_category(name, slug)
    build_free_shipping()
    build_sitemap()
    from recommendations import build as add_recommendations
    add_recommendations()
    print('live:', [(p['sku'], p['price'], p['old_price'], p['comp']) for p in live])
    print('soon:', [p['sku'] for p in soon])
    print('repriced:', len(REPRICED))
    for k, a, b in REPRICED:
        print('  %-14s %5s -> %5s' % (k, a, b))
    print('total pages:', len(products) + 8)


if __name__ == '__main__':
    main()


# وصف عربي قصير لكل منتج (مكتوب من بيانات المورد، بدون أرقام أو ادعاءات مش موجودة)
try:
    DESC = json.load(open(os.path.join(ROOT, 'descriptions.json'), encoding='utf-8'))
except Exception:
    DESC = {}
for _p in products:
    _p['desc_ar'] = DESC.get(_p['key']) or ''

# ضمان وجود المعرّف العام لكل منتج
for _p in products:
    if not _p.get('slug2'):
        _p['pubid'] = 'WS-' + hashlib.md5(str(_p.get('sku') or _p.get('key')).encode('utf-8')).hexdigest()[:6].upper()
        _p['slug2'] = _p['pubid'].lower()

# دمج الأوصاف الموثّقة الجاية من وكيل الإثراء (CSV مفتاحه المعرّف العام WS-XXXXXX)
try:
    import csv as _csv
    _csvp = os.path.join(ROOT, 'descriptions_supplier.csv')
    if os.path.exists(_csvp):
        _by_pub = {}
        with open(_csvp, encoding='utf-8') as _cf:
            for _row in _csv.DictReader(_cf):
                _pid = (_row.get('sku') or '').strip().upper()
                _tx = (_row.get('description_ar') or '').strip()
                if _pid and _tx:
                    _by_pub[_pid] = _tx
        _added = 0
        for _p in products:
            _tx = _by_pub.get(str(_p.get('pubid', '')).upper())
            if _tx and not _p.get('desc_ar'):
                _p['desc_ar'] = _tx
                DESC[_p['key']] = _tx
                _added += 1
        print('descriptions merged:', _added, 'of', len(_by_pub))
        try:
            json.dump(DESC, open(os.path.join(ROOT, 'descriptions.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        except Exception:
            pass
except Exception as _e:
    print('desc merge failed:', _e)

# snapshot للمنتجات المعروضة فعلًا (بعد فلتر الصور) — بيستخدمه تقرير الجرد اليومي
try:
    _seen = set()
    _dump = []
    for _p in _keep:
        if _p['sku'] in _seen:
            continue
        _seen.add(_p['sku'])
        _dump.append({'sku': _p['sku'], 'price': _p['price'], 'stock': _p.get('stock'),
                      'vendor': _p.get('vendor') or 'ksadrop'})
    json.dump(_dump, open(os.path.join(ROOT, 'live.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('live.json:', len(_dump))
except Exception as _e:
    print('live.json dump failed:', _e)


# تصحيحات النصوص من ملف تدقيق الكلام — آخر خطوة، على كل الصفحات المبنية
try:
    _cf2 = json.load(open(os.path.join(ROOT, 'copy_fixes.json'), encoding='utf-8'))
    _pairs = [(_a, _b) for _a, _b in (_cf2.get('texts') or []) if _a and _b]
    _dial = [(_a, _b) for _a, _b in (_cf2.get('dialect') or []) if _a and _b]
    _files = 0
    _hits = 0
    for _root, _dirs, _fs in os.walk(OUT):
        if '_qa' in _root or '_build' in _root:
            continue
        for _fn in _fs:
            if not _fn.endswith('.html'):
                continue
            _fp = os.path.join(_root, _fn)
            _txt = open(_fp, encoding='utf-8').read()
            _orig = _txt
            for _a, _b in _pairs:
                if _a in _txt:
                    _hits += _txt.count(_a)
                    _txt = _txt.replace(_a, _b)
            for _a, _b in _dial:
                if _a in _txt:
                    _hits += _txt.count(_a)
                    _txt = _txt.replace(_a, _b)
            if _txt != _orig:
                open(_fp, 'w', encoding='utf-8').write(_txt)
                _files += 1
    print('copy fixes applied:', _hits, 'in', _files, 'files')
except Exception as _e:
    print('copy fixes skipped:', _e)


# كتالوج المساعد + ملف أسعار الكتالوج بيتولّدوا مع كل بناء
try:
    import subprocess
    subprocess.run([sys.executable, os.path.join(ROOT, 'make_ai_catalog.py')], check=False)
except Exception as _e:
    print('ai catalog skipped:', _e)
