(function(){
"use strict";
var ORDER_URL="https://agency-backend.awn-chat-eg.workers.dev/api/agency/chat-order";
var COUPONS={WASALHA10:10,WELCOME15:15};
function $(s,c){return (c||document).querySelector(s)}
function $$(s,c){return Array.prototype.slice.call((c||document).querySelectorAll(s))}
function fmt(n){return (Math.round(n*100)/100).toLocaleString("ar-SA-u-nu-latn",{maximumFractionDigits:2})}
function store(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||"null");localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}}
function toast(msg){var t=$(".toast");if(!t){t=document.createElement("div");t.className="toast";document.body.appendChild(t)}t.textContent=msg;t.classList.add("show");clearTimeout(t._h);t._h=setTimeout(function(){t.classList.remove("show")},2600)}
/* product images (catalog photos, embedded) */
(function(){var m=window.WASALHA_IMGS||{};$$("img[data-img]").forEach(function(im){var src=m[im.dataset.img];if(src)im.src=src})})();
/* cart */
function cart(){return store("wasalha_cart")||[]}
function saveCart(c){store("wasalha_cart",c);paintCartCount()}
function paintCartCount(){var n=cart().reduce(function(a,i){return a+i.qty},0);$$(".cart-count").forEach(function(el){el.textContent=n;el.style.display=n?"grid":"none"})}
function addToCart(sku,name,price,icon){var c=cart(),f=c.filter(function(i){return i.sku===sku})[0];if(f)f.qty++;else c.push({sku:sku,name:name,price:+price,qty:1,icon:icon||""});saveCart(c);toast("انضاف «"+name+"» للسلة")}
document.addEventListener("click",function(e){
  var add=e.target.closest("[data-add]");if(add){var card=add.closest(".card,.p-hero"),svg=card?card.querySelector(".art svg,.p-art svg"):null;addToCart(add.dataset.sku,add.dataset.name,add.dataset.price,svg?svg.outerHTML:"");return}
  var cp=e.target.closest("[data-copy]");if(cp){var code=cp.dataset.copy;if(navigator.clipboard)navigator.clipboard.writeText(code);toast("اننسخ الكوبون: "+code);return}
  var bg=e.target.closest(".burger");if(bg){var nav=$("nav.main");if(nav)nav.classList.toggle("open")}
});
paintCartCount();
/* slider */
var slides=$(".slides");
if(slides){
  var dots=$$(".dot"),idx=0,total=slides.children.length,timer;
  function go(i){idx=(i+total)%total;slides.scrollTo({left:-idx*slides.clientWidth,behavior:"smooth"});dots.forEach(function(d,j){d.classList.toggle("active",j===idx)})}
  dots.forEach(function(d,i){d.addEventListener("click",function(){go(i);restart()})});
  var prev=$("[data-slide-prev]"),next=$("[data-slide-next]");
  if(prev)prev.addEventListener("click",function(){go(idx-1);restart()});
  if(next)next.addEventListener("click",function(){go(idx+1);restart()});
  slides.addEventListener("scroll",function(){var i=Math.round(Math.abs(slides.scrollLeft)/slides.clientWidth);if(i!==idx&&i<total){idx=i;dots.forEach(function(d,j){d.classList.toggle("active",j===idx)})}});
  function restart(){clearInterval(timer);timer=setInterval(function(){go(idx+1)},5500)}
  restart();slides.addEventListener("pointerdown",function(){clearInterval(timer)});
}
/* search + filter */
var search=$("#product-search"),grid=$("#product-grid");
if(search&&grid){
  var cards=$$(".card",grid),cat="الكل";
  function apply(){var q=search.value.trim().toLowerCase(),shown=0;
    cards.forEach(function(c){var ok=(cat==="الكل"||c.dataset.cat===cat)&&(!q||c.dataset.search.indexOf(q)>-1);c.style.display=ok?"":"none";if(ok)shown++});
    var em=$(".empty-msg",grid);if(em)em.style.display=shown?"none":"block";
    var cnt=$("#result-count");if(cnt)cnt.textContent=shown+" منتج"}
  search.addEventListener("input",apply);
  $$(".chip").forEach(function(ch){ch.addEventListener("click",function(){$$(".chip").forEach(function(x){x.classList.remove("active")});ch.classList.add("active");cat=ch.dataset.cat;apply()})});
  apply();
}
/* coupons + totals */
function couponCheck(code){
  code=(code||"").trim().toUpperCase();if(!code)return{ok:true,pct:0,code:""};
  if(!COUPONS[code])return{ok:false,msg:"الكوبون غير صحيح، تأكد من الرمز وحاول مرة ثانية."};
  if(code==="WELCOME15"&&(store("wasalha_orders")||[]).length>0)return{ok:false,msg:"كوبون WELCOME15 مخصص لأول طلب فقط، وعندك طلب سابق مسجل على هذا الجهاز."};
  return{ok:true,pct:COUPONS[code],code:code,msg:"تم تطبيق خصم "+COUPONS[code]+"٪ بنجاح."};
}
function paintTotals(box,subtotal,couponCode){
  var chk=couponCheck(couponCode),discount=chk.ok?subtotal*chk.pct/100:0,grand=subtotal-discount;
  var set=function(sel,val){var el=$(sel,box);if(el)el.textContent=val};
  set("[data-subtotal]",fmt(subtotal)+" ريال");
  set("[data-discount]","− "+fmt(discount)+" ريال");
  set("[data-grand]",fmt(grand)+" ريال");
  var drow=$("[data-discount-row]",box);if(drow)drow.style.display=discount>0?"flex":"none";
  var msg=$(".coupon-msg",box);
  if(msg){if(couponCode&&couponCode.trim()){msg.textContent=chk.msg||"";msg.className="coupon-msg "+(chk.ok?"ok":"bad")}else{msg.className="coupon-msg";msg.textContent=""}}
  return{chk:chk,discount:discount,grand:grand};
}
/* qty steppers */
$$(".qty").forEach(function(q){
  var input=$("input",q);
  $$("button",q).forEach(function(b){b.addEventListener("click",function(){
    var v=parseInt(input.value,10)||1;v+=b.dataset.step==="up"?1:-1;v=Math.max(1,Math.min(20,v));input.value=v;
    input.dispatchEvent(new Event("input",{bubbles:true}))})});
});
/* validation */
function normPhone(p){p=(p||"").replace(/[\s-]/g,"");if(p.indexOf("+966")===0)p="0"+p.slice(4);else if(p.indexOf("966")===0&&p.length===12)p="0"+p.slice(3);return p}
function validate(form){
  var ok=true;
  function check(name,test){var input=form.elements[name];if(!input)return true;var f=input.closest(".field");var good=test(input.value.trim());if(f)f.classList.toggle("invalid",!good);if(!good)ok=false;return good}
  check("name",function(v){return v.length>=3});
  check("phone",function(v){return /^05\d{8}$/.test(normPhone(v))});
  check("city",function(v){return v.length>=2});
  check("address",function(v){return v.length>=5});
  return ok;
}
function saveOrder(o){var all=store("wasalha_orders")||[];all.unshift(o);store("wasalha_orders",all)}
function submitOrder(form,payload,orderRecord,onDone){
  var btn=$("[type=submit]",form),msg=$(".form-msg",form);
  btn.disabled=true;btn.textContent="جارٍ إرسال الطلب…";
  fetch(ORDER_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)})
  .then(function(r){return r.json().then(function(j){return{status:r.status,body:j}})})
  .then(function(res){
    if(res.status>=200&&res.status<300&&res.body&&res.body.code){
      orderRecord.code=res.body.code;orderRecord.status="تم استلام الطلب";orderRecord.date=new Date().toISOString();
      saveOrder(orderRecord);
      msg.className="form-msg ok";
      msg.innerHTML="تم استلام طلبك بنجاح. رقم الطلب: <b dir=\"ltr\">"+res.body.code+"</b><br>بنتصل فيك للتأكيد قبل الشحن، والدفع عند الاستلام. <a href=\""+(form.dataset.trackHref||"track.html")+"\" style=\"text-decoration:underline\">تتبع طلبك من هنا</a>";
      btn.textContent="تم إرسال الطلب";
      if(onDone)onDone(true);
    }else{throw new Error("bad response")}
  })
  .catch(function(){
    msg.className="form-msg bad";
    msg.textContent="ما قدرنا نرسل الطلب الحين. تأكد من اتصالك بالإنترنت وحاول مرة ثانية، أو تواصل معنا عبر صفحة وصلها على فيسبوك.";
    btn.disabled=false;btn.textContent=btn.dataset.label||"تأكيد الطلب — الدفع عند الاستلام";
    if(onDone)onDone(false);
  });
}
/* single-product order forms */
$$("form[data-order-form]").forEach(function(form){
  var price=+form.dataset.price,qty=form.elements.qty,coupon=form.elements.coupon;
  function refresh(){return paintTotals(form,price*(parseInt(qty.value,10)||1),coupon?coupon.value:"")}
  qty.addEventListener("input",refresh);if(coupon)coupon.addEventListener("input",refresh);refresh();
  form.addEventListener("submit",function(e){
    e.preventDefault();if(!validate(form)){toast("فضلًا أكمل الحقول المطلوبة بشكل صحيح");return}
    var t=refresh();if(!t.chk.ok){toast("الكوبون غير صالح — عدّله أو اتركه فارغًا");return}
    var q=parseInt(qty.value,10)||1,sku=form.dataset.sku,name=form.dataset.name;
    var payload={name:form.elements.name.value.trim(),phone:normPhone(form.elements.phone.value),email:"",
      activity:"طلب وصلها — "+sku+" "+name,interest:sku,
      addons:["الكمية: "+q,"الكوبون: "+(t.chk.code||"بدون"),"الإجمالي: "+fmt(t.grand)+" ريال"],
      special_requests:"المدينة: "+form.elements.city.value.trim()+" | العنوان: "+form.elements.address.value.trim()+" | المنتج: "+name+" | السعر: "+fmt(price)+" ريال"};
    submitOrder(form,payload,{sku:sku,name:name,qty:q,total:t.grand,coupon:t.chk.code||""});
  });
});
/* cart page */
var cartBox=$("#cart-items");
if(cartBox){
  var form=$("form[data-cart-form]");
  function render(){
    var c=cart();
    if(!c.length){cartBox.innerHTML="<div class=\"unavail-box\"><b>سلتك فاضية.</b><br>تصفح المنتجات وضيف اللي يعجبك.<br><br><a class=\"btn\" href=\"index.html#products\">تصفح المنتجات</a></div>";
      if(form)form.style.display="none";return}
    if(form)form.style.display="";
    cartBox.innerHTML=c.map(function(i,ix){
      var img=(window.WASALHA_IMGS||{})[i.sku];return "<div class=\"cart-item\"><div class=\"art"+(img?" has-img":"")+"\">"+(img?"<img src=\""+img+"\" alt=\""+i.name+"\">":(i.icon||""))+"</div><div><h3>"+i.name+"</h3>"+
      "<div class=\"meta\" style=\"color:var(--muted);font-size:.87rem\">"+fmt(i.price)+" ريال × "+i.qty+" = <b>"+fmt(i.price*i.qty)+" ريال</b></div>"+
      "<button type=\"button\" class=\"remove\" data-remove=\""+ix+"\">حذف من السلة</button></div>"+
      "<div class=\"qty\"><button type=\"button\" data-cart-step=\"down\" data-ix=\""+ix+"\" aria-label=\"إنقاص\">−</button>"+
      "<input value=\""+i.qty+"\" readonly aria-label=\"الكمية\">"+
      "<button type=\"button\" data-cart-step=\"up\" data-ix=\""+ix+"\" aria-label=\"زيادة\">+</button></div></div>"}).join("");
    refreshTotals();
  }
  function subtotal(){return cart().reduce(function(a,i){return a+i.price*i.qty},0)}
  function refreshTotals(){if(form)paintTotals(form,subtotal(),form.elements.coupon?form.elements.coupon.value:"")}
  cartBox.addEventListener("click",function(e){
    var rm=e.target.closest("[data-remove]"),st=e.target.closest("[data-cart-step]"),c=cart();
    if(rm){c.splice(+rm.dataset.remove,1);saveCart(c);render()}
    if(st){var i=c[+st.dataset.ix];i.qty+=st.dataset.cartStep==="up"?1:-1;if(i.qty<1)i.qty=1;if(i.qty>20)i.qty=20;saveCart(c);render()}
  });
  if(form){
    if(form.elements.coupon)form.elements.coupon.addEventListener("input",refreshTotals);
    form.addEventListener("submit",function(e){
      e.preventDefault();var c=cart();if(!c.length)return;
      if(!validate(form)){toast("فضلًا أكمل الحقول المطلوبة بشكل صحيح");return}
      var t=paintTotals(form,subtotal(),form.elements.coupon?form.elements.coupon.value:"");
      if(!t.chk.ok){toast("الكوبون غير صالح — عدّله أو اتركه فارغًا");return}
      var first=c[0],qtyTotal=c.reduce(function(a,i){return a+i.qty},0);
      var lines=c.map(function(i){return i.sku+" "+i.name+" × "+i.qty+" ("+fmt(i.price)+" ريال)"}).join("، ");
      var payload={name:form.elements.name.value.trim(),phone:normPhone(form.elements.phone.value),email:"",
        activity:"طلب وصلها — "+first.sku+" "+first.name+(c.length>1?" + "+(c.length-1)+" منتجات أخرى":""),
        interest:first.sku,
        addons:["الكمية: "+qtyTotal,"الكوبون: "+(t.chk.code||"بدون"),"الإجمالي: "+fmt(t.grand)+" ريال"],
        special_requests:"المدينة: "+form.elements.city.value.trim()+" | العنوان: "+form.elements.address.value.trim()+" | المنتج: "+lines+" | السعر: "+fmt(subtotal())+" ريال"};
      submitOrder(form,payload,{sku:first.sku,name:lines,qty:qtyTotal,total:t.grand,coupon:t.chk.code||""},function(ok){
        if(ok){saveCart([]);setTimeout(render,400)}});
    });
  }
  render();
}
/* track page */
var trackBox=$("#track-orders");
if(trackBox){
  function orderHtml(o){
    var d=o.date?new Date(o.date).toLocaleDateString("ar-SA-u-nu-latn",{year:"numeric",month:"long",day:"numeric"}):"";
    return "<div class=\"order-card\"><div style=\"display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap\">"+
    "<div>رقم الطلب: <span class=\"code\">"+o.code+"</span></div><span class=\"status-pill\">"+(o.status||"تم استلام الطلب")+"</span></div>"+
    "<p style=\"margin-top:8px\">"+o.name+" — الكمية: "+o.qty+" — الإجمالي عند الاستلام: <b>"+fmt(o.total)+" ريال</b>"+(d?"<br><span style=\"color:var(--muted);font-size:.9rem\">تاريخ الطلب: "+d+"</span>":"")+"</p>"+
    "<div class=\"steps\"><div class=\"step done\">تم استلام الطلب</div><div class=\"step\">تأكيد بالاتصال</div><div class=\"step\">الشحن</div><div class=\"step\">التوصيل والدفع</div></div></div>";
  }
  function renderTrack(filter){
    var all=store("wasalha_orders")||[];
    var list=filter?all.filter(function(o){return String(o.code).toLowerCase()===filter.toLowerCase()}):all;
    if(filter&&!list.length){trackBox.innerHTML="<div class=\"unavail-box\">ما لقينا طلبًا بهذا الرقم على هذا الجهاز. تأكد من الرقم، أو تواصل معنا عبر صفحة وصلها على فيسبوك واذكر رقم طلبك.</div>";return}
    if(!list.length){trackBox.innerHTML="<div class=\"unavail-box\"><b>ما عندك طلبات مسجلة على هذا الجهاز بعد.</b><br>إذا طلبت من جهاز ثانٍ، تواصل معنا برقم الطلب عبر صفحة وصلها على فيسبوك.</div>";return}
    trackBox.innerHTML=list.map(orderHtml).join("");
  }
  renderTrack("");
  var tf=$("#track-form");
  if(tf)tf.addEventListener("submit",function(e){e.preventDefault();renderTrack(tf.elements.code.value.trim())});
}
})();
