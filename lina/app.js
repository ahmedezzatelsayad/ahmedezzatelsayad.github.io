const SITE='lina';const PRODUCTS=[{"id": 1, "name": "فستان قوس الغروب", "cat": "فساتين سهرة", "price": 3200, "old": 4100, "desc": "شيفون متدرج من الخوخي إلى العنابي، ظهر مفتوح بقوس", "color": "#b68e92", "kind": "dress"}, {"id": 2, "name": "فستان ليلة القمر", "cat": "فساتين سهرة", "price": 3750, "old": 4600, "desc": "ساتان عاجي يلتقط الضوء مع كل خطوة", "color": "#ded6cb", "kind": "dress"}, {"id": 3, "name": "فستان قصير وردة", "cat": "فساتين قصيرة", "price": 1850, "old": 2300, "desc": "تول مطرز بوردات صغيرة، تنورة دوّارة", "color": "#cdb3b8", "kind": "dress"}, {"id": 4, "name": "عباية نجمة الشيفون", "cat": "عبايات مطرزة", "price": 2650, "old": 3300, "desc": "تطريز فضي على أسود شفاف الطبقات", "color": "#48404a", "kind": "coat"}, {"id": 5, "name": "فستان أميرة البحر", "cat": "فساتين سهرة", "price": 4200, "old": 5200, "desc": "ذيل حورية وخرز يدوي على الصدر", "color": "#899c9e", "kind": "dress"}, {"id": 6, "name": "فستان ساتان الليمون", "cat": "فساتين قصيرة", "price": 1650, "old": 2050, "desc": "أصفر باستيل بحمالات رفيعة وعقدة ظهر", "color": "#c2b58b", "kind": "dress"}, {"id": 7, "name": "عباية قوس الذهب", "cat": "عبايات مطرزة", "price": 2950, "old": 3600, "desc": "خيوط ذهبية ترسم قوسًا على الظهر", "color": "#9b886c", "kind": "coat"}, {"id": 8, "name": "حقيبة سهرة لؤلؤة", "cat": "إكسسوارات", "price": 890, "old": 1150, "desc": "لؤلؤ صناعي وسلسلة قابلة للفصل", "color": "#f1eee9", "kind": "bag"}];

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

function renderCart(){const box=$('#cartBox');if(!box)return;const c=cart();
 if(!c.length){box.innerHTML='<div class="empty">السلة فاضية — <a href="products.html"><b>شوف المنتجات</b></a></div>';return}
 box.innerHTML='<div style="overflow-x:auto"><table class="table"><tr><th>المنتج</th><th>السعر</th><th>الكمية</th><th>الإجمالي</th></tr>'+
 c.map(i=>{const p=PRODUCTS.find(x=>x.id===i.id);return '<tr><td>'+esc(p.name)+'</td><td>'+money(p.price)+'</td><td><button onclick="setQty('+p.id+',-1)">−</button> '+i.qty+' <button onclick="setQty('+p.id+',1)">+</button></td><td>'+money(p.price*i.qty)+'</td></tr>'}).join('')+
 '</table></div><h3>الإجمالي: '+money(cartTotal())+' <small>(الشحن بيتحسب عند الدفع)</small></h3><p><a class="btn" href="checkout.html">كمّل الدفع</a></p>'}
function placeOrder(ev){ev.preventDefault();if(!cart().length){toast('السلة فاضية');return}
 const ship=$('#ship').value==='express'?120:60;const total=cartTotal()+ship;
 const order={code:'ORD-'+Date.now().toString().slice(-6),name:$('#cname').value,phone:$('#cphone').value,city:$('#ccity').value,addr:$('#caddr').value,pay:$('#cpay').value,items:cart(),total,status:'جديد — بانتظار التأكيد',date:new Date().toLocaleString('ar-EG')};
 const orders=LS.get('orders',[]);orders.unshift(order);LS.set('orders',orders);saveCart([]);
 $('#checkoutBox').innerHTML='<div class="panel"><h3>تم استلام طلبك ✓</h3><p>رقم الطلب: <b>'+order.code+'</b> — الإجمالي '+money(total)+'</p><p>أكّد بسرعة على واتساب عشان نجهّزه:</p><p><a class="btn" target="_blank" href="https://wa.me/201033514479?text='+encodeURIComponent('طلب '+order.code+' بقيمة '+total+' جنيه — '+order.name)+'">تأكيد واتساب 01033514479</a> <a class="btn alt" href="orders.html">طلباتي</a></p></div>'}
function renderOrders(){const box=$('#ordersBox');if(!box)return;const o=LS.get('orders',[]);
 box.innerHTML=o.length?o.map(x=>'<div class="panel" style="margin-bottom:12px"><b>'+x.code+'</b> — '+esc(x.status)+'<br>'+x.date+' · '+esc(x.city)+' · '+money(x.total)+' · الدفع: '+esc(x.pay)+'<br><small>'+x.items.map(i=>{const p=PRODUCTS.find(y=>y.id===i.id);return esc(p?p.name:i.id)+' × '+i.qty}).join('، ')+'</small></div>').join(''):'<div class="empty">لسه مفيش طلبات — أول طلب هيظهر هنا فورًا بعد الدفع.</div>'}
