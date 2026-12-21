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
      var u = r.body || {};
      out.innerHTML = '<div class="acc-row"><b>الاسم</b><span>' + (u.name || "—") + '</span></div>' +
        '<div class="acc-row"><b>الجوال</b><span dir="ltr">' + (u.phone || "—") + '</span></div>';
    }).catch(function () { out.innerHTML = '<p class="muted">تعذر تحميل بيانات الحساب.</p>'; });
  }
})();
