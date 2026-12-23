"""Markup for the single-item homepage checkout. Match server HOMEPAGE_OFFERS."""
from html import escape as e

OFFERS = {
    'KSA4156': (119, 119, 'عطر تايرانت لافيرن', 'اختيار للمساء والمناسبات', 'assets/img/ksa4156.webp', 'عطور'),
    'KSA-301': (149, 139, 'ساعة ذكية LC313', 'اللون البني', 'assets/img/ksa-301-brown-offer.webp', 'ساعات'),
    'KSA4149': (129, 129, 'عطر دينجروس أروغيت عساف', 'عطر للمساء', 'assets/img/ksa4149.webp', 'عطور'),
    'KSA4151': (99, 99, 'عطر وايلد كولت توباكو', 'طابع دافئ', 'assets/img/ksa4151.webp', 'عطور'),
    'KSA-205': (109, 109, 'فرشاة هواء ساخن ٥ في ١', 'لتجفيف وتصفيف الشعر', 'assets/gallery/KSA205/KSA-205-01.jpg', 'عناية شخصية'),
    'KSA4135': (74, 74, 'عطر فرانكل سيلفر عساف', 'عبوة ٢٠٠ مل', 'assets/img/ksa4135.webp', 'عطور'),
    'KSA4210': (139, 189, 'جهاز مساج القدمين الكهربائي بالحرارة', 'للراحة في البيت', 'assets/img/ksa4210.webp', 'صحة وجمال'),
}


def section(addr_html, available):
    if not available:
        return ''
    cards = []
    for sku, (price, _, name, detail, image, category) in OFFERS.items():
        if sku not in available:
            continue
        cards.append(f'''<article class="ho-card">
<div class="ho-media"><img src="{e(image)}" width="208" height="208" alt="" loading="lazy"></div>
<div class="ho-content"><span class="ho-category">{e(category)}</span><h3>{e(name)}</h3><p>{e(detail)}</p>
<p class="ho-price"><b>{price}</b> ريال</p>
<button class="btn ho-cta" type="button" data-ho-pick="{sku}" data-ho-name="{e(name)}" data-ho-price="{price}" aria-label="اطلب {e(name)} ضمن العرض" aria-controls="ho-checkout" aria-expanded="false">اطلب العرض</button></div>
</article>''')
    if not cards:
        return ''
    return f'''<section class="ho" id="home-offers" aria-labelledby="ho-title">
<div class="ho-header"><div><span class="ho-kicker">حصري على الرئيسية</span><h2 id="ho-title">اختيارات وصلها</h2><p>سعر واضح، وتوصيل مجاني عند الطلب من هنا.</p></div><span class="ho-shipping">التوصيل علينا</span></div>
<div class="ho-grid">{''.join(cards)}</div>
<p class="ho-note">العرض لقطعة واحدة في طلب مستقل عن سلتك. الدفع عند الاستلام.</p>
<noscript><p class="ho-note">فعّل جافاسكربت لإتمام الطلب من هذا القسم.</p></noscript>
<div class="order-box ho-checkout" id="ho-checkout" hidden>
<h3 tabindex="-1" data-ho-selection>إتمام طلب العرض</h3>
<p class="hint">ندفع عنك التوصيل، وتدفع قيمة الطلب عند الاستلام.</p>
<form data-cart-form data-home-offer-form novalidate>
<div class="f-row"><div class="field"><label for="ho-name">الاسم الكامل *</label><input id="ho-name" name="name" autocomplete="name" required><span class="err">أدخل اسمك الكامل.</span></div>
<div class="field"><label for="ho-phone">رقم الجوال السعودي *</label><input id="ho-phone" name="phone" inputmode="tel" autocomplete="tel" dir="ltr" style="text-align:right" required><span class="err">أدخل رقم جوال سعودي صحيح.</span></div></div>
{addr_html}
<div class="totals"><div class="row"><span>التوصيل</span><b class="free">مجاني</b></div><div class="row grand"><span>الإجمالي عند الاستلام</span><span data-ho-total></span></div></div>
<button type="submit" class="btn block ho-confirm" data-label="تأكيد الطلب — الدفع عند الاستلام">تأكيد الطلب — الدفع عند الاستلام</button>
<div class="form-msg" role="status"></div>
</form></div></section>'''
