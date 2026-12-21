#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""KSA Drop → وصلها catalogue sync.

يجيب المخزون وسعر الجملة الحقيقيين من بوابة KSA Drop، يكتبهم في
wasalha/_build/stock.json، يعيد بناء المتجر، ويعمل commit + push لو حصل تغيير.

التشغيل (من جذر الريبو):
    export KSADROP_EMAIL='...'
    export KSADROP_PASSWORD='...'
    export GITHUB_TOKEN='...'          # اختياري — لو مش موجود مش هيحصل push
    python3 wasalha/_build/sync.py

خيارات:
    --dry-run     يجيب البيانات ويكتب stock.json من غير build ولا push
    --no-push     يعمل build ويعمل commit محلي بس

الأمان: مفيش أي باسورد أو توكن في الكود. كلهم من متغيرات البيئة،
واللوج بيكتب عدّادات وأسماء SKU بس — مفيش بيانات دخول.

الجدولة المقترحة: كل يوم ٩:٠٠ ص و٩:٠٠ م بتوقيت القاهرة.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
import urllib.error
from http.cookiejar import CookieJar

BASE = 'https://portal.ksadrop.com'
ROOT = os.path.dirname(os.path.abspath(__file__))          # wasalha/_build
SITE = os.path.dirname(ROOT)                                # wasalha
REPO = os.path.dirname(SITE)                                # repo root
STOCK_FILE = os.path.join(ROOT, 'stock.json')
LOG_FILE = os.path.join(ROOT, 'sync.log')
PER_PAGE = 200
UA = 'Mozilla/5.0 (compatible; wasalha-sync/1.0)'


def log(msg):
    line = '%s  %s' % (time.strftime('%Y-%m-%d %H:%M:%S'), msg)
    print(line)
    with open(LOG_FILE, 'a', encoding='utf-8') as fh:
        fh.write(line + '\n')


class Portal:
    def __init__(self):
        self.jar = CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar))

    def _xsrf(self):
        for c in self.jar:
            if c.name == 'XSRF-TOKEN':
                return urllib.parse.unquote(c.value)
        return ''

    def get(self, path, accept='application/json'):
        req = urllib.request.Request(BASE + path, headers={
            'User-Agent': UA, 'Accept': accept, 'Referer': BASE + '/login'})
        return self.opener.open(req, timeout=40)

    def login(self, email, password):
        # 1) صفحة الدخول عشان نزرع كوكيز الجلسة + XSRF
        self.get('/login', accept='text/html').read()
        body = json.dumps({'email': email, 'password': password}).encode()
        req = urllib.request.Request(BASE + '/login', data=body, method='POST', headers={
            'User-Agent': UA, 'Content-Type': 'application/json',
            'Accept': 'application/json', 'Referer': BASE + '/login',
            'X-XSRF-TOKEN': self._xsrf()})
        try:
            res = self.opener.open(req, timeout=40)
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode('utf-8', 'replace')[:300]
            raise RuntimeError('login rejected (HTTP %s): %s' % (exc.code, detail))
        if res.status not in (200, 204, 302):
            raise RuntimeError('login failed: HTTP %s' % res.status)
        return True

    def products(self):
        page = 1
        while True:
            res = self.get('/portal/api/products?per_page=%d&page=%d' % (PER_PAGE, page))
            payload = json.loads(res.read().decode('utf-8'))
            rows = payload.get('data') if isinstance(payload, dict) else payload
            if not rows:
                return
            for row in rows:
                yield row
            if isinstance(payload, dict) and payload.get('next_page_url') is None and len(rows) < PER_PAGE:
                return
            page += 1
            if page > 40:
                return


def pick(row, *names):
    for n in names:
        if n in row and row[n] not in (None, ''):
            return row[n]
        for k in row:
            if k.lower() == n.lower() and row[k] not in (None, ''):
                return row[k]
    return None


def fetch_stock(email, password):
    p = Portal()
    p.login(email, password)
    out, seen = {}, 0
    for row in p.products():
        seen += 1
        sku = pick(row, 'sku', 'code', 'reference')
        if not sku:
            continue
        stock = pick(row, 'stock', 'quantity', 'qty', 'inventory')
        cost = pick(row, 'price', 'cost', 'wholesale_price', 'unit_price')
        try:
            stock = int(float(stock)) if stock is not None else None
        except (TypeError, ValueError):
            stock = None
        try:
            cost = round(float(cost), 2) if cost is not None else None
        except (TypeError, ValueError):
            cost = None
        out[str(sku)] = {'stock': stock, 'cost': cost}
    log('fetched %d products from KSA Drop (%d with a sku)' % (seen, len(out)))
    return out


