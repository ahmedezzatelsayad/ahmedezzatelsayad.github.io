# -*- coding: utf-8 -*-
"""وصلها — static store builder.
Reads the product catalogue (catalog.json), applies the pricing rule, and writes
the storefront into ./wasalha/.

Pricing rule (from main):
    net(r) = (1-r)*(P - C) - 30 (shipping) - 19 (ad) - 10*r (returns)
    require net(0.25) >= 15  and  net(0.15) >= 30, and P <= cheapest competitor.
"""
import json, os, re, math, shutil, html

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(ROOT)                     # .../wasalha
CAT = json.load(open('/workspace/catalog.json', encoding='utf-8'))
IMG_SRC = '/workspace/newimg'
SITE = 'https://ahmedezzatelsayad.github.io/wasalha/'

SHIP, AD, RET = 30.0, 11.0, 10.0
R1, R2 = 0.25, 0.15
MIN1, MIN2 = 10.0, 20.0


def net(P, C, r):
    return (1 - r) * (P - C) - SHIP - AD - RET * r


def p_floor(C):
    """Smallest price that still nets MIN1 at the 25% return scenario."""
    return C + (MIN1 + SHIP + AD + RET * R1) / (1 - R1)


def p_target(C):
    """Price that reaches the higher target (MIN2) at the 15% scenario."""
    return C + (MIN2 + SHIP + AD + RET * R2) / (1 - R2)


def p_min(C):
    return min(p_floor(C), p_target(C))


LADDER = [99,109,119,129,139,149,169,179,189,199,219,239,259,279,299,329,349,379,399,449,499,549,599,699,799]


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
    floor = p_floor(C)
    target = max(p_target(C), p_floor(C))
    if comp is None:
        return 'REVIEW', 'no_competitor', None
    cap = comp - 1
    if floor > cap:
        floor_b = C + (5 + SHIP + AD + RET * R2) / (1 - R2)
        if floor_b <= cap:
            return 'SELL', 'tierB', nice_price(floor_b, cap)
        return 'REVIEW', 'margin', None
    need = target if target <= cap else floor
    price = nice_price(max(need, min(p['old_price'] or need, cap)), cap)
    if price is None:
        return 'REVIEW', 'no_fit', None
    return 'SELL', ('tierB' if need == floor and target > cap else 'ok'), price


CATMAP = {
    'عطور': 'عطور', 'ساعات': 'ساعات', 'إلكترونيات': 'إلكترونيات', 'صوت وسماعات': 'إلكترونيات',
    'سيارة': 'سيارة', 'مطبوخ': 'مطبوخ', 'مطبخ': 'مطبخ', 'منزل': 'أدوات', 'منتجات متنوعة': 'أدوات',
    'عناية شخصية': 'صحة وجمال', 'أطفال ولعب': 'أطفال',
}
CATS = [('عطور', 'perfumes'), ('ساعات', 'watches'), ('إلكترونيات', 'electronics'), ('سيارة', 'car'),
        ('مطبخ', 'kitchen'), ('صحة وجمال', 'beauty'), ('أطفال', 'kids'), ('أدوات', 'tools')]
CATSLUG = dict(CATS)

products = CAT['products']
COMP_OVERRIDE = {'KSA-256': 277.0, 'KSA-205': 140.0, 'KSA-162': 379.0}
for p in products:
    if p['sku'] in COMP_OVERRIDE:
        p['comp'] = COMP_OVERRIDE[p['sku']]
try:
    EXTRA = json.load(open(os.path.join(ROOT, 'extra.json'), encoding='utf-8'))
except Exception:
    EXTRA = []
_idx = {p['sku']: i for i, p in enumerate(products)}
for _e in EXTRA:
    i = _idx.get(_e['sku'])
    if i is None:
        _idx[_e['sku']] = len(products)
        products.append(_e)
    elif _e.get('price'):
        products[i].update({k: _e[k] for k in ('price', 'decision', 'reason', 'comp', 'C', 'imgfile', 'name') if _e.get(k)})

