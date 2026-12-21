# -*- coding: utf-8 -*-
"""Expand the Wassalha catalogue: tier A (verified competitor price, advertised)
and tier B (display only, priced from a category market multiple)."""
import json, os, re, subprocess, statistics, collections, math

ALL = '/tmp/catalog_all.txt'
COMPS = '/tmp/comp_prices.json'
IMGDIR = '/workspace/site-repo/wasalha/assets/img'
OUTJSON = '/workspace/site-repo/wasalha/_build/extra.json'

AD, SHIP, RET = 11.0, 30.0, 10.0
FLOOR_A = (10 + SHIP + AD + RET * 0.25) / 0.75      # net 10 at 25% returns
TARGET_A = (20 + SHIP + AD + RET * 0.15) / 0.85     # net 20 at 15% returns
FLOOR_B = (5 + SHIP + 0 + RET * 0.25) / 0.75         # display tier: no ad cost

CATMAP = {'عطور': 'عطور', 'ساعات': 'ساعات', 'إلكترونيات': 'إلكترونيات', 'سيارة': 'سيارة',
          'مطبوخ': 'مطبوخ', 'صحة وجمال': 'صحة وجمال', 'أطفال': 'أطفال', 'أدوات': 'أدوات'}


def bucket(cat, title):
    s = (cat + ' ' + title).lower()
    if any(k in s for k in ['perfum', 'cologne', 'eaux', 'fragrance', 'bakhoor', 'oud', 'incense']): return 'عطور'
    if any(k in s for k in ['watch', 'jewelry', 'bracelet', 'earring', 'necklace', 'ring']): return 'ساعات'
    if any(k in s for k in ['drone', 'projector', 'camera', 'headphone', 'speaker', 'tablet', 'phone case',
                            'keyboard', 'gaming', 'earbud', 'charger', 'power bank', 'vr ']): return 'إلكترونيات'
    if any(k in s for k in ['vehicle', 'car ', 'dash', 'tire', 'jump starter', 'motor']): return 'سيارة'
    if any(k in s for k in ['kitchen', 'cooker', 'mixer', 'juicer', 'air fryer', 'blender', 'peeler', 'slicer',
                            'ice maker', 'food', 'coffee', 'kettle', 'toaster', 'oven', 'scale']): return 'مطبوخ'
    if any(k in s for k in ['serum', 'massager', 'hair', 'skin', 'lotion', 'moistur', 'cream', 'tooth', 'ipl',
                            'laser', 'nail', 'facial', 'beauty', 'cosmetic', 'soap', 'shampoo', 'brush', 'glass']):
        return 'صحة وجمال'
    if any(k in s for k in ['toy', 'kids', 'child', 'baby', 'reading', 'plane', 'rc ', 'stroller', 'potty']):
        return 'أطفال'
    return 'أدوات'


