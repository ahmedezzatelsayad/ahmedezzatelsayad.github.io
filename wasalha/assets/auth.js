(function () {
  var API = "https://wasalha-api.awn-chat-eg.workers.dev";
  var TK = "wasalha_token";
  function tok() { try { return localStorage.getItem(TK) || ""; } catch (e) { return ""; } }
  function setTok(t) { try { t ? localStorage.setItem(TK, t) : localStorage.removeItem(TK); } catch (e) {} }
  function api(path, body, method) {
    var h = { "Content-Type": "application/json" };
    if (tok()) h.Authorization = "Bearer " + tok();
    return fetch(API + path, { method: method || (body ? "POST" : "GET"), headers: h, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); });
  }
  function msg(el, text, bad) { if (!el) return; el.textContent = text; el.className = "form-msg " + (bad ? "bad" : "ok"); }
  function normPhone(p) {
    p = (p || "").replace(/[\s-]/g, "");
    if (p.indexOf("+966") === 0) p = "0" + p.slice(4);
    else if (p.indexOf("966") === 0 && p.length === 12) p = "0" + p.slice(3);
    return p;
  }
  window.wasalhaAuth = { api: api, tok: tok, setTok: setTok };

  /* رجوع من جوجل: التوكن في الـhash */
  var _gm = /[#&]t=([^&]+)/.exec(location.hash || "");
  var fromGoogle = false;
  if (_gm) {
    try { setTok(decodeURIComponent(_gm[1])); fromGoogle = true; } catch (_) {}
    if (history.replaceState) history.replaceState(null, "", location.pathname + location.search);
  }
  var _ge = /[?&]g=err(?:&r=([a-z]+))?/.exec(location.search || "");
  if (_ge) {
    var _gmEl = document.querySelector(".form-msg");
    if (_gmEl) msg(_gmEl, "ما قدرنا نكمل الدخول بجوجل — جرّب مرة ثانية أو ادخل برقم الجوال.", true);
  }

  /* ---- تسجيل حساب ---- */
  var reg = document.querySelector("[data-register-form]");
  if (reg) {
    reg.addEventListener("submit", function (e) {
      e.preventDefault();
      var m = reg.querySelector(".form-msg"), btn = reg.querySelector("[type=submit]");
      var name = reg.elements.name.value.trim(), phone = normPhone(reg.elements.phone.value), pass = reg.elements.password.value;
      if (!name || phone.length !== 10 || phone.indexOf("05") !== 0) return msg(m, "تأكد من الاسم ورقم جوال سعودي يبدأ بـ 05.", true);
      if (pass.length < 6) return msg(m, "كلمة المرور ٦ أحرف على الأقل.", true);
      btn.disabled = true; msg(m, "جارٍ إنشاء الحساب…");
      api("/api/account/register", { name: name, phone: phone, password: pass }).then(function (r) {
        btn.disabled = false;
        if (r.ok && r.body && r.body.token) { setTok(r.body.token); msg(m, "تم إنشاء حسابك — جارٍ تحويلك…"); setTimeout(function () { location.href = "account.html"; }, 700); }
        else msg(m, (r.body && r.body.error) || "ما قدرنا ننشئ الحساب الحين، حاول بعد شوي.", true);
      }).catch(function () { btn.disabled = false; msg(m, "مشكلة اتصال — تأكد من الإنترنت وحاول مرة ثانية.", true); });
    });
  }

  /* ---- دخول ---- */
  var log = document.querySelector("[data-login-form]");
  if (log) {
    log.addEventListener("submit", function (e) {
      e.preventDefault();
      var m = log.querySelector(".form-msg"), btn = log.querySelector("[type=submit]");
      var id = log.elements.phone.value.trim(), pass = log.elements.password.value;
      if (id.indexOf("@") === -1) id = normPhone(id);
      btn.disabled = true; msg(m, "جارٍ الدخول…");
      api("/api/account/login", { phone: id, password: pass }).then(function (r) {
        btn.disabled = false;
        if (r.ok && r.body && r.body.token) { setTok(r.body.token); msg(m, "تم الدخول — جارٍ تحويلك…"); setTimeout(function () { location.href = "account.html"; }, 600); }
        else msg(m, (r.body && r.body.error) || "رقم الجوال أو كلمة المرور غير صحيحة.", true);
      }).catch(function () { btn.disabled = false; msg(m, "مشكلة اتصال — حاول مرة ثانية.", true); });
    });
  }

  /* ---- حسابي ---- */
  var acc = document.querySelector("[data-account]");
  if (acc) {
    var panes = {
      orders: acc.querySelector('[data-acc-pane="orders"]'),
      profile: acc.querySelector('[data-acc-pane="profile"]'),
      addr: acc.querySelector('[data-acc-pane="addr"]')
    };
    var outBtn = acc.querySelector("[data-logout]");
    if (outBtn) outBtn.addEventListener("click", function () { setTok(""); location.href = "index.html"; });

    /* تبويبات */
    var tabs = acc.querySelectorAll("[data-acc-tab]");
    function showTab(name) {
      for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle("is-on", tabs[i].getAttribute("data-acc-tab") === name);
      for (var k in panes) if (panes[k]) panes[k].classList.toggle("is-on", k === name);
      if (history.replaceState) history.replaceState(null, "", "#" + name);
    }
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].addEventListener("click", function () { showTab(this.getAttribute("data-acc-tab")); });
    }
    var hash = (location.hash || "").replace("#", "");
    if (hash && panes[hash]) showTab(hash);

    if (!tok()) { location.href = "login.html"; return; }

    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    var MON = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
    function when(v) {
      var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(v || ""));
      if (!m) return '<span class="ord-date">' + esc(v || "") + '</span>';
      return '<span class="ord-date">' + (+m[3]) + " " + MON[(+m[2]) - 1] + " " + m[1] + '</span><span class="ord-time" dir="ltr">' + m[4] + ":" + m[5] + "</span>";
    }
    var ST = { new: "بانتظار التأكيد", confirmed: "تم التأكيد", packed: "قيد التجهيز", shipped: "تم الشحن", out_for_delivery: "مع المندوب", delivered: "تم التوصيل", cancelled: "ملغي", returned: "مرتجع" };

    var current = tok();
    api("/api/account/me").then(function (r) {
      if (tok() !== current) return;
      if (r.status === 401) { setTok(""); location.href = "login.html"; return; }
      if (!r.ok) throw new Error('account unavailable');
      var b = r.body || {}, user = b.user || b, orders = b.orders || [], addrs = b.addresses || [];

      if (fromGoogle && (String(user.name || '').trim().length < 3 ||
          !/^(?:966|0)5\d{8}$/.test(user.delivery_phone || user.phone || '') ||
          !addrs.some(function (a) { return a.region && a.city && a.street && a.building && /^\d{5}$/.test(a.zip); }))) {
        location.replace('profile.html?setup=1'); return;
      }

      /* طلباتي */
      if (panes.orders) {
        panes.orders.innerHTML = orders.length ? orders.map(function (o) {
          var its = o.items || [];
          var first = its.length ? its[0].name : "";
          var rest = its.length > 1 ? " و" + (its.length - 1) + " منتجات أخرى" : "";
          var qty = Number(o.qty || 0) || its.reduce(function (s, i) { return s + (Number(i.qty) || 1); }, 0);
          return '<a class="ord-card" href="track.html?code=' + encodeURIComponent(o.id) + '">' +
            '<div class="ord-top"><span class="ord-id" dir="ltr">' + esc(o.id) + '</span>' +
            '<span class="ord-st st-' + esc(o.status || "new") + '">' + esc(ST[o.status] || o.status || "جديد") + '</span></div>' +
            '<div class="ord-when">' + when(o.created_at) + '</div>' +
            (first ? '<div class="ord-items">' + esc(first) + rest + (qty > 1 ? ' <span class="ord-qty">×' + qty + '</span>' : '') + '</div>' : '') +
            '<div class="ord-bottom"><span class="ord-total"><b>' + Math.round(Number(o.total) || 0) + '</b> ريال</span>' +
            '<span class="ord-link">تتبع الطلب ←</span></div></a>';
        }).join("") : '<div class="acc-empty"><p class="muted">ما عندك طلبات بعد.</p><a class="btn" href="index.html">ابدأ التسوق</a></div>';
      }

      /* بياناتي */
      if (panes.profile) {
        panes.profile.innerHTML =
          '<div class="acc-row"><b>الاسم</b><span>' + esc(user.name || "—") + '</span></div>' +
          '<div class="acc-row"><b>الجوال</b><span dir="ltr">' + esc(user.delivery_phone || user.phone || "—") + '</span></div>' +
          (user.email ? '<div class="acc-row"><b>الإيميل</b><span dir="ltr">' + esc(user.email) + '</span></div>' : '') +
          '<p class="acc-note">تقدر تعدّل بياناتك وقت الطلب، أو تتواصل معنا من صفحة «تواصل معنا».</p>';
      }

      /* عنواني */
      if (panes.addr) {
        panes.addr.innerHTML = addrs.length ? addrs.map(function (a) {
          var line = [a.city, a.district, a.street, a.building].filter(Boolean).join(" — ") || a.address || "";
          return '<div class="acc-row"><b>' + esc(a.label || "العنوان") + (a.is_default ? ' <span class="ord-st st-delivered">افتراضي</span>' : '') + '</b><span>' + esc(line) + '</span></div>';
        }).join("") : '<div class="acc-empty"><p class="muted">ما فيه عنوان محفوظ. تقدر تضيف عنوان من ملفك الشخصي.</p></div>';
      }
    }).catch(function () {
      if (panes.orders) panes.orders.innerHTML = '<p class="muted">تعذر تحميل بيانات الحساب.</p>';
    });
  }
})();