for p in products:
    p['cat2'] = CATMAP.get(p['cat']) or (p['cat'] if p['cat'] in CATSLUG else 'أدوات')
    if p.get('price') is None:
        d, r, pr = decide(p)
        p['decision'], p['reason'], p['price'] = d, r, (pr if pr else p.get('old_price'))
        if p['decision'] == 'SELL' and p['price'] is None:
            p['decision'] = 'REVIEW'
    p['decision'], p['reason'], p['price'] = decide(p)
    if p['price'] is None:
        p['price'] = p['old_price']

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


def e(s):
    return html.escape(s or '', quote=True)


def img_url(p, depth=0):
    if not p.get('imgfile'):
        return ''
    return ('../' if depth else '') + 'assets/img/' + p['imgfile']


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
    'lock': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
}

LOGO_SVG = open(os.path.join(OUT, 'assets', 'logo.svg'), encoding='utf-8').read()
LOGO_INLINE = re.sub(r'^<svg[^>]*>', '<svg class="logo-mark" width="108" height="56" viewBox="0 0 108.4 56" aria-hidden="true">', LOGO_SVG, count=1)
# drop xml decl if any and keep gradient ids unique per page
LOGO_INLINE = LOGO_INLINE.replace('id="g"', 'id="lg"').replace('url(#g)', 'url(#lg)')


def head(title, desc, path, depth=0, extra_head='', og_type='website', schema=None):
    pre = '../' if depth else ''
    org = {
        "@context": "https://schema.org", "@type": "Organization",
        "name": "وصلها", "alternateName": "Wassalha Store", "url": SITE,
        "logo": SITE + "assets/logo.svg", "image": SITE + "assets/og.png",
        "description": "متجر سعودي للمنتجات العملية بتوصيل مجاني ودفع عند الاستلام.",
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
{schema_html}{extra_head}</head>
<body class="{'has-sticky' if depth else ''}">
<div class="topbar">توصيل <b>مجاني</b> لكل مدن المملكة<span class="dot">·</span>الدفع عند الاستلام<span class="dot">·</span>استرجاع ١٤ يوم</div>
'''


def header(depth=0, active=''):
    pre = '../' if depth else ''
    def a(href, label, key):
        cls = ' class="active"' if key == active else ''
        return f'<a href="{pre}{href}"{cls}>{label}</a>'
    return f'''<header class="site"><div class="wrap header-in">
<a class="logo" href="{pre}index.html" aria-label="وصلها — الصفحة الرئيسية">{LOGO_INLINE}</a>
<nav class="main" aria-label="التنقل الرئيسي">
{a('index.html','الرئيسية','home')}
{a('index.html#products','المنتجات','products')}
{a('track.html','تتبع الطلب','track')}
{a('contact.html','تواصل معنا','contact')}
</nav>
<div class="head-actions">
<a class="icon-btn" href="{pre}cart.html" aria-label="سلة التسوق">{ICONS['cart']}<span class="cart-count" style="display:none">0</span></a>
<button class="icon-btn burger" aria-label="القائمة">{ICONS['burger']}</button>
</div>
</div></header>
'''


def footer(depth=0):
    pre = '../' if depth else ''
    return f'''<footer class="site"><div class="wrap">
<div class="footer-in">
<div>
<a class="logo" href="{pre}index.html" style="color:#fff">{LOGO_INLINE}</a>
<p>متجر سعودي يوصّل منتجات عملية مختارة بعناية، بتوصيل مجاني ودفع عند الاستلام في كل مدن المملكة.</p>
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
<div style="border-top:1px solid rgba(255,255,255,.12);padding:18px 0;display:flex;gap:14px;flex-wrap:wrap;align-items:center;justify-content:space-between">
<span class="cod-badge" style="background:rgba(255,255,255,.08);color:#DFF0EA">{ICONS['cash']} الدفع عند الاستلام متاح على كل الطلبات</span>
<span style="font-size:.85rem;color:#A9C6BC">للتواصل: <a href="mailto:ahmedezzatelsayad@gmail.com" style="color:#fff" dir="ltr">ahmedezzatelsayad@gmail.com</a></span>
</div>
<div class="copyright">© 2026 وصلها — جميع الحقوق محفوظة · الدفع عند الاستلام · توصيل مجاني داخل المملكة العربية السعودية</div>
</div></footer>
<script src="{pre}assets/app.js?v={JSV}" defer></script>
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
            f'<a class="catbar-link gold" href="{pre}index.html#soon">قريبًا</a></div></nav>')


