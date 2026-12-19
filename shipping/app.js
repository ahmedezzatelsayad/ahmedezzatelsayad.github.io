const SITE='shipping';const PRODUCTS=[{"id": 1, "name": "شحن داخل المحافظة", "cat": "نفس اليوم", "price": 65, "old": 84, "desc": "استلام خلال ساعتين وتسليم في نفس اليوم داخل القاهرة والجيزة.", "color": "#5a9bb8", "kind": "shirt"}, {"id": 2, "name": "شحن بين المحافظات", "cat": "٢٤–٧٢ ساعة", "price": 95, "old": 124, "desc": "شبكة فروع في ٢٧ محافظة مع تتبع لحظي من الباب للباب.", "color": "#5a9bb8", "kind": "shirt"}, {"id": 3, "name": "شحن دولي خليجي", "cat": "٣–٥ أيام", "price": 450, "old": 585, "desc": "السعودية والإمارات والكويت مع تخليص جمركي مدمج.", "color": "#5a9bb8", "kind": "shirt"}, {"id": 4, "name": "شحن مبرد", "cat": "سلسلة تبريد", "price": 180, "old": 234, "desc": "أدوية وأغذية بدرجة حرارة مراقبة بحساسات لحظية.", "color": "#5a9bb8", "kind": "shirt"}, {"id": 5, "name": "شحن ثقيل وأثاث", "cat": "حتى ٥٠٠كجم", "price": 750, "old": 975, "desc": "رافعات وعمالة تحميل وتغليف خشبي عند الطلب.", "color": "#5a9bb8", "kind": "shirt"}, {"id": 6, "name": "تحصيل عند الاستلام", "cat": "COD", "price": 25, "old": 32, "desc": "تحصيل كاش أو كارت وتحويل لحسابك خلال ٢٤ ساعة.", "color": "#5a9bb8", "kind": "shirt"}];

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

setInterval(()=>{const c=$('#clock');if(c)c.textContent=new Date().toLocaleTimeString('en-GB')},1000);
const DEMO={'SH-1001':{status:'في الطريق — خرجت من مركز الجيزة',from:'الجيزة',to:'المنصورة',eta:'غدًا قبل ٢ ظهرًا',step:2},
'SH-1002':{status:'تم التسليم وتحصيل COD',from:'القاهرة',to:'الإسكندرية',eta:'اتسلمت أمس ٤:٣٠م',step:4}};
function createShipment(ev){ev.preventDefault();const code='SH-'+Math.floor(1000+Math.random()*9000);
 const s={code,from:$('#sfrom').value,to:$('#sto').value,weight:$('#sweight').value,type:$('#stype').value,name:$('#sname').value,phone:$('#sphone').value,status:'تم الاستلام — في انتظار المندوب',step:1,eta:'٢–٤ أيام',date:new Date().toLocaleString('ar-EG')};
 const list=LS.get('shipments',[]);list.unshift(s);LS.set('shipments',list);
 $('#createBox').innerHTML='<div class="panel"><h3>اتعملت الشحنة ✓</h3><p>رقم التتبع: <b class="mono" style="font-size:26px">'+code+'</b></p><p>من '+esc(s.from)+' إلى '+esc(s.to)+' — '+esc(s.type)+' — '+s.weight+' كجم</p><p><a class="btn" href="track.html?code='+code+'">تتبعها دلوقتي</a> <a class="btn alt" target="_blank" href="https://wa.me/201033514479?text='+encodeURIComponent('شحنة جديدة '+code+' من '+s.from+' إلى '+s.to)+'">ابعتها واتساب</a></p></div>'}
