(function () {
  'use strict';
  const roots=[...document.querySelectorAll('[data-recommendations]')];
  if (!roots.length) return;
  const cfg=document.currentScript;
  const root=new URL('../',cfg.src);
  const API='https://wasalha-api.awn-chat-eg.workers.dev/api/recommendations';
  const NOTICE='recommendations-v1', DAY=86400000, KEEP=45;
  const LOCAL='wasalha_recommendations_v1', TOKEN='wasalha_token';
  const safeCategories=new Set(['عطور','ساعات','إلكترونيات','سيارة','مطبخ','أدوات']);
  const complementary={
    'سيارة':['سيارة','إلكترونيات','أدوات'], 'إلكترونيات':['إلكترونيات','أدوات'],
    'مطبخ':['مطبخ','أدوات'], 'عطور':['عطور'], 'ساعات':['ساعات','أدوات'],
    'صحة وجمال':['صحة وجمال'], 'أطفال':['أطفال'], 'أدوات':['أدوات','مطبخ']
  };
  const label={recent:'شوفتها مؤخرًا',similar:'من نفس القسم',favorite:'الأكثر طلبًا في قسم يهمّك',extra:'قد تناسب سلتك',general:'اختيارات من وصلها'};
  const title={home:'مختارات ليك',product:'شوف كمان',cart:'أشياء تكمل طلبك',full:'مختارات ليك'};
  let catalog=[], entries=new Map(), account={enabled:false,available:false,history:[],best:[]};
  let session='', accountBusy=false, recheck=0;
  const skuNow=document.querySelector('[data-view-content]')?.dataset.sku || '';
  const text=(el,s)=>{el.textContent=s;return el;};
  function token(){try{return localStorage.getItem(TOKEN)||'';}catch(_){return '';}}
  function read(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch(_){return null;}}
  function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch(_){return false;}}
  function device(){
    const d=read(LOCAL);
    if(d?.notice!==NOTICE || d.opted!==true || !Array.isArray(d.history))return {opted:false,history:[]};
    const history=d.history.filter(r=>typeof r?.sku==='string'&&['view','add','order'].includes(r.action)&&Number(r.at)>Date.now()-30*DAY&&Number(r.at)<=Date.now()+60000).slice(0,KEEP);
    if(history.length!==d.history.length)write(LOCAL,{...d,history});
    return {...d,history};
  }
  function canRecord(sku){return safeCategories.has(entries.get(sku)?.category);}
  function cart(){const x=read('wasalha_cart');return Array.isArray(x)?x.slice(0,50).map(x=>x?.sku).filter(x=>entries.has(x)):[];}
  async function call(path='',options={},withAccount=false){
    const t=withAccount?token():'';
    if(withAccount&&!t)throw Error('session');
    const headers={...(options.body?{'Content-Type':'application/json'}:{}),...(t?{'Authorization':'Bearer '+t}:{})};
    const r=await fetch(API+path,{...options,headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if(!r.ok||(withAccount&&t!==token()))throw Error('recommendations');
    return r.json();
  }
  async function loadAccount(){
    const attempt=++recheck,current=token();session=current;
    document.documentElement.removeAttribute('data-wasalha-rec-order');
    let reply;
    try {reply=await call('',{},!!current);}catch(_){reply={enabled:false,available:false,history:[],best:[]};}
    if(attempt!==recheck||current!==token())return;
    account=reply;
    if(account.available&&account.enabled&&current)document.documentElement.dataset.wasalhaRecOrder='allowed';
  }
  function localSignal(sku,action){
    if(!canRecord(sku)||token())return;
    const d=device();if(!d.opted)return;
    const prev=d.history.find(r=>r.sku===sku&&r.action===action);
    if(prev&&Date.now()-prev.at<60000)return;
    d.history=[{sku,action,at:Date.now()},...d.history.filter(r=>r.sku!==sku||r.action!==action)].slice(0,KEEP);
    write(LOCAL,d);
  }
  const sent=new Set();
  function record(sku,action){
    if(!canRecord(sku))return;
    if(!token()){localSignal(sku,action);return;}
    if(session!==token()||!account.enabled||action==='order')return;
    const key=action+':'+sku;if(sent.has(key))return;sent.add(key);
    call('/events',{method:'POST',body:JSON.stringify({sku,action}),keepalive:true},true).catch(()=>{});
  }
  function history(){
    if(token())return session===token()&&account.enabled?(account.history||[]).filter(r=>canRecord(r.sku)).map(r=>({sku:r.sku,action:r.action,at:r.seen_at*1000})):[];
    return device().history.filter(r=>canRecord(r.sku));
  }
  function recommendationGroups(mode){
    const hist=history(), favorite=new Map(), chosen=new Set(cart());
    if(skuNow)chosen.add(skuNow);
    for(const h of hist){const cat=entries.get(h.sku)?.category;if(cat)favorite.set(cat,(favorite.get(cat)||0)+({view:1,add:3,order:4}[h.action]||0));}
    const bestCat=[...favorite.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0];
    const current=entries.get(skuNow)?.category;
    const cartCats=[...new Set(cart().map(x=>entries.get(x)?.category).filter(Boolean))];
    const extras=[...new Set(cartCats.flatMap(c=>complementary[c]||[c]))];
    const groups=[];
    function select(reason,candidates,limit){
      const items=[];for(const p of candidates){if(!p||chosen.has(p.sku))continue;chosen.add(p.sku);items.push(p);if(items.length>=limit)break;}
      if(items.length)groups.push({reason,items});
    }
    if(mode==='product'&&current)select('similar',catalog.filter(p=>p.category===current),4);
    if(mode==='cart'&&extras.length)select('extra',catalog.filter(p=>extras.includes(p.category)).sort((a,b)=>extras.indexOf(a.category)-extras.indexOf(b.category)||a.price-b.price),4);
    if(mode==='home'||mode==='full'){
      select('recent',hist.filter(r=>r.action==='view').sort((a,b)=>b.at-a.at).map(r=>entries.get(r.sku)),4);
      if(bestCat&&Array.isArray(account.best))select('favorite',account.best.map(sku=>entries.get(sku)).filter(p=>p?.category===bestCat),4);
      if(bestCat)select('similar',catalog.filter(p=>p.category===bestCat),4);
      if(mode==='full'&&extras.length)select('extra',catalog.filter(p=>extras.includes(p.category)),4);
      if(!groups.length||mode==='full')select('general',catalog.filter(p=>safeCategories.has(p.category)),4);
    }
    return groups;
  }
  function el(tag,cls='',caption=''){const x=document.createElement(tag);if(cls)x.className=cls;if(caption)text(x,caption);return x;}
  function link(caption,path,cls=''){const x=el('a',cls,caption);x.href=new URL(path,root);return x;}
  function card(p){
    const a=link('',p.path,'wr-card');
    const img=el('img');img.src=new URL(p.image,root);img.loading='lazy';img.decoding='async';img.alt='';img.width=400;img.height=400;
    const tags=el('div','wr-image');tags.append(img);
    if(p.price>149)tags.append(el('span','wr-ship','توصيل مجاني'));
    const body=el('div','wr-cardbody');body.append(el('h4','',p.name),el('b','',p.price.toLocaleString('ar-SA-u-nu-latn')+' ريال'));
    a.append(tags,body);return a;
  }
  function toggle(caption,on,callback){const b=el('button','btn ghost',caption);b.type='button';b.setAttribute('aria-pressed',String(on));b.addEventListener('click',callback);return b;}
  function render(){
    if(!catalog.length&&!roots.some(r=>r.dataset.recommendations==='settings'))return;
    for(const box of roots){
      const mode=box.dataset.recommendations,groups=mode==='settings'?[]:recommendationGroups(mode);
      const oldStatus=box.querySelector('[role=status]')?.textContent||'';
      if(!groups.length&&mode!=='full'&&mode!=='settings'){box.hidden=true;continue;}
      box.hidden=false;box.replaceChildren();
      if(mode!=='settings'){
        const heading=el('div','wr-heading');heading.append(el(mode==='full'?'h1':'h2','',title[mode]||title.home));
        if(mode!=='full')heading.append(link('شوف مختاراتك','recommendations.html','wr-more'));
        box.append(heading);
      }
      if(mode==='settings'){
        const controls=el('div','wr-privacy');
        controls.append(el('h2','', 'خيارات التوصيات'));
        const d=device();
        controls.append(toggle(d.opted?'طفي التخصيص على هذا الجهاز وامسح السجل':'فعّل التخصيص على هذا الجهاز',d.opted,()=>{
          if(device().opted){try{localStorage.removeItem(LOCAL);}catch(_){}}
          else if(!write(LOCAL,{notice:NOTICE,opted:true,enabledAt:Date.now(),history:[]})){notify('المتصفح ما يسمح بحفظ الاختيار.');return;}
          render();notify('تم تحديث اختيار هذا الجهاز.');
        }));
        if(token()) {
          async function setAccount(enable){
            if(accountBusy)return;accountBusy=true;
            if(!enable){account={...account,enabled:false,history:[]};document.documentElement.removeAttribute('data-wasalha-rec-order');++recheck;render();}
            try{
              await call('/consent',enable?{method:'POST',body:JSON.stringify({enable:true,notice:NOTICE})}:{method:'DELETE'},true);
              if(enable){sent.clear();await loadAccount();}
              try{localStorage.setItem('wasalha_rec_settings_updated',String(Date.now()));}catch(_){}
              render();notify('تم تحديث اختيار الحساب.');
            }catch(_){notify('ما قدرنا نحفظ هذا التغيير الآن. جرّب مرة ثانية.');}
            finally{accountBusy=false;}
          }
          if(account.available&&!account.enabled)controls.append(toggle('أوافق على تخصيص حساب وصلها',false,()=>setAccount(true)));
          controls.append(toggle('طفي تخصيص الحساب وامسح سجل التوصيات',!!account.enabled,()=>setAccount(false)));
        }
        const status=el('p','wr-status',oldStatus);status.setAttribute('role','status');controls.append(status);
        box.append(controls);
      }
      for(const group of groups){const grid=el('div','wr-grid');grid.append(...group.items.map(card));box.append(el(mode==='full'?'h2':'h3','wr-reason',label[group.reason]),grid);}
    }
  }
  function notify(msg){const node=document.querySelector('.wr-status');if(node)text(node,msg);}
  (async()=>{
    if(roots.every(r=>r.dataset.recommendations==='settings')){
      render();if(token())loadAccount().then(render);
      window.addEventListener('pageshow',()=>{if(token()!==session)loadAccount().then(render);});
      window.addEventListener('storage',e=>{if(e.key===TOKEN||e.key==='wasalha_rec_settings_updated'||e.key===null)loadAccount().then(render);if(e.key===LOCAL)render();});
      return;
    }
    try{
      const r=await fetch(new URL(cfg.dataset.catalog,root),{credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)return;
      catalog=(await r.json()).items;entries=new Map(catalog.map(p=>[p.sku,p]));
      render();if(!token())record(skuNow,'view');loadAccount().then(()=>{render();if(token())record(skuNow,'view');});
    }catch(_){return;}
    document.addEventListener('click',e=>{
      const add=e.target.closest('[data-add]');if(add){queueMicrotask(()=>record(add.dataset.sku,'add'));}
      if(roots.some(r=>r.dataset.recommendations==='cart')&&(e.target.closest('[data-remove]')||e.target.closest('[data-cq]')))queueMicrotask(render);
    });
    window.addEventListener('wasalha:recommendation-order',e=>{
      if(!token()&&Array.isArray(e.detail))e.detail.slice(0,8).forEach(sku=>localSignal(sku,'order'));
    });
    function sessionChanged(){if(token()!==session){sent.clear();loadAccount().then(()=>{render();record(skuNow,'view');});}}
    window.addEventListener('storage',e=>{if(e.key===TOKEN||e.key===null)sessionChanged();if(e.key===LOCAL)render();if(e.key==='wasalha_rec_settings_updated'){account={...account,enabled:false,history:[]};render();loadAccount().then(render);}});
    window.addEventListener('pageshow',sessionChanged);
  })();
})();