def card(p, depth=0):
    pre = '../' if depth else ''
    d = discount(p)
    tags = ''
    if d:
        tags += f'<span class="tag off">خصم {d}٪</span>'
    if p['decision'] != 'SELL':
        tags += '<span class="tag soon">قيد المراجعة</span>'
    img = img_url(p, depth)
    img_html = (f'<img src="{img}" alt="{e(p["name"])}" loading="lazy" decoding="async" width="600" height="600">'
                if img else '')
    if p['decision'] == 'SELL':
        action = (f'<a class="btn" href="{pre}p/{p["key"]}.html">اطلب الآن</a>'
                  f'<button class="add-btn" data-add data-sku="{e(p["sku"])}" data-name="{e(p["name"])}" '
                  f'data-price="{p["price"]}" data-img="{img}" data-cat="{e(p["cat"])}" aria-label="أضف للسلة">{ICONS["cart"]}</button>')
        price_html = price_row(p)
    else:
        action = f'<a class="btn ghost" href="{pre}p/{p["key"]}.html">التفاصيل</a>'
        price_html = '<div class="price-row"><span class="meta" style="font-weight:600;color:var(--muted)">قيد التسعير والمراجعة</span></div>'
    return f'''<article class="card" data-cat="{e(p['cat2'])}" data-search="{e(p['name'] + ' ' + p['cat'] + ' ' + (p['sku'] or ''))}">
<a href="{pre}p/{p['key']}.html" aria-label="{e(p['name'])}"><div class="art">{img_html}<div class="tags">{tags}</div></div></a>
<div class="body">
<span class="cat">{e(p['cat'])}</span>
<h3><a href="{pre}p/{p['key']}.html">{e(p['name'])}</a></h3>
<div class="meta"><span>توصيل مجاني</span><span>·</span><span>دفع عند الاستلام</span></div>
<div class="foot">{price_html}<div class="actions">{action}</div></div>
</div></article>'''


def soon_card(p, depth=0):
    pre = '../' if depth else ''
    img = img_url(p, depth)
    return (f'<a class="soon-card" href="{pre}p/{p["key"]}.html"><img src="{img}" alt="" loading="lazy" width="112" height="112">'
            f'<div><b>{e(p["name"])}</b><span>قريبًا</span></div></a>') if img else ''


