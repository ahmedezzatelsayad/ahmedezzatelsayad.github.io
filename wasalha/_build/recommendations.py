"""Add Level 1 recommendation surfaces to the already-rendered live catalogue."""
import hashlib
import html
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
START = '<!-- recommendations-v1:start -->'
END = '<!-- recommendations-v1:end -->'
MARKUP = re.compile(re.escape(START) + r'[\s\S]*?' + re.escape(END) + r'\n?')
NEW_HEADER = 'مختارات ليك | وصلها'
PRIVACY = '''<section id="recommendations"><h2>التوصيات الاختيارية</h2>
<p>تقدر تستخدم وصلها وتشتري بدون تخصيص. إعدادات التوصيات أدناه فيها خيار منفصل لهذا الجهاز وخيار لحساب وصلها، والاثنين مطفّيين من البداية.</p>
<p>لو اخترت تفعيل التخصيص، نستخدم رمز المنتج ونوع التفاعل ووقته من وصلها فقط: تصفّح، إضافة للسلة، أو طلب ناجح. خيار الجهاز يبقى في المتصفح، وما نرفعه للحساب. خيار الحساب يحفظ سجلًا منفصلًا مرتبطًا بمعرّف حساب وصلها، عشان تظهر التوصيات لما تسجّل دخولك. ما نستخدم بريد جوجل أو بياناته أو نشاطك خارج وصلها، ولا نرسل سجل التوصيات لشبكات الإعلانات.</p>
<p>يوقف استخدام كل تفاعل بعد ٣٠ يوم. تقدر تطفي التخصيص وتمسح سجل التوصيات من نفس الصفحة بأي وقت. إطفاؤه ما يحذف طلباتك ولا يأثر على السلة أو إتمام طلب جديد.</p>
<div class="wr" data-recommendations="settings" hidden></div></section>'''


def tag(m):
    return START + m + END + '\n'


def mount(mode):
    return tag(f'<section class="wrap wr" data-recommendations="{mode}" hidden></section>')


def prior(path):
    return MARKUP.sub('',path.read_text(encoding='utf-8'))


def change(path,text):
    if not path.exists() or text!=path.read_text(encoding='utf-8'):
        path.write_text(text,encoding='utf-8')


def once(s,find,new):
    if s.count(find)!=1:
        raise ValueError(f'unexpected marker {find[:60]} count {s.count(find)}')
    return s.replace(find,new,1)


def version(path,func=hashlib.sha256):
    return func(path.read_bytes()).hexdigest()[:10]


