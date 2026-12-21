/* وصلها — storefront app
   cart · quick order · search · tracking (GA4 / Meta / TikTok, shared event_id) */
(function () {
  "use strict";

  var ORDER_URL = "https://agency-backend.awn-chat-eg.workers.dev/api/agency/chat-order";
  var TRACK_URL = (window.WASALHA_TRACK_URL || "");
  var COUPONS = { WASALHA10: 10, WELCOME15: 15 };
  var CURRENCY = "SAR";

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function fmt(n) {
    return (Math.round(n * 100) / 100).toLocaleString("ar-SA-u-nu-latn", { maximumFractionDigits: 2 });
  }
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
  function newEventId() {
    return "wsh_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
  }
  function track(name, params) {
    params = params || {};
    var payload = {
      event_name: name,
      event_id: params.event_id || newEventId(),
      currency: CURRENCY,
      value: Number(params.value || 0),
      content_ids: params.content_ids || [],
      content_name: params.content_name || "",
      num_items: params.num_items || 1
    };
    try { if (window.gtag && CFG.ga4) window.gtag("event", name, payload); } catch (e) {}
    try {
      if (window.fbq && CFG.meta_pixel) {
        var fbNames = { ViewContent: "ViewContent", AddToCart: "AddToCart", InitiateCheckout: "InitiateCheckout", Purchase: "Purchase" };
        window.fbq("track", fbNames[name] || name, {
          value: payload.value, currency: CURRENCY,
          content_ids: payload.content_ids, content_name: payload.content_name,
          content_type: "product", num_items: payload.num_items
        }, { eventID: payload.event_id });
      }
    } catch (e) {}
    try {
      if (window.ttq && CFG.tiktok_pixel) {
        window.ttq.track(name, {
          value: payload.value, currency: CURRENCY,
          content_id: payload.content_ids[0] || "", content_type: "product",
          quantity: payload.num_items
        }, { event_id: payload.event_id });
      }
    } catch (e) {}
    if (TRACK_URL) {
      try {
        fetch(TRACK_URL, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload), keepalive: true
        }).catch(function () {});
      } catch (e) {}
    }
    return payload.event_id;
  }
  window.wasalhaTrack = track;

  /* ---------- cart ---------- */
  function cart() { return store("wasalha_cart") || []; }
  function saveCart(c) { store("wasalha_cart", c); paintCartCount(); }
  function paintCartCount() {
    var n = cart().reduce(function (a, i) { return a + i.qty; }, 0);
    $$(".cart-count").forEach(function (el) { el.textContent = n; el.style.display = n ? "grid" : "none"; });
  }
  function addToCart(sku, name, price, img, cat) {
    var c = cart(), f = c.filter(function (i) { return i.sku === sku; })[0];
    if (f) f.qty++;
    else c.push({ sku: sku, name: name, price: +price, qty: 1, img: img || "", cat: cat || "" });
    saveCart(c);
    toast("انضاف «" + name + "» للسلة");
    track("AddToCart", { value: +price, content_ids: [sku], content_name: name, num_items: 1 });
  }

  document.addEventListener("click", function (e) {
    var add = e.target.closest("[data-add]");
    if (add) {
      addToCart(add.dataset.sku, add.dataset.name, add.dataset.price, add.dataset.img, add.dataset.cat);
      return;
    }
    var cp = e.target.closest("[data-copy]");
    if (cp) {
      if (navigator.clipboard) navigator.clipboard.writeText(cp.dataset.copy);
      toast("اننسخ الكوبون: " + cp.dataset.copy);
      return;
    }
    var bg = e.target.closest(".burger");
    if (bg) { var nav = $("nav.main"); if (nav) nav.classList.toggle("open"); }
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

  /* ---------- coupons ---------- */
  function couponCheck(code) {
    code = (code || "").trim().toUpperCase();
    if (!code) return { ok: true, pct: 0, code: "" };
    if (!COUPONS[code]) return { ok: false, msg: "الكوبون غير صحيح، تأكد من الرمز وحاول مرة ثانية." };
    if (code === "WELCOME15" && (store("wasalha_orders") || []).length > 0)
      return { ok: false, msg: "كوبون WELCOME15 لأول طلب فقط، وعندك طلب سابق مسجل على هذا الجهاز." };
    return { ok: true, pct: COUPONS[code], code: code, msg: "تم تطبيق خصم " + COUPONS[code] + "٪ بنجاح." };
  }
  function paintTotals(box, subtotal, couponCode) {
    var chk = couponCheck(couponCode),
        discount = chk.ok ? subtotal * chk.pct / 100 : 0,
        ship = subtotal >= 149 ? 0 : 19,
        grand = subtotal - discount + ship;
    var set = function (sel, val) { var el = $(sel, box); if (el) el.textContent = val; };
    set("[data-subtotal]", fmt(subtotal) + " ريال");
    set("[data-discount]", "− " + fmt(discount) + " ريال");
    set("[data-grand]", fmt(grand) + " ريال");
    var shipEl = $("[data-shipping]", box);
    if (shipEl) { shipEl.textContent = ship ? fmt(ship) + " ريال" : "مجاني"; shipEl.className = ship ? "" : "free"; }
    var drow = $("[data-discount-row]", box); if (drow) drow.style.display = discount > 0 ? "flex" : "none";
    var msg = $(".coupon-msg", box);
    if (msg) {
      if (couponCode && couponCode.trim()) { msg.textContent = chk.msg || ""; msg.className = "coupon-msg " + (chk.ok ? "ok" : "bad"); }
      else { msg.className = "coupon-msg"; msg.textContent = ""; }
    }
    return { chk: chk, discount: discount, grand: grand };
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
    check("city", function (v) { return v.length >= 2; });
    check("address", function (v) { return v.length >= 5; });
    return ok;
  }
  function saveOrder(o) { var all = store("wasalha_orders") || []; all.unshift(o); store("wasalha_orders", all); }

  function submitOrder(form, payload, orderRecord, onDone) {
    var btn = $("[type=submit]", form), msg = $(".form-msg", form);
    btn.disabled = true; btn.textContent = "جارٍ إرسال الطلب…";
    fetch(ORDER_URL, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        if (res.status >= 200 && res.status < 300 && res.body && res.body.code) {
          orderRecord.code = res.body.code;
          orderRecord.status = "تم استلام الطلب";
          orderRecord.date = new Date().toISOString();
          saveOrder(orderRecord);
          msg.className = "form-msg ok";
          msg.innerHTML = "تم استلام طلبك. رقم الطلب: <b dir=\"ltr\">" + res.body.code + "</b><br>" +
            "بنتصل فيك للتأكيد قبل الشحن، والدفع عند الاستلام. " +
            "<a href=\"" + (form.dataset.trackHref || "track.html") + "\" style=\"text-decoration:underline\">تتبع طلبك</a>";
          btn.textContent = "تم إرسال الطلب";
          if (onDone) onDone(true, orderRecord);
        } else { throw new Error("bad response"); }
      })
      .catch(function () {
        msg.className = "form-msg bad";
        msg.textContent = "ما قدرنا نرسل الطلب الحين. تأكد من اتصالك بالإنترنت وحاول مرة ثانية، أو راسلنا من صفحة وصلها على فيسبوك.";
        btn.disabled = false;
        btn.textContent = btn.dataset.label || "تأكيد الطلب — الدفع عند الاستلام";
        if (onDone) onDone(false);
      });
  }

  /* ---------- quick order (product page) ---------- */
  $$("form[data-order-form]").forEach(function (form) {
    var price = +form.dataset.price, qty = form.elements.qty, coupon = form.elements.coupon;
    var sku = form.dataset.sku, name = form.dataset.name;
    function refresh() {
      return paintTotals(form, price * (parseInt(qty && qty.value, 10) || 1), coupon ? coupon.value : "");
    }
    if (qty) qty.addEventListener("input", refresh);
    if (coupon) coupon.addEventListener("input", refresh);
    refresh();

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
      var eventId = newEventId();
      var payload = {
        name: form.elements.name.value.trim(),
        phone: normPhone(form.elements.phone.value),
        email: "",
        activity: "طلب وصلها — " + sku + " " + name,
        interest: sku,
        addons: ["الكمية: " + q, "الكوبون: " + (t.chk.code || "بدون"), "الإجمالي: " + fmt(t.grand) + " ريال"],
        special_requests: "المدينة: " + form.elements.city.value.trim() +
          " | العنوان: " + form.elements.address.value.trim() +
          " | المنتج: " + name + " | السعر: " + fmt(price) + " ريال",
        source: "wasalha-store",
        sku: sku, qty: q, value: t.grand, currency: CURRENCY, event_id: eventId
      };
      submitOrder(form, payload, {
        sku: sku, name: name, qty: q, total: t.grand, coupon: t.chk.code || ""
      }, function (ok, rec) {
        if (ok) {
          track("Purchase", {
            event_id: eventId, value: t.grand, content_ids: [sku], content_name: name, num_items: q
          });
        }
      });
    });
  });

  /* ---------- cart page ---------- */
  var cartList = $("[data-cart-list]");
  if (cartList) {
    var render = function () {
      var c = cart();
      if (!c.length) {
        cartList.innerHTML = '<div class="cart-empty"><p>سلتك فاضية.</p><p style="margin-top:10px"><a class="btn" href="index.html#products">تصفح المنتجات</a></p></div>';
        return;
      }
      cartList.innerHTML = c.map(function (i) {
        return '<div class="cart-item">' +
          (i.img ? '<img src="' + i.img + '" alt="" loading="lazy">' : '') +
          '<div class="ci-body"><b>' + i.name + '</b><span>' + fmt(i.price) + ' ريال × ' + i.qty + '</span></div>' +
          '<button class="icon-btn" data-remove="' + i.sku + '" aria-label="احذف"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
          '</div>';
      }).join("");
      var sub = c.reduce(function (a, i) { return a + i.price * i.qty; }, 0);
      paintTotals($("[data-cart-totals]") || document, sub, ($("[name=coupon]") || {}).value || "");
    };
    cartList.addEventListener("click", function (e) {
      var rm = e.target.closest("[data-remove]");
      if (rm) { saveCart(cart().filter(function (i) { return i.sku !== rm.dataset.remove; })); render(); }
    });
    var cForm = $("form[data-cart-form]");
    if (cForm) {
      var cCoupon = cForm.elements.coupon;
      if (cCoupon) cCoupon.addEventListener("input", render);
      cForm.addEventListener("submit", function (e) {
        e.preventDefault();
        if (!validate(cForm)) { toast("فضلًا أكمل الحقول المطلوبة"); return; }
        var c = cart(); if (!c.length) { toast("السلة فاضية"); return; }
        var sub = c.reduce(function (a, i) { return a + i.price * i.qty; }, 0);
        var t = paintTotals(cForm, sub, cCoupon ? cCoupon.value : "");
        if (!t.chk.ok) { toast("الكوبون غير صالح"); return; }
        var eventId = newEventId();
        var payload = {
          name: cForm.elements.name.value.trim(),
          phone: normPhone(cForm.elements.phone.value),
          email: "",
          activity: "طلب وصلها (سلة) — " + c.map(function (i) { return i.sku; }).join(", "),
          interest: c.map(function (i) { return i.sku; }).join(","),
          addons: c.map(function (i) { return i.name + " × " + i.qty; }),
          special_requests: "المدينة: " + cForm.elements.city.value.trim() +
            " | العنوان: " + cForm.elements.address.value.trim() + " | الكوبون: " + (t.chk.code || "بدون"),
          source: "wasalha-cart",
          value: t.grand, currency: CURRENCY, event_id: eventId,
          items: c.map(function (i) { return { sku: i.sku, qty: i.qty, price: i.price }; })
        };
        submitOrder(cForm, payload, {
          sku: c.map(function (i) { return i.sku; }).join(","),
          name: "سلة (" + c.length + ")",
          qty: c.reduce(function (a, i) { return a + i.qty; }, 0),
          total: t.grand, coupon: t.chk.code || ""
        }, function (ok) {
          if (ok) {
            track("Purchase", { event_id: eventId, value: t.grand, content_ids: c.map(function (i) { return i.sku; }), num_items: 1 });
            saveCart([]); render();
          }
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

  /* ---------- product view event ---------- */
  var pv = document.querySelector("[data-view-content]");
  if (pv) {
    track("ViewContent", {
      value: +pv.dataset.price || 0, content_ids: [pv.dataset.sku], content_name: pv.dataset.name, num_items: 1
    });
  }

  paintCartCount();
})();