FAQ = [
    ('كم مدة التوصيل؟ وهل هو مجاني فعلًا؟',
     'التوصيل مجاني لكل مدن المملكة بدون حد أدنى. بعد ما نتصل فيك ونأكد الطلب، يوصلك عادة خلال ٢–٥ أيام عمل حسب مدينتك، وبنبلغك بأي تحديث.'),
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
        ('truck', 'توصيل مجاني', 'لكل مدن المملكة بدون حد أدنى.'),
        ('cash', 'الدفع عند الاستلام', 'ما تدفع إلا لما يوصلك طلبك.'),
        ('back', 'استرجاع ١٤ يوم', 'استرجاع أو استبدال بدون تعقيد.'),
        ('shield', 'فحص قبل الشحن', 'نفحص كل طلب قبل التغليف.'),
    ]
    return '<div class="trust">' + ''.join(
        f'<div class="t">{ICONS[i]}<div><b>{t}</b><span>{s}</span></div></div>' for i, t, s in items) + '</div>'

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
    hero = live[0] if live else products[0]
    cats = []
    for p in live + soon:
        if p.get('cat2') and p['cat2'] not in cats:
            cats.append(p['cat2'])
    chips = '<button class="chip active" data-cat="الكل">الكل</button>' + ''.join(
        f'<button class="chip" data-cat="{e(c)}">{e(c)}</button>' for c in cats)
    deals = [p for p in live if discount(p)] or live
    best, best_title, best_sub = bestsellers()
    body = f'''
{catbar(0)}

<section class="hero"><div class="wrap hero-in">
<div class="hero-copy">
<span class="kicker"><span class="pip"></span>وصلها · السعودية · دفع عند الاستلام</span>
<h1>{e(hero['name'])}</h1>
<p class="lede">منتجات نختارها ونفحصها قبل الشحن، وتوصلك لباب بيتك في أي مدينة بالمملكة — بدون رسوم توصيل وبدون دفع مقدم.</p>
{price_row(hero)}
<div class="hero-cta">
<a class="btn" href="p/{hero['key']}.html">اطلب الآن</a>
<a class="btn ghost" href="#products">تصفح المنتجات</a>
</div>
<div class="hero-points">
<span>{ICONS['truck']} توصيل مجاني</span>
<span>{ICONS['cash']} الدفع عند الاستلام</span>
<span>{ICONS['back']} استرجاع ١٤ يوم</span>
</div>
</div>
<div class="hero-art"><div class="frame"><img src="{img_url(hero)}" alt="{e(hero['name'])}" width="800" height="800" fetchpriority="high"></div>
<div class="hero-badge"><span class="gold-dot"></span>فحص قبل الشحن + ضمان استرجاع</div></div>
</div></section>

<div class="wrap">{trust_block()}</div>

<section class="block tight" id="products"><div class="wrap">
<div class="sec-head"><div><h2>عروض اليوم</h2><p>منتجات متوفرة الآن، بأسعار أقل من السوق السعودي.</p></div>
<a class="more" href="#products">شوف الكل ←</a></div>
<div class="shop-layout">
<aside class="filters" aria-label="تصفية النتائج">
<h3>تصفية</h3>
<div class="filter-group"><b>القسم</b>{''.join(f'<label class="fopt"><input type="radio" name="fcat" value="{e(c)}"><span>{e(c)}</span></label>' for c in ['الكل']+cats)}</div>
<div class="filter-group"><b>السعر</b><label class="fopt"><input type="radio" name="fprice" value="all" checked><span>كل الأسعار</span></label>
<label class="fopt"><input type="radio" name="fprice" value="0-150"><span>أقل من ١٥٠ ريال</span></label>
<label class="fopt"><input type="radio" name="fprice" value="150-300"><span>١٥٠ – ٣٠٠ ريال</span></label></div>
</aside>
<div class="shop-main">
<div class="search-row">
<label class="search-box">{ICONS['search']}<input id="product-search" type="search" placeholder="ابحث عن منتج… مثال: شاشة سيارة" aria-label="بحث في المنتجات"></label>
<span class="result-count" id="result-count"></span>
</div>
<div class="chips" aria-label="أقسام">{chips}</div>
<div class="grid" id="product-grid">{''.join(card(p) for p in deals + [x for x in live if x not in deals])}
<div class="empty-msg">ما لقينا منتج بالبحث ده. جرّب كلمة تانية.</div></div>
</div></div>
</div></section>

<section class="block tight"><div class="wrap">
<div class="sec-head"><div><h2>{best_title}</h2><p>{best_sub}</p></div></div>
<div class="grid">{''.join(card(p) for p in best)}</div>
</div></section>

<section class="block tight" id="soon"><div class="wrap">
<div class="sec-head"><div><h2>قريبًا في وصلها</h2><p>منتجات شغالين عليها الآن — بنراجع سعرها ومخزونها قبل ما تنزل للبيع.</p></div></div>
<div class="soon-grid">{''.join(soon_card(p) for p in soon)}</div>
</div></section>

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
        "description": "متجر سعودي للمنتجات العملية بتوصيل مجاني ودفع عند الاستلام.",
        "areaServed": "SA", "currenciesAccepted": "SAR",
        "paymentAccepted": "Cash on Delivery",
    }
    out = head('وصلها — منتجات مختارة بتوصيل مجاني ودفع عند الاستلام',
               'وصلها: منتجات عملية مختارة بتوصيل مجاني لكل مدن المملكة والدفع عند الاستلام. اطلب في دقيقة، وادفع لما يوصلك.',
               '', 0, schema={"@graph": [schema, faq_schema()]})
    out += header(0, 'home') + '<main>' + body + '</main>' + footer(0)
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(out)


# ================================================================ product
def build_product(p):
    live_p = p['decision'] == 'SELL'
    specs = [(k, v) for k, v in p['specs'] if k != 'السعر']
    specs_html = ''.join(f'<tr><th>{e(k)}</th><td>{e(v)}</td></tr>' for k, v in specs)
    specs_html += '<tr><th>التوصيل</th><td>مجاني لكل مدن المملكة</td></tr><tr><th>الدفع</th><td>عند الاستلام</td></tr>'
    img = img_url(p, 1)
    related = [x for x in live if x['key'] != p['key']][:3]
    if len(related) < 3:
        related += [x for x in soon if x['key'] != p['key']][:3 - len(related)]

    if live_p:
        buy_block = f'''