def build():
    src={p:prior(p) for p in sorted((ROOT/'p').glob('ws-*.html'))}
    items=[]
    for p,raw in src.items():
        hero=re.search(r'<div class="p-hero" data-view-content data-sku="([^"]+)" data-name="([^"]*)" data-price="([\d.]+)">',raw)
        if hero is None or 'form data-order-form' not in raw:
            continue
        sku,name,price=hero.groups()
        block=raw[hero.end():raw.index('<section',hero.end())]
        category=re.search(r'<div class="p-info">\s*<span class="cat">([^<]+)</span>',block)
        photo=re.search(r'<img src="\.\./(assets/[a-zA-Z0-9_./-]+)"[^>]*data-gal-img',block)
        if not (category and photo):
            raise ValueError(f'no category or image in {p.name}')
        image=photo.group(1)
        if not (ROOT/image).is_file() or '..' in Path(image).parts:
            raise ValueError(f'unavailable image for {p.name}')
        items.append(dict(sku=html.unescape(sku),name=html.unescape(name),price=float(price),category=html.unescape(category.group(1)),path='p/'+p.name,image=image))
    source=json.loads((ROOT/'_build/live.json').read_text(encoding='utf-8'))
    expected={x['sku']:x['price'] for x in source}
    if {x['sku']:x['price'] for x in items}!=expected or len(items)!=len(expected):
        raise ValueError('recommendation catalogue differs from live build product/price source')
    index=ROOT/'index.html'; home=prior(index)
    # Generic recommendations follow the store's curated starting order. The catalogue list is complete.
    display_order=list(dict.fromkeys(re.findall(r'<article class="card" data-sku="([^"]+)"',home)))
    rank={sku:i for i,sku in enumerate(display_order)}
    items.sort(key=lambda x:rank.get(x['sku'],len(rank)))
    catalogue=ROOT/'data/recommendations-v1.json'
    change(catalogue,json.dumps({'items':items},ensure_ascii=False,separators=(',',':'))+'\n')
    j=version(ROOT/'assets/recommendations.js');c=version(ROOT/'assets/recommendations.css');v=version(catalogue)
    app=hashlib.md5((ROOT/'assets/app.js').read_bytes()).hexdigest()[:8]
    def assets(depth=0):
        pre='../'*depth
        return tag(f'<link rel="stylesheet" href="{pre}assets/recommendations.css?v={c}">\n<script defer src="{pre}assets/recommendations.js?v={j}" data-catalog="data/recommendations-v1.json?v={v}"></script>')
    def install(raw,depth=0):
        raw=re.sub(r'(assets/app\.js\?v=)[a-zA-Z0-9]+',lambda m:m[1]+app,raw)
        return once(raw,'</head>',assets(depth)+'</head>')
    use={i['path'] for i in items}
    for p,s in src.items():
        if 'p/'+p.name not in use:
            continue
        # After the sticky buy area, keep predictions out of the order form.
        change(p,install(once(s,'</main>',mount('product')+'</main>'),1))
    cart=ROOT/'cart.html'; change(cart,install(once(prior(cart),'</main>',mount('cart')+'</main>')))
    end=home.index('</section>',home.index('id="home-offers"'))+len('</section>') if 'id="home-offers"' in home else -1
    if end>0:home_mount=home[:end]+mount('home')+home[end:]
    else:home_mount=once(home,'</main>',mount('home')+'</main>')
    change(index,install(home_mount))
    privacy=ROOT/'privacy.html';s=prior(privacy)
    s=once(s,'</section></div></main>',tag(PRIVACY)+'</section></div></main>')
    change(privacy,install(s))
    prefix,_,footer=home.partition('</main>');pos=prefix.index('<main>')
    shell=prefix[:pos]
    shell=re.sub(r'<title>.*?</title>',f'<title>{NEW_HEADER}</title>',shell,count=1)
    shell=re.sub(r'(<meta (?:name="description"|property="og:description") content=")[^"]+"',lambda m:m[1]+'توصيات منتجات وصلها."',shell)
    shell=re.sub(r'(<meta property="og:title" content=")[^"]+"',lambda m:m[1]+NEW_HEADER+'"',shell)
    shell=re.sub(r'((?:<link rel="canonical" href|<meta property="og:url" content)="https://ahmedezzatelsayad.github.io/wasalha/)">',r'\1recommendations.html">',shell)
    shell=re.sub(r'<script type="application/ld\+json">[^\n]*"FAQPage"[^\n]*</script>\n?', '', shell)
    loc='<link rel="stylesheet" href="assets/home-offers.css?';shell='\n'.join(line for line in shell.split('\n') if loc not in line)
    body='<main><div class="wrap wr-intro"><noscript><h1>مختارات ليك</h1><p>فعّل جافاسكربت لعرض الاقتراحات، أو <a href="index.html#products">تصفّح المنتجات</a>.</p></noscript></div><div class="wr-page">'+mount('full')+'</div></main>'
    change(ROOT/'recommendations.html',install(shell)+body+footer)
    sp=ROOT/'sitemap.xml'; s=sp.read_text(encoding='utf-8'); canonical='https://ahmedezzatelsayad.github.io/wasalha/recommendations.html'
    if canonical not in s:change(sp,once(s,'</urlset>',f'  <url><loc>{canonical}</loc><changefreq>weekly</changefreq></url>\n</urlset>'))
    print('recommendations:',len(items),'validated products')


if __name__=='__main__':
    build()