# --- Arabic naming: longest keyword wins ---
AR = [
    ('hair removal', 'جهاز إزالة شعر'), ('hair straightener', 'مكواة شعر'), ('hair curler', 'مكواة تجعيد'),
    ('hair dryer', 'مجفف شعر'), ('hair mask', 'ماسك شعر'), ('hair oil', 'زيت شعر'), ('hair spray', 'سبراي شعر'),
    ('hair cream', 'كريم شعر'), ('hair brush', 'فرشاة شعر'), ('hair clip', 'مشبك شعر'),
    ('hand cream', 'كريم يدين'), ('face mask', 'ماسك وجه'), ('skin care', 'عناية بالبشرة'),
    ('washing machine', 'غسالة'), ('sewing machine', 'ماكينة خياطة'), ('coffee machine', 'ماكينة قهوة'),
    ('phone holder', 'حامل جوال'), ('phone case', 'جراب جوال'), ('toy car', 'سيارة لعبة'),
    ('power bank', 'باور بانك'), ('air pump', 'منفاخ هواء'), ('nail gun', 'مسدس مسامير'),
    ('shaver', 'ماكينة حلاقة'), ('trimmer', 'ماكينة تشذيب'), ('clipper', 'ماكينة قص'),
    ('cleaner', 'منظف'), ('cleaning', 'أدوات تنظيف'), ('machine', 'ماكينة'), ('tool', 'أداة'),
    ('cream', 'كريم'), ('spray', 'سبراي'), ('lotion', 'لوشن'), ('serum', 'سيروم'), ('mask', 'ماسك'),
    ('brush', 'فرشاة'), ('comb', 'مشط'), ('roller', 'بكرة'), ('ring', 'خاتم'), ('holder', 'حامل'),
    ('belt', 'حزام'), ('brace', 'دعامة'), ('support', 'دعامة'), ('makeup', 'مكياج'),
    ('lamp', 'لمبة'), ('light', 'إضاءة'), ('bottle', 'زجاجة'), ('cup', 'كوب'), ('plate', 'طبق'),
    ('towel', 'منشفة'), ('pillow', 'وسادة'), ('blanket', 'بطانية'), ('mat', 'سجادة'),
    ('socks', 'جوارب'), ('shoes', 'حذاء'), ('sandals', 'صندل'), ('shirt', 'قميص'), ('dress', 'فستان'),
    ('backpack', 'حقيبة ظهر'), ('mouse', 'ماوس'), ('keyboard', 'كيبورد'), ('cable', 'كيبل'),
    ('adapter', 'محول'), ('battery', 'بطارية'), ('humidifier', 'مرطب هواء'), ('diffuser', 'موزع عطر'),
    ('clock', 'ساعة حائط'), ('mirror', 'مرآة'), ('hook', 'خطاف'), ('organizer', 'منظّم'),
    ('knife', 'سكين'), ('grinder', 'مطحنة'), ('peeler', 'مقشرة'), ('tape', 'شريط لاصق'),
    ('glove', 'قفاز'), ('rope', 'حبل'), ('tire', 'إطار'), ('seat', 'مقعد'), ('candle', 'شمعة'),
    ('pet', 'مستلزمات حيوانات'), ('oral', 'عناية بالفم'), ('eye', 'عناية بالعين'), ('lip', 'شفايف'),
    ('neck', 'رقبة'), ('knee', 'ركبة'), ('shoulder', 'كتف'), ('waist', 'خصر'), ('foot', 'قدم'),
    ('storage', 'تخزين'), ('box', 'صندوق'), ('rack', 'رف'), ('shelf', 'رف'), ('stand', 'حامل'),
    ('solar', 'شمسي'), ('headset', 'سماعة'), ('earphone', 'سماعة'), ('microphone', 'ميكروفون'),
    ('screen', 'شاشة'), ('monitor', 'شاشة'), ('drill', 'دريل'), ('screwdriver', 'مفك'),
    ('wrench', 'مفتاح'), ('hammer', 'شاكوش'), ('glue', 'غراء'), ('vitamin', 'فيتامين'),
    ('magnesium', 'مغنيسيوم'), ('rosemary', 'روزماري'), ('acid', 'حمض'), ('oil', 'زيت'),
    ('set', 'طقم'), ('kit', 'طقم'), ('game', 'لعبة'), ('puzzle', 'لعبة تركيب'),
    ('ice cube maker', 'ماكينة مكعبات ثلج'), ('ice maker', 'ماكينة مكعبات ثلج'),
    ('electric pressure cooker', 'قدر ضغط كهربائي'), ('pressure cooker', 'قدر ضغط كهربائي'),
    ('air fryer', 'قلاية هوائية'), ('air cooler', 'مكيف هواء متنقل'), ('air conditioner', 'مكيف'),
    ('vacuum cleaner', 'مكنسة كهربائية'), ('stick vacuum', 'مكنسة عصا'),
    ('sweeping robot', 'مكنسة روبوت'), ('robot', 'روبوت'), ('electric mop', 'ممسحة كهربائية'),
    ('projector', 'بروجكتر'), ('drone', 'درون بكاميرا'), ('dash cam', 'داش كام للسيارة'),
    ('vlogging camera', 'كاميرا تصوير'), ('camera', 'كاميرا'), ('tablet', 'تابلت'),
    ('flashlight', 'كشاف ليد'), ('flash light', 'كشاف ليد'), ('torch', 'كشاف'),
    ('massager', 'جهاز مساج'), ('massage', 'جهاز مساج'), ('hair removal', 'جهاز إزالة شعر'),
    ('hair growth', 'فرشاة نمو الشعر'), ('hot air brush', 'فرشاة هواء ساخن'), ('hair dryer', 'مجفف شعر'),
    ('steam cleaner', 'منظف بخار'), ('garment steamer', 'مكواة بخار للملابس'), ('steam iron', 'مكواة بخار'),
    ('kettle', 'غلاية ماء'), ('tea pot', 'غلاية شاي'), ('coffee', 'ماكينة قهوة'),
    ('blender', 'خلاط'), ('juicer', 'عصارة'), ('food processor', 'محضرة طعام'),
    ('popcorn', 'ماكينة فشار'), ('peeling', 'ماكينة تقشير'), ('slicer', 'قطاعة خضار'),
    ('scale', 'ميزان مطبخ'), ('hot pot', 'قدر كهربائي'), ('cooker', 'طباخ كهربائي'),
    ('vacuum sealer', 'ماكينة تفريغ وتغليف'), ('sealer', 'ماكينة تغليف'),
    ('power bank', 'باور بانك'), ('charger', 'شاحن'), ('charging station', 'شاحن لاسلكي ٣ في ١'),
    ('earbud', 'سماعات لاسلكية'), ('airpods', 'سماعات لاسلكية'), ('headphone', 'سماعات'),
    ('speaker', 'سبيكر بلوتوث'), ('soundbar', 'مكبر صوت'),
    ('smart watch', 'ساعة ذكية'), ('smartwatch', 'ساعة ذكية'), ('watch', 'ساعة'),
    ('sunglasses', 'نظارة شمسية'), ('glasses', 'نظارة'),
    ('clutch', 'شنطة كتف'), ('bag', 'شنطة'), ('wallet', 'محفظة'),
    ('mosquito net', 'ناموسية سرير'), ('mosquito', 'مضرب حشرات'), ('insect killer', 'مضرب حشرات'),
    ('incense burner', 'مبخرة كهربائية'), ('bakhoor', 'مبخرة'), ('perfume', 'عطر'), ('edp', 'عطر'),
    ('serum', 'سيروم'), ('toner', 'تونر'), ('moisturizer', 'مرطب'), ('lotion', 'لوشن'),
    ('shampoo', 'شامبو'), ('soap', 'صابون'), ('toothpaste', 'معجون أسنان'), ('tooth', 'فرشاة أسنان'),
    ('nail gun', 'مسدس مسامير'), ('nail', 'أداة أظافر'), ('pruning', 'مقص تقليم'),
    ('flashlight', 'كشاف'), ('stepper', 'جهاز ستيبر'), ('pull up bar', 'عقلة رياضية'),
    ('jump starter', 'مشغّل بطارية سيارة'), ('air pump', 'منفاخ هواء'), ('pump', 'منفاخ'),
    ('car solar fan', 'مروحة سيارة شمسية'), ('fan', 'مروحة'), ('heater', 'دفاية'),
    ('trash can', 'سلة مهملات ذكية'), ('knee massager', 'جهاز مساج للركبة'),
    ('earrings', 'حلق'), ('bracelet', 'إسوارة'), ('necklace', 'قلادة'),
    ('toy', 'لعبة أطفال'), ('plane', 'طائرة لعب'), ('car', 'سيارة لعب'),
    ('steamer', 'بخار'), ('kettle and teapot', 'غلاية وشاي'),
]


