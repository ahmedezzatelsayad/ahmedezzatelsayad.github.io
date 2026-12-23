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
  if not live:
   call('Page.addScriptToEvaluateOnNewDocument',source="""window.fixturePosts=[];const f=window.fetch;window.fetch=(u,o={})=>{const url=new URL(u,location.href);if(url.hostname==='wasalha-api.awn-chat-eg.workers.dev'){if(o.method==='POST'&&/\/api\/(order|homepage-offers\/order)$/.test(url.pathname))fixturePosts.push({path:url.pathname,body:JSON.parse(o.body)});return Promise.resolve(new Response('{"error":"fixture_only"}',{status:400}));}return f(u,o)};""")
  dims(390,844,True);visit('p/ws-5143d8.html');ready('.cta-add');js("document.querySelector('.cta-add').click()")
  visit('cart.html#checkout');ready('#checkout [data-all-cities] optgroup')
  check('13 optional regions, all 150 original cities, district waits on city',"document.querySelector('#checkout [data-region-filter]').options.length===14 && document.querySelector('#checkout [data-all-cities]').options.length===151 && document.querySelector('#checkout [data-district]').disabled")
  def field(form,name,value):
   js(f"(()=>{{const el=document.querySelector({json.dumps(form)}).elements[{json.dumps(name)}];el.value={json.dumps(value)};el.dispatchEvent(new Event('change',{{bubbles:true}}))}})()")
  form='form[data-cart-form]'
  def address_form(form):
   field(form,'region','الرياض');field(form,'city','الرياض');field(form,'district','حي النرجس');field(form,'address','شارع الأمير فيصل، مبنى ١٢٣٤');
  field(form,'region','مكة المكرمة');field(form,'city','جدة');
  check('region filters cities; Jeddah has verified names and a manual option',"document.querySelector('#checkout [data-all-cities]').querySelectorAll('optgroup').length===1 && Array.from(document.querySelector('#checkout [data-district]').options).some(o=>o.value==='حي الشراع') && !Array.from(document.querySelector('#checkout [data-district]').options).some(o=>o.value==='حي النرجس')")
  field(form,'district','حي الشراع');field(form,'region','الرياض');field(form,'city','صلبوخ');
  check('switching city clears stale district; no-dataset city keeps manual fallback',"document.querySelector('#checkout [data-district]').value==='' && document.querySelector('#checkout [data-district]').options.length===2 && document.querySelector('#checkout [data-district] option[value=__manual]')!==null")
  field(form,'district','__manual');check('manual option keeps sole address field',"document.querySelector('#checkout [data-district-help]').textContent.includes('داخل خانة العنوان') && document.querySelectorAll('#checkout textarea[name=address]').length===1 && !document.querySelector('#checkout [name=national_code]').required")
  snap('district-fallback-mobile','#checkout [data-single-address]');address_form(form)
  check('Riyadh has its own district choices',"document.querySelector('#checkout [data-district]').value==='حي النرجس' && document.querySelector('#checkout [data-district]').options.length>100")
  snap('district-checkout-mobile','#checkout [data-single-address]')
  if not live:
   cases=[('cart.html#checkout','form[data-cart-form]','/api/order'),('p/ws-5143d8.html','form[data-order-form]','/api/order'),('index.html','form[data-home-offer-form]','/api/homepage-offers/order')]
   for i,(url,f,path) in enumerate(cases):
    visit(url);ready(f+' [data-all-cities] optgroup')
    if url=='index.html':js("document.querySelector('[data-ho-pick]').click()")
    address_form(f);field(f,'name','Fixture Shopper');field(f,'phone','0500001111');
    if i==1:field(f,'address','حي النرجس، شارع الأمير فيصل، مبنى ١٢٣٤')
    if i==2:
     field(f,'city','صلبوخ');field(f,'district','__manual');field(f,'address','حي جديد، شارع الملك سلمان، مبنى ١٢٣٤')
    js(f'document.querySelector({json.dumps(f)}).dispatchEvent(new Event("submit",{{bubbles:true,cancelable:true}}))');time.sleep(.18)
    check(f'{url}: correct address once and correct route, intercepted offline',f"window.fixturePosts.length===1 && window.fixturePosts[0].path==={json.dumps(path)} && window.fixturePosts[0].body.address_mode==='single-v1' && window.fixturePosts[0].body.city==={json.dumps('صلبوخ' if i==2 else 'الرياض')} && window.fixturePosts[0].body.address==={json.dumps(('حي جديد، شارع الملك سلمان، مبنى ١٢٣٤' if i==2 else 'حي النرجس، شارع الأمير فيصل، مبنى ١٢٣٤'))}")
  check('no order persisted',"!JSON.parse(localStorage.getItem('wasalha_orders')||'[]').length")
 finally:
  p.terminate()
  try:p.wait(timeout=5)
  except subprocess.TimeoutExpired:p.kill();p.wait()
