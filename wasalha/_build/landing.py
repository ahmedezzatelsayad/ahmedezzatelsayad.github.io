# -*- coding: utf-8 -*-
"""Landing pages for the products we advertise (long-form, order form above the fold)."""
import os, json
import build as B

e = B.e
ICONS = B.ICONS

LP = {
    'ksa4205': {
        'kicker': 'وصلها · سيارة · دفع عند الاستلام',
        'h1': 'شاشة ٧ بوصة لاسلكية: كار بلاي وأندرويد أوتو في سيارتك',
        'lede': 'شاشة لمس كبيرة تركّب على الطبلون وتتصل بجوالك لاسلكيًا — خرائط، مكالمات، وموسيقى من غير كابل، وتشتغل مع آيفون وأندرويد.',
        'bullets': ['كار بلاي وأندرويد أوتو لاسلكي', 'شاشة لمس ٧ بوصة', 'تركيب على الطبلون في دقائق'],
        'benefits': [
            ('بدون كابل', 'توصل لاسلكيًا: تشغّل الشاشة وجوالك يتصل بها لوحده، بدون ما تطلع الكابل كل مرة.'),
            ('خرائط على شاشة كبيرة', 'شوف الملاحة بوضوح بدل ما تمسك الجوال في إيدك، مع الصوت والمكالمات على نفس الشاشة.'),
            ('تركيب في دقائق', 'تثبّت على الطبلون بحامل، وتشتغل من طاقة السيارة — بدون فك أو تعديل في السيارة.'),
            ('تشتغل مع آيفون وأندرويد', 'كار بلاي لآيفون وأندرويد أوتو لأندرويد، مع بلوتوث وFM وسيري وميرور لينك.'),
        ],
        'specs': [('حجم الشاشة', '٧ بوصة لمس'), ('الاتصال', 'كار بلاي / أندرويد أوتو لاسلكي'),
                  ('إضافات', 'بلوتوث · FM · ملاحة · سيري · ميرور لينك'), ('التركيب', 'حامل طبلون'),
                  ('المقاس', 'محمول — يتركب في أي سيارة')],
        'who': 'لمين؟ لو سيارتك قديمة شوية وعايز خرائط ومكالمات على شاشة كبيرة، أو عندك شاشة صغيرة وما فيها كار بلاي — دي الحل الأرخص من تغيير المسجل.',
        'cross': ['ksa4187', 'ksa4089', 'ksa4455'],
    },
    'ksa4089': {
        'kicker': 'وصلها · صوت وسماعات · دفع عند الاستلام',
        'h1': 'سماعات لاسلكية بشاشة لمس — تتحكم في كل حاجة من العلبة',
        'lede': 'بلوتوث ٥٫٤ اتصال ثابت وصوت نقي، وعلبة بشاشة لمس تشوف فيها البطارية وتتحكم في الأغاني والمكالمات بدون ما تفتح جوالك.',
        'bullets': ['علبة بشاشة لمس', 'بلوتوث ٥٫٤', 'تحكم كامل بدون جوال'],
        'benefits': [
            ('شاشة لمس على العلبة', 'تشوف البطارية والمود وتتحكم في التشغيل من العلبة نفسها — بدون ما تفتح جوالك.'),
            ('بلوتوث ٥٫٤', 'اتصال ثابت ومدى أوسع واستهلاك أقل للبطارية مقارنة بالإصدارات الأقدم.'),
            ('مناسبة للمكالمات والرياضة', 'تصميم داخلي ثابت في الأذن، وميكروفون للمكالمات في الزحمة والشغل.'),
            ('سهلة الحمل', 'العلبة صغيرة تدخل الجيب، وتشحن السماعات وهي جوه.'),
        ],
        'specs': [('النوع', 'سماعات لاسلكية داخل الأذن'), ('الاتصال', 'بلوتوث ٥٫٤'),
                  ('العلبة', 'شاشة لمس للتحكم وعرض الحالة'), ('الاستخدام', 'مكالمات · موسيقى · رياضة')],
        'who': 'لمين؟ لو زهقت من سماعات بتفصل وبتخلص شحن بسرعة، أو عايز تتحكم في الأغاني والمكالمات من غير ما تلمس جوالك.',
        'cross': ['ksa4205', 'ksa4187', 'ksa4455'],
    },
}


