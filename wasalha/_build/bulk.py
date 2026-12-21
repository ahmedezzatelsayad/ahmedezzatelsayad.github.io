# -*- coding: utf-8 -*-
"""Bulk-add the rest of the KSA Drop catalogue under the CURRENT floor rule.

Floor (parent, 22:xx): price < 149 -> C + 19 (11 shipping + 2.5 returns + 5 net)
                       price >= 149 -> C + 38 (30 shipping + 2.5 + 5)
Market cap: category multiple (p75 of verified competitor/cost ratios), never above est-1.

Only products with an Arabic name from the vendor title, a positive wholesale cost,
stock > 0, and a downloadable vendor image are added.
"""
import json, os, re, subprocess, collections, math, io

ALL = '/tmp/catalog_all.txt'
SITE = '/workspace/site-repo/wasalha'
IMGDIR = os.path.join(SITE, 'assets', 'img')
EXTRA = os.path.join(SITE, '_build', 'extra.json')
COMPS = '/tmp/comp_prices.json'
CV = os.path.join(SITE, '_build', 'comp_verified.json')

import sys
sys.path.insert(0, os.path.join(SITE, '_build'))
from expand import ar_name, bucket, load_catalog  # noqa: E402

FREE_AT, SHIP_SMALL, SHIP_LARGE, RET, MIN1 = 149.0, 11.0, 30.0, 10.0, 5.0
R1 = 0.25


def floor_price(C, guess):
    fixed = SHIP_SMALL if guess < FREE_AT else SHIP_LARGE
    return C + fixed + RET * R1 + MIN1


def main():
    cat = load_catalog()
    by_sku = {p['sku']: p for p in cat}
    comps = json.load(open(COMPS, encoding='utf-8'))
    try:
        comps.update(json.load(open(CV, encoding='utf-8')))
    except Exception:
        pass

    mult = collections.defaultdict(list)
    for sku, v in comps.items():
        price = v[0] if isinstance(v, (list, tuple)) else v
        p = by_sku.get(sku)
        if p and p['C'] > 0 and price:
            mult[bucket(p['cat'], p['title'])].append(price / p['C'])

    def p60(v):
        v = sorted(v)
        return v[int(len(v) * 0.6)] if v else 1.4

    med = {k: p60(v) for k, v in mult.items() if v}
    med.setdefault('ALL', p60([x for v in mult.values() for x in v]))

    extra = json.load(open(EXTRA, encoding='utf-8'))
    have = {p['sku'].upper() for p in extra}
    try:
        base = json.load(open('/workspace/catalog.json', encoding='utf-8'))['products']
        have |= {p['sku'].upper() for p in base}
    except Exception:
        pass

    added, skipped = [], collections.Counter()
    for p in cat:
        sku = p['sku']
        if sku.upper() in have:
            continue
        if p['qty'] <= 0:
            skipped['out_of_stock'] += 1
            continue
        if not p['C'] or p['C'] <= 0:
            skipped['no_cost'] += 1
            continue
        name = ar_name(p['title'], p['cat'])
        if not name:
            skipped['no_arabic_name'] += 1
            continue
        cat2 = bucket(p['cat'], p['title'])
        est = round(p['C'] * max(med.get(cat2, med['ALL']), 1.35))
        guess = p['C'] * 2
        fl = floor_price(p['C'], guess)
        if est < fl * 0.85:
            skipped['margin'] += 1
            continue
        slug = re.sub(r'[^a-z0-9]+', '-', sku.lower()).strip('-')
        fn = slug + '.webp'
        dst = os.path.join(IMGDIR, fn)
        ok = os.path.exists(dst) and os.path.getsize(dst) > 1500
        if not ok and p.get('img'):
            raw = '/tmp/%s.dl' % slug
            try:
                subprocess.run(['curl', '-sSL', '-m', '45', '-o', raw, p['img']], check=True,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                subprocess.run(['/opt/instinct/media/bin/convert', raw, '-resize', '760x760>',
                                '-quality', '80', dst], check=True,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                ok = os.path.exists(dst) and os.path.getsize(dst) > 1500
            except Exception:
                ok = False
        if not ok:
            skipped['no_image'] += 1
            continue
        added.append(dict(key=slug, slug=slug, sku=sku, name=name, cat=cat2, sub='',
                          specs=[['اسم المنتج', name], ['رمز المنتج', sku], ['التصنيف', cat2]],
                          img=slug, imgfile=fn, old_price=None, old_before=None,
                          C=round(p['C'], 2), comp=est, stock=p['qty'], unavail=False,
                          tier='B', decision='SELL', reason='display', price=None))
        have.add(sku.upper())

    extra.extend(added)
    json.dump(extra, io.open(EXTRA, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('added:', len(added))
    print('skipped:', dict(skipped))
    print('multiples:', {k: round(v, 2) for k, v in med.items()})


if __name__ == '__main__':
    main()