<div class="order-box" id="order">
<h2>اطلب الآن — الدفع عند الاستلام</h2>
<p class="hint">٣ خانات بس: اسمك، جوالك، وعنوانك. بنتصل فيك للتأكيد قبل الشحن.</p>
<form data-order-form data-sku="{e(p['sku'])}" data-name="{e(p['name'])}" data-price="{p['price']}" data-track-href="../track.html" novalidate>
<div class="f-row">
<div class="field"><label for="f-name">الاسم الكامل *</label><input id="f-name" name="name" autocomplete="name" placeholder="مثال: محمد عبدالله"><span class="err">فضلًا أدخل اسمك الكامل.</span></div>
<div class="field"><label for="f-phone">رقم الجوال *</label><input id="f-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="05xxxxxxxx" dir="ltr" style="text-align:right"><span class="err">أدخل رقم جوال سعودي صحيح يبدأ بـ 05 ويتكون من 10 أرقام.</span></div>
</div>
<div class="f-row">
<div class="field"><label for="f-city">المدينة *</label><input id="f-city" name="city" placeholder="مثال: الرياض"><span class="err">فضلًا أدخل المدينة.</span></div>
<div class="field"><label>الكمية</label><div class="qty"><button type="button" data-step="down" aria-label="إنقاص">−</button><input name="qty" value="1" inputmode="numeric" aria-label="الكمية"><button type="button" data-step="up" aria-label="زيادة">+</button></div></div>
</div>
<div class="field"><label for="f-address">العنوان بالتفصيل *</label><input id="f-address" name="address" autocomplete="street-address" placeholder="الحي، الشارع، أقرب معلم"><span class="err">فضلًا أدخل عنوانًا واضحًا للتوصيل.</span></div>
<div class="field"><label for="f-coupon">كوبون الخصم (اختياري)</label><input id="f-coupon" name="coupon" placeholder="أدخل كود الخصم إن وجد" dir="ltr" style="text-align:right"><span class="coupon-msg"></span></div>
<div class="totals">
<div class="row"><span>المجموع</span><span data-subtotal></span></div>
<div class="row" data-discount-row style="display:none"><span>خصم الكوبون</span><span data-discount></span></div>
<div class="row"><span>التوصيل</span><span class="free">مجاني</span></div>
<div class="row grand"><span>الإجمالي عند الاستلام</span><span data-grand></span></div>
</div>
<button type="submit" class="btn block" data-label="اطلب الآن — الدفع عند الاستلام" style="margin-top:14px">اطلب الآن — الدفع عند الاستلام</button>
<div class="form-msg" role="status"></div>
<div class="pay-note">{ICONS['lock']} بياناتك تستخدم لتأكيد الطلب وتوصيله فقط</div>
</form>
<div style="text-align:center;margin-top:10px"><button class="btn ghost" style="font-size:.85rem;padding:9px 18px" data-add data-sku="{e(p['sku'])}" data-name="{e(p['name'])}" data-price="{p['price']}" data-img="{img}" data-cat="{e(p['cat'])}">{ICONS['cart']} أضف للسلة بدل الطلب السريع</button></div>
</div>'''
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
        "name": p['name'], "sku": p['sku'], "category": p['cat'],
        "image": [SITE + img_url(p)] if p.get('imgfile') else [],
        "description": p['sub'], "brand": {"@type": "Brand", "name": "وصلها"},
        "offers": {
            "@type": "Offer", "priceCurrency": "SAR", "price": f"{(p['price'] or 0):.0f}",
            "availability": "https://schema.org/InStock" if live_p else "https://schema.org/PreOrder",
            "url": SITE + 'p/' + p['key'] + '.html',
            "seller": {"@type": "Organization", "name": "وصلها"},
        },
    }
    body = f'''
{catbar(1, p['cat2'])}
<div class="wrap">
<nav class="crumb"><a href="../index.html">الرئيسية</a><span class="sep">›</span><a href="../index.html#products">{e(p['cat'])}</a><span class="sep">›</span><span>{e(p['name'])}</span></nav>
<div class="p-hero" data-view-content data-sku="{e(p['sku'])}" data-name="{e(p['name'])}" data-price="{p['price']}">
<div class="p-info">
<span class="cat">{e(p['cat'])}</span>
<h1>{e(p['name'])}</h1>
<p class="sub">{e(p['sub'])}</p>
{price_html}
{stock}
<div class="perks">
<span class="perk">{ICONS['truck']} توصيل مجاني</span>
<span class="perk">{ICONS['cash']} الدفع عند الاستلام</span>
<span class="perk">{ICONS['back']} استرجاع ١٤ يوم</span>
</div>
{buy_block}
</div>
<div class="p-art"><img src="{img}" alt="{e(p['name'])}" width="800" height="800" fetchpriority="high"></div>
</div>