def cross_sell(keys):
    out = []
    for k in keys:
        p = next((x for x in B.products if x['key'] == k), None)
        if p and p['decision'] == 'SELL':
            out.append(B.card(p, 1))
    return ''.join(out)


def build(key):
    d = LP[key]
    p = next(x for x in B.products if x['key'] == key)
    img = B.img_url(p, 1)
    benefits = ''.join(
        f'<div class="lp-benefit"><div class="lp-ico">{ICONS["check"]}</div><div><b>{t}</b><span>{s}</span></div></div>'
        for t, s in d['benefits'])
    bullets = ''.join(f'<li>{ICONS["check"]}<span>{b}</span></li>' for b in d['bullets'])
    specs = ''.join(f'<tr><th>{e(k)}</th><td>{e(v)}</td></tr>' for k, v in d['specs'])

    form = f'''
<div class="lp-form" id="order">
<h2>اطلب الآن — الدفع عند الاستلام</h2>
<div class="lp-form-price">{B.price_row(p)}</div>
<p class="hint">اسمك · جوالك · عنوانك. بنتصل فيك للتأكيد قبل الشحن.</p>
<form data-order-form data-sku="{e(p['sku'])}" data-name="{e(p['name'])}" data-price="{p['price']}" data-track-href="../track.html" novalidate>
<div class="field"><label for="f-name">الاسم الكامل *</label><input id="f-name" name="name" autocomplete="name" placeholder="مثال: محمد عبدالله"><span class="err">فضلًا أدخل اسمك الكامل.</span></div>
<div class="field"><label for="f-phone">رقم الجوال *</label><input id="f-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="05xxxxxxxx" dir="ltr" style="text-align:right"><span class="err">أدخل رقم جوال سعودي صحيح يبدأ بـ 05 ويتكون من 10 أرقام.</span></div>
<div class="f-row">
<div class="field"><label for="f-city">المدينة *</label><input id="f-city" name="city" placeholder="مثال: الرياض"><span class="err">فضلًا أدخل المدينة.</span></div>
<div class="field"><label>الكمية</label><div class="qty"><button type="button" data-step="down" aria-label="إنقاص">−</button><input name="qty" value="1" inputmode="numeric" aria-label="الكمية"><button type="button" data-step="up" aria-label="زيادة">+</button></div></div>
</div>
<div class="field"><label for="f-address">العنوان بالتفصيل *</label><input id="f-address" name="address" autocomplete="street-address" placeholder="الحي، الشارع، أقرب معلم"><span class="err">فضلًا أدخل عنوانًا واضحًا للتوصيل.</span></div>
<div class="field"><label for="f-coupon">كوبون الخصم (اختياري)</label><input id="f-coupon" name="coupon" placeholder="أدخل كود الخصم إن وجد" dir="ltr" style="text-align:right"><span class="coupon-msg"></span></div>
<div class="totals">
<div class="row"><span>المجموع</span><span data-subtotal></span></div>
<div class="row" data-discount-row style="display:none"><span>خصم الكوبون</span><span data-discount></span></div>
<div class="row"><span>الشحن</span><span data-ship>١٩ ريال — مجاني من ١٤٩</span></div>
<div class="row grand"><span>الإجمالي عند الاستلام</span><span data-grand></span></div>
</div>
<button type="submit" class="btn block" data-label="اطلب الآن — الدفع عند الاستلام" style="margin-top:14px">اطلب الآن — الدفع عند الاستلام</button>
<div class="form-msg" role="status"></div>
<div class="pay-note">{ICONS['lock']} بياناتك تستخدم لتأكيد الطلب وتوصيله فقط</div>
</form>
</div>'''

    body = f'''
<nav class="catbar" aria-label="الأقسام"><div class="wrap catbar-in">
<a class="catbar-link" href="../index.html">الرئيسية</a>
<a class="catbar-link" href="../index.html#products">{e(p['cat'])}</a>
<a class="catbar-link gold" href="../index.html#soon">قريبًا</a>
</div></nav>
<div class="wrap">
<div class="lp-hero">
<div class="lp-copy">
<span class="kicker"><span class="pip"></span>{d['kicker']}</span>
<h1>{d['h1']}</h1>
<p class="lede">{d['lede']}</p>
<ul class="lp-bullets">{bullets}</ul>
<div class="lp-trust">
<span>{ICONS['truck']} توصيل مجاني من ١٤٩</span>
<span>{ICONS['cash']} الدفع عند الاستلام</span>
<span>{ICONS['back']} استرجاع ١٤ يوم</span>
</div>
</div>
{form}
<div class="lp-media"><img src="{img}" alt="{e(p['name'])}" width="800" height="800" fetchpriority="high"></div>
</div>
</div>

<section class="block tight"><div class="wrap">
<div class="sec-head"><div><h2>ليه هذا المنتج؟</h2></div></div>
<div class="lp-benefits">{benefits}</div>
<p class="lp-who">{d['who']}</p>
</div></section>

<section class="block tight"><div class="wrap">
<div class="sec-head"><div><h2>المواصفات</h2></div></div>
<table class="specs">{specs}<tr><th>الشحن</th><td>١٩ ريال — مجاني على الطلبات من ١٤٩ ريال</td></tr><tr><th>الدفع</th><td>عند الاستلام</td></tr></table>
</div></section>

<section class="block tight"><div class="wrap">
<div class="sec-head"><div><h2>كيف تطلب؟</h2></div></div>
<div class="steps">
<div class="step"><div class="n">١</div><b>عبّي الفورم</b><span>اسمك وجوالك وعنوانك — ٣ خانات بس فوق.</span></div>
<div class="step"><div class="n">٢</div><b>نتصل ونأكد</b><span>بنكلمك على نفس الرقم قبل الشحن.</span></div>
<div class="step"><div class="n">٣</div><b>يوصلك وتدفع</b><span>٢–٥ أيام عمل، والدفع عند الاستلام.</span></div>
</div>
</div></section>

<section class="block tight"><div class="wrap">
<div class="sec-head"><div><h2>يكمّل طلبك</h2><p>منتجات متوفرة الآن وبتوصل مع نفس الطلب.</p></div></div>
<div class="grid">{cross_sell(d['cross'])}</div>
</div></section>

<section class="block tight"><div class="wrap" style="max-width:820px">
<div class="sec-head"><div><h2>أسئلة شائعة</h2></div></div>
{B.faq_block()}
</div></section>
'''
    body += f'<div class="sticky-buy"><div class="price">{p["price"]:.0f} <small>ريال</small></div><a class="btn" href="#order">اطلب الآن</a></div>'
    schema = {
        "@context": "https://schema.org", "@type": "Product",
        "name": p['name'], "sku": p['sku'], "image": [B.SITE + img],
        "description": d['lede'], "brand": {"@type": "Brand", "name": "وصلها"},
        "offers": {"@type": "Offer", "priceCurrency": "SAR", "price": f"{p['price']:.0f}",
                   "availability": "https://schema.org/InStock",
                   "url": B.SITE + 'lp/' + key + '.html'},
    }
    out = B.head(d['h1'] + ' | وصلها', d['lede'][:150], 'lp/' + key + '.html', 1, og_type='product', schema=schema)
    out += B.header(1, 'products') + '<main>' + body + '</main>' + B.footer(1)
    os.makedirs(os.path.join(B.OUT, 'lp'), exist_ok=True)
    open(os.path.join(B.OUT, 'lp', key + '.html'), 'w', encoding='utf-8').write(out)


if __name__ == '__main__':
    B.main()
    for k in LP:
        build(k)
    print('landing pages:', list(LP))
