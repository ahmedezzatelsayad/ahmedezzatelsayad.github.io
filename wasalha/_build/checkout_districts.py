"""Static checkout options. Use exact city/region matches and an honest manual fallback."""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import json
import re
import sys
import unicodedata

ROOT = Path(__file__).resolve().parent
SITE = ROOT.parent
SNAPSHOTS = ('saudi-national-address', 'saudi-municipal-coding')
CITY_ALIASES = {(6, 'محايل عسير'): 'محايل', (7, 'ضباء'): 'ضبا', (9, 'العويقيلة'): 'العويقلية'}


def normalize(name):
    s = unicodedata.normalize('NFKC', name).translate(str.maketrans('أإآٱىة', 'اااايه'))
    return ''.join(c for c in s if c.isalnum())


def clean(name):
    s = ' '.join(unicodedata.normalize('NFKC', name or '').split())
    return s if 2 < len(s) <= 85 and any('\u0621' <= c <= '\u064a' for c in s) and not re.search(r'[<>\u202a-\u202e\u2066-\u2069]|^[-\d\s]+$', s) else ''


def make_data(directory):
    text = (ROOT / 'build.py').read_text(encoding='utf-8')
    store = json.loads(re.search(r'^SA_REGIONS = (\{.*\})$', text, re.M)[1])
    covered = {}
    for snapshot in SNAPSHOTS:
        cities = json.loads((directory / f'{snapshot}-cities.json').read_text(encoding='utf-8'))
        districts = json.loads((directory / f'{snapshot}-districts.json').read_text(encoding='utf-8'))
        index, names = defaultdict(list), defaultdict(dict)
        for city in cities:
            index[city['region_id'], normalize(city['name_ar'])].append(city['city_id'])
        for row in districts:
            n = clean(row.get('name_ar'))
            if n:
                key = normalize(re.sub(r'^حي\s+', '', n))
                if key:
                    names[row['region_id'], row['city_id']].setdefault(key, n)
        for region, labels in enumerate(store.values(), 1):
            for label in labels:
                if label in covered:
                    continue
                cityids = index[region, normalize(label)]
                if not cityids and snapshot == SNAPSHOTS[0] and (region, label) in CITY_ALIASES:
                    cityids = index[region, normalize(CITY_ALIASES[region, label])]
                matches = [names[region, i] for i in cityids if names.get((region, i))]
                if len(matches) == 1:
                    covered[label] = sorted(matches[0].values(), key=normalize)
    all_cities = [city for names in store.values() for city in names]
    print('with district choices:', len(covered), '/', len(all_cities), '| district names:', sum(map(len, covered.values())))
    print('manual-only:', '، '.join(city for city in all_cities if city not in covered))
    data = {city: covered.get(city, []) for city in all_cities}
    (SITE / 'assets' / 'checkout-district-data.js').write_text('/* Saudi city/district suggestions; see _build/checkout-district-sources.md. */\nwindow.WASALHA_DISTRICTS=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')


def extra_markup(prefix):
    return (
        f'<div class="field"><label for="{prefix}-region-filter">المنطقة (اختياري)</label><select id="{prefix}-region-filter" name="region" data-region-filter aria-controls="{prefix}-city"><option value="">كل المناطق</option></select></div>\n',
        f'<div class="field"><label for="{prefix}-district">الحي</label><select id="{prefix}-district" name="district" data-district autocomplete="address-level3" aria-describedby="{prefix}-district-help" disabled><option value="">اختر المدينة أولًا</option></select><small id="{prefix}-district-help" data-district-help>تقدر تختار الحي أو تكتبه في خانة العنوان.</small></div>\n'
    )


def replay():
    pages = [SITE / 'index.html', SITE / 'cart.html', *sorted((SITE / 'p').glob('*.html'))]
    count = 0
    for path in pages:
        src = path.read_text(encoding='utf-8')
        if 'data-addr data-single-address' not in src:
            continue
        m = re.search(r'<div class="addr" data-addr data-single-address>\n(<div class="field"><label for="([a-zA-Z0-9_-]+)-city">[^\n]+\n)', src)
        if m:
            region, district = extra_markup(m[2]); src = src[:m.start(1)] + region + m[1] + district + src[m.end(1):]
        elif 'data-region-filter' not in src:
            raise ValueError(f'Unexpected city form: {path}')
        for f in ['app.js', 'checkout-profile.js']:
            v = sha256((SITE / 'assets' / f).read_bytes()).hexdigest()[:8]
            src, n = re.subn(r'(assets/' + re.escape(f) + r'\?v=)[a-z0-9]+', lambda m: m[1] + v, src)
            if n != 1:
                raise ValueError(f'{path}: {f} appears {n} times')
        pre = '../' if path.parent.name == 'p' else ''
        src = re.sub(r'<script src="(?:\.\./)?assets/checkout-district-data\.js[^"\n]*" defer></script>\n', '', src)
        version = sha256((SITE/'assets'/'checkout-district-data.js').read_bytes()).hexdigest()[:8]
        pivot = f'<script src="{pre}assets/app.js?v='
        if src.count(pivot) != 1:
            raise ValueError(f'app marker: {path}')
        src = src.replace(pivot, f'<script src="{pre}assets/checkout-district-data.js?v={version}" defer></script>\n' + pivot, 1)
        path.write_text(src, encoding='utf-8'); count += 1
    if count != 238:
        raise ValueError(f'Expected 238 matching checkout forms, found {count}')
    print(f'Updated {count} actual checkout forms')


if __name__ == '__main__':
    if len(sys.argv) == 2:
        make_data(Path(sys.argv[1]))
    else:
        replay()
