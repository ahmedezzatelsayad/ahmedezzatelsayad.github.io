const SITE='agency';const PRODUCTS=[{"id": 1, "name": "مواقع خدمات محلية", "cat": "خدمة", "price": 1000, "old": 1600, "desc": "موقع كامل بحجز وواتساب وخريطة، يفتح بسرعة على أرخص موبايل.", "color": "#93694b", "kind": "shirt"}, {"id": 2, "name": "متاجر إلكترونية", "cat": "خدمة", "price": 1000, "old": 1600, "desc": "متجر بسلة ودفع وكوبونات ولوحة تحكم عربية بسيطة.", "color": "#93694b", "kind": "shirt"}, {"id": 3, "name": "إعلانات ممولة", "cat": "خدمة", "price": 1500, "old": 2400, "desc": "حملات ميتا وجوجل بهوك مجرّب وتكلفة طلب محسوبة.", "color": "#93694b", "kind": "shirt"}, {"id": 4, "name": "هوية بصرية وشعار", "cat": "خدمة", "price": 800, "old": 1280, "desc": "شعار وملفات كاملة: SVG وPNG وفافيكون ونسخ فاتح وغامق.", "color": "#93694b", "kind": "shirt"}, {"id": 5, "name": "تطبيق أندرويد حقيقي", "cat": "خدمة", "price": 1000, "old": 1600, "desc": "تطبيق باسم نشاطك من موقعك، جاهز للنشر.", "color": "#93694b", "kind": "shirt"}, {"id": 6, "name": "لوحة تحكم ووكيل داخلي", "cat": "خدمة", "price": 1000, "old": 1600, "desc": "عدّل منتجاتك وطلباتك بنفسك، واطلب من الوكيل بالعربي.", "color": "#93694b", "kind": "shirt"}];

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const LS={get(k,d){try{return JSON.parse(localStorage.getItem(SITE+'_'+k))??d}catch(e){return d}},set(k,v){localStorage.setItem(SITE+'_'+k,JSON.stringify(v))}};
const money=n=>Number(n).toLocaleString('ar-EG')+' جنيه';
function toast(m){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';document.body.appendChild(t)}t.textContent=m;t.style.display='block';setTimeout(()=>t.style.display='none',2600)}
function cart(){return LS.get('cart',[])} function saveCart(c){LS.set('cart',c);badge()}
function badge(){const b=$('#cartCount');if(b)b.textContent=cart().reduce((a,i)=>a+i.qty,0)}
function addCart(id){const p=PRODUCTS.find(x=>x.id===id);if(!p)return;const c=cart();const f=c.find(i=>i.id===id);f?f.qty++:c.push({id,qty:1});saveCart(c);toast('اتضاف للسلة: '+p.name)}
function setQty(id,d){let c=cart();const f=c.find(i=>i.id===id);if(f){f.qty+=d;if(f.qty<1)c=c.filter(i=>i.id!==id)}saveCart(c);renderCart&&renderCart()}
function cartTotal(){return cart().reduce((a,i)=>{const p=PRODUCTS.find(x=>x.id===i.id);return a+(p?p.price*i.qty:0)},0)}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
document.addEventListener('DOMContentLoaded',()=>{badge();
 const p=location.pathname.split('/').pop()||'index.html';
 $$('nav a').forEach(a=>{if(a.getAttribute('href')===p)a.classList.add('on')});
 const sf=$('#searchInput');if(sf){sf.addEventListener('input',()=>{const q=sf.value.trim();let shown=0;$$('[data-search]').forEach(el=>{const ok=!q||el.dataset.search.includes(q);el.style.display=ok?'':'none';if(ok)shown++});const r=$('#searchCount');if(r)r.textContent=q?('لقينا '+shown+' نتيجة عن «'+q+'»'):''})}
 const ba=$('#baRange');if(ba){const box=$('#baBox');const upd=()=>box.style.setProperty('--split',(100-ba.value)+'%');ba.addEventListener('input',upd);upd()}
 $$('[data-filter]').forEach(b=>b.addEventListener('click',()=>{const f=b.dataset.filter;$$('[data-cat]').forEach(el=>el.style.display=(f==='الكل'||el.dataset.cat===f)?'':'none')}));
});

function dashLogin(ev){ev.preventDefault();const u=$('#du').value.trim(),p=$('#dp').value.trim();
 if(u==='example'&&p==='example'){sessionStorage.setItem(SITE+'_dash','1');showDash()}else toast('بيانات غلط — جرّب example / example')}
function showDash(){if(sessionStorage.getItem(SITE+'_dash')==='1'){$('#loginBox').style.display='none';$('#dashBox').style.display='block';renderDash()}}
function dashLogout(){sessionStorage.removeItem(SITE+'_dash');location.reload()}
function exportBackup(){const data={site:SITE,products:LS.get('myproducts',PRODUCTS),orders:LS.get('orders',[]),shipments:LS.get('shipments',[]),leads:LS.get('leads',[])};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=SITE+'-backup.json';a.click();toast('نزلت نسخة الباك أب')}
function agentSay(){const inp=$('#agentInput'),log=$('#agentLog');const q=inp.value.trim();if(!q)return;
 log.innerHTML+='<p><b>انت:</b> '+esc(q)+'</p>';let ans='تمام، سجلتها. جرّب: «ضيف منتج قميص جديد بسعر 900» أو «كام طلب عندنا؟»';
 const m=q.match(/ضيف منتج\s+(.+?)\s+بسعر\s+(\d+)/);
 if(m){const list=LS.get('myproducts',PRODUCTS);list.push({id:Date.now(),name:m[1],cat:'جديد',price:+m[2],old:Math.round(m[2]*1.25),desc:'وصف اتولد تلقائيًا من الاسم والسعر — عدّله من الجدول.',color:'#999999'});LS.set('myproducts',list);ans='ضفت «'+m[1]+'» بسعر '+money(m[2])+' وولّدت له وصف وسعر قبل الخصم.';renderDash()}
 else if(q.includes('طلب'))ans='عندنا '+LS.get('orders',[]).length+' طلب مسجل في المتصفح ده.';
 else if(q.includes('شحنة'))ans='عندنا '+LS.get('shipments',[]).length+' شحنة منشأة من الموقع.';
 log.innerHTML+='<p><b>الوكيل:</b> '+ans+'</p>';inp.value='';log.scrollTop=log.scrollHeight}
document.addEventListener('DOMContentLoaded',showDash);

function sendLead(ev){ev.preventDefault();const lead={name:$('#lname').value,phone:$('#lphone').value,biz:$('#lbiz').value,msg:$('#lmsg').value,date:new Date().toLocaleString('ar-EG')};
 const leads=LS.get('leads',[]);leads.unshift(lead);LS.set('leads',leads);
 $('#leadBox').innerHTML='<div class="panel"><h3>وصلنا طلبك ✓</h3><p>هنرد عليك على '+esc(lead.phone)+' في أسرع وقت. عايز رد أسرع؟</p><p><a class="btn" target="_blank" href="https://wa.me/201033514479?text='+encodeURIComponent('أنا '+lead.name+' — '+lead.biz+': '+lead.msg)+'">كمّل واتساب 01033514479</a></p></div>'}
function addItem(ev){ev.preventDefault();const list=LS.get('myproducts',PRODUCTS);const price=+$('#niPrice').value;
 list.push({id:Date.now(),name:$('#niName').value,cat:'خدمة جديدة',price,old:Math.round(price*1.6),desc:'خدمة مضافة من اللوحة.',color:'#93694b',kind:'shirt'});LS.set('myproducts',list);ev.target.reset();renderDash();toast('اتضافت الخدمة')}
function delItem(id){LS.set('myproducts',LS.get('myproducts',PRODUCTS).filter(x=>x.id!==id));renderDash()}
function renderDash(){const list=LS.get('myproducts',PRODUCTS),leads=LS.get('leads',[]);
 $('#dashStats').innerHTML=[['خدمة معروضة',list.length],['عميل محتمل مسجل',leads.length],['سعر العرض السنوي','1000 جنيه'],['نماذج في المعرض','29+']].map(x=>'<div class="panel stat"><span>'+x[0]+'</span><b style="font-size:28px;display:block">'+x[1]+'</b></div>').join('');
 $('#dashTable').innerHTML='<table class="table"><tr><th>الخدمة</th><th>السعر</th><th></th></tr>'+list.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+money(p.price)+'</td><td><button onclick="delItem('+p.id+')">حذف</button></td></tr>').join('')+'</table>';
 $('#dashOrders').innerHTML=leads.length?'<table class="table"><tr><th>الاسم</th><th>الموبايل</th><th>النشاط</th><th>الطلب</th></tr>'+leads.map(l=>'<tr><td>'+esc(l.name)+'</td><td>'+esc(l.phone)+'</td><td>'+esc(l.biz)+'</td><td>'+esc(l.msg)+'</td></tr>').join('')+'</table>':'<div class="empty">مفيش عملاء مسجلين من المتصفح ده — ابعت نموذج التواصل وهيظهر هنا.</div>'}