function renderProduct(){const box=$('#productBox');if(!box)return;const id=+new URLSearchParams(location.search).get('id')||1;const p=PRODUCTS.find(x=>x.id===id)||PRODUCTS[0];
 document.title=p.name;const rel=PRODUCTS.filter(x=>x.cat===p.cat&&x.id!==p.id);
 box.innerHTML='<p><a href="products.html">← كل المنتجات</a> / '+esc(p.cat)+'</p><div class="grid g2" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))"><div class="panel" style="text-align:center">'+garmentSvg(p)+'</div><div><span class="tag">'+esc(p.cat)+'</span><h1>'+esc(p.name)+'</h1><p>'+esc(p.desc)+'</p><p class="price" style="font-size:30px">'+money(p.price)+' <span class="old">'+money(p.old)+'</span></p><label>المقاس</label><select id="size" class="field"><option>S</option><option selected>M</option><option>L</option><option>XL</option><option>تفصيل على مقاسي (واتساب)</option></select><label>الكمية</label><input id="qty" type="number" value="1" min="1" class="field"><p><button class="btn" onclick="addQty('+p.id+')">ضيف للسلة</button> <a class="btn alt" target="_blank" href="https://wa.me/201033514479?text='+encodeURIComponent('عايز '+p.name+' بسعر '+p.price+' جنيه')+'">اطلب واتساب</a></p><ul><li>شحن لكل المحافظات ٢–٤ أيام</li><li>استبدال مقاس خلال ١٤ يوم</li><li>دفع عند الاستلام أو كارت أو محفظة</li></ul></div></div>'+(rel.length?'<h2 style="margin-top:36px">من نفس القسم</h2><p>'+rel.map(r=>'<a class="btn alt" href="product.html?id='+r.id+'">'+esc(r.name)+' — '+money(r.price)+'</a> ').join('')+'</p>':'')}
function garmentSvg(p){return '<svg viewBox="0 0 120 120" style="height:340px;max-width:100%;color:inherit"><path d="'+({dress:'M60 12 L78 34 L70 58 L88 108 L32 108 L50 58 L42 34 Z',suit:'M42 14 L60 30 L78 14 L86 108 L34 108 Z M60 30 L60 108',hoodie:'M44 26 Q60 8 76 26 L92 44 L80 56 L80 108 L40 108 L40 56 L28 44 Z',shirt:'M44 16 L28 30 L38 48 L42 42 L42 108 L78 108 L78 42 L82 48 L92 30 L76 16 Q60 28 44 16Z',pants:'M40 14 L80 14 L86 108 L68 108 L60 48 L52 108 L34 108Z',coat:'M42 14 L60 26 L78 14 L88 108 L32 108Z M60 26 L60 108',bag:'M38 44 L82 44 L88 108 L32 108Z M48 44 Q60 16 72 44'}[p.kind]||'')+'" fill="'+p.color+'" stroke="currentColor" stroke-width="2"/></svg>'}
function addQty(id){const q=+$('#qty').value||1;for(let i=0;i<q;i++)addCart(id)}
function saveAccount(ev){ev.preventDefault();LS.set('account',{name:$('#aname').value,phone:$('#aphone').value,city:$('#acity').value});toast('اتحفظ حسابك على الجهاز ده');renderAccount()}
function renderAccount(){const b=$('#accountInfo');if(!b)return;const a=LS.get('account',null);b.innerHTML=a?('<p>أهلًا <b>'+esc(a.name)+'</b> — '+esc(a.phone)+' — '+esc(a.city)+'</p><p><a class="btn" href="orders.html">طلباتي</a> <a class="btn alt" href="cart.html">سلتي</a></p>'):'<p>لسه معملتش حساب على الجهاز ده. املأ النموذج وهيتحفظ فورًا.</p>'}
function addItem(ev){ev.preventDefault();const list=LS.get('myproducts',PRODUCTS);const price=+$('#niPrice').value;
 list.push({id:Date.now(),name:$('#niName').value,cat:'جديد',price,old:Math.round(price*1.25),desc:'وصف مولّد من الاسم والسعر — راجعه قبل النشر.',color:'#999999',kind:'shirt'});LS.set('myproducts',list);ev.target.reset();renderDash();toast('اتضاف العنصر')}
function delItem(id){LS.set('myproducts',LS.get('myproducts',PRODUCTS).filter(x=>x.id!==id));renderDash()}
function renderDash(){const list=LS.get('myproducts',PRODUCTS),orders=LS.get('orders',[]);
 const rev=orders.reduce((a,o)=>a+o.total,0);
 $('#dashStats').innerHTML=[['منتج في الكتالوج',list.length],['طلب مسجل',orders.length],['إيراد الطلبات',money(rev)],['في السلة دلوقتي',cart().reduce((a,i)=>a+i.qty,0)]].map(x=>'<div class="panel stat"><span>'+x[0]+'</span><b style="font-size:30px;display:block">'+x[1]+'</b></div>').join('');
 $('#dashTable').innerHTML='<table class="table"><tr><th>المنتج</th><th>القسم</th><th>السعر</th><th></th></tr>'+list.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(p.cat)+'</td><td>'+money(p.price)+'</td><td><button onclick="delItem('+p.id+')">حذف</button></td></tr>').join('')+'</table>';
 $('#dashOrders').innerHTML=orders.length?'<table class="table"><tr><th>الكود</th><th>العميل</th><th>المدينة</th><th>الإجمالي</th><th>الحالة</th></tr>'+orders.map(o=>'<tr><td>'+o.code+'</td><td>'+esc(o.name)+'</td><td>'+esc(o.city)+'</td><td>'+money(o.total)+'</td><td>'+esc(o.status)+'</td></tr>').join('')+'</table>':'<div class="empty">مفيش طلبات لسه — اعمل طلب تجريبي من صفحة الدفع وهيظهر هنا.</div>'}
document.addEventListener('DOMContentLoaded',()=>{renderCart();renderOrders();renderProduct();renderAccount();
 const t=$('#checkoutTotal');if(t)t.textContent=money(cartTotal())});
