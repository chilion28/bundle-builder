/* Reorder a past custom design. Talks only to the CityLocs /api/reorder lookup
   (read-only). "Reorder" stores the chosen design in localStorage ('clReorder',
   read by assets/cl-ai-hat-ai.js) and opens the product page with ?cl_reorder=<id>. */
(function () {
  'use strict';
  var root = document.querySelector('[data-cl-reorder]');
  if (!root) return;
  var form = root.querySelector('[data-cl-reorder-form]');
  var msg = root.querySelector('[data-cl-reorder-msg]');
  var results = root.querySelector('[data-cl-reorder-results]');
  var btn = root.querySelector('[data-cl-reorder-submit]');
  var api = root.getAttribute('data-api');
  var base = (root.getAttribute('data-product-base') || '/products/');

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
    meta.appendChild(el('b', '', (d.shape ? d.shape + ' patch' : 'Custom design')));
    var hats = (d.hats || []).map(function (h) { return h.qty + ' × ' + (h.variant || 'hat'); }).join(', ');
    meta.appendChild(document.createTextNode('Last ordered: ' + (hats || d.totalQty + ' hat(s)') + (d.text ? ' · Text: ' + d.text : '')));
    c.appendChild(meta);
    var a = el('a', 'cl-reorder__go', 'Reorder this design');
    a.href = base + encodeURIComponent(d.handle) + '?cl_reorder=' + encodeURIComponent(d.id);
    a.addEventListener('click', function () {
      try {
        window.localStorage.setItem('clReorder', JSON.stringify({ id: d.id, at: Date.now(), orderName: data.orderName || '', design: d }));
      } catch (e) { /* storage blocked: the product page just opens without the artwork */ }
    });
    c.appendChild(a);
    return c;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var order = form.elements.order.value.trim(), email = form.elements.email.value.trim();
    results.textContent = ''; say('');
    if (!order || !email) { say('Enter your order number and the email you used at checkout.'); return; }
    btn.disabled = true; btn.textContent = 'Looking…';
    fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order: order, email: email }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (!x.ok) { say((x.j && x.j.error) || 'Something went wrong. Please try again.'); return; }
        var designs = (x.j && x.j.designs) || [];
        if (!designs.length) { say('We found your order, but it has no custom designs we can reorder here. Please contact us and we will help.', true); return; }
        say('Found ' + designs.length + ' design' + (designs.length === 1 ? '' : 's') + ' from order ' + (x.j.orderName || '') + '. Pick one to reorder.', true);
        designs.forEach(function (d) { results.appendChild(card(d, x.j)); });
      })
      .catch(function () { say('We could not reach the lookup right now. Please try again in a moment.'); })
      .then(function () { btn.disabled = false; btn.textContent = 'Find my designs'; });
  });
})();
