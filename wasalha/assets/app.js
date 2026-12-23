/* وصلها — storefront app
   cart · quick order · bundles · free-shipping nudge · coupons · tracking */
(function () {
  "use strict";

  var ORDER_URL = "https://wasalha-api.awn-chat-eg.workers.dev/api/order";
  var TRACK_URL = (window.WASALHA_TRACK_URL || "");
  var CURRENCY = "SAR";
  var FREE_AT = 149, SHIP = 19;
  /* coupons: free shipping only */
  var COUPONS = { SHIP19: { type: "ship", msg: "تم تطبيق الشحن المجاني — وفّرت ١٩ ريال." } };

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function fmt(n) { return (Math.round(n * 100) / 100).toLocaleString("ar-SA-u-nu-latn", { maximumFractionDigits: 2 }); }
  function store(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null");
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function toast(msg) {
    var t = $(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  /* ---------- tracking ---------- */
  var CFG = window.WASALHA_CONFIG || {};
  function newEventId() { return "wsh_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10); }
  function track(name, params) {
    params = params || {};
    var payload = {
      event_name: name, event_id: params.event_id || newEventId(), currency: CURRENCY,
      value: Number(params.value || 0), content_ids: params.content_ids || [],
      content_name: params.content_name || "", num_items: params.num_items || 1
    };
    try { if (window.gtag && CFG.ga4) window.gtag("event", name, payload); } catch (e) {}
    try {
      if (window.fbq && CFG.meta_pixel) {
        window.fbq("track", name, {
          value: payload.value, currency: CURRENCY, content_ids: payload.content_ids,
          content_name: payload.content_name, content_type: "product", num_items: payload.num_items
        }, { eventID: payload.event_id });
      }
    } catch (e) {}
    try {
      if (window.ttq && CFG.tiktok_pixel) {
        window.ttq.track(name, {
          value: payload.value, currency: CURRENCY, content_id: payload.content_ids[0] || "",
          content_type: "product", quantity: payload.num_items
        }, { event_id: payload.event_id });
      }
    } catch (e) {}
    if (TRACK_URL) {
      try {
        fetch(TRACK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), keepalive: true }).catch(function () {});
      } catch (e) {}
    }
    return payload.event_id;
  }
  window.wasalhaTrack = track;

  /* ---------- cart ---------- */
  function cart() { return store("wasalha_cart") || []; }
  function saveCart(c) {
    store("wasalha_cart", c);
    document.dispatchEvent(new Event("wasalha:cart-change"));
    paintCartCount(); paintRing(cartSubtotal(c));
  }
  function cartSubtotal(c) { return (c || cart()).reduce(function (a, i) { return a + i.price * i.qty; }, 0); }
  function paintCartCount() {
    var n = cart().reduce(function (a, i) { return a + i.qty; }, 0);
    $$(".cart-count").forEach(function (el) { el.textContent = n; el.hidden = !n; el.style.display = n ? "grid" : "none"; });
  }
  function addToCart(sku, name, price, img, cat, qty) {
    var c = cart(), f = c.filter(function (i) { return i.sku === sku; })[0], n = qty || 1;
    if (f) f.qty += n;
    else c.push({ sku: sku, name: name, price: +price, qty: n, img: (img || "").replace(/^\.\.\//, ""), cat: cat || "" });
    saveCart(c);
    toast("انضاف «" + name + "» للسلة");
    track("AddToCart", { value: +price * n, content_ids: [sku], content_name: name, num_items: n });
    revealShipNudge();
  }

  /* ---------- حلقة التوصيل المجاني في الهيدر + إشعار الوصول ---------- */
  var audioCtx = null;
  function initAudio() {
    if (audioCtx) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    } catch (e) { audioCtx = null; }
  }
  function chime() {
    if (!audioCtx) return;
    try {
      if (audioCtx.state === "suspended") audioCtx.resume();
      var t0 = audioCtx.currentTime;
      [880, 1174.7].forEach(function (f, i) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.16);
        g.gain.exponentialRampToValueAtTime(0.22, t0 + i * 0.16 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.16 + 0.32);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0 + i * 0.16); o.stop(t0 + i * 0.16 + 0.34);
      });
    } catch (e) {}
  }
  var freeShown = false;
  try { freeShown = sessionStorage.getItem("wasalha_free_shown") === "1"; } catch (e) {}
  function ringArc(pct) {
    var r = 19, cx = 22, cy = 22;
    if (!pct || pct <= 0) return "";
    if (pct >= 0.999) return "M " + cx + " " + (cy - r) + " A " + r + " " + r + " 0 1 1 " + cx + " " + (cy + r) + " A " + r + " " + r + " 0 1 1 " + cx + " " + (cy - r);
    var a1 = -Math.PI / 2 + pct * 2 * Math.PI;
    var x = (cx + r * Math.cos(a1)).toFixed(2), y = (cy + r * Math.sin(a1)).toFixed(2);
    return "M " + cx + " " + (cy - r) + " A " + r + " " + r + " 0 " + (pct > 0.5 ? 1 : 0) + " 1 " + x + " " + y;
  }
  function paintRing(total) {
    var btn = document.querySelector(".cart-btn");
    if (!btn) return;
    var fill = btn.querySelector("[data-ring-fill]");
    var label = btn.querySelector("[data-ring-label]");
    var pct = Math.max(0, Math.min(1, total / FREE_AT));
    var C = 119.4;
    if (fill && fill.tagName.toLowerCase() !== "path") {
      var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("class", fill.getAttribute("class") || "ring-fill");
      p.setAttribute("data-ring-fill", "");
      fill.parentNode.replaceChild(p, fill);
      fill = p;
    }
    if (fill) { fill.style.strokeDasharray = "none"; fill.style.strokeDashoffset = "0"; fill.setAttribute("d", ringArc(pct)); }
    var done = total >= FREE_AT;
    btn.classList.toggle("done", done);
    if (label) {
      label.hidden = !total;
      label.textContent = done ? "توصيل مجاني ✓" : "باقي " + Math.round(FREE_AT - total) + " ريال";
    }
    if (done && total > 0 && !freeShown) {
      freeShown = true;
      try { sessionStorage.setItem("wasalha_free_shown", "1"); } catch (e) {}
      chime();
      var m = document.querySelector("[data-free-modal]");
      if (m) m.hidden = false;
    }
  }
  /* أول تحميل: ارسم الحلقة على حالة السلة الحالية */
  if (document.readyState !== "loading") { paintRing(cartSubtotal()); initAddr(); initGallery(); }
  else document.addEventListener("DOMContentLoaded", function () { paintRing(cartSubtotal()); initAddr(); initGallery(); });

  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-add]") || e.target.closest("[data-step]")) initAudio();
    if (e.target.closest("[data-free-continue]") || e.target.closest("[data-free-checkout]") || e.target.classList.contains("free-modal")) {
      var m = document.querySelector("[data-free-modal]");
      if (m) m.hidden = true;
    }
  }, true);

  /* على صفحة المنتج: نطلة الشحن المجاني تظهر بعد الإضافة */
  function revealShipNudge() {
    var n = $("[data-ship-nudge]");
    if (!n) return;
    var t = cartSubtotal();
    if (t <= 0) { n.hidden = true; n.classList.remove("on"); paintShipbar(0); return; }
    n.hidden = false;
    n.classList.add("on");
    paintShipbar(t);
    paintRing(cartSubtotal());
    var a = $("[data-ship-nudge] a");
    if (a) a.focus({ preventScroll: true });
  }

  document.addEventListener("click", function (e) {
    var add = e.target.closest("[data-add]");
    if (add) { addToCart(add.dataset.sku, add.dataset.name, add.dataset.price, add.dataset.img, add.dataset.cat); return; }
    var cp = e.target.closest("[data-copy]");
    if (cp) {
      if (navigator.clipboard) navigator.clipboard.writeText(cp.dataset.copy);
      toast("اننسخ الكوبون: " + cp.dataset.copy);
      grantCoupon(cp.dataset.copy, cp.dataset.copy === "SHIP19" ? 60 : 60);
      return;
    }
    var bg = e.target.closest(".burger");
    if (bg) { var nav = $("nav.main"); if (nav) nav.classList.toggle("open"); }
    var x = e.target.closest("[data-exit-close]");
    if (x || e.target.classList.contains("exit-modal")) closeExit();
  });

  /* ---------- search + filter ---------- */
  var search = $("#product-search"), grid = $("#product-grid");
  if (search && grid) {
    var cards = $$(".card", grid), cat = "الكل";
    var apply = function () {
      var q = search.value.trim().toLowerCase(), shown = 0;
      cards.forEach(function (c) {
        var ok = (cat === "الكل" || c.dataset.cat === cat) && (!q || (c.dataset.search || "").indexOf(q) > -1);
        c.style.display = ok ? "" : "none";
        if (ok) shown++;
      });
      var em = $(".empty-msg", grid); if (em) em.style.display = shown ? "none" : "block";
      var cnt = $("#result-count"); if (cnt) cnt.textContent = shown + " منتج";
    };
    search.addEventListener("input", apply);
    $$(".chip").forEach(function (ch) {
      ch.addEventListener("click", function () {
        $$(".chip").forEach(function (x) { x.classList.remove("active"); });
        ch.classList.add("active"); cat = ch.dataset.cat; apply();
      });
    });
    apply();
  }

  /* ---------- coupons (margin-safe, real expiry) ---------- */
  function grants() { return store("wasalha_coupons") || {}; }
  function grantCoupon(code, minutes) {
    var g = grants(); g[code] = Date.now() + minutes * 60000; store("wasalha_coupons", g);
  }
  function couponCheck(code) {
    code = (code || "").trim().toUpperCase();
    if (!code) return { ok: true, type: "none", code: "" };
    var def = COUPONS[code];
    if (!def) return { ok: false, msg: "الكوبون غير صحيح، تأكد من الرمز." };
    var exp = grants()[code];
    if (!exp) return { ok: false, msg: "الكود ده محتاج تفعيله من العرض اللي ظهر لك، أو انتهت صلاحيته." };
    if (Date.now() > exp) return { ok: false, msg: "انتهت صلاحية الكود. تقدر تطلبه تاني من صفحة المنتج." };
    return { ok: true, type: def.type, code: code, msg: def.msg };
  }

  /* ---------- totals ---------- */
  function computeTotals(subtotal, couponCode, bundleOff, bumpTotal) {
    var sub = subtotal + (bumpTotal || 0);
    var chk = couponCheck(couponCode);
    var bdisc = bundleOff ? Math.round(subtotal * bundleOff / 100) : 0;
    var ship = sub >= FREE_AT ? 0 : SHIP;
    var cdisc = 0;
    if (chk.ok && chk.type === "ship") ship = 0;
    var grand = Math.max(0, sub - bdisc - cdisc) + ship;
    return { chk: chk, bdisc: bdisc, cdisc: cdisc, ship: ship, sub: sub, grand: grand };
  }

  function paintTotals(box, subtotal, couponCode, bundleOff, bumpTotal) {
    var t = computeTotals(subtotal, couponCode, bundleOff, bumpTotal);
    var set = function (sel, val) { var el = $(sel, box); if (el) el.textContent = val; };
    set("[data-subtotal]", fmt(t.sub) + " ريال");
    set("[data-bundle-discount]", "− " + fmt(t.bdisc) + " ريال");
    set("[data-discount]", t.chk.type === "ship" ? "شحن مجاني" : "− " + fmt(t.cdisc) + " ريال");
    set("[data-grand]", fmt(t.grand) + " ريال");
    var shipEl = $("[data-shipping]", box);
    if (shipEl) { shipEl.textContent = t.ship ? fmt(t.ship) + " ريال" : "مجاني"; shipEl.className = t.ship ? "" : "free"; }
    var brow = $("[data-bundle-row]", box); if (brow) brow.style.display = t.bdisc > 0 ? "flex" : "none";
    var drow = $("[data-discount-row]", box); if (drow) drow.style.display = (t.chk.ok && t.chk.type !== "none") ? "flex" : "none";
    var msg = $(".coupon-msg", box);
    if (msg) {
      if (couponCode && couponCode.trim()) { msg.textContent = t.chk.msg || ""; msg.className = "coupon-msg " + (t.chk.ok ? "ok" : "bad"); }
      else { msg.className = "coupon-msg"; msg.textContent = ""; }
    }
    paintShipbar(t.sub);
    return t;
  }

  /* ---------- جاليري المنتج: ثامبنيلز + ميل 3D + تكبير ---------- */
  function initGallery() {
    var main = $('[data-gal-main]'), img = $('[data-gal-img]');
    if (!main || !img) return;
    $$('[data-thumb]').forEach(function (b) {
      b.addEventListener('click', function () {
        img.src = b.getAttribute('data-thumb');
        $$('[data-thumb]').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      });
    });
    var thumbs = $('[data-gal-thumbs]');
    if (thumbs && thumbs.firstElementChild) thumbs.firstElementChild.classList.add('on');
    /* ميل 3D بالسحب */
    var tilt = false, sx = 0, sy = 0;
    function down(e) { tilt = true; sx = (e.touches ? e.touches[0].clientX : e.clientX); sy = (e.touches ? e.touches[0].clientY : e.clientY); main.classList.add('tilting'); }
    function move(e) {
      if (!tilt) return;
      var x = (e.touches ? e.touches[0].clientX : e.clientX), y = (e.touches ? e.touches[0].clientY : e.clientY);
      var dx = Math.max(-18, Math.min(18, (x - sx) / 3)), dy = Math.max(-18, Math.min(18, (y - sy) / 3));
      img.style.transform = 'perspective(900px) rotateY(' + dx + 'deg) rotateX(' + (-dy) + 'deg) scale(1.04)';
      img.style.filter = 'drop-shadow(' + (-dx) + 'px ' + dy + 'px 14px rgba(0,0,0,.18))';
    }
    function up() { tilt = false; main.classList.remove('tilting'); img.style.transform = ''; img.style.filter = ''; }
    main.addEventListener('mousedown', down); main.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('mousemove', move); window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('mouseup', up); window.addEventListener('touchend', up);
    var b360 = $('[data-gal-360]');
    if (b360) b360.addEventListener('click', function () {
      main.classList.add('tilting');
      var t = 0;
      var iv = setInterval(function () {
        t += 6;
        img.style.transform = 'perspective(900px) rotateY(' + Math.sin(t / 20) * 16 + 'deg) scale(1.05)';
        if (t > 240) { clearInterval(iv); img.style.transform = ''; main.classList.remove('tilting'); }
      }, 30);
    });
    /* تكبير fullscreen */
    var zoom = $('[data-gal-zoom]');
    var modal = document.createElement('div');
    modal.className = 'gal-zoom'; modal.hidden = true;
    modal.innerHTML = '<button class="z-close" aria-label="إغلاق">✕</button><img alt="">';
    document.body.appendChild(modal);
    function openZoom() { modal.querySelector('img').src = img.src; modal.hidden = false; document.body.style.overflow = 'hidden'; }
    function closeZoom() { modal.hidden = true; document.body.style.overflow = ''; }
    if (zoom) zoom.addEventListener('click', openZoom);
    main.addEventListener('dblclick', openZoom);
    modal.addEventListener('click', function (e) { if (e.target === modal || e.target.classList.contains('z-close')) closeZoom(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeZoom(); });
  }

  /* ---------- العنوان الوطني السعودي ---------- */
  function composeAddr(box) {
    var g = function (n) { var el = box.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ''; };
    var parts = [g('region'), g('city'), g('district'), g('street'), g('building')].filter(Boolean);
    var tail = [];
    if (g('zip')) tail.push('الرمز البريدي ' + g('zip'));
    if (g('extra')) tail.push('الرقم الإضافي ' + g('extra'));
    var out = parts.join('، ') + (tail.length ? ' — ' + tail.join('، ') : '');
    var hid = box.querySelector('[data-addr-out]');
    if (hid) hid.value = out;
    return out;
  }
  function initAddr() {
    var R = window.SA_REGIONS || {};
    $$('[data-addr]').forEach(function (box) {
      var cities=box.querySelector('[data-all-cities]');
      if(cities){
        var regFilter=box.querySelector('[data-region-filter]'), dist=box.querySelector('[data-district]'), help=box.querySelector('[data-district-help]');
        var map=window.WASALHA_DISTRICTS||{}, regions=Object.keys(R);
        if(regFilter)regions.forEach(function(r){regFilter.add(new Option(r,r));});
        function rebuildCities(keep){
          cities.replaceChildren(new Option('اختر المدينة',''));
          regions.filter(function(r){return !regFilter||!regFilter.value||regFilter.value===r;}).forEach(function(region){
            var g=document.createElement('optgroup');g.label=region;
            R[region].forEach(function(city){g.appendChild(new Option(city,city));});cities.appendChild(g);
          });
          if(keep&&Array.from(cities.options).some(function(o){return o.value===keep;}))cities.value=keep;
        }
        function rebuildDistricts(want){
          if(!dist)return false;
          var city=cities.value, list=Array.isArray(map[city])?map[city]:[];
          dist.replaceChildren(new Option(city?(list.length?'اختر الحي':'لا توجد قائمة أحياء لهذه المدينة'):'اختر المدينة أولًا',''));
          dist.disabled=!city;
          list.forEach(function(n){dist.add(new Option(n,n));});
          if(city)dist.add(new Option(list.length?'حيي مش في القائمة':'هكتب اسم الحي في العنوان','__manual'));
          var match=want&&list.find(function(n){return locationKey(n)===locationKey(want);});
          dist.value=match||(want&&city?'__manual':'');
          showDistrictHelp();return !!match;
        }
        function showDistrictHelp(){
          if(!help||!dist)return;
          help.textContent=dist.value==='__manual'?'اكتب اسم الحي داخل خانة العنوان.':'اختار الحي، ولو مش موجود اكتبه داخل خانة العنوان.';
        }
        if(regFilter)regFilter.addEventListener('change',function(){rebuildCities(cities.value);rebuildDistricts();});
        cities.addEventListener('change',function(){rebuildDistricts();});
        if(dist)dist.addEventListener('change',showDistrictHelp);
        box.wasalhaSetLocation=function(city,district){
          var r=city&&regions.find(function(k){return R[k].some(function(n){return locationKey(n)===locationKey(city);});});
          var val=r&&R[r].find(function(n){return locationKey(n)===locationKey(city);});
          if(regFilter)regFilter.value=r||'';
          rebuildCities(val);
          return rebuildDistricts(district);
        };
        rebuildCities(cities.value);rebuildDistricts();return;
      }
      var reg = box.querySelector('select[name="region"]');
      var city = box.querySelector('[data-city]');
      function fillCities() {
        var list = R[reg.value] || [];
        city.innerHTML = '<option value="">اختر المدينة</option>' + list.map(function (c) {
          return '<option value="' + c + '">' + c + '</option>';
        }).join('');
      }
      if (reg && city) { reg.addEventListener('change', fillCities); fillCities(); }
      var btn = box.querySelector('[data-addr-check]');
      if (btn) btn.addEventListener('click', function () {
        var ok = true, first = null;
        var zip = box.querySelector('[name=zip]');
        if (zip) zip.value = zip.value.trim().replace(/[٠-٩۰-۹]/g, function (c) { return String(c.charCodeAt(0) - (c.charCodeAt(0) < 1776 ? 1632 : 1776)); });
        ['region', 'city', 'street', 'building', 'zip'].forEach(function (n) {
          var el = box.querySelector('[name="' + n + '"]');
          if (el && (!el.value.trim() || (n === 'zip' && !/^\d{5}$/.test(el.value.trim())))) { ok = false; first = first || el; el.closest('.field').classList.add('invalid'); el.setAttribute('aria-invalid', 'true'); }
          else if (el) { el.closest('.field').classList.remove('invalid'); el.removeAttribute('aria-invalid'); }
        });
        var msg = box.querySelector('[data-addr-ok]');
        if (ok) { composeAddr(box); if (msg) msg.hidden = false; }
        else { clearAddress(); if (first) first.focus(); }
        return ok;
      });
      function clearAddress() {
        var m = box.querySelector('[data-addr-ok]'), out = box.querySelector('[data-addr-out]');
        if (m) m.hidden = true;
        if (out) out.value = '';
      }
      box.addEventListener('input', clearAddress);
      box.addEventListener('change', clearAddress);
    });
  }

  /* ---------- free-shipping progress ---------- */
  function paintShipbar(total, scope) {
    $$("[data-shipbar]", scope || document).forEach(function (bar) {
      var left = Math.max(0, Math.round(FREE_AT - total));
      var pct = Math.max(0, Math.min(100, Math.round(total / FREE_AT * 100)));
      var txt = $("[data-shipbar-text]", bar), fill = $("[data-shipbar-fill]", bar);
      if (txt) {
        txt.innerHTML = (total > 0 && left === 0)
          ? 'توصيلك <b>مجاني</b> — وصلت للحد الأدنى ✓'
          : 'باقي لك <b>' + fmt(left) + '</b> ريال على التوصيل المجاني';
      }
      if (fill) fill.style.width = pct + "%";
      bar.classList.toggle("done", total > 0 && left === 0);
    });
  }

  /* ---------- qty steppers ---------- */
  $$(".qty").forEach(function (q) {
    var input = $("input", q);
    $$("button", q).forEach(function (b) {
      b.addEventListener("click", function () {
        var v = parseInt(input.value, 10) || 1;
        v += b.dataset.step === "up" ? 1 : -1;
        v = Math.max(1, Math.min(20, v));
        input.value = v;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
  });

  /* ---------- validation ---------- */
  function normPhone(p) {
    p = (p || "").replace(/[\s-]/g, "");
    if (p.indexOf("+966") === 0) p = "0" + p.slice(4);
    else if (p.indexOf("966") === 0 && p.length === 12) p = "0" + p.slice(3);
    return p;
  }
function nationalCode(v){return String(v||'').trim().toUpperCase().replace(/[\s-]/g,'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)<1776?1632:1776)));}
function plausibleAddress(v){const chars=v.match(/\p{L}/gu)||[];return v.length>=8&&v.length<=350&&new Set(chars.join('').toLowerCase()).size>=3&&!/(https?:|www\.|[<>]|([\p{L}\p{N}])\2{4})/iu.test(v)&&!/^(?:test|testing|asdf|qwerty|spam|تجربة|تجريبي|عنوان وهمي)(?:[\s\d._-]*)$/iu.test(v);}
  function locationKey(v){return String(v||'').normalize('NFKC').trim().replace(/^حي\s+/,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[\u0640\u064b-\u065f]/g,'').replace(/\s+/g,' ');}
  function checkoutAddress(form){
    var address=form.elements.address.value.trim(), field=form.querySelector('[data-district]');
    var district=field&&!field.disabled&&field.value!=='__manual'?field.value.trim():'';
    if(!district||!address)return address;
    var key=locationKey(district);
    var already=address.split(/[،,؛;\n]/).some(function(piece){var n=locationKey(piece);return n===key||n.indexOf(key+' ')===0;});
    return already?address:district+'، '+address;
  }
  function validate(form) {
    var ok = true;
    function check(name, test) {
      var input = form.elements[name]; if (!input) return true;
      var f = input.closest(".field"); var good = test(input.value.trim());
      if (f) f.classList.toggle("invalid", !good);
      if (!good) ok = false;
      return good;
    }
    check("name", function (v) { return v.length >= 3; });
    check("phone", function (v) { return /^05\d{8}$/.test(normPhone(v)); });
    if(form.querySelector('[data-single-address]')){
      check('city',function(v){return !!v;});check('address',function(v){return plausibleAddress(v)&&plausibleAddress(checkoutAddress(form));});
      check('national_code',function(v){return !v||/^[A-Z]{4}[0-9]{4}$/.test(nationalCode(v));});
    }else check("address", function (v) { return v.length >= 8; });
    return ok;
  }
  function saveOrder(o) { var all = store("wasalha_orders") || []; all.unshift(o); store("wasalha_orders", all); }
  function cityOf(addr) { return (addr || "").split(/[،,]/)[0].trim().slice(0, 40); }

  function submitOrder(form, payload, orderRecord, onDone, endpoint) {
    var btn = $("[type=submit]", form), msg = $(".form-msg", form);
    btn.disabled = true; btn.textContent = "جارٍ إرسال الطلب…";
    var headers = {"Content-Type":"application/json"};
    // Only opt-in customers share the existing session with the first-party order API.
    var target = endpoint || ORDER_URL;
    if(form.querySelector('[data-single-address]')){payload.address_mode='single-v1';payload.national_code=nationalCode(form.elements.national_code.value);}
    if (document.documentElement.dataset.wasalhaRecOrder === "allowed" && /^https:\/\/wasalha-api\.awn-chat-eg\.workers\.dev\/api\/(order|homepage-offers\/order)$/.test(target)) {
      try { var recToken=localStorage.getItem("wasalha_token"); if(recToken) headers.Authorization="Bearer "+recToken; } catch(_) {}
    }
    fetch(target, { method:"POST", headers:headers, body:JSON.stringify(payload), redirect:"error" })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        /* السيرفر بيرفض لو السعر اتغيّر أو منتج مش متاح — بنحدّث السلة ونطلب تأكيد تاني */
        if (res.status === 409 && res.body && res.body.error) {
          var its = res.body.items || [];
          if (res.body.error === "price_changed") {
            var by = {}, names = [];
            its.forEach(function (i) { by[i.sku] = i.price; if (i.name) names.push(i.name); });
            var c = cart(), hit = false;
            c.forEach(function (it) {
              if (by[it.sku] != null && it.price !== by[it.sku]) { it.price = by[it.sku]; hit = true; }
            });
            if (hit) saveCart(c);
            msg.className = "form-msg bad";
            msg.textContent = "السعر اتحدّث على " + (names.slice(0, 3).join("، ") || "بعض المنتجات") +
              ". حدّثنا سلتك بالسعر الجديد — راجعها وأكّد الطلب تاني.";
            btn.disabled = false;
            btn.textContent = btn.dataset.label || "تأكيد الطلب — الدفع عند الاستلام";
            if (onDone) onDone(false);
            setTimeout(function () { location.reload(); }, 2200);
            return;
          }
          msg.className = "form-msg bad";
          msg.textContent = res.body.message || "بعض المنتجات مش متاحة الحين. عدّل سلتك وجرّب تاني.";
          btn.disabled = false;
          btn.textContent = btn.dataset.label || "تأكيد الطلب — الدفع عند الاستلام";
          if (onDone) onDone(false);
          return;
        }
        if (res.status >= 200 && res.status < 300 && res.body && res.body.code) {
          orderRecord.code = res.body.code;
          orderRecord.addressPending = res.body.address_status === "pending";
          orderRecord.status = orderRecord.addressPending ? "تم استلام الطلب، العنوان قيد المراجعة" : "تم استلام الطلب";
          orderRecord.date = new Date().toISOString();
          saveOrder(orderRecord);
          if (document.querySelector('[data-recommendations]')) {
            window.dispatchEvent(new CustomEvent('wasalha:recommendation-order',{detail:(payload.items||[]).map(function(item){return item.sku;})}));
          }
          grantCoupon("SHIP19", 60);                 /* كوبون واحد بمدة واحدة: ٦٠ دقيقة */
          if (onDone) onDone(true, orderRecord);
          setTimeout(function () { window.location.href = (form.dataset.thanksHref || "thanks.html"); }, 500);
        } else { throw new Error("bad response"); }
      })
      .catch(function () {
        msg.className = "form-msg bad";
        msg.textContent = "ما قدرنا نرسل الطلب الحين. تأكد من اتصالك بالإنترنت وحاول مرة ثانية، أو راسلنا على البريد من صفحة تواصل معنا.";
        btn.disabled = false;
        btn.textContent = btn.dataset.label || "تأكيد الطلب — الدفع عند الاستلام";
        if (onDone) onDone(false);
      });
  }

  /* ---------- offers ordered directly from the homepage ---------- */
  var offerForm = $("[data-home-offer-form]");
  if (offerForm) {
    var offerBox = $("#ho-checkout"), offerHeading = $("[data-ho-selection]", offerBox);
    var offerButtons = $$("[data-ho-pick]"), offerChoice = null, offerSubmitting = false;
    offerButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        offerChoice = { sku: button.dataset.hoPick, name: button.dataset.hoName, qty: 1, price: Number(button.dataset.hoPrice) };
        offerButtons.forEach(function (b) { b.setAttribute("aria-expanded", b === button ? "true" : "false"); });
        offerHeading.textContent = offerChoice.name + " × 1";
        $("[data-ho-total]", offerForm).textContent = fmt(offerChoice.price) + " ريال";
        $(".form-msg", offerForm).textContent = "";
        offerBox.hidden = false;
        offerHeading.focus({ preventScroll: true });
        offerBox.scrollIntoView({ block: "start" });
      });
    });
    offerForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!offerChoice || offerSubmitting) return;
      var addrCheck = $("[data-addr-check]", offerForm);
      if (addrCheck && !offerForm.elements.address.value) addrCheck.click();
      if (!validate(offerForm)) { toast("فضلًا أكمل الاسم والجوال والعنوان"); return; }
      var selected = offerChoice, items = [selected], addr = checkoutAddress(offerForm);
      var eventId = newEventId();
      offerSubmitting = true;
      offerButtons.forEach(function (b) { b.disabled = true; });
      submitOrder(offerForm, {
        offer_sku: selected.sku, items: items, name: offerForm.elements.name.value.trim(),
        phone: normPhone(offerForm.elements.phone.value), city: offerForm.elements.city.value,
        address: addr, event_id: eventId
      }, { sku: selected.sku, name: selected.name, qty: 1, items: items,
        total: selected.price, shipping: 0, address: addr }, function (ok) {
        if (ok) track("Purchase", { event_id: eventId, value: selected.price, content_ids: [selected.sku], num_items: 1 });
        else {
          offerSubmitting = false;
          offerButtons.forEach(function (b) { b.disabled = false; });
        }
      }, ORDER_URL.replace(/\/api\/order$/, "/api/homepage-offers/order"));
    });
  }

  /* ---------- quick order (product page) ---------- */
  $$("form[data-order-form]").forEach(function (form) {
    var price = +form.dataset.price, qty = form.elements.qty, coupon = form.elements.coupon;
    var sku = form.dataset.sku, name = form.dataset.name;
    var bundles = [];
    try { bundles = JSON.parse(form.dataset.bundles || "[]"); } catch (e) { bundles = []; }
    var activeBundle = 0;

    function bumpTotal() {
      var b = form.elements.bump;
      return (b && b.checked) ? +b.dataset.bumpPrice : 0;
    }
    function bundleOff() {
      if (!activeBundle) return 0;
      var b = bundles.filter(function (x) { return x.n === activeBundle; })[0];
      return b ? b.off : 0;
    }
    function refresh() {
      var q = parseInt(qty && qty.value, 10) || 1;
      if (activeBundle && q !== activeBundle) activeBundle = 0;
      $$("[data-bundle-picker] .bundle", form.parentNode).forEach(function (el) {
        el.classList.toggle("on", +el.dataset.bn === (activeBundle || q === 1 ? 1 : 0));
      });
      return paintTotals(form, price * q, coupon ? coupon.value : "", bundleOff(), bumpTotal());
    }
    if (qty) qty.addEventListener("input", refresh);
    if (coupon) coupon.addEventListener("input", refresh);
    var bumpInput = form.elements.bump;
    if (bumpInput) bumpInput.addEventListener("change", refresh);
    refresh();

    $$("[data-bundle-picker] .bundle").forEach(function (el) {
      el.addEventListener("click", function () {
        activeBundle = +el.dataset.bn;
        if (qty) qty.value = activeBundle;
        $$("[data-bundle-picker] .bundle").forEach(function (x) { x.classList.toggle("on", x === el); });
        refresh();
      });
    });

    var started = false;
    form.addEventListener("input", function () {
      if (!started) {
        started = true;
        track("InitiateCheckout", { value: price, content_ids: [sku], content_name: name, num_items: 1 });
      }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!validate(form)) { toast("فضلًا أكمل الحقول المطلوبة بشكل صحيح"); return; }
      var t = refresh();
      if (!t.chk.ok) { toast("الكوبون غير صالح — عدّله أو اتركه فارغًا"); return; }
      var q = parseInt(qty.value, 10) || 1;
      var bump = form.elements.bump, bumpOn = bump && bump.checked;
      var addr = checkoutAddress(form);
      var eventId = newEventId();
      var items = [{ sku: sku, name: name, qty: q, price: price }];
      if (bumpOn) items.push({ sku: bump.dataset.bumpSku, name: bump.dataset.bumpName, qty: 1, price: +bump.dataset.bumpPrice, kind: "bump" });
      var payload = {
        name: form.elements.name.value.trim(),
        phone: normPhone(form.elements.phone.value),
        city: (form.elements.city.value.trim() || cityOf(addr)).slice(0, 40),
        address: addr,
        items: items,
        discount: t.bdisc + t.cdisc,
        shipping: t.ship,
        coupon: t.chk.code || "",
        source: "wasalha-store",
        event_id: eventId
      };
      submitOrder(form, payload, {
        sku: sku, name: name, qty: q, total: t.grand, coupon: t.chk.code || "",
        items: items, address: addr, shipping: t.ship
      }, function (ok) {
        if (ok) track("Purchase", { event_id: eventId, value: t.grand, content_ids: [sku], content_name: name, num_items: q });
      });
    });
  });

  /* ---------- cart page ---------- */
  var cartList = $("[data-cart-list]");
  if (cartList) {
    var cForm = $("form[data-cart-form]");
    var render = function () {
      var c = cart();
      if (!c.length) {
        cartList.innerHTML = '<div class="cart-empty"><p>سلتك فاضية.</p><p style="margin-top:10px"><a class="btn" href="index.html#products">تصفح المنتجات</a></p></div>';
        paintShipbar(0);
        return;
      }
      cartList.innerHTML = c.map(function (i) {
        return '<div class="cart-item">' +
          '<span class="ci-thumb' + (i.img ? '' : ' no-img') + '">' +
          (i.img ? '<img src="' + i.img + '" alt="" loading="lazy" onerror="this.parentNode.classList.add(\'no-img\')">' : '') +
          '<b>' + ((i.name || '؟').trim().charAt(0)) + '</b></span>' +
          '<div class="ci-body"><b>' + i.name + '</b><span>' + fmt(i.price) + ' ريال</span></div>' +
          '<div class="ci-qty"><button type="button" data-cq="down" data-sku="' + i.sku + '" aria-label="إنقاص">−</button>' +
          '<span>' + i.qty + '</span>' +
          '<button type="button" data-cq="up" data-sku="' + i.sku + '" aria-label="زيادة">+</button></div>' +
          '<button class="icon-btn" data-remove="' + i.sku + '" aria-label="احذف"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
          '</div>';
      }).join("");
      var sub = cartSubtotal(c);
      var b = cForm && cForm.elements.bump, bt = (b && b.checked) ? +b.dataset.bumpPrice : 0;
      paintTotals($("[data-cart-totals]") || document, sub, ($("[name=coupon]") || {}).value || "", 0, bt);
    };
    cartList.addEventListener("click", function (e) {
      var rm = e.target.closest("[data-remove]");
      if (rm) { saveCart(cart().filter(function (i) { return i.sku !== rm.dataset.remove; })); render(); return; }
      var qb = e.target.closest("[data-cq]");
      if (qb) {
        var c = cart();
        c.forEach(function (i) {
          if (i.sku === qb.dataset.sku) i.qty = Math.max(1, i.qty + (qb.dataset.cq === "up" ? 1 : -1));
        });
        saveCart(c); render();
      }
    });
    if (cForm) {
      var cCoupon = cForm.elements.coupon;
      if (cCoupon) cCoupon.addEventListener("input", render);
      if (cForm.elements.bump) cForm.elements.bump.addEventListener("change", render);
      cForm.addEventListener("submit", function (e) {
        e.preventDefault();
        if (!validate(cForm)) { toast("فضلًا أكمل الحقول المطلوبة"); return; }
        var c = cart(); if (!c.length) { toast("السلة فاضية"); return; }
        var sub = cartSubtotal(c);
        var bump = cForm.elements.bump, bumpOn = bump && bump.checked;
        var t = paintTotals(cForm, sub, cCoupon ? cCoupon.value : "", 0, bumpOn ? +bump.dataset.bumpPrice : 0);
        if (!t.chk.ok) { toast("الكوبون غير صالح"); return; }
        var addr = checkoutAddress(cForm);
        var eventId = newEventId();
        var citems = c.map(function (i) { return { sku: i.sku, name: i.name, qty: i.qty, price: i.price }; });
        if (bumpOn) citems.push({ sku: bump.dataset.bumpSku, name: bump.dataset.bumpName, qty: 1, price: +bump.dataset.bumpPrice, kind: "bump" });
        var payload = {
          name: cForm.elements.name.value.trim(),
          phone: normPhone(cForm.elements.phone.value),
          city: (cForm.elements.city.value.trim() || cityOf(addr)).slice(0, 40),
          address: addr,
          items: citems,
          discount: t.bdisc + t.cdisc,
          shipping: t.ship,
          coupon: t.chk.code || "",
          source: "wasalha-cart",
          event_id: eventId
        };
        submitOrder(cForm, payload, {
          sku: c.map(function (i) { return i.sku; }).join(","),
          name: "سلة (" + c.length + ")",
          qty: c.reduce(function (a, i) { return a + i.qty; }, 0),
          total: t.grand, coupon: t.chk.code || "",
          items: citems, address: addr, shipping: t.ship
        }, function (ok) {
          if (ok) { track("Purchase", { event_id: eventId, value: t.grand, content_ids: c.map(function (i) { return i.sku; }), num_items: 1 }); saveCart([]); }
        });
      });
    }
    render();
  }

  /* ---------- order tracking page ---------- */
  var trackBox = $("[data-my-orders]");
  if (trackBox) {
    var orders = store("wasalha_orders") || [];
    trackBox.innerHTML = orders.length
      ? orders.map(function (o) {
          return '<div class="cart-item"><div class="ci-body"><b dir="ltr">' + o.code + '</b><span>' + o.name + ' · ' + fmt(o.total) + ' ريال</span><span>' + (o.status || "") + '</span></div></div>';
        }).join("")
      : '<p style="color:var(--muted)">ما فيه طلبات مسجلة على هذا الجهاز لحد الآن.</p>';
  }

  /* ---------- thanks page ---------- */
  var thanksBox = $("[data-thanks-code]");
  if (thanksBox) {
    var last = (store("wasalha_orders") || [])[0];
    thanksBox.textContent = last && last.code ? last.code : "—";
    var offer = $("[data-thanks-offer]");
    if (offer) offer.hidden = false;
    var sum = $("[data-thanks-summary]");
    if (sum && last) {
      var rows = (last.items || []).map(function (i) {
        return '<div class="ts-row"><span>' + i.name + ' × ' + i.qty + '</span><span>' + fmt(i.price * i.qty) + ' ريال</span></div>';
      }).join("");
      var d = new Date();
      var eta = new Date(d.getTime() + 4 * 864e5);
      var etaTxt = eta.toLocaleDateString("ar-SA-u-nu-arab", { weekday: "long", day: "numeric", month: "long" });
      sum.innerHTML =
        '<div class="ts-head">ملخص الطلب</div>' + rows +
        '<div class="ts-row ts-total"><span>الإجمالي عند الاستلام</span><span>' + fmt(last.total) + ' ريال</span></div>' +
        (last.address ? '<div class="ts-addr"><b>عنوان التوصيل</b><span>' + String(last.address).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</span></div>' : '') +
        (last.addressPending ? '<div class="ts-eta">استلمنا طلبك. هنراجع عنوان التوصيل قبل الشحن.</div>' : '<div class="ts-eta">متوقع يوصلك خلال ٢–٥ أيام عمل، وتقريبًا قبل ' + etaTxt + '.</div>');
      sum.hidden = false;
    }
  }

  /* ---------- exit intent (once, real expiry) ---------- */
  var exitModal = $("[data-exit-modal]"), exitShown = false;
  function openExit() {
    if (!exitModal || exitShown) return;
    if (store("wasalha_exit_shown")) return;
    exitShown = true;
    exitModal.hidden = false;
    document.body.classList.add("no-scroll");
    store("wasalha_exit_shown", Date.now());
    grantCoupon("SHIP19", 60);
    track("ExitIntentCoupon", { value: SHIP, content_name: "SHIP19" });
  }
  function closeExit() { if (exitModal) { exitModal.hidden = true; document.body.classList.remove("no-scroll"); } }
  if (exitModal) {
    document.addEventListener("mouseout", function (e) {
      if (!e.relatedTarget && e.clientY < 10) openExit();
    });
    if ($("[data-view-content]") || $("[data-cart-list]")) setTimeout(openExit, 45000);
  }


  /* ---------- hero slider ---------- */
  var slider = $("[data-slider]");
  if (slider) {
    var track = $(".slides", slider), slides = $$(".slide", slider), dots = $("[data-dots]", slider);
    var i = 0, timer = null, paused = false;
    slides.forEach(function (_, n) {
      var b = document.createElement("button");
      b.type = "button"; b.setAttribute("aria-label", "الشريحة " + (n + 1));
      b.addEventListener("click", function () { go(n); });
      dots.appendChild(b);
    });
    function go(n) {
      i = (n + slides.length) % slides.length;
      track.style.transform = "translateX(" + (i * 100 * (document.dir === "rtl" ? 1 : -1)) + "%)";
      $$("button", dots).forEach(function (d, k) { d.classList.toggle("on", k === i); });
    }
    function next() { go(i + 1); }
    function start() { stop(); timer = setInterval(function () { if (!paused) next(); }, 6000); }
    function stop() { if (timer) clearInterval(timer); timer = null; }
    var prevBtn = $(".s-nav.prev", slider), nextBtn = $(".s-nav.next", slider);
    if (prevBtn) prevBtn.addEventListener("click", function () { go(i - 1); start(); });
    if (nextBtn) nextBtn.addEventListener("click", function () { next(); start(); });
    ["pointerdown", "touchstart", "mouseenter"].forEach(function (ev) {
      slider.addEventListener(ev, function () { paused = true; }, { passive: true });
    });
    ["pointerup", "touchend", "mouseleave"].forEach(function (ev) {
      slider.addEventListener(ev, function () { paused = false; }, { passive: true });
    });
    var x0 = null;
    slider.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    slider.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) { dx < 0 ? go(i + 1) : go(i - 1); }
      x0 = null;
    }, { passive: true });
    go(0); start();
  }

  /* ---------- product view event ---------- */
  var pv = document.querySelector("[data-view-content]");
  if (pv) {
    track("ViewContent", { value: +pv.dataset.price || 0, content_ids: [pv.dataset.sku], content_name: pv.dataset.name, num_items: 1 });
  }

  paintCartCount();
  paintShipbar(cartSubtotal());
})();

  /* ---------- وصف المنتج: اقرأ المزيد ---------- */
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-desc-more]");
    if (!b) return;
    var d = b.parentNode.querySelector("[data-desc]");
    if (!d) return;
    var open = d.classList.toggle("open");
    b.textContent = open ? "أقل" : "اقرأ المزيد";
  });
