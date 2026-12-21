/* وصلها — صفحة تتبع الطلب: بحث برقم الطلب + عرض الحالة (بدون أي بيانات مورد) */
(function () {
  var API = "https://wasalha-api.awn-chat-eg.workers.dev";
  var form = document.querySelector("[data-track-form]");
  var out = document.querySelector("[data-track-result]");
  var msg = document.querySelector("[data-track-msg]");
  if (!form || !out) return;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function say(t, bad) { if (!msg) return; msg.textContent = t || ""; msg.hidden = !t; msg.className = "form-msg " + (bad ? "bad" : "ok"); }
  var MON = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  function when(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(v || ""));
    if (!m) return String(v || "");
    return '<span class="tu-date">' + (+m[3]) + " " + MON[(+m[2]) - 1] + " " + m[1] + '</span><span class="tu-time" dir="ltr">' + m[4] + ":" + m[5] + "</span>";
  }
  function render(d) {
    var rows = (d.updates || []).map(function (u) {
      return '<li><span class="tu-t">' + esc(u.text) + '</span><span class="tu-d">' + when(u.at) + "</span></li>";
    }).join("");
    out.innerHTML = '<div class="track-card">' +
      '<div class="tc-top"><span class="tc-code">' + esc(d.code) + '</span><span class="tc-status' + (d.status === "delivered" ? " ok" : "") + '">' + esc(d.status_ar || d.status) + "</span></div>" +
      (d.courier_ar ? '<p class="tc-meta">شركة الشحن: ' + esc(d.courier_ar) + "</p>" : "") +
      (d.eta ? '<p class="tc-meta">' + esc(d.eta) + "</p>" : "") +
      (d.note ? '<p class="tc-meta">' + esc(d.note) + "</p>" : "") +
      (rows ? '<ol class="track-timeline">' + rows + "</ol>" : "") +
      "</div>";
  }
  function lookup(code) {
    code = (code || "").trim().toUpperCase();
    if (!code) return say("اكتب رقم الطلب أول.", true);
    say("بندوّر على طلبك…");
    fetch(API + "/api/track?code=" + encodeURIComponent(code))
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j }; }); })
      .then(function (r) {
        if (!r.ok) { say((r.body && r.body.error) || "ما لقينا طلب بهذا الرقم.", true); out.innerHTML = ""; return; }
        say(""); render(r.body);
      })
      .catch(function () { say("صار خطأ في الاتصال، جرّب تاني.", true); });
  }
  form.addEventListener("submit", function (e) { e.preventDefault(); lookup(form.elements.code.value); });
  var q = "";
  try { q = new URLSearchParams(location.search).get("code") || ""; } catch (e) {}
  if (q) { form.elements.code.value = q; lookup(q); }
})();
