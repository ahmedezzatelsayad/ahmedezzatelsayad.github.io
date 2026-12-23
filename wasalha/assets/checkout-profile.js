/* Saved checkout fields, read-only, with no persistent personal-data cache. */
(function () {
  'use strict';
  var key='wasalha_token', api='https://wasalha-api.awn-chat-eg.workers.dev/api/account/me?view=delivery';
  var addressFields=['region','city','district','street','building','zip','extra'];
  function token(){try{return localStorage.getItem(key)||'';}catch(_){return '';}}
  function text(v){return String(v==null?'':v).trim();}
  function digits(v){return text(v).replace(/[٠-٩۰-۹]/g,function(c){return String(c.charCodeAt(0)-(c.charCodeAt(0)<1776?1632:1776));});}
  function localPhone(v){var p=digits(v).replace(/[\s()+-]/g,'');if(/^9665\d{8}$/.test(p))return '0'+p.slice(3);if(/^5\d{8}$/.test(p))return '0'+p;return /^05\d{8}$/.test(p)?p:'';}
  function input(form,n){return form.elements[n];}
  function asAddress(v){return {region:text(v.region),city:text(v.city),district:text(v.district),street:text(v.street),building:digits(v.building),zip:digits(v.zip),extra:''};}
  function complete(a){return a.region&&a.city&&a.street&&a.building&&/^\d{5}$/.test(a.zip);}
  function activate(form){
    var t=token();if(!t)return;
    var p=document.createElement('section');p.className='cust-choices';p.hidden=true;
    var status=document.createElement('p');status.setAttribute('role','status');p.appendChild(status);
    var label=document.createElement('label');label.textContent='عنوان التوصيل المحفوظ';label.hidden=true;p.appendChild(label);
    var list=document.createElement('select');list.setAttribute('aria-label','عنوان التوصيل المحفوظ');list.hidden=true;p.appendChild(list);
    var profile=document.createElement('a');profile.href=form.hasAttribute('data-order-form')?'../profile.html':'profile.html';profile.textContent='إدارة بياناتي وعناويني';p.appendChild(profile);
    form.insertBefore(p,form.firstChild);
    var dirty={}, assigned={}, rows=[], filling=false, addrBox=form.querySelector('[data-addr]');
    var single=!!form.querySelector('[data-single-address]'), watched=single?['region','city','district','address','national_code']:addressFields;
    function invalidate(){var out=form.querySelector('[data-addr-out]'),ok=form.querySelector('[data-addr-ok]');if(out)out.value='';if(ok)ok.hidden=true;}
    function track(e){if(filling)return;var n=e.target.name;if(n){dirty[n]=true;delete assigned[n];if(watched.indexOf(n)!==-1)invalidate();}}
    form.addEventListener('input',track);form.addEventListener('change',track);
    function set(n,v){var f=input(form,n);if(!f)return;f.value=v||'';assigned[n]=f.value;if(n==='region'){filling=true;f.dispatchEvent(new Event('change'));filling=false;}}
    function safeAddress(a){
      invalidate();
      if(single){
        var matched=false;
        if(addrBox&&addrBox.wasalhaSetLocation){
          matched=addrBox.wasalhaSetLocation(a&&a.city,a&&a.district);
          ['region','city','district'].forEach(function(n){if(input(form,n))assigned[n]=input(form,n).value;});
        }else set('city',a&&a.city);
        set('national_code','');set('address',a&&[matched?'':a.district,a.street,a.building?'مبنى '+a.building:'',a.zip?'الرمز البريدي '+a.zip:''].filter(Boolean).join('، '));
        status.textContent=a?'راجع عنوانك المحفوظ قبل إتمام الطلب.':'اكتب عنوان التوصيل لهذا الطلب. لن يتغيّر عنوانك المحفوظ.';return;
      }
      addressFields.forEach(function(n){set(n,a&&a[n]);});
      if(!a){status.textContent='اكتب عنوان التوصيل لهذا الطلب. لن يتغيّر عنوانك المحفوظ.';return;}
      var loaded=asAddress(Object.fromEntries(addressFields.map(function(n){return [n,input(form,n)&&input(form,n).value];})));
      status.textContent=complete(loaded)?'استخدمنا عنوانك المحفوظ. راجع البيانات واضغط «تأكيد العنوان» قبل إتمام الطلب.':'عبّينا المتاح من عنوانك المحفوظ. كمّل الخانات الناقصة، ومنها الرمز البريدي إن لم يكن محفوظًا، ثم أكّد العنوان.';
    }
    function clearAutofill(){
      Object.keys(assigned).forEach(function(n){var f=input(form,n);if(f&&f.value===assigned[n])set(n,'');});
      assigned={};invalidate();p.hidden=true;
    }
    window.addEventListener('storage',function(e){if(e.key===key&&token()!==t)clearAutofill();});
    window.addEventListener('pageshow',function(e){if(e.persisted&&token()!==t)clearAutofill();});
    list.addEventListener('change',function(){if(token()!==t){clearAutofill();return;}safeAddress(list.value===''?null:rows[+list.value]);});
    fetch(api,{headers:{Authorization:'Bearer '+t},cache:'no-store',redirect:'error'}).then(function(r){
      if(r.status===401)return null;
      if(!r.ok)throw new Error('account unavailable');
      return r.json();
    }).then(function(b){
      if(!b||!b.user||token()!==t)return;
      var u=b.user,n=text(u.name),phone=localPhone(u.delivery_phone)||localPhone(u.phone);
      if(n.length>=3&&!dirty.name&&!input(form,'name').value)set('name',n);
      if(phone&&!dirty.phone&&!input(form,'phone').value)set('phone',phone);
      p.hidden=false;
      var addrs=Array.isArray(b.addresses)?b.addresses:[];
      if(!addrs.length||!addrBox){status.textContent='راجع الاسم ورقم الجوال، وأدخل عنوان التوصيل إذا لم يكن محفوظًا.';return;}
      label.hidden=false;list.hidden=false;
      list.add(new Option('أدخل عنوانًا آخر',''));
      rows=addrs.map(function(a,i){list.add(new Option((text(a.label)||('عنوان '+(i+1)))+(text(a.city)?' · '+text(a.city):'')+(+a.is_default===1?' (الافتراضي)':''),String(i)));return asAddress(a);});
      var def=addrs.findIndex(function(a){return +a.is_default===1;});
      if(def<0&&addrs.length===1)def=0;
      if(def>=0&&!watched.some(function(k){return dirty[k]||(input(form,k)&&input(form,k).value);})){
        list.value=String(def);safeAddress(rows[def]);
      }else status.textContent='اختر عنوانًا محفوظًا، أو أكمل كتابة العنوان الحالي. لم نغيّر الحقول التي أدخلتها.';
    }).catch(function(){if(token()!==t)return;p.hidden=false;status.classList.add('cust-error');status.textContent='تعذّر تحميل بيانات الحساب. تقدر تكمل الطلب يدويًا.';});
  }
  function ready(){document.querySelectorAll('form[data-cart-form],form[data-order-form]').forEach(activate);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})();