<section class="block tight"><div class="sec-head"><h2>تفاصيل المنتج</h2></div>
<table class="specs">{specs_html}</table></section>

<section class="block tight"><div class="sec-head"><h2>الضمان والاسترجاع</h2></div>{trust_block()}</section>

<section class="block tight"><div style="max-width:820px"><div class="sec-head"><h2>أسئلة شائعة</h2></div>{faq_block()}</div></section>

<section class="block tight"><div class="sec-head"><h2>قد يعجبك أيضًا</h2></div>
<div class="grid">{''.join(card(x, 1) for x in related)}</div></section>
</div>
'''
    if live_p:
        body += f'<div class="sticky-buy"><div class="price">{p["price"]:.0f} <small>ريال</small></div><a class="btn" href="#order">اطلب الآن</a></div>'
    title = f'{p["name"]} | وصلها' if live_p else f'{p["name"]} — قيد المراجعة | وصلها'
    crumb_schema = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "الرئيسية", "item": SITE},
        {"@type": "ListItem", "position": 2, "name": p['cat2'], "item": SITE + 'c/' + CATSLUG.get(p['cat2'], 'tools') + '.html'},
        {"@type": "ListItem", "position": 3, "name": p['name'], "item": SITE + 'p/' + p['key'] + '.html'}]}
    out = head(title, (p['sub'] or '')[:150], 'p/' + p['key'] + '.html', 1, og_type='product',
               schema={"@graph": [schema, crumb_schema, faq_schema()]})
    out += header(1, 'products') + '<main>' + body + '</main>' + footer(1)
    open(os.path.join(OUT, 'p', p['key'] + '.html'), 'w', encoding='utf-8').write(out)

# ================================================================ cart
def build_cart():
    body = f'''
