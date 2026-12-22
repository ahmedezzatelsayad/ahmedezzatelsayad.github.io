/* وصلها — المساعد الذكي (واجهة عائمة) */
(function () {
  var API = "https://wasalha-api.awn-chat-eg.workers.dev";
  var KEY = "wasalha_ai_v1";
  var MAX = 24;
  var busy = false;
  var hist = [];

  try { hist = JSON.parse(localStorage.getItem(KEY) || "[]") || []; } catch (e) { hist = []; }
  if (!Array.isArray(hist)) hist = [];

  var CHIPS = ["كم الشحن؟", "كم مدة التوصيل؟", "أبغى هدية للمطبخ", "وين طلبي؟", "كيف أرجّع منتج؟"];

  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(hist.slice(-MAX))); } catch (e) {}
  }

  var SKIP = /(profile|cart|login|register|thanks)\.html$/.test(location.pathname);
  if (SKIP) return;

  var root = el("div", "ai-root");
  var fab = el("button", "ai-fab");
  fab.type = "button";
  fab.setAttribute("aria-label", "افتح مساعد وصلها");
  fab.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.2 9.2 0 0 1-3.6-.7L3 21l1.9-5a8.3 8.3 0 0 1-.9-3.7 8.4 8.4 0 0 1 8.5-8.3 8.4 8.4 0 0 1 8.5 8.3z"/></svg><span class="ai-fab-txt">مساعد وصلها</span>';

  var panel = el("section", "ai-panel");
  panel.setAttribute("aria-label", "مساعد وصلها");
  panel.innerHTML =
    '<header class="ai-head">' +
      '<div class="ai-head-t"><b>مساعد وصلها</b><span>اسألني عن أي منتج أو عن حالة طلبك</span></div>' +
      '<button type="button" class="ai-x" aria-label="إغلاق">×</button>' +
    '</header>' +
    '<div class="ai-body" data-ai-body></div>' +
    '<div class="ai-chips" data-ai-chips></div>' +
    '<form class="ai-form" data-ai-form>' +
      '<input class="ai-in" type="text" placeholder="اكتب سؤالك هنا…" autocomplete="off" aria-label="سؤالك" maxlength="400">' +
      '<button class="ai-send" type="submit" aria-label="إرسال">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg>' +
      '</button>' +
    '</form>' +
    '<div class="ai-foot">الردود من كتالوج المتجر · للدعم <a href="contact.html">تواصل معنا</a></div>';

  root.appendChild(fab);
  root.appendChild(panel);
  document.body.appendChild(root);

  var body = panel.querySelector("[data-ai-body]");
  var chips = panel.querySelector("[data-ai-chips]");
  var form = panel.querySelector("[data-ai-form]");
  var input = panel.querySelector(".ai-in");
  var opened = false;

  function scrollDown() { body.scrollTop = body.scrollHeight; }

  function addMsg(role, text) {
    var row = el("div", "ai-msg " + (role === "user" ? "me" : "bot"));
    var b = el("div", "ai-bub");
    b.textContent = text;
    row.appendChild(b);
    body.appendChild(row);
    scrollDown();
    return row;
  }

  function addProducts(list) {
    if (!list || !list.length) return;
    var wrap = el("div", "ai-prods");
    list.forEach(function (p) {
      var a = el("a", "ai-prod");
      a.href = p.url;
      a.innerHTML = '<b></b><span></span>';
      a.querySelector("b").textContent = p.name;
      a.querySelector("span").textContent = p.price + " ريال";
      wrap.appendChild(a);
    });
    body.appendChild(wrap);
    scrollDown();
  }

  function renderChips() {
    chips.innerHTML = "";
    if (hist.length) { chips.hidden = true; return; }
    chips.hidden = false;
    CHIPS.forEach(function (t) {
      var c = el("button", "ai-chip", t);
      c.type = "button";
      c.addEventListener("click", function () { send(t); });
      chips.appendChild(c);
    });
  }

  function renderHistory() {
    body.innerHTML = "";
    if (!hist.length) {
      addMsg("bot", "هلا بك في وصلها 👋 أقدر أساعدك تختار منتج، أو أجاوبك عن الشحن والتوصيل والاسترجاع، وأتابع طلبك برقمه.");
    } else {
      hist.forEach(function (m) {
        addMsg(m.role === "user" ? "user" : "bot", m.content);
        if (m.products && m.products.length) addProducts(m.products);
      });
    }
    renderChips();
    scrollDown();
  }

  function typing(on) {
    var t = body.querySelector(".ai-typing");
    if (on && !t) {
      var row = el("div", "ai-msg bot ai-typing");
      row.innerHTML = '<div class="ai-bub"><i></i><i></i><i></i></div>';
      body.appendChild(row);
      scrollDown();
    } else if (!on && t) {
      t.remove();
    }
  }

  function send(text) {
    text = String(text || "").trim();
    if (!text || busy) return;
    busy = true;
    input.value = "";
    input.disabled = true;
    addMsg("user", text);
    hist.push({ role: "user", content: text });
    chips.hidden = true;
    typing(true);
    save();

    var msgs = hist.slice(-8).map(function (m) { return { role: m.role, content: m.content }; });

    fetch(API + "/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: msgs })
    }).then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (d) {
        typing(false);
        var reply = (d && d.reply) ? String(d.reply) : "";
        if (!reply) reply = "ما وصلني رد. جرّب مرة ثانية، أو راسلنا من صفحة «تواصل معنا».";
        addMsg("bot", reply);
        var prods = (d && Array.isArray(d.products)) ? d.products : [];
        if (prods.length) addProducts(prods);
        hist.push({ role: "assistant", content: reply, products: prods });
        hist = hist.slice(-MAX);
        save();
      })
      .catch(function () {
        typing(false);
        var msg = "ما قدرت أوصل للمساعد الحين. تأكد من اتصالك، أو راسلنا من صفحة «تواصل معنا» ونرد عليك.";
        addMsg("bot", msg);
        hist.push({ role: "assistant", content: msg });
        save();
      })
      .then(function () {
        busy = false;
        input.disabled = false;
        if (opened) input.focus();
      });
  }

  function open() {
    opened = true;
    root.classList.add("open");
    fab.setAttribute("aria-expanded", "true");
    setTimeout(function () { input.focus(); }, 60);
    scrollDown();
  }
  function close() {
    opened = false;
    root.classList.remove("open");
    fab.setAttribute("aria-expanded", "false");
    fab.focus();
  }

  fab.addEventListener("click", function () { opened ? close() : open(); });
  panel.querySelector(".ai-x").addEventListener("click", close);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && opened) close(); });
  form.addEventListener("submit", function (e) { e.preventDefault(); send(input.value); });

  // ما نغطيش شريط الشراء الثابت في صفحة المنتج
  function place() {
    var bar = document.querySelector(".sticky-buy");
    var h = 0;
    if (bar && getComputedStyle(bar).display !== "none") h = bar.offsetHeight;
    root.style.setProperty("--ai-bottom", (h ? h + 12 : 16) + "px");
  }
  place();
  window.addEventListener("resize", place);
  setTimeout(place, 600);

  renderHistory();
})();
