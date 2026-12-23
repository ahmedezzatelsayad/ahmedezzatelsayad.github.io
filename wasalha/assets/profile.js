/* وصلها — صفحة الملف الشخصي: صورة ٤٠٠×٤٠٠ + بيانات + عناوين */
(function () {
  var root = document.querySelector('[data-profile]');
  if (!root) return;
  var A = window.wasalhaAuth;
  if (!A || !A.tok()) { location.href = 'login.html'; return; }
  var API = 'https://wasalha-api.awn-chat-eg.workers.dev';

  function $(s, r) { return (r || root).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function msg(el, t, bad) { if (!el) return; el.textContent = t; el.className = 'form-msg ' + (bad ? 'bad' : 'ok'); }

  var PHONE_ST = { none: 'الرقم غير موثّق', manual: 'موثّق يدويًا', otp: 'موثّق برمز SMS' };
  var setup = new URLSearchParams(location.search).get('setup') === '1';
  var state = { user: null, addresses: [] };

  /* ---------- تحميل البيانات ---------- */
  function load() {
    return A.api('/api/account/me').then(function (r) {
      if (r.status === 401) { A.setTok(''); location.href = 'login.html'; return; }
      if (!r.ok) throw new Error('profile unavailable');
      var b = r.body || {};
      state.user = b.user || {};
      state.addresses = b.addresses || [];
      paintUser();
      paintAddresses();
      paintSetup();
      pf.querySelector('[type=submit]').disabled = false;
      file.disabled = false;
      $('.prof-card-head [data-addr-new]').disabled = false;
    }).catch(function () {
      msg($('[data-profile-msg]'), 'تعذّر تحميل بياناتك. أعد تحميل الصفحة، أو أكمل من السلة.', true);
    });
  }

  function digits(v) { return String(v || '').trim().replace(/[٠-٩۰-۹]/g, function (c) { return String(c.charCodeAt(0) - (c.charCodeAt(0) < 1776 ? 1632 : 1776)); }); }
  function deliveryPhone(v) {
    var p = digits(v).replace(/[\s()+-]/g, '');
    if (/^9665\d{8}$/.test(p)) return '0' + p.slice(3);
    return /^05\d{8}$/.test(p) ? p : '';
  }
  function paintSetup() {
    if (!setup) return;
    var a = state.addresses.some(function (x) { return x.region && x.city && x.street && x.building && /^\d{5}$/.test(x.zip); });
    var c = String(state.user.name || '').trim().length >= 3 && deliveryPhone(state.user.delivery_phone || state.user.phone);
    $('[data-setup]').hidden = false;
    $('[data-setup-status]').textContent = c && a ? 'بيانات التوصيل جاهزة. تقدر ترجع للسلة وتراجعها قبل الطلب.' :
      !c && !a ? 'راجع اسمك واحفظ رقم جوال للتوصيل، ثم أضف عنوانك مع الرمز البريدي.' :
      a ? 'عنوانك محفوظ. راجع اسمك واحفظ رقم جوال للتوصيل.' : 'بياناتك محفوظة. أضف عنوانك مع الرمز البريدي أو كمّل عنوانًا موجودًا.';
  }
  function paintUser() {
    var u = state.user;
    var img = $('[data-ava-img]'), ini = $('[data-ava-initial]');
    if (u.has_avatar && u.avatar_url) {
      img.src = API + u.avatar_url;
      img.hidden = false; ini.hidden = true;
    } else {
      img.hidden = true; ini.hidden = false;
      ini.textContent = Array.from((u.name || '؟').trim())[0] || '؟';
    }
    $('[data-prof-name]').textContent = u.name || 'بدون اسم';
    $('[data-prof-phone]').textContent = u.phone ? ('0' + String(u.phone).replace(/^966/, '')) : '—';
    var badge = $('[data-phone-badge]');
    var st = u.phone_status || 'none';
    badge.textContent = PHONE_ST[st] || PHONE_ST.none;
    badge.className = 'vbadge ' + (st === 'none' ? 'v-none' : 'v-ok');
    var f = $('[data-profile-form]');
    f.elements.name.value = u.name || '';
    f.elements.email.value = u.email || '';
    f.elements.delivery_phone.value = deliveryPhone(u.delivery_phone || u.phone);
    f.elements.email.closest('.field').hidden = setup;
  }

  /* ---------- حفظ البيانات ---------- */
  var pf = $('[data-profile-form]');
  pf.addEventListener('submit', function (e) {
    e.preventDefault();
    var m = $('[data-profile-msg]'), btn = pf.querySelector('[type=submit]');
    var name = pf.elements.name.value.trim(), email = pf.elements.email.value.trim();
    var rawPhone = pf.elements.delivery_phone.value.trim(), phone = deliveryPhone(rawPhone);
    if ((setup || rawPhone) && !phone) return msg(m, 'اكتب رقم جوال سعودي يبدأ بـ 05 ويتكون من 10 أرقام.', true);
    var body = { name: name, delivery_phone: phone };
    if (!setup) body.email = email;
    if (name.length < 3) return msg(m, 'اكتب اسمك كامل (٣ حروف على الأقل).', true);
    btn.disabled = true; msg(m, 'جارٍ الحفظ…');
    A.api('/api/account/profile', body, 'PATCH').then(function (r) {
      btn.disabled = false;
      if (r.ok) { Object.assign(state.user, r.body.user || {name: name, delivery_phone: phone}); paintUser(); paintSetup(); msg(m, 'تم حفظ بياناتك.'); }
      else msg(m, (r.body && r.body.error) || 'ما قدرنا نحفظ — جرّب مرة ثانية.', true);
    }).catch(function () { btn.disabled = false; msg(m, 'مشكلة اتصال.', true); });
  });

  /* ---------- الصورة الشخصية: قص مربع ٤٠٠×٤٠٠ + ضغط webp ---------- */
  var file = $('[data-ava-file]');
  file.addEventListener('change', function () {
    var f = file.files && file.files[0];
    if (!f) return;
    var m = $('[data-ava-msg]');
    if (!/^image\//.test(f.type)) return msg(m, 'اختَر صورة (jpg أو png).', true);
    if (f.size > 8 * 1024 * 1024) return msg(m, 'الصورة كبيرة — ٨ ميجا أقصى.', true);
    msg(m, 'جارٍ تجهيز الصورة…');
    var rd = new FileReader();
    rd.onload = function () {
      var im = new Image();
      im.onload = function () {
        var S = 400, c = document.createElement('canvas');
        c.width = S; c.height = S;
        var side = Math.min(im.width, im.height);
        var sx = (im.width - side) / 2, sy = (im.height - side) / 2;
        c.getContext('2d').drawImage(im, sx, sy, side, side, 0, 0, S, S);
        var data = c.toDataURL('image/webp', 0.82);
        if (data.indexOf('data:image/webp') !== 0) data = c.toDataURL('image/jpeg', 0.85);
        A.api('/api/account/avatar', { image: data }).then(function (r) {
          if (r.ok) {
            var img = $('[data-ava-img]');
            img.src = API + r.body.url;
            img.hidden = false; $('[data-ava-initial]').hidden = true;
            state.user.has_avatar = 1; state.user.avatar_url = r.body.url;
            msg(m, 'تم تحديث صورتك.');
          } else msg(m, (r.body && r.body.error) || 'ما قدرنا نرفع الصورة.', true);
        }).catch(function () { msg(m, 'مشكلة اتصال أثناء الرفع.', true); });
      };
      im.onerror = function () { msg(m, 'ما قدرنا نقرأ الصورة.', true); };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });

  /* ---------- العناوين ---------- */
  function addrLine(a) {
    return [a.district, a.street, a.building ? ('مبنى ' + a.building) : '', a.city, a.region, a.zip].filter(Boolean).join(' — ');
  }

  function paintAddresses() {
    var box = $('[data-addr-list]');
    if (!state.addresses.length) {
      box.innerHTML = '<div class="acc-empty"><p class="muted">ما عندك عنوان محفوظ بعد.</p>' +
        '<button type="button" class="btn" data-addr-new>أضف عنوانك الأول</button></div>';
      return;
    }
    box.innerHTML = state.addresses.map(function (a) {
      return '<div class="addr-card' + (a.is_default ? ' is-def' : '') + '">' +
        '<div class="addr-top"><b>' + esc(a.label || 'العنوان') + '</b>' +
        (a.is_default ? '<span class="vbadge v-ok">الافتراضي</span>' : '') + '</div>' +
        '<p class="addr-line">' + esc(addrLine(a)) + '</p>' +
        (a.extra ? '<p class="addr-extra">' + esc(a.extra) + '</p>' : '') +
        '<div class="addr-acts">' +
        '<button type="button" class="link-btn" data-addr-edit="' + esc(a.id) + '">تعديل</button>' +
        (a.is_default ? '' : '<button type="button" class="link-btn" data-addr-def="' + esc(a.id) + '">اجعله افتراضي</button>') +
        '<button type="button" class="link-btn danger" data-addr-del="' + esc(a.id) + '">حذف</button>' +
        '</div></div>';
    }).join('');
  }

  var modal = document.querySelector('[data-addr-modal]'), af = document.querySelector('[data-addr-form]');
  var regionSel = af.elements.region, citySel = af.elements.city;

  function fillRegions(sel) {
    var R = window.SA_REGIONS || {};
    regionSel.innerHTML = '<option value="">اختر المنطقة</option>' + Object.keys(R).map(function (k) {
      return '<option' + (k === sel ? ' selected' : '') + '>' + esc(k) + '</option>';
    }).join('');
    fillCities(sel, '');
  }
  function fillCities(region, sel) {
    var R = window.SA_REGIONS || {};
    var list = R[region] || [];
    citySel.innerHTML = '<option value="">اختر المدينة</option>' + list.map(function (c) {
      return '<option' + (c === sel ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
  }
  regionSel.addEventListener('change', function () { fillCities(regionSel.value, ''); });

  function openAddr(a) {
    af.reset();
    af.dataset.id = a ? a.id : '';
    document.querySelector('[data-addr-title]').textContent = a ? 'تعديل العنوان' : 'عنوان جديد';
    fillRegions(a ? a.region : '');
    if (a && a.region) fillCities(a.region, a.city);
    if (a) {
      af.elements.label.value = a.label || '';
      af.elements.district.value = a.district || '';
      af.elements.street.value = a.street || '';
      af.elements.building.value = a.building || '';
      af.elements.zip.value = a.zip || '';
      af.elements.extra.value = a.extra || '';
      af.elements.is_default.checked = !!a.is_default;
    }
    if (!a && !state.addresses.length) af.elements.is_default.checked = true;
    msg(document.querySelector('[data-addr-msg]'), '');
    modal.hidden = false;
    document.body.classList.add('no-scroll');
  }
  function closeAddr() { modal.hidden = true; document.body.classList.remove('no-scroll'); }

  root.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-addr-new],[data-addr-edit],[data-addr-del],[data-addr-def]') : null;
    if (!t) return;
    if (t.hasAttribute('data-addr-new')) return openAddr(null);
    var id = t.getAttribute('data-addr-edit') || t.getAttribute('data-addr-del') || t.getAttribute('data-addr-def');
    var a = state.addresses.filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    if (t.hasAttribute('data-addr-edit')) return openAddr(a);
    if (t.hasAttribute('data-addr-def')) {
      var body = { label: a.label, region: a.region, city: a.city, district: a.district, street: a.street, building: a.building, extra: a.extra, is_default: 1 };
      A.api('/api/account/address/' + encodeURIComponent(id), body, 'PATCH').then(load);
      return;
    }
    if (t.hasAttribute('data-addr-del')) {
      if (!confirm('تحذف العنوان «' + (a.label || 'العنوان') + '»؟')) return;
      A.api('/api/account/address/' + encodeURIComponent(id), null, 'DELETE').then(load);
    }
  });

  document.querySelector('[data-addr-close]').addEventListener('click', closeAddr);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeAddr(); });

  af.addEventListener('submit', function (e) {
    e.preventDefault();
    var m = document.querySelector('[data-addr-msg]');
    var body = {
      label: af.elements.label.value.trim(),
      region: regionSel.value,
      city: citySel.value,
      district: af.elements.district.value.trim(),
      street: af.elements.street.value.trim(),
      building: digits(af.elements.building.value),
      zip: digits(af.elements.zip.value),
      extra: af.elements.extra.value.trim(),
      is_default: af.elements.is_default.checked ? 1 : 0
    };
    if (!body.region || !body.city) return msg(m, 'اختر المنطقة والمدينة.', true);
    if (!body.street || !body.building) return msg(m, 'اكتب الشارع ورقم المبنى.', true);
    if (!/^\d{5}$/.test(body.zip)) return msg(m, 'اكتب الرمز البريدي من ٥ أرقام.', true);
    var id = af.dataset.id;
    var p = id ? A.api('/api/account/address/' + encodeURIComponent(id), body, 'PATCH')
               : A.api('/api/account/address', body);
    var btn = af.querySelector('[type=submit]');
    btn.disabled = true; msg(m, 'جارٍ الحفظ…');
    p.then(function (r) {
      btn.disabled = false;
      if (r.ok) { closeAddr(); load(); }
      else msg(m, (r.body && r.body.error) || 'ما قدرنا نحفظ العنوان.', true);
    }).catch(function () { btn.disabled = false; msg(m, 'مشكلة اتصال.', true); });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-logout]'), function (b) {
    b.addEventListener('click', function () { A.setTok(''); location.href = 'index.html'; });
  });

  load();
})();
