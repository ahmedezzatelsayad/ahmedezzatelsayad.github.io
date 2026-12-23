import base64, functools, http.server, json, pathlib, socket, subprocess, sys, tempfile, threading, time, urllib.request
import websocket
root=pathlib.Path(sys.argv[1]);out=pathlib.Path('/downloads/home-offer-proof');out.mkdir(exist_ok=True)
live='--live' in sys.argv
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=root));threading.Thread(target=server.serve_forever,daemon=True).start()
base='https://ahmedezzatelsayad.github.io/wasalha/' if live else f'http://127.0.0.1:{server.server_port}/wasalha/'
with socket.socket() as s:
 s.bind(('127.0.0.1',0));port=s.getsockname()[1]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
 p=subprocess.Popen(['google-chrome','--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--no-proxy-server','--remote-allow-origins=*',f'--user-data-dir={d}',f'--remote-debugging-port={port}','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE ahmedezzatelsayad.github.io, EXCLUDE 127.0.0.1','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
  for _ in range(90):
   try:
    with urllib.request.urlopen(f'http://127.0.0.1:{port}/json') as res: target=json.load(res)[0]['webSocketDebuggerUrl'];break
   except OSError:time.sleep(.1)
  ws=websocket.create_connection(target,timeout=24);serial=0;errors=[]
  def call(method,**params):
   global serial
   serial+=1;ws.send(json.dumps({'id':serial,'method':method,'params':params}))
   while True:
    r=json.loads(ws.recv())
    if r.get('method')=='Runtime.exceptionThrown':errors.append(r['params']['exceptionDetails'])
    if r.get('id')==serial:
     if 'error' in r:raise ValueError(r)
     return r.get('result',{})
  def js(code):
   r=call('Runtime.evaluate',expression=code,awaitPromise=True,returnByValue=True)
   if 'exceptionDetails' in r:raise ValueError(r)
   return r['result'].get('value')
  def check(name,code):
   assert js(code),name
   print('PASS',name,flush=True)
  call('Page.enable');call('Runtime.enable');call('Network.enable')
  call('Network.setBlockedURLs',urls=['https://wasalha-api.awn-chat-eg.workers.dev/*'])
  call('Page.addScriptToEvaluateOnNewDocument',source='''window.sent=[];const prev=window.fetch;window.fetch=(u,o={})=>{const v=new URL(u,location.href);if(v.origin!==location.origin){if(v.pathname==='/api/homepage-offers/order')sent.push(JSON.parse(o.body));return Promise.resolve(new Response(JSON.stringify({error:'fixture_only',message:'اختبار محلي بدون طلب حقيقي'}), {status:409,headers:{'content-type':'application/json'}}));}return prev(u,o);};''')
  def dims(w,h,m):call('Emulation.setDeviceMetricsOverride',width=w,height=h,deviceScaleFactor=1,mobile=m)
  def visit(path):
   call('Page.navigate',url=base+path)
   for _ in range(125):
    try:
     if js('location.href')==base+path and js('document.readyState')=='complete':break
    except ValueError:pass
    time.sleep(.07)
   else:raise AssertionError(path)
   js('document.fonts.ready.then(()=>true)');time.sleep(.15)
  def snap(label,sel):
   js(f'document.querySelector({json.dumps(sel)}).scrollIntoView({{block:"start",behavior:"instant"}})');time.sleep(.22)
   fn=out/(('live-' if live else 'review-')+label+'.png');fn.write_bytes(base64.b64decode(call('Page.captureScreenshot',format='png',fromSurface=True)['data']));print(fn)
  for label,w,h,m in [('desktop',1280,900,False),('mobile',390,844,True)]:
   dims(w,h,m);visit('index.html');
   check(label+' position, seven labeled offers, no horizontal overflow','''document.querySelector('[data-slider]').nextElementSibling.id==='home-offers' && [...document.querySelectorAll('[data-ho-pick]')].map(b=>b.dataset.hoPrice).join(',')==='119,149,129,99,109,74,139' && document.documentElement.scrollWidth<=innerWidth && document.querySelector('#ho-checkout').hidden''')
   snap(label,'#home-offers');
   if label=='mobile':
    snap('mobile-lower','.ho-card:nth-child(3)')
   check(label+' product images loaded', '''Promise.all([...document.querySelectorAll('.ho-media img')].map(i=>{i.loading='eager';return i.decode()})).then(()=>[...document.querySelectorAll('.ho-media img')].every(i=>i.naturalWidth>0))''')
   js('localStorage.wasalha_cart=JSON.stringify([{sku:"unrelated",price:56,qty:1}]);document.querySelector("[data-ho-pick=KSA-301]").click();window.f=document.querySelector("[data-home-offer-form]");')
   check('LC313 selects 149 and one independent item', '''f.closest('#ho-checkout').hidden===false&&document.querySelector('[data-ho-total]').innerText.includes('149')&&document.querySelector('[data-ho-selection]').innerText.includes('LC313')&&!f.elements.coupon&&!f.elements.bump''')
   snap('checkout-'+label,'#ho-checkout')
   js('f.requestSubmit()');check('missing delivery details never post','sent.length===0')
   js('''Object.assign(f.elements.name,{value:'محمد تجريبي'});f.elements.phone.value='0500001111';f.elements.region.value='الرياض';f.elements.region.dispatchEvent(new Event('change'));f.elements.city.value='الرياض';f.elements.street.value='شارع تجريبي';f.elements.building.value='1234';f.elements.zip.value='12345';f.requestSubmit();''');time.sleep(.12)
   check('mocked POST contains one exact SKU and does not touch the cart','''sent.length===1&&sent[0].offer_sku==='KSA-301'&&sent[0].items.length===1&&sent[0].items[0].qty===1&&sent[0].items[0].price===149&&JSON.parse(localStorage.wasalha_cart)[0].sku==='unrelated' ''')
  for slug,price in [('ws-e587c1',119),('ws-862b40',89),('ws-96c9cc',129),('ws-3c072a',99),('ws-f2b397',139),('ws-e22460',109),('ws-5143d8',85),('ws-9a75ba',109),('ws-5f6ccb',115),('ws-2f28d7',74),('ws-c2339f',125),('ws-45545a',119),('ws-d5529a',189)]:
   visit('p/'+slug+'.html');check(slug+' regular price '+str(price),f"document.querySelector('.p-info .price').innerText.includes('{price}') && !document.querySelector('[data-home-offer-form]')")
  visit('p/ws-5f6ccb.html')
  check('Gaming set lists verified box contents',"document.querySelector('[data-desc]').innerText.includes('سماعة رأس بميكروفون') && document.querySelector('[data-desc]').innerText.includes('لوحة ماوس')")
  visit('p/ws-9a75ba.html');check('VR requires a phone and is not standalone',"document.querySelector('[data-desc]').innerText.includes('جوالًا متوافقًا') && document.querySelector('[data-desc]').innerText.includes('ليست نظارة مستقلة')")

  for label,w,h,m in [('desktop',1280,900,False),('mobile',390,844,True)]:
   dims(w,h,m);visit('index.html');snap('massager-'+label,'.ho-card:nth-child(7)')
   if '--massager-only' in sys.argv:continue
   visit('c/electronics.html')
   check('badge matches displayed browse price '+label, """[...document.querySelectorAll('.card [data-add][data-price]')].every(b=>!!b.closest('.card').querySelector('.art .ship-free') === (+b.dataset.price > 149)) && [...document.querySelectorAll('.card .art .ship-free')].some(b=>getComputedStyle(b).backgroundColor==='rgb(170, 38, 55)' && b.getBoundingClientRect().width > 45)""")
   snap('grid-badge-'+label,'.card:has(.ship-free)')
  for path in ('index.html','c/tools.html','c/free-shipping.html'):
   visit(path);check('retired washer absent from '+path,"!document.querySelector('[data-sku=KSA-079],a[href*=ws-84195d],img[src*=ksa-079]')")
  if '--collection' in sys.argv:
   for label,w,h,m in [('desktop',1280,900,False),('mobile',390,844,True)]:
    dims(w,h,m);visit('index.html');check('homepage cap and more link '+label,"document.querySelectorAll('.ho-card').length===7 && document.querySelector('.ho-more a').getAttribute('href')==='c/free-shipping.html'");snap('collection-link-'+label,'.ho-card:nth-child(7)')
    visit('c/free-shipping.html');check('collection 7 offers, every >149 normal SKU once '+label,"""document.querySelector('h1').textContent==='عروض التوصيل المجاني' && document.querySelectorAll('[data-collection-offer]').length===7 && [...document.querySelectorAll('[data-collection-regular] .card')].length===23 && [...document.querySelectorAll('[data-collection-regular] .card')].every(c=>+c.querySelector('[data-price]').dataset.price>149 && c.querySelector('.art .ship-free')) && document.documentElement.scrollWidth<=innerWidth && new Set([...document.querySelectorAll('.fo-page .card')].map(c=>c.dataset.collectionOffer||c.dataset.sku)).size===30""")
    check('special price links preserve the independent homepage offer '+label,"document.querySelector('[data-collection-offer=KSA4210] .actions a').getAttribute('href')==='../#offer-ksa4210' && document.querySelector('[data-collection-offer=KSA4210] .price').textContent.includes('139')")
    snap('collection-'+label,'.fo-intro');snap('collection-grid-'+label,'[data-collection-regular]')
    visit('#offer-ksa4210');check('offer anchors to exact approved item '+label,"document.querySelector(':target [data-ho-pick]').dataset.hoPick==='KSA4210'")
  if '--sticky' in sys.argv:
   for label,w,h in [('standard',390,844),('narrow',320,680)]:
    dims(w,h,True);visit('p/ws-5143d8.html');js('localStorage.removeItem("wasalha_cart")');visit('p/ws-5143d8.html?sticky-test='+label)
    check('fresh product add control intact '+label,"document.querySelector('[data-sticky-cart-actions]').hidden && getComputedStyle(document.querySelector('.sticky-add')).display!=='none'")
    js("document.querySelector('.cta-add').click()");time.sleep(.4)
    check('post-add actions and quantity '+label,"""!document.querySelector('[data-sticky-cart-actions]').hidden && getComputedStyle(document.querySelector('.sticky-add')).display==='none' && JSON.parse(localStorage.wasalha_cart)[0].qty===1 && [...document.querySelectorAll('.sticky-cart-actions a')].map(a=>a.textContent).join('|')==='كمّل تسوق|خلّص الطلب' && document.documentElement.scrollWidth<=innerWidth""")
    check('white and green and distinct actual targets '+label,"""getComputedStyle(document.querySelector('.keep-shopping')).backgroundColor==='rgb(255, 255, 255)' && getComputedStyle(document.querySelector('.go-checkout')).backgroundColor==='rgb(8, 118, 95)' && document.querySelector('.keep-shopping').href===new URL('../#products',location.href).href && document.querySelector('.go-checkout').hash==='#checkout'""")
    snap('sticky-'+label,'.p-hero');js("document.querySelector('.go-checkout').click()");time.sleep(.6)
    check('green opens real cart checkout and does not send '+label,"location.pathname.endsWith('/cart.html') && location.hash==='#checkout' && document.querySelector('#checkout[data-cart-form]') && JSON.parse(localStorage.wasalha_cart)[0].qty===1 && sent.length===0")
    visit('p/ws-5143d8.html');check('returning product keeps checkout available '+label,"!document.querySelector('[data-sticky-cart-actions]').hidden")
  assert not errors,errors
 finally:
  p.terminate()
  try:p.wait(timeout=5)
  except subprocess.TimeoutExpired:p.kill();p.wait()
