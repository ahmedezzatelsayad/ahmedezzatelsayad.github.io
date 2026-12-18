/* نظام شحن تجريبي أصلي — وكالة أحمد الصياد
   بيانات تجريبية فقط، تُحفظ محليًا في localStorage وتتشاركها الواجهات على نفس الجهاز/المتصفح. */
(function () {
  "use strict";
  var KEY = "ahmed_shipping_demo_v1";

  var STATUSES = {
    created:          { label: "تم الإنشاء",      color: "#64748b", step: 0 },
    picked:           { label: "تم الاستلام",     color: "#0e7490", step: 1 },
    in_transit:       { label: "في الطريق",       color: "#1d4ed8", step: 2 },
    out_for_delivery: { label: "خرج للتسليم",     color: "#b45309", step: 3 },
    delivered:        { label: "تم التسليم",      color: "#15803d", step: 4 },
    failed:           { label: "تعذّر التسليم",   color: "#b91c1c", step: 3 },
    returned:         { label: "مرتجع",           color: "#7c2d12", step: 4 }
  };
  var FLOW = ["created", "picked", "in_transit", "out_for_delivery", "delivered"];

  function nowISO() { return new Date().toISOString(); }
  function fmtDate(iso) {
    try {
      return new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
    } catch (e) { return iso; }
  }
  function money(n) { return (Number(n) || 0).toLocaleString("ar-EG") + " ج.م"; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function seed() {
    var t = Date.now(), h = 3600e3;
    function hist(list) {
      return list.map(function (x) { return { status: x[0], at: new Date(t - x[1] * h).toISOString(), note: x[2] || "" }; });
    }
    return {
      demo: true,
      drivers: [
        { id: "d1", name: "محمود سامي (تجريبي)", phone: "01000000001", zone: "الجيزة – حدائق الأهرام", vehicle: "موتوسيكل", active: true },
        { id: "d2", name: "كريم عادل (تجريبي)", phone: "01000000002", zone: "القاهرة – مدينة نصر", vehicle: "سيارة فان", active: true },
        { id: "d3", name: "يوسف حسن (تجريبي)", phone: "01000000003", zone: "الإسكندرية", vehicle: "موتوسيكل", active: false }
      ],
      shipments: [
        { id: "s1", tracking: "AS-1001", sender: "متجر النور (تجريبي)", receiver: "سارة محمد (تجريبي)", phone: "01100000001",
          from: "القاهرة", to: "الجيزة", address: "حدائق الأهرام، البوابة الأولى (عنوان تجريبي)", weight: 1.5, cod: 850, fee: 60,
          status: "out_for_delivery", driverId: "d1", codCollected: false, createdAt: new Date(t - 26 * h).toISOString(),
          history: hist([["created", 26], ["picked", 22], ["in_transit", 10], ["out_for_delivery", 1, "المندوب في الطريق إليك"]]) },
        { id: "s2", tracking: "AS-1002", sender: "متجر النور (تجريبي)", receiver: "عمر خالد (تجريبي)", phone: "01100000002",
          from: "القاهرة", to: "القاهرة", address: "مدينة نصر، شارع مكرم عبيد (عنوان تجريبي)", weight: 0.8, cod: 0, fee: 45,
          status: "in_transit", driverId: "d2", codCollected: false, createdAt: new Date(t - 8 * h).toISOString(),
          history: hist([["created", 8], ["picked", 6], ["in_transit", 3]]) },
        { id: "s3", tracking: "AS-1003", sender: "براند لينا (تجريبي)", receiver: "منى أحمد (تجريبي)", phone: "01100000003",
          from: "الجيزة", to: "الإسكندرية", address: "سموحة (عنوان تجريبي)", weight: 2.2, cod: 1400, fee: 95,
          status: "created", driverId: "", codCollected: false, createdAt: new Date(t - 2 * h).toISOString(),
          history: hist([["created", 2]]) },
        { id: "s4", tracking: "AS-1004", sender: "براند لينا (تجريبي)", receiver: "هبة سامح (تجريبي)", phone: "01100000004",
          from: "القاهرة", to: "الجيزة", address: "الدقي (عنوان تجريبي)", weight: 1.0, cod: 620, fee: 55,
          status: "delivered", driverId: "d1", codCollected: true, createdAt: new Date(t - 50 * h).toISOString(),
          history: hist([["created", 50], ["picked", 46], ["in_transit", 30], ["out_for_delivery", 26], ["delivered", 25, "تم التحصيل نقدًا"]]) },
        { id: "s5", tracking: "AS-1005", sender: "متجر النور (تجريبي)", receiver: "أحمد رامي (تجريبي)", phone: "01100000005",
          from: "القاهرة", to: "القاهرة", address: "التجمع الخامس (عنوان تجريبي)", weight: 3.0, cod: 2100, fee: 70,
          status: "failed", driverId: "d2", codCollected: false, createdAt: new Date(t - 30 * h).toISOString(),
          history: hist([["created", 30], ["picked", 27], ["in_transit", 12], ["out_for_delivery", 5], ["failed", 4, "العميل لم يرد على الهاتف"]]) }
      ],
      seq: 1006
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var d = JSON.parse(raw); if (d && d.shipments && d.drivers) return d; }
    } catch (e) { /* ignore */ }
    var s = seed(); save(s); return s;
  }
  function save(data) { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
  function reset() { var s = seed(); save(s); return s; }

  function createShipment(data, input) {
    var tracking = "AS-" + (data.seq++);
    var sh = {
      id: "s" + Date.now().toString(36) + Math.floor(Math.random() * 999),
      tracking: tracking,
      sender: input.sender || "—", receiver: input.receiver || "—", phone: input.phone || "",
      from: input.from || "—", to: input.to || "—", address: input.address || "",
      weight: Number(input.weight) || 0, cod: Number(input.cod) || 0, fee: Number(input.fee) || 0,
      status: "created", driverId: input.driverId || "", codCollected: false,
      createdAt: nowISO(),
      history: [{ status: "created", at: nowISO(), note: input.note || "" }]
    };
    data.shipments.unshift(sh); save(data); return sh;
  }
  function setStatus(data, id, status, note) {
    var sh = data.shipments.find(function (x) { return x.id === id; });
    if (!sh || !STATUSES[status]) return null;
    sh.status = status;
    sh.history.push({ status: status, at: nowISO(), note: note || "" });
    save(data); return sh;
  }
  function driverName(data, id) {
    var d = data.drivers.find(function (x) { return x.id === id; });
    return d ? d.name : "غير مُعيَّن";
  }
  function badge(status) {
    var s = STATUSES[status] || STATUSES.created;
    return '<span class="badge" style="background:' + s.color + '1a;color:' + s.color + ';border:1px solid ' + s.color + '55">' + s.label + "</span>";
  }
  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) { el = document.createElement("div"); el.id = "toast"; el.className = "toast"; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add("show");
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove("show"); }, 3200);
  }

  window.ShipApp = {
    STATUSES: STATUSES, FLOW: FLOW, load: load, save: save, reset: reset,
    createShipment: createShipment, setStatus: setStatus, driverName: driverName,
    badge: badge, toast: toast, esc: esc, money: money, fmtDate: fmtDate
  };
})();
