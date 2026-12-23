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
  def dims(w,h):call('Emulation.setDeviceMetricsOverride',width=w,height=h,deviceScaleFactor=1,mobile=True);call('Emulation.setTouchEmulationEnabled',enabled=True,maxTouchPoints=1)
  def visit(url):
   call('Page.navigate',url=base+url)
   for _ in range(125):
    try:
     if js('location.href')==base+url and js('document.readyState')=='complete':return
    except ValueError:pass
    time.sleep(.08)
   raise AssertionError(url)
  def tap(sel):
   pos=js('(()=>{const e=document.querySelector('+json.dumps(sel)+'); e.scrollIntoView({block:"center",behavior:"instant"}); const r=e.getBoundingClientRect();const x=r.x+r.width*.65,y=r.y+r.height*.5;return {x,y,hit:e.contains(document.elementFromPoint(x,y))}})()')
   assert pos.pop('hit'),(sel,pos)
   call('Input.dispatchTouchEvent',type='touchStart',touchPoints=[pos]);call('Input.dispatchTouchEvent',type='touchEnd',touchPoints=[])
  for w,h,sel in [(390,844,'.cta-add'),(320,690,'.sticky-add')]:
   dims(w,h);visit('p/ws-5143d8.html');js('localStorage.removeItem("wasalha_cart")');visit('p/ws-5143d8.html?touch='+str(w))
   check('initial add only',"document.querySelector('[data-sticky-cart-actions]').hidden && !document.querySelector('.sticky-buy').classList.contains('in-cart')")
   js("window.pageSentinel='same-document'; window.trustedTouch=false; document.addEventListener('click',e=>{if(e.target.closest('[data-add]'))window.trustedTouch=e.isTrusted;},true)")
   tap(sel)
   check('trusted touch updates sticky buttons on same document',"window.pageSentinel==='same-document'&&window.trustedTouch&&!document.querySelector('[data-sticky-cart-actions]').hidden&&document.querySelector('.sticky-buy').classList.contains('in-cart')&&JSON.parse(localStorage.wasalha_cart)[0].qty===1")
   check('continue and checkout targets unchanged',"document.querySelector('.keep-shopping').href.endsWith('/wasalha/#products')&&document.querySelector('.go-checkout').href.endsWith('/wasalha/cart.html#checkout')")
   fn=out/(('live-' if live else 'review-')+'sticky-immediate-'+str(w)+'.png');fn.write_bytes(base64.b64decode(call('Page.captureScreenshot',format='png',fromSurface=True)['data']));print(fn)
 finally:
  p.terminate()
  try:p.wait(timeout=5)
  except subprocess.TimeoutExpired:p.kill();p.wait()