<div class="wrap">
<div class="sec-head" style="padding-top:28px"><div><h1 style="font-size:1.6rem">سلة التسوق</h1><p>التوصيل مجاني، والدفع عند الاستلام.</p></div></div>
<div class="layout-2">
<div>
<div class="cart-list" data-cart-list></div>
</div>
<div class="order-box" data-cart-totals>
<h2>إتمام الطلب</h2>
<p class="hint">عبّي بياناتك ونتصل فيك للتأكيد قبل الشحن.</p>
<form data-cart-form novalidate>
<div class="field"><label for="c-name">الاسم الكامل *</label><input id="c-name" name="name" autocomplete="name" placeholder="مثال: محمد عبدالله"><span class="err">فضلًا أدخل اسمك الكامل.</span></div>
<div class="field"><label for="c-phone">رقم الجوال *</label><input id="c-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="05xxxxxxxx" dir="ltr" style="text-align:right"><span class="err">أدخل رقم جوال سعودي صحيح يبدأ بـ 05 ويتكون من 10 أرقام.</span></div>
<div class="f-row">
<div class="field"><label for="c-city">المدينة *</label><input id="c-city" name="city" placeholder="مثال: الرياض"><span class="err">فضلًا أدخل المدينة.</span></div>
<div class="field"><label for="c-coupon">كوبون الخصم</label><input id="c-coupon" name="coupon" placeholder="اختياري" dir="ltr" style="text-align:right"></div>
</div>
<div class="field"><label for="c-address">العنوان بالتفصيل *</label><input id="c-address" name="address" autocomplete="street-address" placeholder="الحي، الشارع، أقرب معلم"><span class="err">فضلًا أدخل عنوانًا واضحًا للتوصيل.</span></div>
<div class="totals">
<div class="row"><span>المجموع</span><span data-subtotal></span></div>
<div class="row" data-discount-row style="display:none"><span>خصم الكوبون</span><span data-discount></span></div>
<div class="row"><span>التوصيل</span><span class="free">مجاني</span></div>
<div class="row grand"><span>الإجمالي عند الاستلام</span><span data-grand></span></div>
</div>
<button type="submit" class="btn block" data-label="تأكيد الطلب — الدفع عند الاستلام" style="margin-top:14px">تأكيد الطلب — الدفع عند الاستلام</button>
<div class="form-msg" role="status"></div>
<div class="pay-note">{ICONS['lock']} بياناتك تستخدم لتأكيد الطلب وتوصيله فقط</div>
</form>
</div>
</div></div>
'''
    out = head('سلة التسوق | وصلها', 'راجع سلتك وأكمل طلبك بالدفع عند الاستلام مع توصيل مجاني.', 'cart.html', 0)
    out += header(0, '') + '<main>' + body + '</main>' + footer(0)
    open(os.path.join(OUT, 'cart.html'), 'w', encoding='utf-8').write(out)


def build_track():
    body = f'''