def write_stock(data):
    old = {}
    if os.path.exists(STOCK_FILE):
        try:
            old = json.load(open(STOCK_FILE, encoding='utf-8'))
        except Exception:
            old = {}
    json.dump(data, open(STOCK_FILE, 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1, sort_keys=True)
    changed = []
    for sku, row in data.items():
        prev = old.get(sku) or {}
        if prev.get('stock') != row.get('stock') or prev.get('cost') != row.get('cost'):
            changed.append('%s %s→%s / %s→%s' % (sku, prev.get('stock'), row.get('stock'),
                                                 prev.get('cost'), row.get('cost')))
    log('stock.json written: %d skus, %d changed' % (len(data), len(changed)))
    for c in changed[:40]:
        log('  ' + c)
    if len(changed) > 40:
        log('  ... %d more' % (len(changed) - 40))
    return len(changed)


def run(cmd, cwd):
    res = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    if res.returncode != 0:
        log('FAILED: %s' % ' '.join(cmd))
        log((res.stderr or res.stdout or '')[-1200:])
    return res.returncode == 0


def from_json(path):
    """بديل الدخول بالإيميل: ملف JSON فيه صفوف المنتجات زي ما طلعت من /portal/api/products."""
    raw = json.load(open(path, encoding='utf-8'))
    rows = raw.get('data') if isinstance(raw, dict) else raw
    out = {}
    for row in rows or []:
        sku = pick(row, 'sku', 'code', 'reference')
        if not sku:
            continue
        stock = pick(row, 'stock', 'quantity', 'qty', 'inventory')
        cost = pick(row, 'price', 'cost', 'wholesale_price', 'unit_price')
        try:
            stock = int(float(stock)) if stock is not None else None
        except (TypeError, ValueError):
            stock = None
        try:
            cost = round(float(cost), 2) if cost is not None else None
        except (TypeError, ValueError):
            cost = None
        out[str(sku)] = {'stock': stock, 'cost': cost}
    log('loaded %d products from %s' % (len(out), path))
    return out


def main(argv):
    dry = '--dry-run' in argv
    push = '--no-push' not in argv
    src = None
    if '--from-json' in argv:
        src = argv[argv.index('--from-json') + 1]
    log('sync start' + (' (dry-run)' if dry else ''))
    if src:
        try:
            data = from_json(src)
        except Exception as exc:
            log('ERROR reading %s: %s' % (src, exc))
            return 1
    else:
        email = os.environ.get('KSADROP_EMAIL', '').strip()
        password = os.environ.get('KSADROP_PASSWORD', '').strip()
        if not email or not password:
            log('ERROR: set KSADROP_EMAIL and KSADROP_PASSWORD, or pass --from-json FILE')
            return 2
        try:
            data = fetch_stock(email, password)
        except Exception as exc:
            log('ERROR talking to KSA Drop: %s' % exc)
            return 1
    changed = write_stock(data)
    if dry:
        log('dry-run: stopping before build')
        return 0
    if not run([sys.executable, os.path.join(ROOT, 'build.py')], REPO):
        return 1
    log('site rebuilt')
    if changed == 0 and '--force' not in argv:
        log('nothing changed — no commit')
        return 0
    if not run(['git', 'add', 'wasalha'], REPO):
        return 1
    if not run(['git', 'commit', '-m',
                'wasalha: stock sync %s (%d sku updated)' % (time.strftime('%Y-%m-%d %H:%M'), changed)], REPO):
        log('nothing to commit')
    if push:
        token = os.environ.get('GITHUB_TOKEN', '').strip()
        remote = 'origin'
        if token:
            remote = 'https://x-access-token:%s@github.com/ahmedezzatelsayad/ahmedezzatelsayad.github.io.git' % token
        if run(['git', 'push', remote, 'HEAD:main'], REPO):
            log('pushed to main — GitHub Pages will publish in ~30-60s')
        else:
            return 1
    log('sync done')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
