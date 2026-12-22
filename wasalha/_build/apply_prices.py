# -*- coding: utf-8 -*-
"""تحديث أسعار المنافسين (comp) جماعيًا من جدول وكيل الأسعار.

الاستخدام:
    python3 _build/apply_prices.py prices.csv            # يطبّق
    python3 _build/apply_prices.py prices.csv --dry-run  # يشوف النتيجة بدون كتابة

ملفات CSV: رأس بأعمدة  sku,comp  واختياريًا  price
  · comp  = سعر المنافس الحقيقي بالريال (بيحدد السعر النهائي عبر نفس معادلة المتجر)
  · price = سعر نهائي مفروض (اختياري — بيتحقق منه ضد أرضية الهامش قبل القبول)

القاعدة: net(r) = (1-r)*(P - C) - 30 - 19 - 10r  ولازم net(0.25) >= 15 و net(0.15) >= 30
وأي صف مش مطابق بيترفض ويتكتب في التقرير — مش بيتكتب في الكتالوج.
"""
import csv, json, os, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(ROOT)
CAT_PATH = '/workspace/catalog.json'
FREE_AT = 149.0


def net(p, c, r):
    return (1 - r) * (p - c) - 30 - 19 - 10 * r


def ok_margin(p, c):
    return net(p, c, 0.25) >= 15 and net(p, c, 0.15) >= 30


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    path = argv[1]
    dry = '--dry-run' in argv
    rows = list(csv.DictReader(open(path, encoding='utf-8-sig')))
    cat = json.load(open(CAT_PATH, encoding='utf-8'))
    prods = cat['products']
    extra_path = os.path.join(ROOT, 'extra.json')
    try:
        extra = json.load(open(extra_path, encoding='utf-8'))
    except Exception:
        extra = []
    by_sku = {}
    for p in prods:
        by_sku[str(p.get('sku') or '').strip()] = ('catalog', p)
    for e in extra:
        by_sku.setdefault(str(e.get('sku') or '').strip(), ('extra', e))

    applied, rejected, missing = [], [], []
    for r in rows:
        sku = str(r.get('sku') or '').strip()
        if not sku:
            continue
        hit = by_sku.get(sku)
        if not hit:
            missing.append(sku)
            continue
        where, p = hit
        c = p.get('C')
        try:
            comp = float(str(r.get('comp')).replace(',', '').strip()) if r.get('comp') else None
        except ValueError:
            rejected.append((sku, 'comp مش رقم'))
            continue
        forced = None
        if r.get('price'):
            try:
                forced = float(str(r.get('price')).replace(',', '').strip())
            except ValueError:
                rejected.append((sku, 'price مش رقم'))
                continue
        if comp is not None and comp <= 0:
            rejected.append((sku, 'comp <= 0'))
            continue
        if forced is not None:
            if c is None:
                rejected.append((sku, 'مفيش تكلفة C — مش ممكن نتحقق من الهامش'))
                continue
            if not ok_margin(forced, c):
                rejected.append((sku, 'السعر المفروض %s يكسر أرضية الهامش (C=%s)' % (forced, c)))
                continue
        old_comp = p.get('comp')
        if comp is not None:
            p['comp'] = comp
        if forced is not None:
            p['price'] = forced
        applied.append((sku, old_comp, comp, forced, p.get('C')))

    if not dry:
        json.dump(cat, open(CAT_PATH, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        if extra:
            json.dump(extra, open(extra_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        ov_path = os.path.join(ROOT, 'comp_override.json')
        try:
            ov = json.load(open(ov_path, encoding='utf-8'))
        except Exception:
            ov = {}
        for sku, _o, comp, _f, _c in applied:
            if comp is not None:
                ov[sku] = comp
        json.dump(ov, open(ov_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    print('مطبّق: %d · مرفوض: %d · مش موجود في الكتالوج: %d%s'
          % (len(applied), len(rejected), len(missing), ' (تجربة بدون كتابة)' if dry else ''))
    for sku, old, comp, forced, c in applied[:80]:
        print('  %-14s comp: %s → %s%s   (C=%s)' % (sku, old, comp if comp is not None else '-',
                                                    '   price=%s' % forced if forced else '', c))
    if len(applied) > 80:
        print('  … و%d صف كمان' % (len(applied) - 80))
    for sku, why in rejected:
        print('  ✗ %-14s %s' % (sku, why))
    if missing:
        print('  ؟ مش في الكتالوج: ' + ', '.join(missing[:40]))
    if not dry:
        print('\nالخطوة اللي بعدها:  cd wasalha && python3 _build/build.py')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