def ar_name(title, cat):
    t = title.lower()
    for k, v in AR:
        if k in t:
            return v
    return None


LADDER = [99,109,119,129,139,149,169,179,189,199,219,239,259,279,299,329,349,379,399,449,499,549,599,699,799]


def nice(base, cap):
    for p in LADDER:
        if p >= base - 1e-9 and p <= cap:
            return p
    n = 10 * math.floor(base / 10) + 9
    while n < base - 1e-9:
        n += 10
    if n <= cap:
        return n
    n = 5 * math.ceil(base / 5)
    if n <= cap:
        return n
    return None


def load_catalog():
    lines = open(ALL, encoding='utf-8').read().split('\n')
    out = []
    for l in lines[1:]:
        r = l.split('|')
        if len(r) < 6:
            continue
        try:
            price = float(r[1]); qty = int(r[2])
        except Exception:
            continue
        out.append(dict(sku=r[0], C=price, qty=qty, title=r[3], cat=r[4], img=r[5]))
    return out


def main():
    cat = load_catalog()
    comps = json.load(open(COMPS, encoding='utf-8'))
    by_sku = {p['sku']: p for p in cat}

    # category market multiples from the verified sample
    mult = collections.defaultdict(list)
    for sku, (price, _u) in comps.items():
        p = by_sku.get(sku)
        if p and p['C'] > 0:
            mult[bucket(p['cat'], p['title'])].append(price / p['C'])
    def p75(v):
        v=sorted(v)
        return v[int(len(v)*0.75)] if v else 1.3
    med = {k: p75(v) for k, v in mult.items() if v}
    med.setdefault('ALL', p75([x for v in mult.values() for x in v]))

    chosen = []
    used_titles = set()

    # ---- tier A: verified competitor price ----
    for sku, (price, url) in comps.items():
        p = by_sku.get(sku)
        if not p or p['qty'] <= 0:
            continue
        floor = p['C'] + FLOOR_A
        target = p['C'] + TARGET_A
        cap = price - 1
        if floor > cap:
            continue
        pr = nice(min(target, cap) if target <= cap else floor, cap)
        if not pr:
            continue
        chosen.append(dict(sku=sku, tier='A', price=pr, comp=price, C=p['C'], title=p['title'],
                           cat=bucket(p['cat'], p['title']), img=p['img'], qty=p['qty'], url=url))

    taken = {c['sku'] for c in chosen}

    # ---- tier B: display only, priced off the category multiple ----
    pool = []
    for p in cat:
        if p['qty'] <= 0 or p['sku'] in taken:
            continue
        b = bucket(p['cat'], p['title'])
        m = med.get(b, med['ALL'])
        est = p['C'] * max(m, 1.35)
        base = p['C'] + 19
        name = ar_name(p['title'], p['cat'])
        if not name:
            continue
        pr = None
        pool.append(dict(sku=p['sku'], tier='B', price=pr, comp=round(est), C=p['C'], title=p['title'],
                         cat=b, img=p['img'], qty=p['qty'], name=name, est=round(est)))
    # balance: max 10 per category, prefer higher wholesale (better absolute margin)
    per = collections.Counter()
    for p in sorted(pool, key=lambda x: -x['C']):
        if per[p['cat']] >= 30:
            continue
        key = (p['name'], p['cat'])
        if key in used_titles:
            continue
        used_titles.add(key)
        per[p['cat']] += 1
        chosen.append(p)

    # ---- names + images ----
    out = []
    for c in chosen:
        name = c.get('name') or ar_name(c['title'], c['cat']) or c['title'][:38]
        slug = re.sub(r'[^a-z0-9]+', '-', c['sku'].lower()).strip('-')
        fn = f'{slug}.webp'
        dst = os.path.join(IMGDIR, fn)
        ok = os.path.exists(dst) and os.path.getsize(dst) > 1000
        if not ok and c.get('img'):
            raw = f'/tmp/{slug}.avif'
            try:
                subprocess.run(['curl', '-sSL', '-m', '60', '-o', raw, c['img']], check=True)
                subprocess.run(['/opt/instinct/media/bin/convert', raw, '-resize', '800x800>',
                                '-quality', '82', dst], check=True)
                ok = os.path.exists(dst) and os.path.getsize(dst) > 1000
            except Exception:
                ok = False
        out.append(dict(key=slug, slug=slug, sku=c['sku'], name=name, cat=c['cat'], sub='',
                        specs=[('اسم المنتج', name), ('رمز المنتج', c['sku']), ('التصنيف', c['cat'])],
                        img=c['sku'], imgfile=fn if ok else None, old_price=None, old_before=None,
                        C=c['C'], comp=c['comp'], stock=c['qty'], unavail=False,
                        tier=c['tier'], decision='SELL', reason='display', price=None))
    json.dump(out, open(OUTJSON, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('tier A', sum(1 for x in out if x['tier'] == 'A'), 'tier B', sum(1 for x in out if x['tier'] == 'B'))
    print(collections.Counter(x['cat'] for x in out))
    print('no image', sum(1 for x in out if not x['imgfile']))


if __name__ == '__main__':
    main()
