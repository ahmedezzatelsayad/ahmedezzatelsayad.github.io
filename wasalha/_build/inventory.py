#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""جرد يومي بالأرقام — بيقارن حالة النهارده بآخر لقطة ويحفظ ٣٠ يوم.

بيتقرأ من stock.json (آخر مزامنة من المورد) + الكتالوج، وبيكتب:
  wasalha/data/inventory.json   — آخر ٣٠ يوم + أرقام اليوم + التنبيهات
بيتشغّل من البناء (build.py) أو من المزامنة بعد ما stock.json يتحدّث.
"""
import json
import os
import datetime

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(ROOT)
OUT = os.path.join(SITE, 'data', 'inventory.json')
STOCK = os.path.join(ROOT, 'stock.json')
LIVE = os.path.join(ROOT, 'live.json')       # يكتبه build.py: المنتجات المعروضة بسعرها
DAYS = 30


def load(path, default):
    try:
        return json.load(open(path, encoding='utf-8'))
    except Exception:
        return default


def main():
    today = datetime.date.today().isoformat()
    live = load(LIVE, [])          # [{sku, price, stock, vendor}]
    stock = load(STOCK, {})
    cur = {}
    for p in live:
        sku = str(p.get('sku') or '').strip()
        if not sku:
            continue
        st = p.get('stock')
        if st is None and isinstance(stock.get(sku), dict):
            st = stock[sku].get('stock')
        cur[sku] = {'price': p.get('price'), 'stock': st, 'vendor': p.get('vendor') or 'ksadrop'}

    hist = load(OUT, {'days': [], 'alerts': []})
    days = [d for d in hist.get('days', []) if d.get('date') != today]
    prev = days[-1] if days else None
    prev_map = {x['sku']: x for x in (prev or {}).get('items', [])}

    out_of_stock = sum(1 for v in cur.values() if v['stock'] == 0)
    in_stock = len(cur) - out_of_stock
    new = [s for s in cur if prev_map and s not in prev_map]
    removed = [s for s in prev_map if s not in cur]
    repriced = [s for s in cur if s in prev_map and prev_map[s].get('price') != cur[s]['price']]

    alerts = []
    for s in removed:
        alerts.append({'level': 'warn', 'kind': 'removed', 'sku': s,
                       'text': 'منتج كان معروض واتشال من الكتالوج'})
    for s, v in cur.items():
        if v['stock'] == 0 and (prev_map.get(s, {}).get('stock') or 0) > 0:
            alerts.append({'level': 'warn', 'kind': 'out_of_stock', 'sku': s,
                           'text': 'المخزون نزل لصفر'})

    row = {'date': today, 'total': len(cur), 'in_stock': in_stock, 'out_of_stock': out_of_stock,
           'new': len(new), 'removed': len(removed), 'repriced': len(repriced),
           'new_skus': new[:20], 'removed_skus': removed[:20], 'repriced_skus': repriced[:20],
           'items': [dict(sku=s, **v) for s, v in sorted(cur.items())]}
    days.append(row)
    days = days[-DAYS:]
    data = {'updated': datetime.datetime.now().isoformat(timespec='seconds'),
            'today': {k: row[k] for k in ('date', 'total', 'in_stock', 'out_of_stock', 'new', 'removed', 'repriced')},
            'alerts': alerts[:40], 'days': [{k: v for k, v in d.items() if k != 'items'} for d in days]}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('inventory:', data['today'], 'alerts:', len(alerts))


if __name__ == '__main__':
    main()
