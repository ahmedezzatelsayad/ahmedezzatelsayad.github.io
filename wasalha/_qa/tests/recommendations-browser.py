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
  if not live:
   call('Page.addScriptToEvaluateOnNewDocument', source="""window.sent=[];const orig=window.fetch;window.fetch=(u,o={})=>{const v=new URL(u,location.href);if(v.origin===location.origin)return orig(u,o);const h=new Headers(o.headers);if(v.pathname.startsWith('/api/recommendations')){const m=o.method||'GET';sent.push({path:v.pathname,method:m,auth:h.has('Authorization'),payload:o.body?JSON.parse(o.body):null});let enabled=localStorage.getItem('test-account-enabled')==='1';if(v.pathname.endsWith('/consent')){enabled=m!=='DELETE';localStorage.setItem('test-account-enabled',enabled?'1':'0');return Promise.resolve(new Response(JSON.stringify({enabled}),{status:200}));}if(v.pathname.endsWith('/events'))return Promise.resolve(new Response('{"ok":true}',{status:200}));return Promise.resolve(new Response(JSON.stringify({available:true,enabled:enabled&&h.has('Authorization'),history:enabled&&h.has('Authorization')?[{sku:'S-0199',action:'view',seen_at:Math.floor(Date.now()/1000)}]:[],best:[]}),{status:200}));}return Promise.resolve(new Response('{"fixture":true}',{status:409}));};""")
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
  def ready(sel):
   assert js("new Promise(resolve=>{let n=0;const done=()=>{if(document.querySelector("+json.dumps(sel)+"))return resolve(true);if(++n>80)return resolve(false);setTimeout(done,50)};done()})"),sel
  for label,w,h,m in [('desktop',1280,900,False),('mobile',390,844,True)]:
   dims(w,h,m);visit('recommendations.html');js('localStorage.clear()');ready('.wr-card')
   check('recommendations page shows products, no settings panel',"!document.querySelector('.wr-privacy') && document.querySelector('.wr-heading h1').textContent==='مختارات ليك'")
   snap('reco-no-panel-'+label,'[data-recommendations]');visit('privacy.html?fixture='+label+'#recommendations')
   ready('.wr-privacy button');check(label+' guest has no history before choosing',"!localStorage.wasalha_recommendations_v1 && !document.documentElement.dataset.wasalhaRecOrder")
   snap('reco-settings-'+label,'.wr-privacy');js("document.querySelector('.wr-privacy button').click()")
   check('device opt-in starts with no historical import',"JSON.parse(localStorage.wasalha_recommendations_v1).history.length===0")
   visit('p/ws-5143d8.html');ready('.wr-card');check('product same-category recommendation excludes itself',"document.querySelector('.wr-heading h2').textContent==='شوف كمان' && ![...document.querySelectorAll('.wr-card')].some(x=>x.href.endsWith('/p/ws-5143d8.html'))")
   snap('reco-product-'+label,'[data-recommendations]');js("document.querySelector('.cta-add').click()")
   for _ in range(30):
    if js("JSON.parse(localStorage.wasalha_recommendations_v1).history.some(e=>e.action==='add')"):break
    time.sleep(.05)
   check('guest behavior is stored only on device',"JSON.parse(localStorage.wasalha_recommendations_v1).history.map(e=>e.action).sort().join(',')==='add,view' && JSON.parse(localStorage.wasalha_cart)[0].qty===1"+(' && !sent.some(e=>e.method!=="GET"||e.auth)' if not live else ''))
   visit('p/ws-e587c1.html');ready('.wr-card');visit('index.html');ready('.wr-card');check('homepage shows recently viewed',"document.querySelector('.wr-reason').textContent==='شوفتها مؤخرًا' && document.querySelector('.wr-card').href.endsWith('/p/ws-e587c1.html')")
   snap('reco-home-'+label,'[data-recommendations]');visit('cart.html');ready('.wr-card');check('cart complements without checkout changes',"document.querySelector('.wr-heading h2').textContent==='أشياء تكمل طلبك' && !!document.querySelector('#checkout[data-cart-form]') && ![...document.querySelectorAll('.wr-card')].some(x=>x.href.endsWith('/p/ws-5143d8.html'))")
   snap('reco-cart-'+label,'[data-recommendations]');visit('privacy.html#recommendations');ready('.wr-privacy button');js("document.querySelector('.wr-privacy button').click()");check('device withdrawal clears history',"localStorage.getItem('wasalha_recommendations_v1')===null")
  if not live:
   js("localStorage.setItem('wasalha_token','synthetic_fixture_token_no_real_account');localStorage.setItem('wasalha_recommendations_v1',JSON.stringify({notice:'recommendations-v1',opted:true,history:[{sku:'S-0199',action:'view',at:Date.now()}]}))");visit('privacy.html?fixture=account#recommendations');ready('.wr-privacy button:nth-of-type(3)')
   check('signed in does not inherit device browsing',"!Array.from(document.querySelectorAll('.wr-reason')).some(x=>x.textContent==='شوفتها مؤخرًا')")
   js("Array.from(document.querySelectorAll('.wr-privacy button')).find(x=>x.textContent==='أوافق على تخصيص حساب وصلها').click()")
   ready('html[data-wasalha-rec-order=allowed]');check('account opt-in is a separate authenticated call',"sent.some(e=>e.path.endsWith('/consent')&&e.auth&&e.method==='POST'&&e.payload.notice==='recommendations-v1')")
   visit('p/ws-5143d8.html?fixture=account');ready('html[data-wasalha-rec-order=allowed]');time.sleep(.2)
   check('enabled account view carries only exact SKU/action',"sent.some(e=>e.path.endsWith('/events')&&e.auth&&e.payload.sku==='S-0199'&&Object.keys(e.payload).sort().join(',')==='action,sku')")
   visit('privacy.html?fixture=withdraw#recommendations');ready('html[data-wasalha-rec-order=allowed]');js("Array.from(document.querySelectorAll('.wr-privacy button')).find(x=>x.textContent==='طفي تخصيص الحساب وامسح سجل التوصيات').click()");time.sleep(.3)
   check('authenticated deletion disables current account only',"!document.documentElement.dataset.wasalhaRecOrder && sent.some(e=>e.path.endsWith('/consent')&&e.method==='DELETE'&&e.auth)")
  assert not errors,errors
 finally:
  p.terminate()
  try:p.wait(timeout=5)
  except subprocess.TimeoutExpired:p.kill();p.wait()
