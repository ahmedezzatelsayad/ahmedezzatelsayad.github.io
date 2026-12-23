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
   call('Page.addScriptToEvaluateOnNewDocument',source="""const order={id:'WSH-FIXTURE',status:'new',name:'Fixture',phone:'0500001111',address:'حي النرجس، الرياض',city:'الرياض',total:119,address_status:'pending',national_code:'ABCD1234'};const user={email:'fixture@example.invalid',role:'owner'};localStorage.setItem('wasalha_staff_token','test_session_only');localStorage.setItem('wasalha_staff_user',JSON.stringify(user));window.sent=[];window.fetch=(u,o={})=>{const p=new URL(u).pathname; if(o.method==='PATCH'){sent.push(JSON.parse(o.body)); return Promise.resolve(Response.json({ok:true}));} return Promise.resolve(Response.json(p.endsWith('/me')?{user}:p.endsWith('/orders')?{orders:[order]}:p.endsWith('/stats')?{by_status:[],today:{}}:{items:[]}));};""")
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
  dims(390,844,True);visit('dashboard.html');ready('[data-open]')
  check('orders list labels a pending address',"document.querySelector('#orders').innerText.includes('العنوان قيد المراجعة')")
  js("document.querySelector('[data-open]').click()");ready('dialog[open]')
  check('staff sees address review before shipping',"!document.querySelector('#d-address-review').classList.contains('hide') && !document.querySelector('#d-verified').checked && document.querySelector('#d-checked-code').value==='ABCD1234'")
  check('dialog fits a narrow phone screen',"(()=>{const x=document.querySelector('#orderDlg').getBoundingClientRect();return x.x>=0&&x.right<=innerWidth&&x.width<=390})()")
  snap('single-address-dashboard-mobile','#d-address-review');js("document.querySelector('#d-checked-address').value='الرياض، شارع الأمير فيصل، حي النرجس';document.querySelector('#d-verified').checked=true;document.querySelector('#d-save').click()")
  check('confirmation sends only deliberate staff action to isolated fixture',"sent.length===1 && sent[0].confirm_address===true && sent[0].confirmed_national_code==='ABCD1234'")
 finally:
  p.terminate()
  try:p.wait(timeout=5)
  except subprocess.TimeoutExpired:p.kill();p.wait()
