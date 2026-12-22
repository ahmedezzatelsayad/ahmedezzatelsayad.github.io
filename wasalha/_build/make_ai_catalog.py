# -*- coding: utf-8 -*-
"""يبني كتالوج مضغوط للمساعد الذكي من صفحات المنتجات المبنية ويحقنه في api-worker.js"""
import os, re, json, html, hashlib

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(ROOT, '..'))
P = os.path.join(OUT, 'p')

def strip_tags(s):
    s = re.sub(r'<[^>]+>', ' ', s)
    s = html.unescape(s)
    return re.sub(r'\s+', ' ', s).strip()

live = json.load(open(os.path.join(ROOT, 'live.json'), encoding='utf-8'))
SUPPLIER = {}
for _p in live:
    _pub = 'WS-' + hashlib.md5(str(_p['sku']).encode()).hexdigest()[:6].upper()
    SUPPLIER[_pub] = str(_p['sku'])

rows = []
for fn in sorted(os.listdir(P)):
    if not fn.endswith('.html'):
        continue
    h = open(os.path.join(P, fn), encoding='utf-8').read()
    m = re.search(r'"@type": "Product", "name": "(.*?)", "sku": "(.*?)", "category": "(.*?)".*?"price": "(.*?)"', h, re.S)
    if not m:
        continue
    name = json.loads('"' + m.group(1) + '"')
    sku = m.group(2)
    cat = json.loads('"' + m.group(3) + '"')
    price = int(float(m.group(4)))
    dm = re.search(r'<div class="p-desc[^"]*">(.*?)</div>\s*(?:<div|<section|<ul|</div>)', h, re.S)
    desc = strip_tags(dm.group(1)) if dm else ''
    if len(desc) > 320:
        desc = desc[:320].rsplit(' ', 1)[0]
    rows.append([sku, name, cat, price, fn[:-5], desc, SUPPLIER.get(sku, '')])

print('products:', len(rows))
os.makedirs('/tmp', exist_ok=True)
blob = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
block = '/*AI_CATALOG_START*/\nconst AI_CATALOG = ' + blob + ';\n/*AI_CATALOG_END*/'
open('/tmp/ai_catalog.json', 'w', encoding='utf-8').write(blob)

w = os.path.join(OUT, '_backend', 'api-worker.js')
src = open(w, encoding='utf-8').read()
new, n = re.subn(r'/\*AI_CATALOG_START\*/.*?/\*AI_CATALOG_END\*/', lambda _m: block, src, flags=re.S)
if n == 0:
    print('no marker found — skipping splice')
else:
    open(w, 'w', encoding='utf-8').write(new)
    print('spliced catalog:', len(blob), 'bytes')

# ملف السيد الاحتياطي (الـworker بيعمل السيد تلقائيًا من نفس الكتالوج)
_rows = []
for r in rows:
    for k in [r[0], r[6]]:
        if k:
            _rows.append((str(k).replace("'", "''"), r[3]))
open(os.path.join(OUT, '_backend', 'catalog_seed.sql'), 'w', encoding='utf-8').write(
    'INSERT OR REPLACE INTO catalog (sku, price, active) VALUES ' +
    ','.join("('%s',%s,1)" % (k, pr) for k, pr in _rows))
print('catalog_seed.sql rows:', len(_rows))