function trackShipment(ev){if(ev)ev.preventDefault();const code=($('#tcode').value||'').trim().toUpperCase();
 const mine=LS.get('shipments',[]).find(s=>s.code===code);const s=mine||DEMO[code];const box=$('#trackBox');
 if(!s){box.innerHTML='<div class="empty">مفيش شحنة برقم «'+esc(code)+'» — جرّب SH-1001 أو SH-1002 أو أنشئ شحنة جديدة.</div>';return}
 const steps=['تم الاستلام','في مركز الفرز','في الطريق','خرجت للتسليم','تم التسليم'];
 box.innerHTML='<div class="panel"><h3 class="mono">'+code+'</h3><p><b>'+esc(s.status)+'</b></p><p>من '+esc(s.from)+' إلى '+esc(s.to)+' · الوصول المتوقع: '+esc(s.eta)+'</p><div class="route">'+steps.map((x,i)=>'<i style="opacity:'+(i<=s.step?1:.25)+'"></i>'+(i<4?'<u style="opacity:'+(i<s.step?1:.25)+'"></u>':'')).join('')+'</div><p>'+steps.map((x,i)=>'<span class="tag" style="opacity:'+(i<=s.step?1:.4)+'">'+x+'</span> ').join('')+'</p></div>'}
function calcPrice(){const wgt=+$('#pweight').value||1,zone=$('#pzone').value,cod=$('#pcod').checked;
 const base={local:65,egypt:95,gulf:450,cold:180}[zone];const extra=Math.max(0,wgt-1)*18;const total=base+extra+(cod?25:0);
 $('#priceOut').innerHTML='السعر التقديري: <b style="font-size:32px">'+money(total)+'</b><br><small>أساسي '+money(base)+' + وزن إضافي '+money(extra)+(cod?' + تحصيل COD '+money(25):'')+' — السعر النهائي بيتأكد عند الاستلام والوزن الفعلي.</small>'}
function addItem(ev){ev.preventDefault();const list=LS.get('myproducts',PRODUCTS);const price=+$('#niPrice').value;
 list.push({id:Date.now(),name:$('#niName').value,cat:'خدمة جديدة',price,old:Math.round(price*1.3),desc:'خدمة مضافة من اللوحة.',color:'#5a9bb8',kind:'shirt'});LS.set('myproducts',list);ev.target.reset();renderDash();toast('اتضافت الخدمة')}
function delItem(id){LS.set('myproducts',LS.get('myproducts',PRODUCTS).filter(x=>x.id!==id));renderDash()}
function renderDash(){const list=LS.get('myproducts',PRODUCTS),ships=LS.get('shipments',[]);
 $('#dashStats').innerHTML=[['خدمة شحن',list.length],['شحنة منشأة هنا',ships.length],['محافظة مغطاة','٢٧'],['متوسط التسليم','٣٦ ساعة']].map(x=>'<div class="panel stat"><span>'+x[0]+'</span><b>'+x[1]+'</b></div>').join('');
 $('#dashTable').innerHTML='<table class="table"><tr><th>الخدمة</th><th>النوع</th><th>تبدأ من</th><th></th></tr>'+list.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(p.cat)+'</td><td>'+money(p.price)+'</td><td><button onclick="delItem('+p.id+')">حذف</button></td></tr>').join('')+'</table>';
 $('#dashOrders').innerHTML=ships.length?'<table class="table"><tr><th>الكود</th><th>من</th><th>إلى</th><th>العميل</th><th>الحالة</th></tr>'+ships.map(s=>'<tr><td class="mono">'+s.code+'</td><td>'+esc(s.from)+'</td><td>'+esc(s.to)+'</td><td>'+esc(s.name)+'</td><td>'+esc(s.status)+'</td></tr>').join('')+'</table>':'<div class="empty">مفيش شحنات منشأة من المتصفح ده — أنشئ واحدة من صفحة إنشاء شحنة وهتظهر هنا.</div>'}
document.addEventListener('DOMContentLoaded',()=>{const q=new URLSearchParams(location.search).get('code');
 if(q&&$('#tcode')){$('#tcode').value=q;trackShipment()} if($('#priceOut'))calcPrice();
 const cp=$('#copyApi');if(cp)cp.onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText($('#apiCode').innerText);toast('اتنسخ كود الـAPI')}});
