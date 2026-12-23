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
  call('Page.addScriptToEvaluateOnNewDocument',source="""const f=window.fetch;window.fetch=(u,o)=>{if(String(u).includes('/api/account/me?view=delivery'))return Promise.resolve(new Response(JSON.stringify({user:{name:'Fixture Shopper',phone:'0500001111'},addresses:[{region:'الرياض',city:'الرياض',district:'حي النرجس',street:'شارع الأمير فيصل',building:'1234',zip:'12345',is_default:1}]}),{status:200}));return f(u,o);};""")
  dims(390,844,True)
  visit('p/ws-5143d8.html');ready('.cta-add');js("document.querySelector('.cta-add').click()")
  visit('cart.html#checkout');ready('[data-single-address] option:nth-child(2)')
  check('single field and real city options',"!!document.querySelector('#checkout textarea[name=address]') && document.querySelector('#checkout select[name=city]').options.length>20 && !document.querySelector('#checkout [name=street],#checkout [name=building],#checkout [name=zip],#checkout [name=extra],#checkout [name=district]') && !document.querySelector('#checkout [name=national_code]').required")
  js("localStorage.setItem('wasalha_token','offline_fixture_only')");visit('cart.html?fixture=saved#checkout');ready('.cust-choices select:not([hidden])')
  check('saved address prefills city and one editable address without inventing a code',"document.querySelector('#checkout [name=city]').value==='الرياض' && document.querySelector('#checkout textarea[name=address]').value.includes('حي النرجس') && document.querySelector('#checkout textarea[name=address]').value.includes('12345') && document.querySelector('#checkout [name=national_code]').value==='' && document.querySelector('#checkout [name=name]').value==='Fixture Shopper'")
  snap('single-address-checkout-mobile','[data-single-address]');check('no order submitted',"!JSON.parse(localStorage.getItem('wasalha_orders')||'[]').length")
 finally:
  p.terminate()
  try:p.wait(timeout=5)
  except subprocess.TimeoutExpired:p.kill();p.wait()
