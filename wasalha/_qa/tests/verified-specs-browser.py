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
  for page,width,count in [('ws-e587c1',390,3),('ws-f2b397',320,6),('ws-d5529a',390,3),('ws-e17619',390,6),('ws-d30408',320,5),('ws-6434a2',390,4),('ws-4ccdca',320,5),('ws-6765d8',390,4),('ws-346445',390,6),('ws-7b641a',320,3),('ws-aec6ff',390,4),('ws-99c892',390,3),('ws-ad8246',320,4),('ws-703c94',390,4),('ws-061d0b',390,4),('ws-87b7c4',320,4),('ws-6d4925',390,4),('ws-ecd7d4',390,4),('ws-2a8bb2',320,4),('ws-27882f',390,4)]:
   dims(width,844,True); visit('p/'+page+'.html');ready('.product-spec-link');js("document.querySelector('.product-spec-link').click()")
   check(f'{page} detail count and one target at {width}px',f"document.querySelectorAll('#specs').length===1 && document.querySelectorAll('.product-spec-facts>div').length==={count} && document.documentElement.scrollWidth<=innerWidth && location.hash==='#specs' && !!document.querySelector('form [data-single-address]')")
   check(f'{page} stylesheet and card bounds',"getComputedStyle(document.querySelector('.product-spec-facts')).display==='grid' && [...document.querySelectorAll('.product-spec-facts>div,.product-spec-notes>div')].every(el=>el.scrollWidth<=el.clientWidth+1)")
   js('document.querySelector("#specs").scrollIntoView({block:"start",behavior:"instant"})'); time.sleep(.2)
   fn=out/(('live-' if live else 'review-')+f'product-specs-{page}-{width}.png');fn.write_bytes(base64.b64decode(call('Page.captureScreenshot',format='png',fromSurface=True)['data']));print(fn)
 finally:
  p.terminate()
  try:p.wait(timeout=5)
  except subprocess.TimeoutExpired:p.kill();p.wait()
