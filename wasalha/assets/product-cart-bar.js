(function () {
  var bar = document.querySelector('.sticky-buy');
  if (!bar) return;
  var actions = bar.querySelector('[data-sticky-cart-actions]');
  var add = bar.querySelector('button[data-add]');
  if (!actions || !add) return;
  var buy = actions.querySelector('a:last-child');
  function sync() {
    var rows;
    try { rows = JSON.parse(localStorage.getItem('wasalha_cart') || '[]'); } catch (_) { rows = []; }
    var inCart = Array.isArray(rows) && rows.some(function (row) { return row && row.sku === add.dataset.sku && Number(row.qty) > 0; });
    var moveFocus = inCart && document.activeElement === add;
    bar.classList.toggle('in-cart', inCart);
    actions.hidden = !inCart;
    if (moveFocus) buy.focus({preventScroll:true});
  }
  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-add]')) queueMicrotask(sync);
  });
  window.addEventListener('pageshow', sync);
  window.addEventListener('storage', function (event) { if (event.key === 'wasalha_cart' || event.key === null) sync(); });
  sync();
})();
