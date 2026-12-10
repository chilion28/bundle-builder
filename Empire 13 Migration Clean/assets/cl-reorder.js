/* Reorder a past custom design. Talks only to the CityLocs /api/reorder lookup
   (read-only). "Reorder" stores the chosen design in localStorage ('clReorder',
   read by assets/cl-ai-hat-ai.js) and opens the product page with ?cl_reorder=<id>. */
(function () {
  'use strict';
  // A page can hold several copies (the reorder page, or embeds from GemPages
  // desktop/mobile layouts); set each one up once.
  Array.prototype.forEach.call(document.querySelectorAll('[data-cl-reorder]'), init);

  function init(root) {
  if (root.__clReorderInit) return;
  root.__clReorderInit = true;
  var form = root.querySelector('[data-cl-reorder-form]');
  var msg = root.querySelector('[data-cl-reorder-msg]');
  var results = root.querySelector('[data-cl-reorder-results]');
  var btn = root.querySelector('[data-cl-reorder-submit]');
  var api = root.getAttribute('data-api');
  var base = (root.getAttribute('data-product-base') || '/products/');
  var current = root.getAttribute('data-current-handle') || '';

  // Embed in pop-up mode: the button opens a <dialog> (always above page layouts).
  var dialog = root.querySelector('[data-cl-reorder-dialog]');
  var opener = root.querySelector('[data-cl-reorder-open]');
  if (dialog && opener) {
    opener.addEventListener('click', function () {
      if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
    });
    var shut = function () { if (dialog.close) dialog.close(); else dialog.removeAttribute('open'); };
    root.querySelector('[data-cl-reorder-close]').addEventListener('click', shut);
    // A click on the backdrop lands on the dialog itself, never on its content.
    dialog.addEventListener('click', function (e) { if (e.target === dialog) shut(); });
  }

  // The 6-hat bundle is bought on its own parent product; its order lines are 'bundle-hat' components.
  function targetHandle(d) { return d.handle === 'bundle-hat' ? '6-pack-custom-ai-image-hat-bundle' : d.handle; }
  // Is this design for the product being viewed? (The image hat shapes count as one product.)
  function isHere(d) {
    var t = String(targetHandle(d) || '');
    return t === current || (/^image-hat/.test(t) && /^image-hat/.test(current));
  }

  function say(text, info) {
    if (!text) { msg.hidden = true; msg.textContent = ''; return; }
    msg.hidden = false; msg.textContent = text;
    msg.className = 'cl-reorder__msg' + (info ? ' is-info' : '');
  }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function safeUrl(u) { return /^https:\/\//.test(u || '') ? u : ''; }

  function card(d, data) {
    var c = el('div', 'cl-reorder__card');
    var src = safeUrl(d.preview) || safeUrl(d.print);
    if (src) { var img = el('img'); img.alt = 'Your design'; img.loading = 'lazy'; img.src = src; c.appendChild(img); }
    var meta = el('div', 'cl-reorder__meta');
    meta.appendChild(el('b', '', (d.shape ? 'Custom image \u00b7 ' + d.shape : 'Custom image')));
    // Not every product is a hat: show the variant only when there is a real one.
    var hats = (d.hats || []).map(function (h) { return h.variant && h.variant !== 'Default Title' ? h.qty + ' × ' + h.variant : 'Qty ' + h.qty; }).join(', ');
    meta.appendChild(document.createTextNode('Last ordered: ' + (hats || 'Qty ' + d.totalQty) + (d.text ? ' · Text: ' + d.text : '')));
    if (current && !isHere(d) && d.productTitle) meta.appendChild(el('em', 'cl-reorder__product', 'For: ' + d.productTitle));
    c.appendChild(meta);
    var a = el('a', 'cl-reorder__go', 'Reorder');
    a.href = base + encodeURIComponent(targetHandle(d)) + '?cl_reorder=' + encodeURIComponent(d.id);
    a.addEventListener('click', function () {
      try {
        window.localStorage.setItem('clReorder', JSON.stringify({ id: d.id, at: Date.now(), orderName: data.orderName || '', design: d }));
      } catch (e) { /* storage blocked: the product page just opens without the artwork */ }
    });
    c.appendChild(a);
    return c;
  }

  // Logged-in shortcut: the section embeds the customer's own past hat designs (read by
  // Shopify Liquid from customer.orders, so no lookup/email needed). De-dupe by print file.
  (function () {
    var node = root.querySelector('[data-cl-reorder-mine]');
    var box = root.querySelector('[data-cl-reorder-mine-box]');
    var mineResults = root.querySelector('[data-cl-reorder-mine-results]');
    var guest = root.querySelector('[data-cl-reorder-guest]');
    if (!node || !box || !mineResults) return;
    var rows = [];
    try { rows = JSON.parse(node.textContent || '[]'); } catch (e) { rows = []; }
    var byPrint = {}, list = [];
    rows.forEach(function (r) {
      if (!safeUrl(r.print)) return;
      var d = byPrint[r.print];
      if (!d) {
        d = byPrint[r.print] = {
          id: 'm' + (list.length + 1), handle: r.handle, shape: r.shape || '', print: r.print,
          original: safeUrl(r.original), pdf: safeUrl(r.pdf), preview: safeUrl(r.preview), editor: r.editor || '',
          text: r.text || '', textColor: r.textColor || '', ai: r.ai || {}, hats: [], totalQty: 0,
          orderName: r.orderName || '', orderDate: r.orderDate || ''
        };
        list.push(d);
      }
      d.totalQty += Number(r.qty) || 0;
      d.hats.push({ variant: r.variant || '', qty: Number(r.qty) || 1 });
    });
    // ?order=#415843 (from the My Account "Reorder" link): show only that order's designs.
    var only = '';
    try { only = (new URLSearchParams(window.location.search).get('order') || '').replace(/[^0-9]/g, ''); } catch (e) { only = ''; }
    if (only) {
      var filtered = list.filter(function (d) { return String(d.orderName || '').replace(/[^0-9]/g, '') === only; });
      if (filtered.length) {
        list = filtered;
        var all = el('p', 'cl-reorder__pager'); var a2 = el('a', 'cl-reorder__older', 'Show all my designs'); a2.href = window.location.pathname; all.appendChild(a2);
        box.appendChild(all);
      }
    }
    if (!list.length) { if (guest) guest.open = true; return; }
    box.hidden = false;
    list.forEach(function (d) {
      var c = card(d, { orderName: d.orderName });
      var when = el('div', 'cl-reorder__meta', 'Order ' + d.orderName + (d.orderDate ? ' \u00b7 ' + d.orderDate : ''));
      c.insertBefore(when, c.querySelector('.cl-reorder__go'));
      mineResults.appendChild(c);
    });
  })();

  var orderInput = form.querySelector('[name="order"], [data-cl-reorder-order]');
  var emailInput = form.querySelector('[name="email"], [data-cl-reorder-email]');

  function lookup() {
    if (btn.disabled) return;
    var order = orderInput.value.trim(), email = emailInput.value.trim();
    results.textContent = ''; say('');
    if (!order || !email) { say('Enter your order number and the email you used at checkout.'); return; }
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Looking…';
    fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order: order, email: email }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (!x.ok) { say((x.j && x.j.error) || 'Something went wrong. Please try again.'); return; }
        var designs = (x.j && x.j.designs) || [];
        if (!designs.length) { say('We found your order, but it has no custom designs we can reorder here. Please contact us and we will help.', true); return; }
        say('Found ' + designs.length + ' design' + (designs.length === 1 ? '' : 's') + ' from order ' + (x.j.orderName || '') + '. Pick one to reorder.', true);
        if (current) designs = designs.filter(isHere).concat(designs.filter(function (d) { return !isHere(d); }));
        designs.forEach(function (d) { results.appendChild(card(d, x.j)); });
      })
      .catch(function () { say('We could not reach the lookup right now. Please try again in a moment.'); })
      .then(function () { btn.disabled = false; btn.textContent = label; });
  }

  if (form.tagName === 'FORM') {
    form.addEventListener('submit', function (e) { e.preventDefault(); lookup(); });
  } else {
    // Embed: no <form> element, so wire the button and Enter ourselves (and keep
    // Enter from submitting any surrounding product form).
    btn.addEventListener('click', lookup);
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); lookup(); }
    });
  }
  }
})();
