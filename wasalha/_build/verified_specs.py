"""Render researched product-specific facts, without guessing fallback values."""
from html import escape
from pathlib import Path
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parent
DATA = json.loads((ROOT / 'specs_verified.json').read_text(encoding='utf-8'))
STYLE_PATH = ROOT.parent / 'assets' / 'product-specs.css'
STYLE = f'<link rel="stylesheet" href="../assets/product-specs.css?v={hashlib.sha256(STYLE_PATH.read_bytes()).hexdigest()[:10]}">\n'
ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>'
DETAILS_PATTERN = re.compile(r'(?:<section class="block tight" id="specs">.*?</section>\s*)?<section class="block tight"><div class="sec-head"><h2>تفاصيل المنتج</h2></div>\s*<table class="specs">.*?</table></section>', re.S)
DESC_PATTERN = re.compile(r'<div class="p-desc-wrap"><div class="p-desc open" data-desc>.*?</div></div>(?:\s*<a class="product-spec-link"[^>]*>.*?</a>)?', re.S)


def record(sku):
    return DATA.get(str(sku).upper().strip())


def intro(item):
    return '<div class="p-desc-wrap"><div class="p-desc open" data-desc>' + escape(item['summary']) + '</div></div>\n<a class="product-spec-link" href="#specs">شوف المواصفات</a>'


def group(rows, cls):
    cells = ''.join(f'<div><dt>{escape(label)}</dt><dd><bdi>{escape(value)}</bdi></dd></div>' for label, value in rows if label and value)
    return f'<dl class="{cls}">{cells}</dl>' if cells else ''


def details(item):
    label = 'عن العطر' if item['type'] == 'perfume' else 'عن المنتج'
    notes = group(item.get('notes', []), 'product-spec-notes')
    notes = '<h3>النوتات العطرية</h3>' + notes if notes else ''
    return (f'<section id="specs" class="product-specs" aria-labelledby="product-spec-title">'
            f'<div class="product-spec-head">{ICON}<div><div class="product-spec-kicker">{label}</div>'
            f'<h2 id="product-spec-title">المواصفات في لمحة</h2></div></div>'
            f'{group(item["facts"], "product-spec-facts")}{notes}</section>')


def update_pages():
    """Small, deterministic release of researched SKUs without rebuilding prices or stock."""
    pages = ROOT.parent / 'p'
    for sku, item in DATA.items():
        file = pages / (item['page'] + '.html')
        src = file.read_text(encoding='utf-8')
        if not re.search(r'\bdata-add data-sku="' + re.escape(sku) + r'"', src, flags=re.I):
            raise ValueError(f'mismatching product: {sku} in {file.name}')
        if '<section id="specs" class="product-specs"' in src:
            src, n = re.subn(r'<section id="specs" class="product-specs"[^>]*>.*?</section>', lambda _: details(item), src, flags=re.S)
        else:
            src, n = DETAILS_PATTERN.subn(lambda _: details(item), src)
        if n != 1:
            raise ValueError(f'{file.name}: {n} matching detail blocks')
        src, n = DESC_PATTERN.subn(lambda _: intro(item), src)
        if n != 1:
            raise ValueError(f'{file.name}: {n} matching descriptions')
        src = re.sub(r'<link rel="stylesheet" href="\.\./assets/product-specs\.css[^"\n]*">\n?', '', src)
        if src.count('</head>') != 1:
            raise ValueError(file.name)
        src = src.replace('</head>', STYLE + '</head>', 1)
        file.write_text(src, encoding='utf-8')


if __name__ == '__main__':
    update_pages()