<div class="wrap"><div class="prose" style="padding:36px 0 60px">
<h1 style="font-size:1.6rem;margin-bottom:8px">تتبع الطلب</h1>
<p class="updated">طلباتك اللي سويتها من هذا الجهاز تظهر هنا مع حالتها.</p>
<div data-my-orders style="margin-top:20px"></div>
<h2>بعد استلام طلبك</h2>
<p>بنتصل فيك للتأكيد، بعدها نشحنه ويصلك عادة خلال ٢–٥ أيام عمل. الدفع عند الاستلام.</p>
<p>لو عندك استفسار عن طلب قائم، <a href="contact.html">تواصل معنا</a> واذكر رقم الطلب.</p>
</div></div>
'''
    out = head('تتبع الطلب | وصلها', 'تتبع طلباتك من وصلها ومعرفة حالتها.', 'track.html', 0)
    out += header(0, 'track') + '<main>' + body + '</main>' + footer(0)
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
<div class="contact-card"><b>البريد الإلكتروني</b><a href="mailto:ahmedezzatelsayad@gmail.com" dir="ltr">ahmedezzatelsayad@gmail.com</a><br><span>للاستفسارات والطلبات — نرد خلال يوم عمل.</span></div>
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


def build_policy(name):
    old = open('/workspace/old-wasalha/' + name, encoding='utf-8').read()
    m = re.search(r'<main>(.*)</main>', old, re.S)
    inner = m.group(1) if m else ''
    inner = inner.replace('class="block prose"', 'class="block prose"').replace('<div class="wrap">', '<div class="wrap">')
    title, active, doc_title = POLICY[name]
    out = head(doc_title, title + ' — وصلها', name, 0)
    out += header(0, active) + '<main>' + inner + '</main>' + footer(0)
    open(os.path.join(OUT, name), 'w', encoding='utf-8').write(out)


# ================================================================ category
def build_category(name, slug):
    items = [p for p in products if p['cat2'] == name]
    live_c = [p for p in items if p['decision'] == 'SELL']
    soon_c = [p for p in items if p['decision'] != 'SELL']
    deals = [p for p in live_c if discount(p)]
    body = f'''
{catbar(1, name)}
<div class="wrap">
<div class="sec-head" style="padding-top:28px"><div><h1 style="font-size:1.7rem">{e(name)}</h1>
<p>{len(live_c)} منتج متوفر الآن{(' · ' + str(len(soon_c)) + ' قيد المراجعة') if soon_c else ''}</p></div></div>
{'<div class="grid">' + ''.join(card(p, 1) for p in live_c) + '</div>' if live_c else '<p style="color:var(--muted)">ما فيه منتجات متاحة في القسم ده حاليًا — شوف <a href="../index.html#products" style="color:var(--green-700)">كل المنتجات</a>.</p>'}
{('<section class="block tight"><div class="sec-head"><h2>عروض في ' + e(name) + '</h2></div><div class="grid">' + ''.join(card(p, 1) for p in deals) + '</div></section>') if deals else ''}
{('<section class="block tight" id="soon"><div class="sec-head"><div><h2>قريبًا</h2><p>قيد التسعير والمراجعة.</p></div></div><div class="soon-grid">' + ''.join(soon_card(p, 1) for p in soon_c) + '</div></section>') if soon_c else ''}
</div>
'''
    title = f'{name} | وصلها'
    out = head(title, f'تسوّق {name} من وصلها — توصيل مجاني ودفع عند الاستلام في كل مدن المملكة.', 'c/' + slug + '.html', 1)
    out += header(1, 'products') + '<main>' + body + '</main>' + footer(1)
    open(os.path.join(OUT, 'c', slug + '.html'), 'w', encoding='utf-8').write(out)


# ================================================================ extras
def build_sitemap():
    urls = ['', 'cart.html', 'track.html', 'contact.html', 'privacy.html', 'terms.html', 'returns.html', 'shipping.html']
    urls += ['c/' + slug + '.html' for _n, slug in CATS]
    urls += ['p/' + p['key'] + '.html' for p in live]
    body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    for u in urls:
        body += f'  <url><loc>{SITE}{u}</loc><changefreq>weekly</changefreq></url>\n'
    body += '</urlset>\n'
    open(os.path.join(OUT, 'sitemap.xml'), 'w', encoding='utf-8').write(body)
    llms = ['# وصلها — متجر سعودي', '',
            '> متجر إلكتروني سعودي للمنتجات العملية، توصيل مجاني لكل مدن المملكة والدفع عند الاستلام.', '',
            '## الصفحات', '', f'- [الرئيسية]({SITE}) — كل المنتجات المتاحة']
    for c, slug in CATS:
        llms.append(f'- [قسم {c}]({SITE}c/{slug}.html)')
    llms += ['', '## المنتجات المتاحة', '']
    for p in live:
        llms.append(f'- [{p["name"]}]({SITE}p/{p["key"]}.html) — {p["price"]:.0f} ريال، توصيل مجاني، دفع عند الاستلام')
    llms += ['', '## معلومات المتجر', '',
             '- التوصيل: مجاني لكل مدن المملكة، ٢–٥ أيام عمل.',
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
    for p in products:
        build_product(p)
    build_cart()
    build_track()
    for name in POLICY:
        if name == 'contact.html':
            build_contact()
        else:
            build_policy(name)
    for name, slug in CATS:
        build_category(name, slug)
    build_sitemap()
    print('live:', [(p['sku'], p['price'], p['old_price'], p['comp']) for p in live])
    print('soon:', [p['sku'] for p in soon])
    print('total pages:', len(products) + 8)


if __name__ == '__main__':
    main()
