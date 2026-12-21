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
    var out = acc.querySelector("[data-acc-body]"), outBtn = acc.querySelector("[data-logout]");
    if (outBtn) outBtn.addEventListener("click", function () { setTok(""); location.href = "index.html"; });
    if (!tok()) { location.href = "login.html"; return; }
    api("/api/account/me").then(function (r) {
      if (!r.ok) { setTok(""); location.href = "login.html"; return; }
      var b = r.body || {}, user = b.user || b, orders = b.orders || [], addrs = b.addresses || [];
      var ST = { new: "جديد", confirmed: "تم التأكيد", shipped: "تم الشحن", delivered: "تم التوصيل", cancelled: "ملغي", returned: "مرتجع" };
      var ordersHtml = orders.length ? orders.map(function (o) {
        return '<a class="ord-row" href="track.html?code=' + encodeURIComponent(o.id) + '"><span class="ord-id" dir="ltr">' + o.id + '</span>' +
          '<span class="ord-meta">' + String(o.created_at || "").slice(0, 10) + ' · ' + Math.round(o.total) + ' ريال</span>' +
          '<span class="ord-st">' + (ST[o.status] || o.status) + '</span></a>';
      }).join("") : '<p class="muted">ما عندك طلبات بعد. <a href="index.html">ابدأ التسوق</a></p>';
      var addrHtml = addrs.length ? addrs.map(function (a) {
        return '<div class="acc-row"><b>' + (a.label || "العنوان") + '</b><span>' + [a.city, a.district, a.address].filter(Boolean).join(" — ") + '</span></div>';
      }).join("") : '<p class="muted">ما فيه عنوان محفوظ. تقدر تحفظه وقت الطلب.</p>';
      out.innerHTML =
        '<h3 class="acc-h">بياناتي</h3>' +
        '<div class="acc-row"><b>الاسم</b><span>' + (user.name || "—") + '</span></div>' +
        '<div class="acc-row"><b>الجوال</b><span dir="ltr">' + (user.phone || "—") + '</span></div>' +
        (user.email ? '<div class="acc-row"><b>الإيميل</b><span dir="ltr">' + user.email + '</span></div>' : '') +
        '<h3 class="acc-h">عنواني</h3>' + addrHtml +
        '<h3 class="acc-h">طلباتي</h3>' + ordersHtml;
    }).catch(function () { out.innerHTML = '<p class="muted">تعذر تحميل بيانات الحساب.</p>'; });
  }
})();
