/* cl-ai-hat-ai build: 2026-10-22a (bridge source flag + Enhance-with-AI trigger) */
/* Create Your AI Hat — builder behaviour.
 * Self-contained. Loaded by snippets/cl-ai-hat-builder.liquid.
 *
 *   Step 1  copy prompt to clipboard
 *   Step 2  drag/drop or choose an image; client-side print-quality analysis,
 *           then upload to Cloudinary (unsigned) — or a local-preview fallback
 *           until credentials are set.
 *   Step 3  Style/Color -> Shopify variant; Patch Shape/Text -> line-item props.
 *   Step 4  live quality scorecard.
 *   ATC     POST /cart/add.js, then open the AMP/iCart drawer (see cl-fixed-bundle.js).
 */
(function () {
  'use strict';

  /* =====================================================================
   * CONFIG — paste your Cloudinary values here when the account is ready.
   * Leave as-is to run in local-preview fallback mode (no real upload).
   * How to get these: cloudinary.com → dashboard (cloudName) and
   * Settings ▸ Upload ▸ Add upload preset (Unsigned) → its name (uploadPreset).
   * ===================================================================== */
  var CL_AI_HAT = {
    // Which storage backend receives the print/original/preview files.
    // 'cloudinary' (default, battle-tested) | 'cloudflare' (R2 via the Vercel
    // /api/upload endpoint). This is the ONLY switch: flip it to move providers,
    // flip it back to roll straight back to Cloudinary. See storageReady()/
    // providerUpload() below — everything downstream (order props, PDF link,
    // dashboard) is identical regardless of provider.
    storage: 'cloudflare',

    // --- Cloudinary (unsigned browser upload) ---
    cloudName: 'ycnncucq',
    uploadPreset: 'ai_hat_unsigned',
    // NOTE: never put api_key / api_secret here — unsigned uploads don't need them.

    // --- Cloudflare (R2) ---
    // The Vercel serverless route that accepts the blob, PutObject's it to R2 and
    // returns { url }. It is ALSO responsible for writing a '.pdf' sibling next to
    // the print '.png' (same key, .pdf extension) so the printUrl.replace(...)
    // contract below holds for both providers with no client branching.
    // The Vercel /api/upload route (citylocs-dashboard project). Set, but only
    // used when storage === 'cloudflare' above.
    cloudflareUploadUrl: 'https://citylocs-dashboard.vercel.app/api/upload',
    // CORS-safe reader used only when cart editing needs to turn a saved R2 URL
    // back into a File (the public R2 dev host itself sends no CORS headers).
    cloudflareReadUrl: 'https://citylocs-dashboard.vercel.app/api/storefront-image',

    // Physical patch size is per-shape — see PATCH_IN below (production spec).
    targetDpi: 300,
    maxFileMB: 25,
    patchBg: '#ffffff'   // default pad for transparent art
  };
  function cloudinaryReady() {
    return CL_AI_HAT.cloudName && CL_AI_HAT.cloudName !== 'YOUR_CLOUD_NAME' &&
           CL_AI_HAT.uploadPreset && CL_AI_HAT.uploadPreset !== 'YOUR_PRESET';
  }
  function cloudflareReady() {
    return /^https?:\/\//.test(CL_AI_HAT.cloudflareUploadUrl || '');
  }
  // Is the SELECTED provider configured and ready to store files? Drives the
  // local-preview fallback in uploadArtwork() the same way for either backend.
  function storageReady() {
    return CL_AI_HAT.storage === 'cloudflare' ? cloudflareReady() : cloudinaryReady();
  }

  var root = document.querySelector('[data-cl-ai-builder]');
  if (!root || root.dataset.clInit === '1') return;
  root.dataset.clInit = '1';
  // Per-product stored-file prefix (image-hat, image-pendant, …). getAttribute, not
  // dataset — a hyphenated data-cl-ai-* attr maps to dataset.clAiX, an easy trap.
  var filePrefix = (root.getAttribute('data-cl-ai-file-prefix') || 'image-hat').replace(/[^a-z0-9-]/gi, '') || 'image-hat';

  // Bulk "buy more, save more" tiers for the live pricing summary (image hats).
  // Mirrors the standard hat footer: dollars OFF per hat at each quantity break.
  var TIER_QTYS = [1, 2, 3, 6, 12, 24, 36];
  var TIER_OFF  = [0, 2, 4, 5, 10, 12, 16];   // $ off each vs base price
  function tierIndex(qty) {
    var idx = 0;
    for (var i = 0; i < TIER_QTYS.length; i++) {
      if (qty === TIER_QTYS[i]) { idx = i; break; }
      else if (qty < TIER_QTYS[i]) { idx = i - 1; break; }
      else idx = TIER_QTYS.length - 1;
    }
    return Math.max(0, idx);
  }

  /* ---- config-driven per-shape geometry (optional) ----
   * A product can carry its own patch geometry via a [data-cl-ai-config] JSON
   * block (emitted by the builder snippet's config_json param — the seam a
   * Shopify metaobject/metafield will feed later). Any shape defined here MERGES
   * OVER the hardcoded per-shape maps below, so unassigned products (the hat)
   * keep their built-in geometry as the fallback. Shape:
   *   { "shapes": { "pendant": { "window": {l,t,w,h}, "frame_aspect": n,
   *       "safe": {w,h}, "patch_in": {w,h}, "usable": n, "text_y": n, "text_maxw": n } } }
   */
  // Normalize a shape name to a lookup slug: lowercase, all spaces/punctuation
  // stripped. So a display name like "Swap Patch" and its config key stay in sync,
  // and a space can never break the `data-mask-<shape>` attribute wiring. Every
  // shape→key/attribute lookup in the engine goes through this.
  function sh(x) { return String(x == null ? '' : x).toLowerCase().replace(/[^a-z0-9]/g, ''); }

  var cfgShapes = {};
  try {
    var cfgEl = document.querySelector('[data-cl-ai-config]');
    if (cfgEl && cfgEl.textContent.trim()) { cfgShapes = (JSON.parse(cfgEl.textContent) || {}).shapes || {}; }
  } catch (e) { cfgShapes = {}; }
  // Older bootstraps emit full-frame defaults even when no product config exists.
  // Built-in patch PNGs have inset windows; keep their calibrated geometry.
  Object.keys(cfgShapes).forEach(function (key) {
    var shape = sh(key), cfg = cfgShapes[key], win = cfg && cfg.window;
    if (['rectangle', 'square', 'circle', 'hexagon'].indexOf(shape) < 0 || !win) return;
    var preview = document.querySelector('[data-cl-ai-patchframe]');
    var frame = preview && preview.getAttribute('data-frame-' + shape);
    if (frame && frame.split('?')[0].split('/').pop() === 'cl-patch-' + shape + '.png' &&
        win.l === 0 && win.t === 0 && win.w === 1 && win.h === 1 &&
        cfg.frame_aspect === 1 && cfg.patch_in && cfg.patch_in.w === 2 && cfg.patch_in.h === 2) {
      delete cfgShapes[key];
    }
  });
  // Merge one config field into a per-shape map (config wins; missing = keep hardcoded).
  function applyShapeCfg(map, field) {
    for (var s in cfgShapes) {
      if (Object.prototype.hasOwnProperty.call(cfgShapes, s) && cfgShapes[s] && cfgShapes[s][field] != null) {
        map[sh(s)] = cfgShapes[s][field];
      }
    }
    return map;
  }

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ---- parse variant data ---- */
  var data = {};
  try { data = JSON.parse($('[data-cl-ai-hat-data]').textContent); } catch (e) { data = { variants: [] }; }
  var variants = data.variants || [];
  var moneyFormat = data.moneyFormat || '${{amount}}';
  // Bundle mode: when the page product is a bundle PARENT (has bundle_components),
  // the bootstrap emits a multiplier. The engine adds the parent variant as ONE
  // line carrying `_component_multiplier`; the citylocs-functions cart transform
  // then expands it into the component hats at checkout. 0 = not a bundle.
  var bundleMultiplier = parseInt(data.bundleMultiplier, 10) > 0 ? parseInt(data.bundleMultiplier, 10) : 0;

  function formatMoney(cents) {
    var amount = (cents / 100).toFixed(2);
    return moneyFormat.replace(/\{\{\s*amount\s*\}\}/, amount)
                      .replace(/\{\{\s*amount_no_decimals\s*\}\}/, Math.round(cents / 100));
  }

  /* selection state */
  var state = {
    style: (($('[data-cl-ai-style].is-active') || {}).dataset || {}).value || null,
    color: (($('[data-cl-ai-color].is-active') || {}).dataset || {}).value || null,
    // Default shape: hat = Rectangle; single-shape products (e.g. pendant) set it
    // on the builder root so there's no shape selector to read from.
    shape: (root && root.getAttribute('data-cl-ai-default-shape')) || 'Rectangle',
    text: '',
    textFill: '#000000',       // caption colour (full picker)
    textOutline: 'white',      // caption outline: 'white' | 'black' | 'none'
    artUrl: '',
    score: '',
    aiSource: false            // true when the image came from the AI studio; captions are independent
  };
  // Combined Listing parents expose Patch Shape as an additional product option.
  // Keep every variant lookup inside the currently displayed shape so the default
  // Rectangle experience cannot accidentally add a Circle/Hexagon child variant.
  function variantMatchesShape(v) {
    var xi = data.shapeOptionIndex;
    return !xi || !state.shape || String(v['option' + xi]).toLowerCase() === String(state.shape).toLowerCase();
  }
  // Last `cl:ai-image:selected` payload, for writing AI provenance properties.
  var lastAiDetail = null;
  var pendingAiArtwork = null;
  var cartBusy = false;

  /* =====================================================================
   * STEP 1 — copy prompt
   * The prompt carries a [[SIZE]] token replaced with guidance for the chosen
   * patch, so what ChatGPT produces already matches the window and needs no
   * cropping. Sizes are the closest ChatGPT offers to each window aspect.
   * ===================================================================== */
  /* Only the ASPECT RATIO differs per shape — never the shape itself. The builder
     crops the finished rectangle into the patch shape, so the AI must be told to
     make a normal full-bleed rectangular/square image. Describing the patch shape
     (e.g. "your patch is a HEXAGON, edges taper to points") made ChatGPT literally
     draw a hexagon-shaped picture. Rectangle and hexagon share the same wide crop. */
  var PROMPT_SIZE = {
    // window 1.88 — widest
    rectangle: 'Make a WIDE LANDSCAPE image, about 1792 x 1024 pixels (roughly 16:9).\n' +
               'Fill the ENTIRE rectangle, edge to edge. Do NOT make a square image.',
    // window 1.83 — same wide crop as rectangle
    hexagon:   'Make a WIDE LANDSCAPE image, about 1792 x 1024 pixels (roughly 16:9).\n' +
               'Fill the ENTIRE rectangle, edge to edge. Do NOT make a square image.',
    // window 1.26 — only slightly wider than tall
    square:   'Make a LANDSCAPE image, about 1536 x 1024 pixels (3:2).\n' +
               'Fill the ENTIRE rectangle, edge to edge. Do NOT make a square image.',
    // window 1.0 — exact square
    circle:    'Make a SQUARE image, 1024 x 1024 pixels.\n' +
               'Fill the ENTIRE square, edge to edge. Keep the main subject centred.'
  };

  var promptEl = $('[data-cl-ai-prompt]');
  var promptTemplate = promptEl ? promptEl.textContent : '';
  function syncPrompt() {
    if (!promptEl || promptTemplate.indexOf('[[SIZE]]') === -1) return;
    var guide = PROMPT_SIZE[sh(state.shape)] || PROMPT_SIZE.rectangle;
    promptEl.textContent = promptTemplate.replace(/\[\[SIZE\]\]/g, guide);
  }
  var copyBtn = $('[data-cl-ai-copy]');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var pre = $('[data-cl-ai-prompt]');
      var text = pre ? pre.textContent : '';
      var done = function () {
        copyBtn.classList.add('is-copied');
        var label = $('[data-cl-ai-copy-label]', copyBtn);
        var prev = label ? label.textContent : '';
        if (label) label.textContent = 'COPIED!';
        setTimeout(function () {
          copyBtn.classList.remove('is-copied');
          if (label) label.textContent = prev;
        }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text); done(); });
      } else { legacyCopy(text); done(); }
    });
  }
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  /* =====================================================================
   * HERO gallery thumbs
   * ===================================================================== */
  var galMain = $('[data-cl-ai-gallery-main]');
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // The thumb rail mirrors the colours available for the CURRENT style, so it can
  // never drift out of sync with the option selector. Rebuilt on init + style change.
  function renderThumbs() {
    var gallery = $('[data-cl-ai-gallery]');
    if (!gallery) return;
    var rail = gallery.querySelector('.cl-ai__gallery-thumbs');
    var swatches = $$('[data-cl-ai-color]').filter(function (b) { return !b.hidden && b.dataset.swatchImg; });
    if (!swatches.length) { if (rail) rail.hidden = true; return; }
    if (!rail) {
      rail = document.createElement('ul');
      rail.className = 'cl-ai__gallery-thumbs';
      rail.setAttribute('role', 'list');
      gallery.appendChild(rail);
    }
    rail.hidden = false;
    rail.innerHTML = swatches.map(function (b) {
      var label = b.getAttribute('title') || b.dataset.value;
      return '<li><button type="button" class="cl-ai__thumb' + (b.classList.contains('is-active') ? ' is-active' : '') +
             '" data-cl-ai-thumb data-color="' + esc(b.dataset.value) + '" data-full="' + esc(b.dataset.swatchImg) +
             '" aria-label="' + esc(label) + '"><img src="' + esc(b.dataset.swatchImg) + '" alt="' + esc(label) +
             '" loading="lazy"></button></li>';
    }).join('');
  }
  function syncActiveThumb() {
    $$('[data-cl-ai-thumb]').forEach(function (t) {
      t.classList.toggle('is-active', t.dataset.color === state.color);
    });
  }
  // Delegated: thumbs are re-rendered, so don't bind them individually.
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-cl-ai-thumb]') : null;
    if (!t) return;
    var color = t.dataset.color;
    if (color) {
      var sw = $$('[data-cl-ai-color]').filter(function (b) { return b.dataset.value === color; })[0];
      if (sw) { sw.click(); return; }   // reuse the swatch handler (label, hero image, variant)
    }
    if (galMain && t.dataset.full) galMain.src = t.dataset.full;
    syncActiveThumb();
  });

  /* =====================================================================
   * STEP 2 — upload + STEP 4 quality check
   * ===================================================================== */
  var drop = $('[data-cl-ai-drop]');
  var fileInput = $('[data-cl-ai-file]');
  var actions = $('[data-cl-ai-actions]');
  var pfHint = $('[data-cl-ai-pf-hint]');
  var pfArt = $('[data-cl-ai-pf-art]');
  var patchframe = $('[data-cl-ai-patchframe]');
  var uploadStatus = $('[data-cl-ai-upload-status]');
  var qcPanel = $('[data-cl-ai-qc]');
  var qcThumb = $('[data-cl-ai-qc-thumb]');
  var patch = $('[data-cl-ai-patch]');        // hero "on the hat" overlay
  var qcVerdict = $('[data-cl-ai-qc-verdict]');
  var propArt = $('[data-cl-ai-prop-art]');
  var propOrig = $('[data-cl-ai-prop-orig]');
  var propPdf = $('[data-cl-ai-prop-pdf]');
  var propPreview = $('[data-cl-ai-prop-preview]');
  var propScore = $('[data-cl-ai-prop-score]');

  if (fileInput) fileInput.setAttribute('data-cl-validated-upload', '');
  var fileError;
  function showFileError(message) {
    setStatus('err', message);
    if (!drop || !drop.parentNode) return;
    if (!fileError) {
      fileError = document.createElement('p');
      fileError.className = 'cl-ai-b__drop-status is-err';
      fileError.setAttribute('role', 'alert');
      drop.parentNode.insertBefore(fileError, drop.nextSibling);
    }
    fileError.textContent = message;
    fileError.hidden = false;
  }
  function uploadSizeError() {
    return 'Each image must be ' + CL_AI_HAT.maxFileMB + ' MB or smaller. Choose another file.';
  }

  function openPicker() { if (fileInput) { fileInput.value = ''; fileInput.click(); } }
  if (drop) {
    drop.addEventListener('click', openPicker);
    drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); }
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-drag'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-drag'); });
    });
    drop.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
    });
  }
  if (fileInput) {
    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files.length) handleFiles(fileInput.files);
    });
  }

  // Multi-image upload: keep up to 3 files. The FIRST is ingested for the
  // preview / single-image (use-as-is) path; Step 2 reflects the count and only
  // allows "Enhance with AI" when >1 (you can't place several photos on one patch
  // — the AI studio blends them). state.files holds them for the AI handoff.
  function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []).filter(function (f) { return f && /^image\/(png|jpe?g|webp)$/i.test(f.type); }).slice(0, 3);
    if (!files.length) { if (fileList && fileList.length) showFileError('Choose a JPG, PNG or WEBP image.'); return; }
    if (files.some(function (file) { return file.size > CL_AI_HAT.maxFileMB * 1024 * 1024; })) {
      showFileError(uploadSizeError());
      return;
    }
    if (fileError) fileError.hidden = true;
    setStatus('', '');
    state.files = files;
    state.multi = files.length > 1;
    handleFile(files[0], false, null, true);
  }

  // ── Consolidated Step 2 flow ──────────────────────────────────────────────
  // When a [data-cl-ai-step2] block is on the page, an upload shows a two-choice
  // card ("Use my photo as-is" / "Enhance with AI") instead of auto-opening the
  // editor, and Omar's AI studio (a GemPages Shopify-App block) stays hidden until
  // the customer picks Enhance. Entirely inert when no [data-cl-ai-step2] exists,
  // so the legacy flow and other products are unaffected.
  var STEP2 = !!$('[data-cl-ai-step2]');
  var restoring = false;   // true while a cart-edit restore re-ingests the artwork
  // Cart-edit restore initially paints the saved URL directly (so the preview can
  // recover even when a remote host is slow). Keep the saved source URLs here so
  // Enhance can lazily rebuild the File object Omar's studio expects.
  var restoredEnhanceUrls = [];
  var restoredFilePromise = null;
  var restoredEditorState = null, pendingEditorRestore = null;
  var restoredHasText = false;
  var restoredOriginalUrl = '', restoredPrintUrl = '';
  var legacyTextEditSnapshot = null;
  var pendingEnhanceCaption = null;

  function savedEditorState() {
    if (!edState.img) return restoredEditorState;
    return { version: 1, scale: edState.scale, rotation: edState.rotation,
      normX: edState.normX || 0, normY: edState.normY || 0, fit: edState.fit,
      stretchX: edState.stretchX || 1, stretchY: edState.stretchY || 1, bg: edState.bg,
      text: state.text, textFill: state.textFill, textOutline: state.textOutline,
      textNorm: edState.textNorm, textScale: edState.textScale || 1,
      flattenedText: !!edState.flattenedText };
  }
  function parseEditorState(value) {
    try {
      var v = JSON.parse(value || 'null');
      if (!v || v.version !== 1) return null;
      var limits = { scale: [0.1, 10], rotation: [-36000, 36000], normX: [-10, 10], normY: [-10, 10],
        stretchX: [0.1, 10], stretchY: [0.1, 10], textScale: [0.01, 100] };
      for (var k in limits) if (typeof v[k] !== 'number' || !isFinite(v[k]) || v[k] < limits[k][0] || v[k] > limits[k][1]) return null;
      if (v.textNorm && (typeof v.textNorm.x !== 'number' || !isFinite(v.textNorm.x) || typeof v.textNorm.y !== 'number' || !isFinite(v.textNorm.y))) return null;
      return v;
    } catch (e) { return null; }
  }
  function restoreEditorSettings(v) {
    edState.scale = v.scale; edState.rotation = v.rotation; edState.fit = !!v.fit;
    edState.stretchX = v.stretchX; edState.stretchY = v.stretchY;
    edState.normX = v.normX; edState.normY = v.normY;
    edState.textNorm = v.textNorm || null; edState.textScale = v.textScale;
    edState.bg = v.bg || '#ffffff'; edState.flattenedText = !!v.flattenedText;
    state.text = typeof v.text === 'string' ? v.text : '';
    state.textFill = v.textFill || '#000000'; state.textOutline = v.textOutline || 'none';
    if (propText) propText.value = state.text;
    if (propTextColor) propTextColor.value = state.text ? state.textFill : '';
    if (edBg) edBg.value = edState.bg;
  }
  var editorOpenedFromDecision = false;
  function studioWrap() { return $('.ai-image-studio'); }
  function hideStudio() { var w = studioWrap(); if (w) w.classList.add('cl-ai-studio-hidden'); }
  function setStep2Choice(value) {
    var step2 = $('[data-cl-ai-step2]'); if (!step2) return;
    $$('[data-cl-ai-step2-choice]', step2).forEach(function (choice) {
      var selected = choice.getAttribute('data-cl-ai-step2-choice') === value;
      var trigger = $('[role="radio"]', choice);
      choice.classList.toggle('is-selected', selected);
      if (trigger) trigger.setAttribute('aria-checked', selected ? 'true' : 'false');
    });
    var next = $('[data-cl-ai-step2-continue]', step2);
    if (next) {
      var continueWithAi = value === 'ai' && state.multi;
      next.hidden = value !== 'asis' && !continueWithAi;
      // Reuse the original-photo CTA and existing delegated click handlers.
      // Multiple uploads need an explicit next step after AI is auto-selected.
      if (continueWithAi) {
        next.removeAttribute('data-cl-ai-step2-asis');
        next.setAttribute('data-cl-ai-step2-enhance', '');
        next.innerHTML = 'Continue with AI enhancement <span aria-hidden="true">&rarr;</span>';
      } else {
        next.removeAttribute('data-cl-ai-step2-enhance');
        next.setAttribute('data-cl-ai-step2-asis', '');
        next.innerHTML = 'Continue with original photo <span aria-hidden="true">&rarr;</span>';
      }
    }
  }
  // Reveal = MOVE the studio out of its (collapsed) GemPages grid cell into our own
  // full-width mount beside the Step 2 card. GemPages shrank the studio's grid
  // column to ~0 and never recovered it however we hid it, so we take the studio
  // out of that grid entirely; in a normal flow container it renders full width.
  function revealStudio() {
    var s = studioWrap(); if (!s) return;
    var step2 = $('[data-cl-ai-step2]');
    var modalMount = $('[data-cl-ai-modal-mount]');
    // Cart restore and the preview's re-enhance action intentionally keep the
    // original two-choice Step 2 card hidden. The Studio mount lives inside that
    // card, so reveal it in a compact AI-only state before moving the app there.
    // A fresh upload uses showStep2(), which removes this compact state again.
    if (!modalMount && step2 && step2.hidden) {
      step2.classList.add('cl-ai-step2--studio-only');
      step2.hidden = false;
    }
    // Move the studio into the full-width mount inside the Step 2 card. The studio
    // is display:block / max-width:100%, so it just needs a full-width parent; its
    // original GemPages grid cell collapsed to ~0 width and never recovered.
    // The workflow may provide a modal mount. Prefer it when present; otherwise
    // retain the original inline Step-2 mount for backwards compatibility.
    var mount = modalMount || $('[data-cl-ai-studio-mount]');
    if (mount && s.parentNode !== mount) mount.appendChild(s);
    s.classList.remove('cl-ai-studio-hidden');
    try { (mount || s).scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  }
  function showStep2(file) {
    var el = $('[data-cl-ai-step2]'); if (!el) return;
    el.classList.remove('cl-ai-step2--studio-only');
    var n = (state.files && state.files.length) || 1;
    var fn = $('[data-cl-ai-step2-fname]', el);
    if (fn) fn.textContent = n > 1 ? (n + ' images') : (file && file.name || 'your photo');
    var th = $('[data-cl-ai-step2-thumb]', el); if (th && file) { try { th.src = URL.createObjectURL(file); } catch (e) {} }
    // Multiple images -> "Use as-is" can't place them on one patch; AI only.
    var asis = $('[data-cl-ai-step2-asis]', el);
    var note = $('[data-cl-ai-step2-multi-note]', el);
    if (asis) { asis.disabled = n > 1; asis.style.opacity = n > 1 ? '0.45' : ''; }
    if (note) note.hidden = n <= 1;
    setStep2Choice(n > 1 ? 'ai' : 'asis');
    el.hidden = false;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  }
  function hideStep2() { var el = $('[data-cl-ai-step2]'); if (el) el.hidden = true; }
  if (STEP2) hideStudio();

  // Edit / Replace / Enhance on the placed preview + the Step 2 choice buttons.
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-cl-ai-replace]')) { openPicker(); }
    else if (e.target.closest('[data-cl-ai-step2-asis]')) {
      setStep2Choice('asis');
      editorOpenedFromDecision = true;
      hideStep2();
      openEditor(true);
    }
    else if (e.target.closest('[data-cl-ai-step2-enhance]')) { setStep2Choice('ai'); requestEnhance(); }
    else if (e.target.closest('[data-cl-ai-edit]')) { openRestoredEditor(); }
    else if (e.target.closest('[data-cl-ai-enhance]')) { requestEnhance(); }
  });

  // "Enhance with AI": reveal Omar's AI studio (it reads the current upload itself
  // when "Create my designs" runs). We also dispatch cl:image:enhance for any
  // future listener that wants the File directly (the studio currently self-reads).
  function dispatchEnhance(files) {
    if (STEP2) revealStudio();
    var ev = new CustomEvent('cl:image:enhance', {
      bubbles: true,
      detail: { files: files, file: files[0], source: 'customer-photo' }
    });
    document.dispatchEvent(ev);   // bubbles to window listeners too
  }
  function restoredFileFromUrls(urls, index) {
    index = index || 0;
    if (!urls || index >= urls.length) return Promise.reject(new Error('no restorable artwork'));
    var originalUrl = urls[index];
    function read(url) {
      return fetch(url, { mode: 'cors', credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.blob(); });
    }
    // Try the stored URL directly first (Shopify CDN/Cloudinary are CORS-safe).
    // If that fails, the restricted dashboard proxy can read CityLocs R2 URLs.
    return read(originalUrl).catch(function () {
      var proxy = CL_AI_HAT.cloudflareReadUrl + '?url=' + encodeURIComponent(originalUrl);
      return read(proxy);
    })
      .then(function (blob) {
        var type = /^image\/(png|jpe?g|webp)$/i.test(blob.type) ? blob.type : 'image/png';
        var ext = type.indexOf('png') > -1 ? 'png' : type.indexOf('webp') > -1 ? 'webp' : 'jpg';
        return new File([blob], (filePrefix || 'restored-artwork') + '.' + ext, { type: type });
      })
      .catch(function () { return restoredFileFromUrls(urls, index + 1); });
  }
  // Saved prints (reorder / edit-in-cart) are opaque RGBA PNGs that are ~8x larger than
  // a JPEG of the same picture, and the AI image service was timing out (60s gateway
  // limit) on them while the same picture as a plain JPEG returned in ~20s. For the
  // Enhance hand-off only, flatten an OPAQUE png to a JPEG. Anything with real
  // transparency, anything huge, or any failure keeps the original file untouched.
  function flattenOpaquePngForAi(file) {
    if (!file || file.type !== 'image/png' || typeof createImageBitmap !== 'function') return Promise.resolve(file);
    return createImageBitmap(file).then(function (bmp) {
      if (!bmp.width || !bmp.height || bmp.width * bmp.height > 16000000) return file;
      var c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      var x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(bmp, 0, 0);
      // Flattening onto white only changes transparent pixels, so keep the PNG if any exist.
      var probe = document.createElement('canvas'); probe.width = c.width; probe.height = c.height;
      var pc = probe.getContext('2d'); pc.drawImage(bmp, 0, 0);
      var a = pc.getImageData(0, 0, c.width, c.height).data;
      for (var i = 3; i < a.length; i += 4) { if (a[i] < 250) return file; }
      return new Promise(function (resolve) {
        c.toBlob(function (blob) {
          resolve(blob ? new File([blob], (file.name || 'artwork').replace(/\.png$/i, '') + '.jpg', { type: 'image/jpeg' }) : file);
        }, 'image/jpeg', 0.92);
      });
    }).catch(function () { return file; });
  }
  function getRestoredFile() {
    if (!restoredFilePromise) restoredFilePromise = restoredFileFromUrls(restoredEnhanceUrls).then(flattenOpaquePngForAi);
    return restoredFilePromise;
  }
  function openRestoredEditor() {
    if (edState.img) { openEditor(false); return; }
    if (!restoredEnhanceUrls.length) {
      setStatus('err', 'Add a photo first, then edit it.');
      return;
    }

    // A cart-return restores the saved artwork URL into the preview, but browser
    // navigation cannot preserve the Image/File objects used by the positioning
    // canvas. Rehydrate those objects on demand before opening the modal.
    setStatus('', 'Loading your saved photo…');
    // Legacy items lack crop/text-layer metadata. Edit their finished print,
    // which preserves every visible detail rather than silently dropping text.
    var exact = restoredEditorState && restoredOriginalUrl;
    var source = exact ? restoredOriginalUrl : restoredPrintUrl;
    if (!source) { setStatus('err', 'The saved artwork is unavailable. Please use Replace.'); return; }
    var layout = exact ? restoredEditorState : {
      version: 1, scale: 1, rotation: 0, normX: 0, normY: 0, fit: false,
      stretchX: 1, stretchY: 1, bg: '#ffffff', text: state.text,
      textFill: state.textFill, textOutline: state.textOutline,
      textNorm: null, textScale: 1, flattenedText: true
    };
    restoredFileFromUrls([source]).then(function (file) {
      pendingEditorRestore = layout;
      state.files = [file];
      state.multi = false;
      restoring = true;
      setStatus('', 'Saved photo loaded.');
      handleFile(file, state.aiSource);
    }).catch(function () {
      restoredFilePromise = null;
      restoring = false;
      setStatus('err', 'We couldn’t reload the saved photo for editing. Please use Replace to upload it again.');
    });
  }
  function editSavedText(button) {
    if (!editBatch || !restoredOriginalUrl || legacyTextEditSnapshot) return;
    if (button) { button.disabled = true; button.textContent = 'Loading original photo…'; }
    restoredFileFromUrls([restoredOriginalUrl]).then(function (file) {
      legacyTextEditSnapshot = {
        editor: Object.assign({}, edState), text: state.text, textFill: state.textFill,
        textOutline: state.textOutline, files: state.files, baseCanvas: baseCanvas
      };
      pendingEditorRestore = {
        version: 1, scale: 1, rotation: 0, normX: 0, normY: 0, fit: true,
        stretchX: 1, stretchY: 1, bg: edState.bg, text: state.text,
        textFill: state.textFill, textOutline: state.textOutline,
        textNorm: defaultTextNorm(sh(state.shape)), textScale: 1, flattenedText: false
      };
      // Reopen once, preserving the correct scroll-lock state.
      closeEditor(); state.files = [file]; restoring = true;
      handleFile(file, state.aiSource);
    }).catch(function () {
      if (button) { button.disabled = false; button.textContent = 'Retry editing text'; }
      setStatus('err', 'The original photo could not be loaded. Your saved design has not changed.');
    });
  }
  function cancelLegacyTextEdit() {
    if (!legacyTextEditSnapshot) return;
    var saved = legacyTextEditSnapshot;
    Object.keys(edState).forEach(function (key) { delete edState[key]; });
    Object.assign(edState, saved.editor);
    state.text = saved.text; state.textFill = saved.textFill; state.textOutline = saved.textOutline;
    state.files = saved.files; baseCanvas = saved.baseCanvas;
    if (propText) propText.value = state.text;
    if (propTextColor) propTextColor.value = state.text ? state.textFill : '';
    legacyTextEditSnapshot = null; pendingEditorRestore = null;
    updateSummary();
  }
  function aiTextPrompt(previous, replacement) {
    return (previous ? 'Replace the wording "' + previous + '" in the supplied image' : 'Replace the existing wording in the supplied image') +
      ' with exactly "' + replacement + '". Preserve the subject, composition, colors and overall style. Remove the old wording completely; do not add a second caption. Keep the new wording readable and inside the patch safe area. Do not add any other words.';
  }
  function ensureAiTextAction(textRow) {
    if (!textRow || !textRow.parentNode) return;
    var panel = $('[data-cl-ai-change-text]', editor);
    var allowed = !!editBatch && state.aiSource && restoredHasText;
    var existingToggle = $('[data-cl-ai-toggle-text-ai]', editor);
    if (existingToggle) {
      existingToggle.hidden = !allowed;
      if (allowed) existingToggle.style.removeProperty('display');
      else existingToggle.style.setProperty('display', 'none', 'important');
    }
    if (!allowed) { if (panel) panel.hidden = true; return; }
    if (!panel) {
      panel = document.createElement('div'); panel.setAttribute('data-cl-ai-change-text', '');
      panel.style.cssText = 'margin:12px 0;padding:12px;border:1px solid #dce5ee;border-radius:10px;font-size:13px;line-height:1.5';
      var help = document.createElement('p');
      help.textContent = 'Use AI for words already inside the image. Image details may change; review the result before using it.';
      help.hidden = true; help.style.display = 'none';
      panel.appendChild(help);
      var toggle = document.createElement('button'); toggle.type = 'button'; toggle.textContent = 'Change text with AI';
      toggle.style.cssText = 'margin:0;padding:8px 0;border:0;background:transparent;color:#008dcc;font:inherit;font-weight:700;cursor:pointer';
      toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('data-cl-ai-toggle-text-ai', '');
      panel.hidden = true;
      var fields = document.createElement('div'); fields.hidden = true;
      function field(labelText, placeholder) {
        var label = document.createElement('label'); label.style.cssText = 'display:block;margin:8px 0';
        label.appendChild(document.createTextNode(labelText));
        var input = document.createElement('input'); input.type = 'text'; input.maxLength = 100; input.placeholder = placeholder;
        input.style.cssText = 'display:block;width:100%;box-sizing:border-box;padding:10px;margin-top:4px;border:1px solid #cbd5e1;border-radius:7px;font:inherit';
        label.appendChild(input); fields.appendChild(label); return input;
      }
      var previous = field('Current wording (optional)', 'Which words should change?');
      var replacement = field('New wording', 'Type the exact replacement text');
      var next = document.createElement('button'); next.type = 'button'; next.textContent = 'Continue to AI'; next.style.cssText = 'margin:8px 0;padding:10px 14px;border:0;border-radius:8px;background:#009fe3;color:#fff;font:inherit;font-weight:700;cursor:pointer';
      var status = document.createElement('p'); status.setAttribute('role', 'status');
      fields.appendChild(next); fields.appendChild(status); panel.insertBefore(toggle, help); panel.appendChild(fields);
      toggle.addEventListener('click', function () { fields.hidden = !fields.hidden; panel.hidden = fields.hidden; help.hidden = fields.hidden; help.style.display = fields.hidden ? 'none' : 'block'; toggle.setAttribute('aria-expanded', fields.hidden ? 'false' : 'true'); toggle.textContent = fields.hidden ? 'Change text with AI' : 'Back to text input'; if (!fields.hidden) replacement.focus(); });
      next.addEventListener('click', function () {
        var wording = replacement.value.trim();
        if (!wording) { status.textContent = 'Enter the new wording first.'; replacement.focus(); return; }
        var studio = studioWrap(), prompt = studio && $('textarea[name="description"]', studio);
        var source = state.localArt || state.artUrl || restoredPrintUrl;
        if (!studio || !prompt || !source) { status.textContent = 'Finish positioning your image first, then use Enhance with AI.'; return; }
        pendingEnhanceCaption = null; // AI is intentionally replacing the wording.
        next.disabled = true; status.textContent = 'Preparing your saved design…';
        var instructions = aiTextPrompt(previous.value.trim(), wording);
        restoredFileFromUrls([source]).then(function (file) {
          // Keep the accepted artwork untouched. The studio only replaces it
          // after the customer generates, reviews and selects a new design.
          cancelEditor(); dispatchEnhance([file]);
          prompt.value = instructions; prompt.dispatchEvent(new Event('input', { bubbles: true }));
          prompt.focus(); next.disabled = false; status.textContent = '';
        }).catch(function () { next.disabled = false; status.textContent = 'Could not load your saved design. Nothing has changed; please try again.'; });
      });
      textRow.parentNode.insertBefore(panel, textRow.nextSibling);
    }
  }
  function arrangeTextActions(textRow, offerTextEdit) {
    if (!textRow || !textRow.parentNode) return;
    var row = $('[data-cl-ai-text-actions]', editor);
    if (!row) {
      row = document.createElement('div'); row.className = 'cl-ai-ed__text-actions'; row.setAttribute('data-cl-ai-text-actions', '');
      textRow.parentNode.insertBefore(row, textRow.nextSibling);
    }
    var edit = $('[data-cl-ai-edit-saved-text]', editor), ai = $('[data-cl-ai-toggle-text-ai]', editor);
    if (edit && edit.parentNode !== row) row.appendChild(edit);
    // Route "Change text with AI" into the card header slot when the markup
    // provides one; otherwise fall back to the actions row (legacy layout).
    var aiSlot = $('[data-cl-ai-ai-slot]', editor);
    if (ai && aiSlot) { if (ai.parentNode !== aiSlot) aiSlot.appendChild(ai); }
    else if (ai && ai.parentNode !== row) row.appendChild(ai);
    var panel = $('[data-cl-ai-change-text]', editor);
    if (panel) row.parentNode.insertBefore(panel, row.nextSibling);
    var help = $('[data-cl-ai-text-help]', editor);
    if (!help) {
      help = document.createElement('div'); help.className = 'cl-ai-ed__text-help'; help.setAttribute('data-cl-ai-text-help', '');
      var existing = $$('p,small,div,span', editor).filter(function (el) {
        return !el.children.length && el.textContent.trim().indexOf('Letters, numbers, and basic symbols only') === 0;
      })[0];
      if (existing) help.appendChild(existing);
      else { var basic = document.createElement('span'); basic.textContent = 'Letters, numbers, and basic symbols only — emojis and special characters can’t be printed.'; help.appendChild(basic); }
      var notice = document.createElement('span'); notice.setAttribute('data-cl-ai-original-text-help', '');
      notice.textContent = 'To change the wording, load the original image. Text placement may need adjusting.'; help.appendChild(notice);
    }
    row.parentNode.insertBefore(help, row);
    var notice = $('[data-cl-ai-original-text-help]', help);
    if (notice) notice.hidden = !offerTextEdit;
  }
  function outlineColor(value) {
    if (value === 'black') return '#000000';
    if (value === 'white') return '#ffffff';
    return /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#ffffff';
  }
  function syncOutlinePicker() {
    var wrap = $('[data-cl-ai-text-outline]', editor); if (!wrap) return;
    var picker = $('[data-cl-ai-outline-color]', wrap);
    if (!picker) {
      $$('[data-cl-ai-outline]', wrap).forEach(function (button) {
        if (button.dataset.value !== 'none') { button.hidden = true; button.style.setProperty('display', 'none', 'important'); }
      });
      wrap.setAttribute('role', 'group');
      picker = document.createElement('input'); picker.type = 'color'; picker.setAttribute('data-cl-ai-outline-color', '');
      picker.setAttribute('aria-label', 'Outline colour'); picker.title = 'Outline colour';
      var none = $('[data-cl-ai-outline][data-value="none"]', wrap);
      wrap.insertBefore(picker, none);
      picker.addEventListener('input', function () { state.textOutline = picker.value; syncOutlinePicker(); syncText(); });
      picker.addEventListener('change', function () { state.textOutline = picker.value; syncOutlinePicker(); syncText(); });
    }
    if (state.textOutline !== 'none') picker.value = outlineColor(state.textOutline);
    else if (!picker.getAttribute('data-cl-ai-color-ready')) picker.value = '#ffffff';
    picker.setAttribute('data-cl-ai-color-ready', 'true');
    picker.classList.toggle('is-active', state.textOutline !== 'none');
    $$('[data-cl-ai-outline]', wrap).forEach(function (b) { var active = b.dataset.value === state.textOutline; b.classList.toggle('is-active', active); b.setAttribute('aria-checked', active ? 'true' : 'false'); });
  }
  function requestEnhance() {
    // Enhance the image while retaining editor-added wording as a separate layer.
    // AI wording replacement uses its own dispatch path and does not restore it.
    var previousLayout = edState.img ? edState : (restoredEditorState || {});
    pendingEnhanceCaption = state.text && !previousLayout.flattenedText ? {
      text: state.text, textFill: state.textFill, textOutline: state.textOutline,
      textNorm: previousLayout.textNorm ? { x: previousLayout.textNorm.x, y: previousLayout.textNorm.y } : null,
      textScale: previousLayout.textScale || 1
    } : null;
    setStep2Choice('ai');
    // Omar's studio listens for cl:image:enhance and reads detail.files (array,
    // up to 3) — detail.file kept as the first for back-compat.
    var files = (state.files && state.files.length) ? state.files : (edState.file ? [edState.file] : []);
    if (files.length) { dispatchEnhance(files); return; }

    // A returned cart item has a visible saved artwork URL but, by design, no
    // in-memory File after navigation. Rehydrate it only when Enhance is used;
    // unchanged cart edits can continue reusing the saved URL without a download.
    if (restoredEnhanceUrls.length) {
      setStatus('', 'Loading your saved photo…');
      getRestoredFile().then(function (file) {
        state.files = [file];
        state.multi = false;
        edState.file = file;
        setStatus('', 'Saved photo loaded.');
        dispatchEnhance([file]);
      }).catch(function () {
        restoredFilePromise = null;
        setStatus('err', 'We couldn’t reload the saved photo for AI enhancement. Please use Replace to upload it again.');
      });
      return;
    }
    setStatus('err', 'Add a photo first, then enhance it.');
  }

  function handleFile(file, isAi, caption, fromPicker, selection) {
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) { restorePendingAiArtwork(); setStatus('err', 'Please upload a JPG, PNG or WEBP image.'); return; }
    if (file.size > CL_AI_HAT.maxFileMB * 1024 * 1024) { restorePendingAiArtwork(); setStatus('err', 'File is over ' + CL_AI_HAT.maxFileMB + 'MB.'); return; }
    // Image provenance and the editable caption are independent. Only a fresh
    // source replaces the previous caption; reopening saved artwork preserves it.
    if (!isAi && !caption) pendingEnhanceCaption = null;
    if (!restoring && !caption) {
      state.text = '';
      if (propText) propText.value = '';
      if (propTextColor) propTextColor.value = '';
      if (textInput) textInput.value = '';
    }
    state.aiSource = !!isAi;
    if (isAi && lastAiDetail) { setAiProps(lastAiDetail); } else { clearAiProps(); }
    var localUrl = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      if (selection && selection !== pendingAiArtwork) {
        URL.revokeObjectURL(localUrl);
        return;
      }
      edState.img = img; edState.file = file; edState.natW = img.naturalWidth; edState.natH = img.naturalHeight;
      edState.scale = 1; edState.rotation = 0; edState.offsetX = 0; edState.offsetY = 0; edState.stretchX = 1; edState.stretchY = 1;
      edState.flattenedText = false;
      edState.textNorm = caption ? caption.textNorm : null; edState.textScale = caption ? caption.textScale : 1;
      if (caption) {
        state.text = caption.text; state.textFill = caption.textFill; state.textOutline = caption.textOutline;
        if (propText) propText.value = state.text;
        if (propTextColor) propTextColor.value = state.textFill;
      }
      edState.normX = 0; edState.normY = 0;
      edState.contentBox = computeContentBox(img);   // subject bounds for the off-safe-area warning
      edState.hasAlpha = !!edState.contentBox.hasAlpha;   // transparent file → always pad the background
      // Transparent art → pad with the real leather patch colour (cream), not the
      // black that a transparent border samples to. Opaque art → match its own edge.
      edState.bg = edState.hasAlpha ? CL_AI_HAT.patchBg : detectBgColor(img);
      if (edBg) edBg.value = edState.bg;
      // Square-ish art on a wide patch loses a lot to cropping — start those in
      // Fit so nothing is lost and production doesn't rebuild the background.
      var srcAspect = img.naturalWidth / img.naturalHeight;
      // New license-plate artwork starts in Fill for both original and AI images.
      // Saved editor settings are restored below and keep the customer's crop.
      var isPlate = sh(state.shape) === 'licenseplate';
      edState.fit = !isPlate && Math.abs(srcAspect - shapeAspect()) / shapeAspect() > 0.25;
      syncModeButtons();
      runQualityCheck(file, img.naturalWidth, img.naturalHeight); // quality reflects the SOURCE image
      // Step 2 flow: a fresh UPLOAD shows the two-choice card; an AI-returned
      // design (isAi) goes straight to the positioning editor. A cart-edit restore
      // also goes straight to the editor (the customer already has a design).
      // Legacy flow (no Step 2 block) always opens the editor as before.
      if (restoring) { restoring = false; if (pendingEditorRestore) restoreEditorSettings(pendingEditorRestore); openEditor(false); }
      else {
        if (STEP2 && !isAi) showStep2(file);
        else openEditor(true);
        if (fromPicker) document.dispatchEvent(new CustomEvent('cl:artwork-upload:accepted'));
      }
      updateSummary();
    };
    img.onerror = function () {
      URL.revokeObjectURL(localUrl);
      if (selection && selection !== pendingAiArtwork) return;
      var message = 'Could not read that image. Try another file.';
      restorePendingAiArtwork();
      if (fromPicker) showFileError(message);
      else setStatus('err', message);
    };
    img.src = localUrl;
  }

  function setStatus(kind, msg) {
    if (!uploadStatus) return;
    uploadStatus.className = 'cl-ai-b__drop-status is-' + kind;
    uploadStatus.textContent = msg;
  }

  /* =====================================================================
   * CROP / ZOOM / ROTATE EDITOR (self-contained canvas — no library)
   * ===================================================================== */
  var editor = $('[data-cl-ai-editor]');
  // Portal the modal to <body> so position:fixed is measured against the viewport,
  // not trapped by any ancestor with a transform/filter/contain (theme wrappers).
  if (editor && editor.parentNode !== document.body) document.body.appendChild(editor);
  var edCanvas = $('[data-cl-ai-ed-canvas]');
  var edStage = $('[data-cl-ai-ed-stage]');
  var edMask = $('[data-cl-ai-ed-mask]');
  var edFrame = $('[data-cl-ai-ed-frame]');
  var edOverlay = $('[data-cl-ai-ed-overlay]');   // handles/box layer above the frame
  var edZoom = $('[data-cl-ai-ed-zoom]');
  var edWarn = $('[data-cl-ai-ed-warn]');
  var edBoxToggle = $('[data-cl-ai-ed-box]');
  var editorBodyOverflow = '';
  var editorHtmlOverflow = '';
  if (edBoxToggle) edBoxToggle.addEventListener('change', function () { edState.showBox = edBoxToggle.checked; edDraw(); });
  var edBgWrap = $('[data-cl-ai-ed-bgwrap]');
  var edBg = $('[data-cl-ai-ed-bg]');
  // Reuse the Step-2 preview's frame PNG URLs (already rendered with asset_url).
  function currentFrameSrc(shape) {
    shape = sh(shape || state.shape);
    // Config-driven products use arbitrary Shopify Files names, so a frame URL
    // cannot be derived from the mask filename. The snippet emits both URLs as
    // stable data attributes; this also avoids theme lazy-loader rewrites.
    var configured = patchframe ? patchframe.getAttribute('data-frame-' + shape) : '';
    if (configured) return configured;
    var f = document.querySelector('.cl-ai-pf__frame[data-frame="' + shape + '"]');
    return f ? f.getAttribute('src') : '';
  }
  // Capture the original frame before preload can replace its URL with a data URL.
  var builtInSquareFrame = /\/assets\/cl-patch-square\.png(?:[?#]|$)/.test(currentFrameSrc('square'));
  // Pixel-perfect window masks (derived from the frames): apply to the preview art
  // and preload for the editor's canvas clip.
  var maskUrl = function (shape) { return patchframe ? patchframe.getAttribute('data-mask-' + shape) : null; };
  function setPatchMask() {
    if (!pfArt) return;
    var url = maskUrl(sh(state.shape));
    if (url) { pfArt.style.webkitMaskImage = 'url("' + url + '")'; pfArt.style.maskImage = 'url("' + url + '")'; }
  }
  // Shapes actually present = the data-mask-<shape> attributes the snippet emitted
  // (one per shape, already slugged). Derived, NOT hardcoded, so a config-driven
  // shape (e.g. a new patch type) preloads its mask/frame for export like any other.
  var SHAPE_KEYS = [];
  if (patchframe) {
    Array.prototype.forEach.call(patchframe.attributes, function (a) {
      if (a.name.indexOf('data-mask-') === 0) SHAPE_KEYS.push(a.name.slice(10));
    });
  }
  if (!SHAPE_KEYS.length) SHAPE_KEYS = ['rectangle', 'square', 'circle', 'hexagon'];

  var edMasks = {};
  SHAPE_KEYS.forEach(function (s) {
    var u = maskUrl(s); if (u) {
      var im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = function () { if (edState && edState.img && editor && !editor.hidden) edDraw(); };
      im.src = u; edMasks[s] = im;
    }
  });

  // Separate CORS-enabled copies used only for EXPORT — drawing a non-CORS image
  // onto a canvas taints it and toBlob() then throws. Kept apart from the display
  // copies above so a missing CORS header can never break the editor itself.
  var exportMasks = {}, exportFrames = {};
  SHAPE_KEYS.forEach(function (s) {
    var mu = maskUrl(s);
    if (mu) { var mi = new Image(); mi.crossOrigin = 'anonymous'; mi.src = mu; exportMasks[s] = mi; }
    var fEl = document.querySelector('.cl-ai-pf__frame[data-frame="' + s + '"]');
    if (fEl) {
      var fi = new Image(); fi.crossOrigin = 'anonymous';
      var frameSrc = fEl.getAttribute('src');
      fi.onload = function () {
        fi.onload = null;
        if (!/\/cl-patch-(rectangle|square|circle|hexagon)\.png(?:\?|$)/.test(frameSrc || '')) return;
        // Some built-in PNGs have white pixels outside their opaque border.
        // Remove only exterior-connected white/transparent pixels; the closed
        // frame protects the interior, stitching and rivets from this flood fill.
        try {
          var c = document.createElement('canvas'); c.width = fi.naturalWidth; c.height = fi.naturalHeight;
          var cx = c.getContext('2d'); cx.drawImage(fi, 0, 0);
          var pixels = cx.getImageData(0, 0, c.width, c.height), d = pixels.data;
          var seen = new Uint8Array(c.width * c.height), queue = new Int32Array(seen.length), head = 0, tail = 0;
          function visit(i) {
            if (seen[i]) return;
            seen[i] = 1;
            var j = i * 4;
            if (d[j + 3] === 0 || (d[j] > 240 && d[j + 1] > 240 && d[j + 2] > 240)) queue[tail++] = i;
          }
          for (var x = 0; x < c.width; x++) { visit(x); visit((c.height - 1) * c.width + x); }
          for (var y = 0; y < c.height; y++) { visit(y * c.width); visit(y * c.width + c.width - 1); }
          while (head < tail) {
            var i = queue[head++]; d[i * 4 + 3] = 0;
            if (i % c.width) visit(i - 1);
            if (i % c.width < c.width - 1) visit(i + 1);
            if (i >= c.width) visit(i - c.width);
            if (i < seen.length - c.width) visit(i + c.width);
          }
          cx.putImageData(pixels, 0, 0);
          var cleanSrc = c.toDataURL('image/png');
          fEl.setAttribute('src', cleanSrc);
          if (patchframe) patchframe.setAttribute('data-frame-' + s, cleanSrc);
          if (edFrame && edFrame.getAttribute('src') === frameSrc) edFrame.setAttribute('src', cleanSrc);
          fi.src = cleanSrc;
        } catch (e) { /* Keep the original frame if CORS blocks pixel access. */ }
      };
      fi.src = frameSrc; exportFrames[s] = fi;
    }
  });

  // Artwork composited inside the real patch frame — the visual reference of the
  // finished patch for production/CS. Null if the frame isn't usable for export.
  function buildPreviewCanvas(printCanvas) {
    var shape = sh(state.shape);
    var win = WINDOW[shape] || WINDOW.rectangle;
    var frame = exportFrames[shape], mask = exportMasks[shape];
    if (!frame || !frame.complete || !frame.naturalWidth) return null;
    // Size the preview to the FRAME's own aspect (was a hardcoded 1200x1200 square,
    // which squished non-square frames — pendant portrait, swap-patch landscape).
    // Long edge capped at 1200. Square hat frames → 1200x1200, unchanged.
    var scale = 1200 / Math.max(frame.naturalWidth, frame.naturalHeight);
    var W = Math.round(frame.naturalWidth * scale), H = Math.round(frame.naturalHeight * scale);
    var dx = win.l * W, dy = win.t * H, dw = win.w * W, dh = win.h * H;
    var art = document.createElement('canvas'); art.width = W; art.height = H;
    var actx = art.getContext('2d');
    actx.drawImage(printCanvas, dx, dy, dw, dh);
    if (mask && mask.complete && mask.naturalWidth) {
      actx.globalCompositeOperation = 'destination-in';
      actx.drawImage(mask, dx, dy, dw, dh);
    }
    var cords = shape === 'imageornament' && $('[data-cl-ai-ornament-cords]', patchframe);
    var cordHeight = cords && cords.complete && cords.naturalWidth
      ? W * cords.naturalHeight / cords.naturalWidth : 0;
    var headroom = cordHeight ? Math.round(cordHeight * 85 / 162) : 0;
    var pv = document.createElement('canvas'); pv.width = W; pv.height = H + headroom;
    var pctx = pv.getContext('2d');
    if (frameBehind(shape)) {
      // Opaque product (plate/wallet/case): art prints on top of the product.
      pctx.drawImage(frame, 0, headroom, W, H);
      if (shape === 'imageornament' || shape === 'minilp') pctx.globalCompositeOperation = 'multiply';
      pctx.drawImage(art, 0, headroom);
      if (cordHeight) {
        pctx.globalCompositeOperation = 'source-over';
        pctx.drawImage(cords, 0, 0, W, cordHeight);
      }
    } else {
      // Patch: art first, then the border frame with its transparent window on top.
      pctx.drawImage(art, 0, 0);
      pctx.drawImage(frame, 0, 0, W, H);
    }
    return pv;
  }
  function safeToBlob(canvas, cb) {
    try { canvas.toBlob(function (b) { cb(b); }, 'image/png'); }
    catch (e) { cb(null); }   // tainted canvas — skip rather than block the order
  }

  // Downscaled JPEG re-encode of the customer's RAW source, used as a fallback
  // "original" when the true file upload fails (an odd source MIME 415'ing, or a
  // transient miss). edState.img came from a same-origin object URL so the canvas
  // isn't tainted; re-encoding also guarantees an allow-listed type (image/jpeg)
  // and a smaller payload. Long edge capped at 5000px — far more than a small
  // patch needs, while keeping mobile memory + the blob well under the 25MB cap.
  function buildOriginalFallbackCanvas() {
    if (!edState.img || !edState.natW || !edState.natH) return null;
    var MAX_EDGE = 5000;
    var scale = Math.min(1, MAX_EDGE / Math.max(edState.natW, edState.natH));
    var W = Math.max(1, Math.round(edState.natW * scale));
    var H = Math.max(1, Math.round(edState.natH * scale));
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').drawImage(edState.img, 0, 0, W, H);
    return c;
  }

  // CRC-32 (PNG chunk checksum).
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n += 1) {
      var c = n;
      for (var k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  /* Embed a physical-resolution (pHYs) chunk so the PNG — and the PDF Cloudinary
     derives from it — open at the given DPI in Photoshop, i.e. at the patch's true
     physical size (1140px @ 300dpi = 3.8"). Without it, production had to manually
     change the resolution 150 -> 300 on every file. */
  function pngSetDpi(blob, dpi) {
    return blob.arrayBuffer().then(function (buf) {
      var data = new Uint8Array(buf);
      if (data.length < 33 || data[0] !== 0x89 || data[1] !== 0x50) return blob; // not a PNG
      var ppm = Math.round(dpi / 0.0254);            // pixels per metre
      var chunk = new Uint8Array(21);                // 4 len + 4 type + 9 data + 4 crc
      var dv = new DataView(chunk.buffer);
      dv.setUint32(0, 9);                            // data length
      chunk[4] = 0x70; chunk[5] = 0x48; chunk[6] = 0x59; chunk[7] = 0x73; // 'pHYs'
      dv.setUint32(8, ppm); dv.setUint32(12, ppm);   // x, y pixels-per-metre
      chunk[16] = 1;                                 // unit = metre
      dv.setUint32(17, crc32(chunk.subarray(4, 17))); // CRC over type + data
      // Insert right after IHDR (bytes 0..32); pHYs must precede IDAT.
      var out = new Uint8Array(data.length + 21);
      out.set(data.subarray(0, 33), 0);
      out.set(chunk, 33);
      out.set(data.subarray(33), 33 + 21);
      return new Blob([out], { type: 'image/png' });
    }).catch(function () { return blob; });
  }
  var edState = { img: null, file: null, natW: 0, natH: 0, scale: 1, rotation: 0, offsetX: 0, offsetY: 0,
                  baseScale: 1, maskW: 0, maskH: 0,
                  fit: false,          // false = fill/crop, true = contain + padded background
                  showBox: true,       // transform box overlay on/off
                  textNorm: null,      // caption position {x,y} normalized to the window (0,0 = centre)
                  textScale: 1,        // caption font-size multiplier (drag a handle to resize)
                  stretchX: 1, stretchY: 1,  // per-axis stretch (edge handles) — 1 = original proportions
                  bg: '#ffffff' };
  // Effective per-axis scale: uniform zoom × per-axis stretch × the cover baseline.
  function edSX() { return edState.baseScale * edState.scale * (edState.stretchX || 1); }
  function edSY() { return edState.baseScale * edState.scale * (edState.stretchY || 1); }

  /* Most AI patch art sits on a flat background, so sampling the border pixels
     gives us the colour to pad with — the same thing a designer would pick when
     extending the artwork by hand. */
  function detectBgColor(img) {
    try {
      var S = 48, c = document.createElement('canvas');
      c.width = S; c.height = S;
      var cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(img, 0, 0, S, S);
      var d = cx.getImageData(0, 0, S, S).data, counts = {}, best = null, bestN = 0;
      var add = function (x, y) {
        var i = (y * S + x) * 4;
        var k = [d[i], d[i + 1], d[i + 2]].map(function (v) { return Math.round(v / 16) * 16; }).join(',');
        counts[k] = (counts[k] || 0) + 1;
        if (counts[k] > bestN) { bestN = counts[k]; best = k; }
      };
      for (var x = 0; x < S; x++) { add(x, 0); add(x, S - 1); }
      for (var y = 0; y < S; y++) { add(0, y); add(S - 1, y); }
      if (!best) return '#ffffff';
      var p = best.split(',').map(Number);
      return '#' + p.map(function (v) { return ('0' + Math.min(255, v).toString(16)).slice(-2); }).join('');
    } catch (e) { return '#ffffff'; }
  }

  // Each shape's artwork-window size as a fraction of the 1200×1200 frame PNG
  // (measured from the transparent windows). Drives editor aspect + output dims.
  var WINDOW = {
    rectangle: { l: 0.0342, t: 0.2592, w: 0.9317, h: 0.4958 },
    square:   { l: 0.0367, t: 0.1317, w: 0.9267, h: 0.7358 },
    circle:    { l: 0.0383, t: 0.0383, w: 0.9233, h: 0.9233 },
    hexagon:   { l: 0.0300, t: 0.2408, w: 0.9400, h: 0.5133 }
    // pendant + any other assigned shape come from config (applyShapeCfg below).
  };
  applyShapeCfg(WINDOW, 'window');
  /* Frame PNG aspect (w/h). Hat frames are square (1200x1200) → 1. The pendant
     frame is portrait (500x950). Lets a non-square frame with an off-centre window
     (the pendant's bail sits above the window) drive the editor correctly. */
  var FRAME_ASPECT = {};   // pendant + others come from config (frame_aspect)
  applyShapeCfg(FRAME_ASPECT, 'frame_aspect');
  function frameAspect(shape) { return FRAME_ASPECT[sh(shape)] || 1; }
  /* Opaque-faced products (license plates, wallets, phone cases): the "frame" PNG
     is the solid product, not a border with a transparent window, so the artwork
     prints ON it. For these shapes the frame renders BEHIND the art (editor +
     export) instead of on top. Any shape with frame_behind:true in its config
     opts in — no per-product PNG surgery needed. */
  var FRAME_BEHIND = {};
  applyShapeCfg(FRAME_BEHIND, 'frame_behind');
  function frameBehind(shape) { return !!FRAME_BEHIND[sh(shape)]; }
  // Allow an uploaded mask to cut out openings with the frame above the artwork.
  var EDITOR_ALPHA_MASK = {};
  applyShapeCfg(EDITOR_ALPHA_MASK, 'editor_alpha_mask');
  function usesEditorAlphaMask(shape) {
    return frameBehind(shape) || EDITOR_ALPHA_MASK[sh(shape)] === true;
  }
  /* The dashed guide on each frame is the safe area: production needs artwork —
     especially text and logos — to sit inside it, or they have to nudge it by
     hand. Measured from the frames, as a fraction of the window. */
  var SAFE = {
    rectangle: { w: 0.972, h: 0.949 },
    square:   { w: 0.968, h: 0.960 },
    circle:    { w: 0.959, h: 0.959 },
    hexagon:   { w: 0.978, h: 0.959 }
    // pendant + others come from config (safe)
  };
  applyShapeCfg(SAFE, 'safe');
  function safeFor(shape) { return SAFE[sh(shape)] || SAFE.rectangle; }

  // Window aspect on screen = window-fraction ratio × the frame's own aspect.
  // For square frames (hats) frameAspect=1, so this is unchanged (win.w/win.h).
  function shapeAspect() { var win = WINDOW[sh(state.shape)] || WINDOW.rectangle; return (win.w / win.h) * frameAspect(state.shape); }

  /* Finished patch size in inches per shape (production spec). Drives the print
     file's pixel dimensions (inches × DPI) so the artwork drops into production
     at its true physical size instead of a one-size-fits-all 4" width. The
     ratios here match the WINDOW aspects above, so the on-screen crop and the
     printed file stay 1:1. */
  var PATCH_IN = {
    circle:    { w: 2.25, h: 2.25 },   // ROUND
    rectangle: { w: 3.8,  h: 2.024 },  // RECTANGLE
    square:   { w: 3.0,  h: 2.383 },  // SQUARE
    hexagon:   { w: 3.8,  h: 2.077 }   // HEX
    // pendant + others come from config (patch_in)
  };
  applyShapeCfg(PATCH_IN, 'patch_in');
  function patchSize() { return PATCH_IN[sh(state.shape)] || PATCH_IN.rectangle; }

  function computeMask() {
    var aspect = shapeAspect();
    // Keep the patch wide while giving the actual source bounds vertical room.
    // Never reshape or clamp the transform outline to the preview viewport.
    var sourceAspect = edState.natW / edState.natH;
    var turn = ((edState.rotation % 180) + 180) % 180;
    if (turn === 90) sourceAspect = 1 / sourceAspect;
    var viewAspect = sourceAspect > 0 ? Math.min(aspect, sourceAspect) : aspect;
    edStage.style.setProperty('--cl-editor-aspect', String(viewAspect));
    edStage.setAttribute('data-cl-editor-shape', sh(state.shape));
    var W = edStage.clientWidth, H = edStage.clientHeight;
    var maskW = Math.min(W * 0.86, H * 0.86 * aspect);
    var maskH = maskW / aspect;
    edState.maskW = maskW; edState.maskH = maskH;
    if (edMask) { edMask.style.width = maskW + 'px'; edMask.style.height = maskH + 'px'; }
    // Size the real frame PNG so its transparent window lines up with the mask.
    // Width and height are derived SEPARATELY from the window fractions so a
    // non-square frame (pendant) keeps its true proportions; for a square frame
    // with a correctly-measured window these are equal → identical to before.
    if (edFrame) {
      var win = WINDOW[sh(state.shape)] || WINDOW.rectangle;
      var frW = maskW / win.w;                 // frame display width  (window == maskW)
      var frH = maskH / win.h;                 // frame display height (window == maskH)
      edFrame.style.width = frW + 'px'; edFrame.style.height = frH + 'px';
      // The mask sits at stage centre; if the window isn't centred in the frame
      // (pendant's bail offsets it upward) shift the frame so its window aligns.
      // Preserve measured offsets, including small ones: the rectangle window
      // is 8.5 source pixels below centre. Snapping it exposes a bottom gap.
      var offX = 0.5 - (win.l + win.w / 2);
      var offY = 0.5 - (win.t + win.h / 2);
      edFrame.style.transform = 'translate(-50%,-50%) translate(' + (offX * frW) + 'px,' + (offY * frH) + 'px)';
      var src = currentFrameSrc();
      if (src && edFrame.getAttribute('src') !== src) edFrame.setAttribute('src', src);
    }
    // Opaque products: drop the frame BEHIND the art canvas (CSS does the z-order).
    if (edStage) edStage.classList.toggle('cl-ai-ed__stage--framebehind', frameBehind(state.shape));
    var rot = ((edState.rotation % 360) + 360) % 360;
    var iw = (rot === 90 || rot === 270) ? edState.natH : edState.natW;
    var ih = (rot === 90 || rot === 270) ? edState.natW : edState.natH;
    // Fill = cover (crops). Fit = contain within the SAFE area so nothing
    // important lands outside the dashed guide; the background pads the rest.
    var sf = safeFor(state.shape);
    edState.baseScale = edState.fit
      ? Math.min(maskW * sf.w / iw, maskH * sf.h / ih)
      : Math.max(maskW / iw, maskH / ih);
  }

  // On-screen axis-aligned extents of the (per-axis scaled, rotated) image.
  function edExtent() {
    var rot = ((edState.rotation % 360) + 360) % 360;
    var swap = (rot === 90 || rot === 270);
    var wx = edState.natW * edSX(), hy = edState.natH * edSY();
    return { ew: swap ? hy : wx, eh: swap ? wx : hy };
  }

  function clampOffset() {
    // Let the customer pan the artwork PARTIALLY OFF the window (push it up/down/
    // off-canvas), not just crop within it — previously the edge of the art
    // couldn't pass the edge of the window, so you had to zoom in first to get any
    // slack. We now allow moving the art out until only a sliver (KEEP) of it
    // remains inside the window, so it can never be dragged away completely.
    // KEEP is a fraction of the smaller of art/window in each axis, so both a big
    // (fill) and small (fit) image keep a sensible amount visible.
    var KEEP = 0.25;
    var ext = edExtent();
    var keepX = Math.min(ext.ew, edState.maskW) * KEEP;
    var keepY = Math.min(ext.eh, edState.maskH) * KEEP;
    var maxX = Math.max(0, (ext.ew + edState.maskW) / 2 - keepX);
    var maxY = Math.max(0, (ext.eh + edState.maskH) / 2 - keepY);
    edState.offsetX = Math.max(-maxX, Math.min(maxX, edState.offsetX));
    edState.offsetY = Math.max(-maxY, Math.min(maxY, edState.offsetY));
  }

  /* Bounding box of the actual SUBJECT (non-transparent, non-background pixels)
   * as fractions of the image, so the off-safe-area warning tests the visible art
   * — not the full rectangle, which for logos includes big transparent margins
   * and made the warning stick on forever. Handles transparent AND solid-colour
   * backgrounds (compares against the average corner colour). */
  function computeContentBox(img) {
    var full = { l: 0, t: 0, r: 1, b: 1 };
    try {
      var MAX = 220;
      var sc = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
      var w = Math.max(1, Math.round(img.naturalWidth * sc));
      var h = Math.max(1, Math.round(img.naturalHeight * sc));
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, w, h);
      var d = cx.getImageData(0, 0, w, h).data;
      var corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
      var br = 0, bgc = 0, bb = 0, ba = 0;
      corners.forEach(function (i) { br += d[i]; bgc += d[i + 1]; bb += d[i + 2]; ba += d[i + 3]; });
      br /= 4; bgc /= 4; bb /= 4; ba /= 4;
      var minX = w, minY = h, maxX = -1, maxY = -1, transp = 0;
      for (var y = 0; y < h; y += 1) {
        for (var x = 0; x < w; x += 1) {
          var i = (y * w + x) * 4, a = d[i + 3];
          if (a < 128) transp += 1;
          var diff = Math.abs(d[i] - br) + Math.abs(d[i + 1] - bgc) + Math.abs(d[i + 2] - bb);
          var subject = a > 40 && (ba < 40 || diff > 60);   // transparent bg → any opaque; solid bg → differs from it
          if (subject) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        }
      }
      var hasAlpha = transp > w * h * 0.01;   // >1% transparent → treat as a transparent file
      if (maxX < 0) return { l: 0, t: 0, r: 1, b: 1, hasAlpha: hasAlpha };
      return { l: minX / w, t: minY / h, r: (maxX + 1) / w, b: (maxY + 1) / h, hasAlpha: hasAlpha };
    } catch (e) { return full; }   // cross-origin taint etc. → treat whole image as subject
  }

  /* On a fresh upload, frame the SUBJECT nicely inside the dashed area — centred
   * and filling a safe fraction of the shape — so our default is "good enough"
   * even if the customer never touches it (fewer files for production to fix).
   * Only zooms IN (logos that have transparent margins); full-bleed art, which
   * already fills the frame, is left alone. Per-shape usable fractions keep the
   * subject inside the tapered shapes (circle/hexagon). */
  var USABLE = { rectangle: 0.92, square: 0.86, circle: 0.68, hexagon: 0.74 };
  applyShapeCfg(USABLE, 'usable');   // pendant + others come from config
  function autoFrameSubject() {
    if (!edState.img || !edState.maskW || !edState.contentBox || !edState.baseScale) return;
    // Only reframe TRANSPARENT logos (crop to their content). Opaque designs
    // have an intentional background/composition — leave them at the default
    // fit/fill so we don't zoom a designed badge past the patch edge.
    if (!edState.hasAlpha) return;
    var cb = edState.contentBox;
    var subjW = (cb.r - cb.l) * edState.natW, subjH = (cb.b - cb.t) * edState.natH;
    if (subjW <= 1 || subjH <= 1) return;
    var u = USABLE[sh(state.shape)] || 0.9;
    var absScale = Math.min(edState.maskW * u / subjW, edState.maskH * u / subjH);
    var rel = absScale / edState.baseScale;
    if (rel <= 1.05) return;   // subject already fills the frame — leave it
    rel = Math.min(rel, 4);
    edState.scale = rel;
    if (edZoom) edZoom.value = rel;
    var s = edState.baseScale * rel;
    edState.offsetX = -((cb.l + cb.r) / 2 - 0.5) * edState.natW * s;   // centre the subject
    edState.offsetY = -((cb.t + cb.b) / 2 - 0.5) * edState.natH * s;
    clampOffset();
  }

  // Both modes can shrink below cover: a customer who instinctively uses the
  // slider in the default Fill mode can zoom the whole image inside the dashed
  // line without discovering the Fit toggle. Gaps auto-pad — see imgCovers().
  function minZoom() { return 0.4; }

  // Does the image fully cover the window at the current scale/rotation? When it
  // doesn't, the background colour pads the gap (identically in preview + print).
  function imgCovers() {
    if (!edState.img || !edState.maskW) return true;
    var ext = edExtent();
    return ext.ew >= edState.maskW + 2 * Math.abs(edState.offsetX) - 0.5 &&
           ext.eh >= edState.maskH + 2 * Math.abs(edState.offsetY) - 0.5;
  }

  // Pad (and show the background picker) whenever the patch would otherwise have
  // transparent areas: a transparent file always needs it (its see-through parts
  // show inside the window even when its box covers), and any image that doesn't
  // fully cover the window needs it for the edge gaps.
  function needsPad() { return edState.hasAlpha || !imgCovers(); }

  // Outline measured in the 1200px square hat frame. It overlaps the
  // opaque bezel slightly so antialiasing cannot expose the checkerboard.
  var SQUARE_EDITOR_OUTLINE = [
    [600, 148], [802, 154], [1010, 174], [1086, 215], [1123, 273],
    [1150, 347], [1163, 454], [1169, 599], [1163, 744], [1150, 851],
    [1123, 925], [1086, 983], [1010, 1024], [802, 1044], [600, 1050],
    [397, 1044], [189, 1024], [113, 983], [76, 925], [49, 851],
    [36, 744], [30, 599], [36, 454], [49, 347], [76, 273],
    [113, 215], [189, 174], [397, 154]
  ];
  function usesSquareEditorOutline() {
    return builtInSquareFrame && sh(state.shape) === 'square';
  }

  function traceSquareEditorOutline(ctx, W, H) {
    var win = WINDOW.square;
    var mw = edState.maskW, mh = edState.maskH;
    ctx.beginPath();
    SQUARE_EDITOR_OUTLINE.forEach(function (point, i) {
      var x = (W - mw) / 2 + (point[0] / 1200 - win.l) * mw / win.w;
      var y = (H - mh) / 2 + (point[1] / 1200 - win.t) * mh / win.h;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.closePath();
  }

  // Trace the current shape's window path, centred at (cx,cy), size mw×mh.
  // Geometry measured from the frame PNGs' transparent windows.
  function edShapePath(ctx, cx, cy, mw, mh) {
    var shape = sh(state.shape);
    var x = cx - mw / 2, y = cy - mh / 2;
    ctx.beginPath();
    if (shape === 'circle') { ctx.ellipse(cx, cy, mw / 2, mh / 2, 0, 0, Math.PI * 2); return; }
    if (shape === 'hexagon') {
      var P = [[0.5, 0], [0, 0.35], [0, 0.65], [0.5, 1], [1, 0.65], [1, 0.35]];
      P.forEach(function (p, i) { var X = x + p[0] * mw, Y = y + p[1] * mh; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
      ctx.closePath(); return;
    }
    // rectangle / square → elliptical-corner rounded rect
    var rx = (shape === 'square' ? 0.46 : 0.05) * mw;
    var ry = (shape === 'square' ? 0.20 : 0.08) * mh;
    rx = Math.min(rx, mw / 2); ry = Math.min(ry, mh / 2);
    ctx.moveTo(x + rx, y);
    ctx.lineTo(x + mw - rx, y);
    ctx.ellipse(x + mw - rx, y + ry, rx, ry, 0, -Math.PI / 2, 0);
    ctx.lineTo(x + mw, y + mh - ry);
    ctx.ellipse(x + mw - rx, y + mh - ry, rx, ry, 0, 0, Math.PI / 2);
    ctx.lineTo(x + rx, y + mh);
    ctx.ellipse(x + rx, y + mh - ry, rx, ry, 0, Math.PI / 2, Math.PI);
    ctx.lineTo(x, y + ry);
    ctx.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, Math.PI * 1.5);
    ctx.closePath();
  }

  // Products with cutouts use their uploaded alpha mask for the actual face,
  // including mounting holes and the exact corner contour. Built-in hat masks
  // contain frame details, so keep their calibrated vector paths unchanged.
  function editorRasterMask() {
    var mask = edMasks[sh(state.shape)];
    return usesEditorAlphaMask(state.shape) && mask && mask.complete && mask.naturalWidth ? mask : null;
  }
  function applyEditorRasterMask(ctx, mask, W, H) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask, W / 2 - edState.maskW / 2, H / 2 - edState.maskH / 2, edState.maskW, edState.maskH);
    ctx.restore();
  }

  function paintImage(ctx, W, H) {
    ctx.save();
    ctx.translate(W / 2 + edState.offsetX, H / 2 + edState.offsetY);
    ctx.rotate(edState.rotation * Math.PI / 180);
    ctx.scale(edSX(), edSY());
    ctx.drawImage(edState.img, -edState.natW / 2, -edState.natH / 2, edState.natW, edState.natH);
    ctx.restore();
  }

  function edDraw() {
    if (!edState.img) return;
    var dpr = window.devicePixelRatio || 1;
    var W = edStage.clientWidth, H = edStage.clientHeight;
    edCanvas.width = W * dpr; edCanvas.height = H * dpr;
    edCanvas.style.width = W + 'px'; edCanvas.style.height = H + 'px';
    var ctx = edCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    clampOffset();
    syncModeButtons();
    if (edBgWrap) edBgWrap.hidden = false;   // Keep Background available in both Fill and Fit.
    var rasterMask = editorRasterMask();
    if (!rasterMask && usesSquareEditorOutline()) {
      ctx.save();
      traceSquareEditorOutline(ctx, W, H);
      ctx.clip();
      // Back the entire opening, including the overlap under the bezel.
      ctx.fillStyle = edState.bg;
      ctx.fillRect(0, 0, W, H);
      paintImage(ctx, W, H);
      ctx.restore();
    } else {
      ctx.save();
      if (rasterMask) {
        ctx.beginPath(); ctx.rect(W / 2 - edState.maskW / 2, H / 2 - edState.maskH / 2, edState.maskW, edState.maskH);
      } else edShapePath(ctx, W / 2, H / 2, edState.maskW, edState.maskH);
      ctx.clip();
      if (needsPad()) {
        ctx.fillStyle = edState.bg;
        ctx.fillRect(W / 2 - edState.maskW / 2, H / 2 - edState.maskH / 2, edState.maskW, edState.maskH);
      }
      paintImage(ctx, W, H);
      ctx.restore();
      if (rasterMask) applyEditorRasterMask(ctx, rasterMask, W, H);
    }
    // Paint the transform box + handles + caption box + guides on the OVERLAY
    // canvas (z-index above the frame) so the frame's opaque bezel/rivets can't
    // hide the resize corners. Falls back to the base ctx if the overlay element
    // isn't in the DOM (stale cached markup).
    var octx2 = ctx;
    if (edOverlay) {
      edOverlay.width = W * dpr; edOverlay.height = H * dpr;
      edOverlay.style.width = W + 'px'; edOverlay.style.height = H + 'px';
      octx2 = edOverlay.getContext('2d');
      octx2.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx2.clearRect(0, 0, W, H);
    }
    if (rasterMask) {
      drawEditorText(octx2, W, H);
      applyEditorRasterMask(octx2, rasterMask, W, H);
      if (edState.showBox) drawTransformBox(octx2, W, H); else edBox.handles = null;
    } else {
      if (edState.showBox) drawTransformBox(octx2, W, H); else edBox.handles = null;
      drawEditorText(octx2, W, H);
    }
    drawGuides(octx2, W, H);
    updateWarn();
  }

  /* Smart-alignment guides — a magenta centre line appears (and the object snaps)
   * when the artwork or the caption lines up with the patch centre while dragging.
   * Cleared on pointer-up. */
  var edGuide = { v: false, h: false };
  function drawGuides(ctx, W, H) {
    if (!edGuide.v && !edGuide.h) return;
    ctx.save();
    ctx.strokeStyle = '#00a0ea'; ctx.lineWidth = 1;
    if (edGuide.v) { ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke(); }
    if (edGuide.h) { ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke(); }
    ctx.restore();
  }

  /* The draggable/resizable caption inside the editor — drawn at the window
   * centre + textNorm, with a dashed selection box + corner handles (filled
   * blue, to tell them apart from the image's white handles). Geometry stored
   * in edTextBox for pointer hit-testing. */
  var edTextBox = { handles: null, cx: 0, cy: 0, hw: 0, hh: 0 };
  function drawEditorText(ctx, W, H) {
    if (!state.text) { edTextBox.handles = null; return; }
    var g = drawText(ctx, W / 2, H / 2, edState.maskW, edState.maskH);
    if (!g) { edTextBox.handles = null; return; }
    var padX = 8, padY = 6;
    var hw = g.hw + padX, hh = g.hh + padY;
    var lX = g.x - hw, rX = g.x + hw, tY = g.y - hh, bY = g.y + hh;
    edTextBox = { cx: g.x, cy: g.y, hw: hw, hh: hh, handles: [[lX, tY], [rX, tY], [rX, bY], [lX, bY]] };
    ctx.save();
    ctx.strokeStyle = '#00a0ea'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
    ctx.strokeRect(lX, tY, rX - lX, bY - tY);
    ctx.setLineDash([]); ctx.fillStyle = '#00a0ea';
    edTextBox.handles.forEach(function (p) { ctx.beginPath(); ctx.rect(p[0] - 4, p[1] - 4, 8, 8); ctx.fill(); });
    ctx.restore();
  }

  /* Photoshop-style transform box around the artwork — a rotated outline + corner
   * and edge handles around the FULL uploaded file, so the customer sees the size
   * and boundary of their file against the patch, and can drag a handle to resize.
   * Handle geometry is stored in edBox (stage px) for pointer hit-testing. */
  var edBox = { cx: 0, cy: 0, handles: null };
  function drawTransformBox(ctx, W, H) {
    if (!edState.img || !edState.maskW) { edBox.handles = null; return; }
    var sx = edSX(), sy = edSY();
    var lX = -edState.natW * sx / 2, rX = edState.natW * sx / 2;   // full uploaded-file edges
    var tY = -edState.natH * sy / 2, bY = edState.natH * sy / 2;
    var cx = W / 2 + edState.offsetX, cy = H / 2 + edState.offsetY;
    var rad = edState.rotation * Math.PI / 180, c = Math.cos(rad), sn = Math.sin(rad);
    function P(ox, oy) { return [cx + ox * c - oy * sn, cy + ox * sn + oy * c]; }
    var corners = [P(lX, tY), P(rX, tY), P(rX, bY), P(lX, bY)];
    var handles = corners.concat([P(0, tY), P(rX, 0), P(0, bY), P(lX, 0)]);
    edBox = { cx: cx, cy: cy, handles: handles };
    ctx.save();
    ctx.strokeStyle = '#00a0ea'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(corners[0][0], corners[0][1]);
    for (var i = 1; i < 4; i += 1) ctx.lineTo(corners[i][0], corners[i][1]);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    handles.forEach(function (p) {
      ctx.beginPath(); ctx.rect(p[0] - 4, p[1] - 4, 8, 8); ctx.fill(); ctx.stroke();
    });
    ctx.restore();
  }

  /* Flag when the SUBJECT extends past the dashed safe area — nudges a customer
   * who doesn't position, so production hand-fixes fewer files. Pure arithmetic
   * (the subject's rotated bounding box vs the safe rectangle, all relative to
   * the window centre) — no canvas/isPointInPath/DPR, which was unreliable and
   * left the warning stuck on. Uses the safe bounding rect (slightly lenient on
   * circle/hexagon corners, i.e. it errs toward NOT nagging). */
  function updateWarn() {
    if (!edWarn) return;
    var outside = false;
    if (edState.img && edState.maskW) {
      var sx = edSX(), sy = edSY();
      var cb = edState.contentBox || { l: 0, t: 0, r: 1, b: 1 };
      // Subject-box edges relative to the image centre (stage px).
      var lX = (cb.l - 0.5) * edState.natW * sx, rX = (cb.r - 0.5) * edState.natW * sx;
      var tY = (cb.t - 0.5) * edState.natH * sy, bY = (cb.b - 0.5) * edState.natH * sy;
      var rad = edState.rotation * Math.PI / 180, c = Math.cos(rad), sn = Math.sin(rad);
      var pts = [[lX, tY], [rX, tY], [rX, bY], [lX, bY]];
      var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (var i = 0; i < 4; i += 1) {
        var x = pts[i][0] * c - pts[i][1] * sn, y = pts[i][0] * sn + pts[i][1] * c;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      var ox = edState.offsetX, oy = edState.offsetY;   // subject offset from window centre
      var safeHW = edState.maskW * safeFor(state.shape).w / 2;
      var safeHH = edState.maskH * safeFor(state.shape).h / 2;
      var TOL = 4;
      outside = (ox + minX < -safeHW - TOL) || (ox + maxX > safeHW + TOL) ||
                (oy + minY < -safeHH - TOL) || (oy + maxY > safeHH + TOL);
    }
    edWarn.hidden = !outside;
  }

  function openEditor(isNew) {
    if (!editor) return;
    if (isNew) { edState.scale = 1; edState.rotation = 0; edState.offsetX = 0; edState.offsetY = 0; edState.stretchX = 1; edState.stretchY = 1; }
    if (edMask) edMask.setAttribute('data-shape', sh(state.shape));
    if (edZoom) edZoom.value = edState.scale;
    // Hide caption controls only for a flattened legacy design, never merely
    // because the source image came from AI.
    var textRow = (textToggle && textToggle.closest) ? textToggle.closest('.cl-ai-ed__textrow') : null;
    if (textRow) {
      textRow.hidden = !!edState.flattenedText;
      if (edState.flattenedText) textRow.style.setProperty('display', 'none', 'important');
      else textRow.style.removeProperty('display');
    }
    editor.setAttribute('data-cl-cart-edit', editBatch ? 'true' : 'false');
    ensureAiTextAction(textRow);
    var aiPanel = $('[data-cl-ai-change-text]', editor);
    if (aiPanel) {
      var aiToggle = $('[data-cl-ai-toggle-text-ai]', editor);
      if (aiToggle && aiToggle.getAttribute('aria-expanded') === 'true') aiToggle.click();
    }
    var savedTextNote = $('[data-cl-ai-saved-text-note]', editor);
    if (!savedTextNote) {
      savedTextNote = document.createElement('p'); savedTextNote.setAttribute('data-cl-ai-saved-text-note', '');
      savedTextNote.style.cssText = 'font-size:13px;line-height:1.5;color:#6b7280;margin:12px 0';
      var explanation = document.createElement('span');
      explanation.textContent = 'To change the wording, load the original image. Text placement may need adjusting.';
      savedTextNote.appendChild(explanation);
      var editTextButton = document.createElement('button');
      editTextButton.type = 'button'; editTextButton.setAttribute('data-cl-ai-edit-saved-text', '');
      editTextButton.textContent = 'Edit text';
      editTextButton.style.cssText = 'display:inline-block;margin:8px 0;padding:10px 16px;border:0;border-radius:8px;background:#009fe3;color:#fff;font:inherit;font-weight:700;cursor:pointer';
      editTextButton.addEventListener('click', function () { editSavedText(editTextButton); });
      savedTextNote.appendChild(editTextButton);
      if (textRow && textRow.parentNode) textRow.parentNode.insertBefore(savedTextNote, textRow);
    }
    var offerTextEdit = !!editBatch && !!restoredOriginalUrl && !legacyTextEditSnapshot && !!edState.flattenedText;
    savedTextNote.hidden = !offerTextEdit;
    savedTextNote.style.setProperty('display', 'none', 'important');
    var editTextButton = $('[data-cl-ai-edit-saved-text]', editor);
    if (editTextButton) {
      editTextButton.hidden = !offerTextEdit;
      editTextButton.style.display = offerTextEdit ? 'inline-block' : 'none';
      editTextButton.disabled = false; editTextButton.textContent = 'Edit text';
    }
    var placementNote = $('[data-cl-ai-text-placement-note]', editor);
    if (!placementNote) {
      placementNote = document.createElement('p'); placementNote.setAttribute('data-cl-ai-text-placement-note', '');
      placementNote.style.cssText = 'font-size:13px;line-height:1.5;color:#8a5a00;background:#fff5e6;padding:12px;border-radius:8px;margin:12px 0';
      placementNote.textContent = 'Wording and styling restored. Check placement before saving; Cancel keeps your previous design.';
      if (textRow && textRow.parentNode) textRow.parentNode.insertBefore(placementNote, textRow);
    }
    placementNote.hidden = !legacyTextEditSnapshot;
    if (legacyTextEditSnapshot) placementNote.textContent = legacyTextEditSnapshot.text
      ? 'Wording and styling restored. Check placement before saving; Cancel keeps your previous design.'
      : 'Re-enter the wording below and adjust its placement. Cancel keeps your previous design.';

    arrangeTextActions(textRow, offerTextEdit);
    syncOutlinePicker();
    // Reflect any existing caption in the modal's text controls.
    if (textToggle) textToggle.checked = !!state.text || !!legacyTextEditSnapshot;
    editor.setAttribute('data-cl-text-active', textToggle && textToggle.checked && !edState.flattenedText ? 'true' : 'false');
    if (textGroup) textGroup.hidden = !state.text && !legacyTextEditSnapshot;
    if (textInput) textInput.value = state.text || '';
    if (textFillInput) textFillInput.value = state.textFill;
    $$('[data-cl-ai-outline]').forEach(function (b) {
      var on = b.dataset.value === state.textOutline;
      b.classList.toggle('is-active', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    syncModeButtons();
    editor.hidden = false;
    editor.scrollTop = 0;
    var editorPanel = $('.cl-ai-ed__panel', editor);
    if (editorPanel) editorPanel.scrollTop = 0;
    editorBodyOverflow = document.body.style.overflow;
    editorHtmlOverflow = document.documentElement.style.overflow;
    document.body.classList.add('cl-ai-editor-open');
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () {
      computeMask();
      if (pendingEditorRestore) {
        edState.offsetX = pendingEditorRestore.normX * edState.maskW;
        edState.offsetY = pendingEditorRestore.normY * edState.maskH;
        pendingEditorRestore = null;
      } else if (isNew && sh(state.shape) !== 'licenseplate') autoFrameSubject();
      edDraw();
    });
  }
  function closeEditor() {
    if (editor) editor.hidden = true;
    document.body.classList.remove('cl-ai-editor-open');
    document.body.style.overflow = editorBodyOverflow;
    document.documentElement.style.overflow = editorHtmlOverflow;
    // The AI Studio modal owns this dataset while it is visibly open. If its
    // class is gone but the attribute survived an overlapping editor close,
    // its !important body rule would leave the product page permanently locked.
    if (!document.querySelector('.cl-wf-ai-modal.is-open')) {
      delete document.documentElement.dataset.clAiModalOpen;
    }
  }
  function cancelEditor() {
    cancelLegacyTextEdit();
    restorePendingAiArtwork();
    closeEditor();
    // "Use My Photo" temporarily hides the decision card while positioning.
    // Cancelling must restore that card; otherwise GemPages remains in the
    // decision layout with an empty left column until the page is reloaded.
    if (editorOpenedFromDecision) {
      editorOpenedFromDecision = false;
      showStep2(state.files && state.files[0]);
      document.dispatchEvent(new CustomEvent('cl:artwork-editor:cancelled', {
        bubbles: true,
        detail: { returnState: 'decision' }
      }));
    }
  }

  if (editor) {
    // Drag to pan; drag a transform-box handle to resize (scale around centre).
    var dragging = false, resizing = false, lastX = 0, lastY = 0, rzDist0 = 1, rzScale0 = 1;
    var activeEditorPointerId = null;
    var txtDragging = false, txtResizing = false, txtDist0 = 1, txtScale0 = 1;
    var stretching = false, stretchAxis = 'x';   // edge-handle non-uniform resize
    // Snap-to-centre state. We track the RAW (unsnapped) position and only "arm"
    // snapping for an axis once the object has left the centre zone — so an object
    // that starts centred moves freely instead of feeling stuck.
    var PSNAP = 7, TSNAP = 0.02;
    var rawX = 0, rawY = 0, rawTX = 0, rawTY = 0;
    var armedX = false, armedY = false, armedTX = false, armedTY = false;
    function stageXY(e) { var r = edStage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function handleHit(px, py) {
      if (!edBox.handles) return -1;
      for (var i = 0; i < edBox.handles.length; i += 1) {
        if (Math.abs(px - edBox.handles[i][0]) <= 16 && Math.abs(py - edBox.handles[i][1]) <= 16) return i;
      }
      return -1;
    }
    function textHandleHit(px, py) {
      if (!state.text || !edTextBox.handles) return -1;
      for (var i = 0; i < edTextBox.handles.length; i += 1) {
        if (Math.abs(px - edTextBox.handles[i][0]) <= 12 && Math.abs(py - edTextBox.handles[i][1]) <= 12) return i;
      }
      return -1;
    }
    function textBodyHit(px, py) {
      if (!state.text || !edTextBox.handles) return false;
      return Math.abs(px - edTextBox.cx) <= edTextBox.hw && Math.abs(py - edTextBox.cy) <= edTextBox.hh;
    }
    edStage.addEventListener('pointerdown', function (e) {
      // Ignore right/middle mouse clicks. In responsive device emulation a long
      // press can also synthesize a context click, which must never start a drag.
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.cancelable) e.preventDefault();
      activeEditorPointerId = e.pointerId;
      var p = stageXY(e);
      // Priority: text resize → text drag → image resize → image pan.
      if (textHandleHit(p[0], p[1]) >= 0) {
        txtResizing = true;
        txtDist0 = Math.hypot(p[0] - edTextBox.cx, p[1] - edTextBox.cy) || 1;
        txtScale0 = edState.textScale || 1;
      } else if (textBodyHit(p[0], p[1])) {
        txtDragging = true;
        var tn = edState.textNorm || (edState.textNorm = defaultTextNorm(sh(state.shape)));
        rawTX = tn.x; rawTY = tn.y;
        armedTX = Math.abs(rawTX) >= TSNAP; armedTY = Math.abs(rawTY) >= TSNAP;
      } else if (edState.showBox && handleHit(p[0], p[1]) >= 0) {
        var hi = handleHit(p[0], p[1]);
        if (hi < 4) {                            // corner → proportional scale
          resizing = true;
          rzDist0 = Math.hypot(p[0] - edBox.cx, p[1] - edBox.cy) || 1;
          rzScale0 = edState.scale;
        } else {                                 // edge → stretch one axis
          stretching = true;
          stretchAxis = (hi === 4 || hi === 6) ? 'y' : 'x';  // top/bottom → y, right/left → x
        }
      } else {
        dragging = true;
        rawX = edState.offsetX; rawY = edState.offsetY;
        armedX = Math.abs(rawX) >= PSNAP; armedY = Math.abs(rawY) >= PSNAP;
      }
      lastX = e.clientX; lastY = e.clientY; edStage.setPointerCapture(e.pointerId);
    });
    edStage.addEventListener('pointermove', function (e) {
      if (activeEditorPointerId !== null && e.pointerId !== activeEditorPointerId) return;
      // Safety net: if a gesture is active but no mouse button is held, the release
      // happened where we couldn't hear it (pointer left the window and was let go
      // outside). Without this, the drag/resize stays "stuck" and every subsequent
      // move keeps zooming/panning. End it the instant an un-pressed move arrives.
      if (e.pointerType === 'mouse' && e.buttons === 0 && (dragging || resizing || stretching || txtDragging || txtResizing)) { endDrag(); }
      if ((dragging || resizing || stretching || txtDragging || txtResizing) && e.cancelable) e.preventDefault();
      if (txtResizing) {
        var pt = stageXY(e);
        var dt = Math.hypot(pt[0] - edTextBox.cx, pt[1] - edTextBox.cy);
        edState.textScale = Math.max(0.3, Math.min(3, txtScale0 * (dt / txtDist0)));
        edDraw();
        return;
      }
      if (txtDragging) {
        if (!edState.textNorm) edState.textNorm = defaultTextNorm(sh(state.shape));
        rawTX += (e.clientX - lastX) / edState.maskW;
        rawTY += (e.clientY - lastY) / edState.maskH;
        if (!armedTX && Math.abs(rawTX) >= TSNAP) armedTX = true;   // arm once it leaves centre
        if (!armedTY && Math.abs(rawTY) >= TSNAP) armedTY = true;
        var tx = (armedTX && Math.abs(rawTX) < TSNAP) ? 0 : rawTX;
        var ty = (armedTY && Math.abs(rawTY) < TSNAP) ? 0 : rawTY;
        edState.textNorm.x = Math.max(-0.5, Math.min(0.5, tx));
        edState.textNorm.y = Math.max(-0.5, Math.min(0.5, ty));
        edGuide.v = Math.abs(tx) < 0.0015; edGuide.h = Math.abs(ty) < 0.0015;
        lastX = e.clientX; lastY = e.clientY; edDraw();
        return;
      }
      if (resizing) {
        var p = stageXY(e);
        var d = Math.hypot(p[0] - edBox.cx, p[1] - edBox.cy);
        edState.scale = Math.max(minZoom(), Math.min(4, rzScale0 * (d / rzDist0)));
        if (edZoom) edZoom.value = edState.scale; edDraw();
        return;
      }
      if (stretching) {   // edge handle → stretch one axis (in the image's local frame)
        var ps = stageXY(e);
        var rad = edState.rotation * Math.PI / 180, c = Math.cos(rad), sn = Math.sin(rad);
        var dx = ps[0] - edBox.cx, dy = ps[1] - edBox.cy;
        var uni = edState.baseScale * edState.scale || 1;
        if (stretchAxis === 'x') {
          var projx = Math.abs(dx * c + dy * sn);             // project onto local x
          edState.stretchX = Math.max(0.2, Math.min(5, (2 * projx / edState.natW) / uni));
        } else {
          var projy = Math.abs(-dx * sn + dy * c);            // project onto local y
          edState.stretchY = Math.max(0.2, Math.min(5, (2 * projy / edState.natH) / uni));
        }
        edDraw();
        return;
      }
      if (!dragging) {   // hover cursor hint over the various handles
        var h = stageXY(e);
        // Diagonal cursor that matches which corner is under the pointer: a corner
        // in the TL/BR direction → nwse, TR/BL → nesw. Derived from the handle's
        // position vs the box centre, so it stays right when the art is rotated.
        var cornerCur = function (hx, hy, cx, cy) {
          return ((hx - cx) * (hy - cy) >= 0) ? 'nwse-resize' : 'nesw-resize';
        };
        var th = textHandleHit(h[0], h[1]);
        var hb = edState.showBox ? handleHit(h[0], h[1]) : -1;
        edStage.style.cursor = th >= 0 ? cornerCur(edTextBox.handles[th][0], edTextBox.handles[th][1], edTextBox.cx, edTextBox.cy)
          : textBodyHit(h[0], h[1]) ? 'move'
          : hb >= 4 ? ((hb === 5 || hb === 7) ? 'ew-resize' : 'ns-resize')
          : hb >= 0 ? cornerCur(edBox.handles[hb][0], edBox.handles[hb][1], edBox.cx, edBox.cy) : 'grab';
        return;
      }
      rawX += e.clientX - lastX; rawY += e.clientY - lastY;
      if (!armedX && Math.abs(rawX) >= PSNAP) armedX = true;        // arm once it leaves centre
      if (!armedY && Math.abs(rawY) >= PSNAP) armedY = true;
      edState.offsetX = (armedX && Math.abs(rawX) < PSNAP) ? 0 : rawX;
      edState.offsetY = (armedY && Math.abs(rawY) < PSNAP) ? 0 : rawY;
      edGuide.v = Math.abs(edState.offsetX) < 0.5; edGuide.h = Math.abs(edState.offsetY) < 0.5;
      lastX = e.clientX; lastY = e.clientY; edDraw();
    });
    function endDrag() {
      dragging = resizing = txtDragging = txtResizing = stretching = false;
      var pointerId = activeEditorPointerId;
      activeEditorPointerId = null;
      if (pointerId !== null && edStage.hasPointerCapture && edStage.hasPointerCapture(pointerId)) {
        try { edStage.releasePointerCapture(pointerId); } catch (ignore) {}
      }
      if (edGuide.v || edGuide.h) { edGuide.v = edGuide.h = false; edDraw(); }   // clear guides
    }
    edStage.addEventListener('pointerup', endDrag);
    edStage.addEventListener('pointercancel', endDrag);
    edStage.addEventListener('lostpointercapture', endDrag);
    edStage.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    edStage.addEventListener('dragstart', function (e) { e.preventDefault(); });
    // Backup for a release that lands outside the stage/window (pointer capture can be
    // lost if the pointer leaves the browser) — window-level up/cancel still ends it.
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    edStage.addEventListener('wheel', function (e) {
      e.preventDefault();
      // Velocity-aware + capped: a Magic Mouse / trackpad fires a rapid stream of
      // momentum events, so a fixed per-event step compounds into abrupt jumps.
      // Small scrolls now give fine, precise scaling; each event is capped.
      var d = e.deltaY; if (e.deltaMode === 1) d *= 16;   // line units → ~px
      var factor = Math.max(0.92, Math.min(1.08, Math.exp(-d * 0.0018)));
      edState.scale = Math.max(minZoom(), Math.min(4, edState.scale * factor));
      if (edZoom) edZoom.value = edState.scale; edDraw();
    }, { passive: false });

    if (edZoom) edZoom.addEventListener('input', function () { edState.scale = parseFloat(edZoom.value); edDraw(); });
    var zoomBy = function (f) { edState.scale = Math.max(minZoom(), Math.min(4, edState.scale * f)); if (edZoom) edZoom.value = edState.scale; edDraw(); };
    on('[data-cl-ai-ed-zoom-in]', function () { zoomBy(1.1); });
    on('[data-cl-ai-ed-zoom-out]', function () { zoomBy(0.91); });
    var rotateBy = function (d) { edState.rotation += d; computeMask(); edDraw(); };
    on('[data-cl-ai-ed-rotate-l]', function () { rotateBy(-90); });
    on('[data-cl-ai-ed-rotate-r]', function () { rotateBy(90); });
    on('[data-cl-ai-ed-center]', function () { edState.offsetX = 0; edState.offsetY = 0; edDraw(); });
    on('[data-cl-ai-ed-reset]', function () { edState.scale = 1; edState.rotation = 0; edState.offsetX = 0; edState.offsetY = 0; edState.stretchX = 1; edState.stretchY = 1; if (edZoom) edZoom.value = 1; computeMask(); edDraw(); });
    $$('[data-cl-ai-ed-cancel]').forEach(function (b) { b.addEventListener('click', cancelEditor); });
    // Click-outside-to-close, but ONLY a genuine click that both starts AND ends
    // on the backdrop — so releasing a handle drag out here never discards work.
    var edBackdrop = $('[data-cl-ai-ed-backdrop]');
    if (edBackdrop) {
      var downOnBackdrop = false;
      edBackdrop.addEventListener('pointerdown', function (e) { downOnBackdrop = (e.target === edBackdrop); });
      edBackdrop.addEventListener('pointerup', function (e) { if (downOnBackdrop && e.target === edBackdrop) cancelEditor(); downOnBackdrop = false; });
    }
    on('[data-cl-ai-ed-confirm]', edConfirm);
    window.addEventListener('resize', function () { if (!editor.hidden) { computeMask(); edDraw(); } });
  }
  function on(sel, fn) { var el = $(sel); if (el) el.addEventListener('click', fn); }

  function syncModeButtons() {
    $$('[data-cl-ai-ed-mode]').forEach(function (b) {
      var mode = b.getAttribute('data-cl-ai-ed-mode');
      var active = mode === 'fill' ? !edState.fit && imgCovers() : edState.fit && edState.scale === 1 &&
        edState.stretchX === 1 && edState.stretchY === 1 && edState.offsetX === 0 && edState.offsetY === 0;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (edBgWrap) edBgWrap.hidden = false;
    if (edZoom) edZoom.min = minZoom();   // Fit unlocks shrinking below cover
  }
  $$('[data-cl-ai-ed-mode]').forEach(function (b) {
    b.addEventListener('click', function () {
      edState.fit = b.getAttribute('data-cl-ai-ed-mode') === 'fit';
      edState.offsetX = 0; edState.offsetY = 0; edState.scale = 1;
      edState.stretchX = 1; edState.stretchY = 1;
      if (edZoom) edZoom.value = 1;
      syncModeButtons(); computeMask(); edDraw();
    });
  });
  if (edBg) edBg.addEventListener('input', function () { edState.bg = edBg.value; edDraw(); });

  /* Composite the crop at print resolution, working purely in OUTPUT space. The
   * pan is stored normalised (fraction of the window) rather than in editor-stage
   * pixels, so this never depends on the stage being measured — and a later patch
   * SHAPE change can rebuild the file at the new aspect without re-opening the
   * editor. 2400px across a 4" patch = 600 DPI. */
  function buildPrintCanvas() {
    if (!edState.img) return null;
    var aspect = shapeAspect();
    var targetW = 2400;
    var targetH = Math.round(targetW / aspect);
    var rot = ((edState.rotation % 360) + 360) % 360;
    var iw = (rot === 90 || rot === 270) ? edState.natH : edState.natW;
    var ih = (rot === 90 || rot === 270) ? edState.natW : edState.natH;
    var sf = safeFor(state.shape);
    var base = edState.fit
      ? Math.min(targetW * sf.w / iw, targetH * sf.h / ih) // contain inside the safe area
      : Math.max(targetW / iw, targetH / ih);              // cover — crops to fill
    var out = document.createElement('canvas');
    out.width = targetW; out.height = targetH;
    var octx = out.getContext('2d');
    // Per-axis output scale (uniform zoom × stretch), mirroring the editor exactly.
    var sBX = base * edState.scale * (edState.stretchX || 1);
    var sBY = base * edState.scale * (edState.stretchY || 1);
    var swap = (rot === 90 || rot === 270);
    var outW = swap ? edState.natH * sBY : edState.natW * sBX;
    var outH = swap ? edState.natW * sBX : edState.natH * sBY;
    // Pad with the artwork's own background so the file is full-bleed and
    // production doesn't have to rebuild the background.
    var covers = outW >= targetW + 2 * Math.abs(edState.normX || 0) * targetW - 0.5 &&
                 outH >= targetH + 2 * Math.abs(edState.normY || 0) * targetH - 0.5;
    if (edState.hasAlpha || !covers) { octx.fillStyle = edState.bg; octx.fillRect(0, 0, targetW, targetH); }
    octx.save();
    octx.translate(targetW / 2 + (edState.normX || 0) * targetW,
                   targetH / 2 + (edState.normY || 0) * targetH);
    octx.rotate(edState.rotation * Math.PI / 180);
    octx.scale(sBX, sBY);
    octx.drawImage(edState.img, -edState.natW / 2, -edState.natH / 2, edState.natW, edState.natH);
    octx.restore();
    return out;
  }

  function revealBuilderSection(content) {
    if (!content) return;
    var panel = content.closest('.gp-accordion-item_body');
    var header = panel && panel.previousElementSibling;
    if (!header || !header.matches('.gp-accordion-item_header')) {
      content.scrollIntoView({ block: 'center' });
      return;
    }
    // GemPages removes data-show after initialization and uses inline max-height.
    var collapsed = panel.hidden || panel.style.maxHeight === '0px' ||
      panel.classList.contains('gp-hidden') || panel.getAttribute('data-show') === 'false';
    if (collapsed) header.click();
    requestAnimationFrame(function () {
      header.scrollIntoView({ block: 'center' });
    });
  }

  function edConfirm() {
    if (!edState.img) return;
    // Normalise the pan against the window so the crop is aspect-independent.
    if (edState.maskW && edState.maskH) {
      edState.normX = edState.offsetX / edState.maskW;
      edState.normY = edState.offsetY / edState.maskH;
    }
    restoredEditorState = savedEditorState(); // Commit only after the customer confirms the editor.
    legacyTextEditSnapshot = null;
    baseCanvas = buildPrintCanvas();   // text-free crop; text is layered on later
    if (!baseCanvas) return;
    editorOpenedFromDecision = false;
    pendingAiArtwork = null;
    refreshArtwork(true);
    closeEditor();
    if (pfArt && pfArt.closest('.gp-accordion-item_body')) revealBuilderSection(pfArt);
  }

  /* =====================================================================
   * OPTIONAL PATCH TEXT
   * Rendered INTO the print composite, so it flows through to the PDF and the
   * framed preview automatically. baseCanvas holds the crop without text.
   * ===================================================================== */
  var baseCanvas = null;
  var PATCH_FONT = 'CLPatchFont';
  var fontReady = false;
  (function loadPatchFont() {
    var url = root.getAttribute('data-patch-font');
    if (!url || typeof FontFace === 'undefined') return;
    try {
      var ff = new FontFace(PATCH_FONT, 'url(' + url + ')', { weight: '900' });
      ff.load().then(function (loaded) {
        document.fonts.add(loaded);
        fontReady = true;
        if (baseCanvas && state.text) refreshArtwork(true); // re-render with the real face
      }).catch(function () { /* fall back to a system bold */ });
    } catch (e) { /* ignore */ }
  })();

  function fontStack(px) {
    return '900 ' + px + 'px ' + (fontReady ? '"' + PATCH_FONT + '", ' : '') +
           '-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif';
  }

  /* How wide the patch window is at a given height, as a fraction of full width.
   * Circles and hexagons narrow towards the bottom, so text placed there has far
   * less room than the canvas width suggests — sizing against W alone overflows
   * the patch. yFrac is 0 (top) to 1 (bottom). */
  function windowWidthAt(shape, yFrac) {
    if (shape === 'circle') {
      var dy = Math.abs(yFrac - 0.5) * 2;                 // 0 centre → 1 edge
      return Math.sqrt(Math.max(0, 1 - dy * dy));         // chord of the ellipse
    }
    if (shape === 'hexagon') {                            // apex top & bottom
      if (yFrac <= 0.35) return yFrac / 0.35;
      if (yFrac >= 0.65) return (1 - yFrac) / 0.35;
      return 1;
    }
    if (shape === 'square') {                            // big elliptical corners
      var edge = yFrac < 0.2 ? yFrac / 0.2 : yFrac > 0.8 ? (1 - yFrac) / 0.2 : 1;
      return edge >= 1 ? 1 : 0.08 + 0.92 * Math.sqrt(Math.max(0, 1 - (1 - edge) * (1 - edge)));
    }
    return 1;                                             // rectangle
  }

  /* Where the text baseline sits per shape — pushed up on the shapes that taper
   * so there's usable width for it. */
  var TEXT_Y = { rectangle: 0.86, square: 0.80, circle: 0.80, hexagon: 0.75 };
  applyShapeCfg(TEXT_Y, 'text_y');   // pendant + others come from config
  // How much of the available width the text may use, per shape. Square is
  // pulled in so the caption clears the corner rivets.
  var TEXT_MAXW = { rectangle: 0.86, square: 0.62, circle: 0.86, hexagon: 0.86 };
  applyShapeCfg(TEXT_MAXW, 'text_maxw');   // pendant + others come from config

  // The caption's default anchor when text is first added (before the customer
  // drags it) — bottom-ish per shape, normalized to the window centre.
  function defaultTextNorm(shape) { return { x: 0, y: (TEXT_Y[shape] || 0.86) - 0.5 }; }

  /* Draw the caption at its stored normalized position + font scale, with a
   * contrasting outline so it stays legible over any artwork. Works in any px
   * space (editor stage or print canvas) — caller passes the window centre and
   * size. Returns geometry (centre + half-extents) for hit-testing / handles. */
  function drawText(ctx, cx, cy, winW, winH) {
    if (edState.flattenedText) return null; // Legacy saved text is already in the pixels.
    var txt = (state.text || '').trim();
    if (!txt) return null;
    var shape = sh(state.shape);
    var fill = state.textFill || '#000000';
    var outline = state.textOutline || 'none';   // 'white' | 'black' | 'none'
    if (!edState.textNorm) edState.textNorm = defaultTextNorm(shape);
    var size = Math.max(6, winH * 0.14 * (edState.textScale || 1));
    ctx.font = fontStack(size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var x = cx + edState.textNorm.x * winW;
    var y = cy + edState.textNorm.y * winH;
    var w = ctx.measureText(txt).width;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    if (outline !== 'none') {
      ctx.strokeStyle = outlineColor(outline);
      ctx.lineWidth = Math.max(2, size * 0.16);
      ctx.strokeText(txt, x, y);
    }
    ctx.fillStyle = fill;
    ctx.fillText(txt, x, y);
    ctx.restore();
    return { x: x, y: y, hw: w / 2, hh: size / 2 };
  }

  // Bake the caption into a print/preview canvas (whole canvas == the window).
  function drawPatchText(ctx, W, H) { drawText(ctx, W / 2, H / 2, W, H); }

  // Re-draw the crop at `width` with the current text baked in.
  function composeWithText(width, height) {
    if (!baseCanvas) return null;
    var h = height || Math.round(width * baseCanvas.height / baseCanvas.width);
    var c = document.createElement('canvas');
    c.width = width; c.height = h;
    var ctx = c.getContext('2d');
    ctx.drawImage(baseCanvas, 0, 0, width, h);
    drawPatchText(ctx, width, h);
    return c;
  }

  var uploadTimer = null, uploadInFlight = null;

  /* Updates the on-page preview immediately, then (debounced) rebuilds the
     print-res files and re-uploads. Typing stays responsive; the stored files
     always match what's on screen. */
  function refreshArtwork(immediate) {
    if (!baseCanvas) return;
    // Reflect reality rather than the aspect-only guess made at upload time.
    var marginSt = edState.fit ? 'pass' : 'warn';
    setResult('margins', marginSt, edState.fit ? 'Inside safe area' : 'Edges may crop');
    // Refresh the overall verdict with the positioned margin state (keeps it in
    // sync with the checklist instead of the stale aspect-ratio guess).
    setVerdict(state.qcRes || 'pass', marginSt, state.qcQuality || 'pass');
    var shown = composeWithText(900);
    if (shown) applyArtwork(shown.toDataURL('image/png'));

    var session = newUpload();
    var run = function () {
      uploadTimer = null;
      // Output at the target print DPI for THIS shape's physical size (e.g.
      // rectangle 3.8" × 300 = 1140px wide). buildPrintCanvas supersamples at
      // 2400px, so this is a high-quality downscale — and it keeps the PNG under
      // Cloudinary's 10 MB delivery cap so the PDF (same asset served as .pdf)
      // can be generated. 600 DPI (2400px) pushed circle PDFs over 10 MB.
      var size = patchSize();
      var baseW = Math.round(size.w * CL_AI_HAT.targetDpi);
      var miniPlate = sh(state.shape) === 'minilp';
      var print = composeWithText(baseW, miniPlate ? Math.round(size.h * CL_AI_HAT.targetDpi) : null);
      if (!print) { uploadArtwork(null, null, function () {}, session); return; }
      uploadInFlight = new Promise(function (resolve) {
        // The print PNG is POSTed raw to /api/upload (Vercel), which rejects request
        // bodies over ~4.5 MB. A detailed, high-DPI PNG can exceed that and 413 —
        // failing every retry and landing the order as [upload-failed] with no
        // artwork. If the PNG is over the cap, re-render the print at a smaller width
        // (a clean downscale from the 2400px supersample; preserves alpha for shaped
        // patches) until it fits, and tag the DPI to the ACTUAL pixels-per-inch so
        // production still opens it at the true physical size. Images already under
        // the cap are unchanged (dpi stays == targetDpi).
        var SAFE_UPLOAD_BYTES = 4 * 1024 * 1024;
        var fitAndUpload = function (canvas, w) {
          var framed = buildPreviewCanvas(canvas);
          safeToBlob(canvas, function (printBlob) {
            if (!printBlob) { uploadArtwork(null, null, resolve, session); return; }
            if (printBlob.size > SAFE_UPLOAD_BYTES && w > baseW * 0.45) {
              var next = Math.max(
                Math.round(baseW * 0.45),
                Math.round(w * Math.sqrt(SAFE_UPLOAD_BYTES / printBlob.size) * 0.92)
              );
              if (next < w) {
                var smaller = composeWithText(next, miniPlate ? Math.round(next * size.h / size.w) : null);
                if (smaller) { fitAndUpload(smaller, next); return; }
              }
            }
            // Tag the print file at its true DPI so it opens at the correct patch
            // size in Photoshop (no manual resize by production).
            var dpi = Math.max(72, Math.round(w / patchSize().w));
            pngSetDpi(printBlob, dpi).then(function (dpiBlob) {
              if (framed) safeToBlob(framed, function (pv) { uploadArtwork(dpiBlob, pv, resolve, session); });
              else uploadArtwork(dpiBlob, null, resolve, session);
            });
          });
        };
        fitAndUpload(print, baseW);
      });
    };
    if (immediate) run(); else uploadTimer = setTimeout(run, 900);
  }

  // Anything queued must finish before the item can be added to the cart.
  async function settleArtwork() {
    if (uploadTimer) refreshArtwork(true);
    var session = activeUpload;
    if (!session) return;
    session.submit();
    // A stalled encoder or network must never leave the CTA stuck. While the
    // customer is waiting, skip background delays and retry the print once.
    var timeout;
    var deadline = new Promise(function (resolve) {
      timeout = setTimeout(function () {
        if (!session.stopped) {
          if (session.expire) session.expire();
          else {
            state.failedPrint = '[upload-failed] artwork';
            if (propArt) propArt.value = state.failedPrint;
            state.uploadNote = 'support-call / render-timeout';
            setStatus('err', supportNotice);
            session.stop();
          }
        }
        resolve();
      }, 24000);
    });
    try {
      var pending = uploadInFlight || Promise.resolve();
      await Promise.race([session.printReady, deadline]);
      if (session !== activeUpload) return settleArtwork();
      if (!session.stopped && session.finalCheck) await Promise.race([session.finalCheck(), deadline]);
      if (!session.stopped) await Promise.race([pending, deadline]);
      if (session !== activeUpload) return settleArtwork();
    } finally {
      clearTimeout(timeout);
      session.submitting = false;
    }
  }

  // Show the composited artwork in the patch frame, hero overlay and QC thumb.
  function applyArtwork(url) {
    retireUpload();
    state.uploadNote = ""; state.failedPrint = ""; state.uploadExtras = {};
    if (actions) actions.hidden = false;      // reveal Edit / Replace
    if (pfHint) pfHint.style.display = 'none'; // hide the empty-frame hint
    if (pfArt) pfArt.style.backgroundImage = 'url("' + url + '")';
    if (patch) { patch.style.backgroundImage = 'url("' + url + '")'; patch.hidden = false; }
    if (qcThumb) qcThumb.src = url;
    if (qcPanel) qcPanel.hidden = false;
    state.localArt = url;
    state.artUrl = url; // provisional until Cloudinary returns a hosted URL
    updateSummary();
    syncBundleCTA();
  }

  /* ---- upload artwork (Cloudinary unsigned, or local fallback) ----
   * Production needs BOTH: the composite (the customer's exact crop, print-res)
   * and the untouched original (what the team opens in Photoshop). The PDF link
   * is the same composite asset — Cloudinary converts on the fly via extension. */
  function cloudinaryUpload(fileOrBlob, name, signal) {
    var fd = new FormData();
    fd.append('file', fileOrBlob, name);
    fd.append('upload_preset', CL_AI_HAT.uploadPreset);
    return fetch('https://api.cloudinary.com/v1_1/' + CL_AI_HAT.cloudName + '/image/upload', { method: 'POST', signal: signal, body: fd })
      .then(function (r) {
        if (!r.ok) throw new Error('http-' + r.status);
        return r.json().catch(function () { throw new Error('invalid-response'); });
      })
      .then(function (res) { if (res && res.secure_url) return res.secure_url; throw new Error('invalid-url'); });
  }

  /* Cloudflare R2 upload — POSTs the RAW blob bytes to our Vercel /api/upload
   * route (metadata rides in headers, no multipart to parse server-side). The
   * endpoint PutObject's it to R2 and returns { url }; for kind 'print' it also
   * writes the matching '.pdf' sibling so the extension-swap PDF link keeps
   * working. Returns a plain URL string — drop-in with cloudinaryUpload. */
  function cloudflareUpload(fileOrBlob, name, kind, signal) {
    return fetch(CL_AI_HAT.cloudflareUploadUrl, {
      method: 'POST', signal: signal,
      headers: {
        'Content-Type': (fileOrBlob && fileOrBlob.type) || 'application/octet-stream',
        'X-Upload-Kind': kind || 'print',
        'X-Upload-Name': encodeURIComponent(name || 'artwork')
      },
      body: fileOrBlob
    })
      .then(function (r) {
        if (!r.ok) throw new Error('http-' + r.status);
        return r.json().catch(function () { throw new Error('invalid-response'); });
      })
      .then(function (res) { if (res && res.url) return res.url; throw new Error('invalid-url'); });
  }

  /* Single dispatch point — both backends share the (blob, name) -> Promise<url>
   * contract, so the rest of the code never cares which provider is live. */
  function providerUpload(fileOrBlob, name, kind, signal) {
    return CL_AI_HAT.storage === 'cloudflare'
      ? cloudflareUpload(fileOrBlob, name, kind, signal)
      : cloudinaryUpload(fileOrBlob, name, signal);
  }

  // One recovery session per rendered design. Old requests may never publish
  // their results into a newer design, even when a cart edit reuses the editor.
  var activeUpload = null;
  var supportNotice = 'Your image didn’t upload. You can still order. Our support team will call you to request the image.';

  function retireUpload() {
    if (uploadTimer) clearTimeout(uploadTimer);
    uploadTimer = null;
    if (activeUpload) activeUpload.stop();
    activeUpload = null;
    uploadInFlight = null;
  }

  function newUpload() {
    retireUpload();
    var session = { stopped: false, submitting: false, waits: new Set(), requests: new Set() };
    session.printReady = new Promise(function (resolve) { session.ready = resolve; });
    activeUpload = session;
    state.failedPrint = '';
    state.uploadNote = '';
    state.uploadExtras = {};
    [propArt, propOrig, propPreview, propPdf].forEach(function (el) { if (el) el.value = ''; });
    if (uploadStatus) uploadStatus.setAttribute('role', 'status');
    function wake() { Array.from(session.waits).forEach(function (resume) { resume(); }); }
    function online() {
      wake();
      if (session.retryPrint) session.retryPrint();
    }
    session.stop = function () {
      session.stopped = true;
      session.ready();
      window.removeEventListener('online', online);
      wake();
      session.requests.forEach(function (cancel) { cancel(); });
    };
    session.submit = function () {
      session.submitting = true;
      wake();
    };
    session.wait = function (ms) {
      return new Promise(function (resolve) {
        function resume() {
          clearTimeout(timer);
          session.waits.delete(resume);
          resolve();
        }
        var timer = setTimeout(resume, ms);
        session.waits.add(resume);
      });
    };
    window.addEventListener('online', online);
    return session;
  }

  function uploadDiagnostics() {
    var extras = state.uploadExtras || {};
    return [state.uploadNote, extras.original && 'original ' + extras.original,
      extras.preview && 'preview ' + extras.preview].filter(Boolean).join(' / ');
  }

  function uploadArtwork(printBlob, previewBlob, done, session) {
    if (session.stopped) { done(); return; }
    var source = edState.file;
    var origName = (source && source.name) || 'artwork';
    var shape = String(state.shape || 'shape').toLowerCase().replace(/[^a-z0-9]+/g, '') || 'shape';
    var stamp = Date.now();
    var attempts = 0, reason = '', failed = false;
    var delays = [1000, 3000, 5000, 10000];
    function record(kind, code, attempt) {
      // Keep diagnostics free of filenames, artwork URLs and customer details.
      console.warn('[CityLocs artwork]', kind, code, attempt);
      if (kind === 'print') reason = code;
      else state.uploadExtras[kind] = code;
    }
    function fallback(code) {
      if (session.stopped) return;
      failed = true;
      state.artUrl = state.localArt;
      state.failedPrint = '[upload-failed] ' + origName;
      if (propArt) propArt.value = state.failedPrint;
      state.uploadNote = 'support-call / ' + code + ' / attempts ' + attempts;
      setStatus('err', supportNotice);
    }
    if (!storageReady() || !printBlob || !printBlob.size) {
      var code = storageReady() ? 'render' : 'storage';
      record('print', code, 0);
      fallback(code);
      session.stop();
      done();
      return;
    }
    setStatus('ok', 'Uploading…');

    function send(blob, kind, suffix, limit) {
      var name = filePrefix + '-' + shape + '-' + kind + '-' + stamp + suffix;
      return new Promise(function (resolve, reject) {
        var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = setTimeout(function () { cancel('timeout'); }, limit);
        function cancel(code) {
          reject(new Error(code || 'cancelled'));
          if (ctrl) ctrl.abort();
        }
        session.requests.add(cancel);
        Promise.resolve().then(function () {
          if (session.stopped) throw new Error('cancelled');
          return providerUpload(blob, name, kind, ctrl && ctrl.signal);
        }).then(function (url) {
          if (!/^https:\/\/[^/\s]+\/[^\s]+$/i.test(url)) throw new Error('invalid-url');
          resolve(url);
        }).catch(reject).finally(function () {
          clearTimeout(timer);
          session.requests.delete(cancel);
        });
      });
    }

    async function transfer(blob, kind, suffix, final) {
      if (!blob) return '';
      var print = kind === 'print';
      var retries = final ? 0 : print ? delays.length : 2;
      for (var i = 0; i <= retries && !session.stopped; i++) {
        if (print) attempts++;
        try {
          var url = await send(blob, kind, suffix, final ? 8000 : print ? 15000 : 20000);
          if (!print && !session.stopped) delete state.uploadExtras[kind];
          return url;
        } catch (err) {
          if (session.stopped) return '';
          var code = /^(http-\d{3}|timeout|invalid-url|invalid-response)$/.test(err && err.message) ? err.message : 'network';
          record(kind, code, print ? attempts : i + 1);
          var permanent = /^http-4/.test(code) && !/^http-(408|425|429)$/.test(code);
          if (i === retries || (print && session.submitting) || permanent) break;
          if (print) setStatus('warn', 'Retrying your upload. You can keep customizing.');
          await session.wait(delays[i]);
          if (print && session.submitting) break;
        }
      }
      return '';
    }

    async function original() {
      var url = await transfer(source, 'original', '-' + origName);
      if (url || !source || session.stopped || typeof buildOriginalFallbackCanvas !== 'function') return url;
      try {
        var canvas = buildOriginalFallbackCanvas();
        if (!canvas) return '';
        var jpeg = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', 0.92); });
        return transfer(jpeg, 'original', '-fallback.jpg');
      } catch (_) { return ''; }
    }
    function publish(url) {
      if (session.stopped) return;
      if (!url) { fallback(reason || 'network'); return; }
      failed = false;
      state.failedPrint = '';
      state.artUrl = url;
      if (propArt) propArt.value = url;
      if (propPdf) propPdf.value = url.replace(/\.(png|jpe?g|webp)$/i, '.pdf');
      state.uploadNote = reason ? 'recovered / ' + reason + ' / attempts ' + attempts : '';
      setStatus('ok', '✓ Artwork uploaded');
    }
    var retrying = null;
    function lastChance() {
      if (!failed || session.stopped) return Promise.resolve();
      if (!retrying) {
        setStatus('warn', 'Retrying your upload…');
        retrying = transfer(printBlob, 'print', '.png', true).then(publish).finally(function () {
          retrying = null;
        });
      }
      return retrying;
    }
    session.finalCheck = lastChance;
    session.retryPrint = function () {
      if (!failed) return;
      if (!session.submitting && !session.reconnected) {
        session.reconnected = true;
        lastChance();
      }
    };
    // Publish the print as soon as it succeeds. Missing extras cannot discard it.
    var printJob = transfer(printBlob, 'print', '.png').then(publish).finally(session.ready);
    var originalJob = original().then(function (url) {
      if (!session.stopped && propOrig) propOrig.value = url;
    });
    var previewJob = transfer(previewBlob, 'preview', '.png').then(function (url) {
      if (!session.stopped && propPreview) propPreview.value = url;
    });
    Promise.allSettled([printJob, originalJob, previewJob]).then(done);
    session.expire = function () {
      if (!/^https:\/\//i.test(state.artUrl || '')) fallback(reason || 'timeout');
      session.stop();
    };
  }

  /* ---- client-side print-quality scoring ---- */
  function runQualityCheck(file, w, h) {
    // Effective DPI = smaller of the two axis resolutions against the patch size.
    var size = patchSize();
    var dpiW = w / size.w;
    var dpiH = h / size.h;
    var dpi = Math.min(dpiW, dpiH);

    // Resolution score out of 100 (caps at 100 once target DPI is met).
    var resScore = Math.max(0, Math.min(100, Math.round((dpi / CL_AI_HAT.targetDpi) * 100)));
    setResult('resolution', resScore >= 60 ? 'pass' : (resScore >= 40 ? 'warn' : 'fail'), resScore + '/100');

    // Safe margins — compare the upload's aspect ratio to this shape's patch aspect.
    var targetAspect = size.w / size.h;
    var aspect = w / h;
    var aspectDelta = Math.abs(aspect - targetAspect) / targetAspect;
    var marginState = aspectDelta <= 0.18 ? 'pass' : (aspectDelta <= 0.4 ? 'warn' : 'fail');
    setResult('margins', marginState, marginState === 'pass' ? 'Good' : (marginState === 'warn' ? 'Check crop' : 'Wrong ratio'));

    // Print quality band from DPI.
    var qState = dpi >= 250 ? 'pass' : (dpi >= 150 ? 'warn' : 'fail');
    setResult('quality', qState, qState === 'pass' ? 'Excellent' : (qState === 'warn' ? 'Good' : 'Low'));

    // File type.
    var ext = (file.type.split('/')[1] || '').toUpperCase().replace('JPEG', 'JPG');
    setResult('filetype', 'pass', ext);

    state.score = 'Resolution ' + resScore + '/100 · ' + Math.round(dpi) + ' DPI · ' +
                  (marginState === 'pass' ? 'margins ok' : 'margins ' + marginState);
    if (propScore) propScore.value = state.score;

    // Remember the resolution/quality inputs so re-positioning can refresh the
    // overall verdict with the POSITIONED margin state — not the initial
    // aspect-ratio guess (which otherwise left the verdict stale + contradictory).
    state.qcRes = resState(resScore);
    state.qcQuality = qState;
    setVerdict(state.qcRes, marginState, qState);
  }

  /* Overall READY / USABLE / LOW verdict. Cause-aware: a resolution problem and a
     placement problem get different titles + guidance (fixes the "checklist all
     green but verdict says LOW QUALITY" contradiction). */
  function setVerdict(resSt, marginSt, qSt) {
    if (!qcVerdict) return;
    var states = [resSt, marginSt, qSt];
    var worst = states.indexOf('fail') > -1 ? 'fail' : states.indexOf('warn') > -1 ? 'warn' : 'pass';
    var resProblem = resSt !== 'pass' || qSt !== 'pass';
    qcVerdict.hidden = false;
    qcVerdict.classList.toggle('is-warn', worst !== 'pass');
    var vt = $('[data-cl-ai-qc-verdict-title]', qcVerdict);
    var vx = $('[data-cl-ai-qc-verdict-text]', qcVerdict);
    if (worst === 'pass') {
      if (vt) vt.textContent = 'READY TO PRINT!';
      if (vx) vx.textContent = "Your artwork looks great. Add to cart when you're ready.";
    } else if (worst === 'warn') {
      if (vt) vt.textContent = 'GOOD TO GO — JUST A HEADS-UP';
      if (vx) vx.textContent = resProblem
        ? 'This will print fine. A higher-resolution image would look even sharper.'
        : 'This will print — just make sure nothing important sits outside the dashed guide.';
    } else {
      if (vt) vt.textContent = resProblem ? 'LOW QUALITY' : 'CHECK YOUR CROP';
      if (vx) vx.textContent = resProblem
        ? 'This image is too low-resolution for a crisp patch. Try a larger image.'
        : 'Part of your artwork may be cut off — reposition it inside the dashed guide.';
    }
  }
  function resState(score) { return score >= 60 ? 'pass' : (score >= 40 ? 'warn' : 'fail'); }
  function setResult(key, kind, text) {
    var dot = $('[data-cl-ai-qc-dot="' + key + '"]');
    var val = $('[data-cl-ai-qc-' + key + ']');
    if (dot) dot.className = 'cl-ai-b__qc-dot is-' + kind;
    if (val) val.textContent = text;
  }

  /* =====================================================================
   * STEP 3 — options
   * ===================================================================== */
  function bindRadioGroup(selector, onPick) {
    $$(selector).forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$(selector).forEach(function (b) { b.classList.remove('is-active'); b.setAttribute('aria-checked', 'false'); });
        btn.classList.add('is-active'); btn.setAttribute('aria-checked', 'true');
        onPick(btn.dataset.value, btn);
      });
    });
  }

  // The product's Colour values are prefixed with the style ("Snapback Black") by
  // design. Strip that prefix for DISPLAY only — the variant value, cart line and
  // order still carry the full original string.
  var STYLE_VALUES = $$('[data-cl-ai-style]').map(function (b) { return b.dataset.value; });
  function displayColor(val) {
    var s = String(val || '');
    for (var i = 0; i < STYLE_VALUES.length; i++) {
      var pre = STYLE_VALUES[i] + ' ';
      if (s.indexOf(pre) === 0) return s.slice(pre.length);
    }
    return s;
  }
  function applyColorLabels() {
    $$('[data-cl-ai-color]').forEach(function (b) {
      var d = displayColor(b.dataset.value);
      b.setAttribute('title', d);
      b.setAttribute('aria-label', d);
      var img = b.querySelector('img'); if (img) img.setAttribute('alt', d);
    });
    var lbl = $('[data-cl-ai-color-label]');
    if (lbl && state.color) lbl.textContent = displayColor(state.color);
  }

  // Show only the colours that actually exist for the selected style, and mark
  // sold-out ones. If the current colour isn't offered in the new style, move the
  // selection to the first colour that is.
  function filterColorsForStyle() {
    var si = data.styleOptionIndex, ci = data.colorOptionIndex;
    if (!variants.length || !si || !ci) return;
    var btns = $$('[data-cl-ai-color]');
    var firstValid = null, currentValid = false;
    btns.forEach(function (b) {
      var color = b.dataset.value;
      var match = variants.filter(function (v) {
        return variantMatchesShape(v) && v['option' + si] === state.style && v['option' + ci] === color;
      });
      var exists = match.length > 0;
      b.hidden = !exists;
      if (!exists) return;
      var avail = match.some(function (v) { return v.available; });
      b.classList.toggle('is-unavailable', !avail);
      if (!firstValid) firstValid = b;
      if (color === state.color) currentValid = true;
    });
    if (!currentValid && firstValid) {
      btns.forEach(function (b) { b.classList.remove('is-active'); b.setAttribute('aria-checked', 'false'); });
      firstValid.classList.add('is-active'); firstValid.setAttribute('aria-checked', 'true');
      state.color = firstValid.dataset.value;
      var clbl = $('[data-cl-ai-color-label]'); if (clbl) clbl.textContent = displayColor(state.color);
      if (galMain && firstValid.dataset.swatchImg) galMain.src = firstValid.dataset.swatchImg;
    }
  }

  bindRadioGroup('[data-cl-ai-style]', function (val) {
    state.style = val;
    var lbl = $('[data-cl-ai-style-label]'); if (lbl) lbl.textContent = val;
    filterColorsForStyle();
    applyColorLabels();
    renderThumbs();      // rail follows the style's colours
    syncActiveThumb();
    resolveVariant();
    renderGrid();        // rebuild the quantity grid for this style (qtySel persists)
  });
  bindRadioGroup('[data-cl-ai-color]', function (val, btn) {
    state.color = val;
    var lbl = $('[data-cl-ai-color-label]'); if (lbl) lbl.textContent = displayColor(val);
    // Swap the hero image to this colour's variant image, if we have one.
    if (galMain && btn && btn.dataset.swatchImg) galMain.src = btn.dataset.swatchImg;
    syncActiveThumb();
    resolveVariant();
  });
  bindRadioGroup('[data-cl-ai-shape]', function (val) {
    state.shape = val;
    syncArtworkHatChoices();
    var sl = sh(val);
    var prop = $('[data-cl-ai-prop-shape]'); if (prop) prop.value = val;
    if (patch) patch.setAttribute('data-shape', sl);            // hero overlay
    if (patchframe) patchframe.setAttribute('data-shape', sl);  // Step-2 patch frame
    syncPrompt();                                               // Step-1 size guidance
    setPatchMask();
    applyConfigPreviewGeometry();
    if (editor && !editor.hidden) { edMask.setAttribute('data-shape', sl); computeMask(); edDraw(); }
    // A different shape means a different window aspect — rebuild the print file
    // so the stored artwork always matches the selected patch.
    if (baseCanvas && edState.img) { baseCanvas = buildPrintCanvas(); refreshArtwork(true); }
  });
  // For CONFIG-DRIVEN shapes (geometry from the metaobject, not the hand-tuned CSS),
  // drive the static preview from the config so NO per-shape CSS is ever needed for a
  // new product: set the container aspect from the frame, un-hide the matching frame
  // (frames are display:none by default, un-hidden by CSS only for the known shapes),
  // and position the preview art window from the config window fractions. Guarded to
  // config shapes, so the hat's hand-tuned cropped CSS stays untouched.
  var cfgSlugs = {}; for (var _ck in cfgShapes) { if (Object.prototype.hasOwnProperty.call(cfgShapes, _ck)) cfgSlugs[sh(_ck)] = 1; }
  function applyConfigPreviewGeometry() {
    if (!patchframe) return;
    var shape = sh(state.shape);
    if (!cfgSlugs[shape]) return;
    var win = WINDOW[shape]; if (!win) return;
    // Only pin an inline aspect-ratio when the config explicitly declares one
    // (e.g. pendant). Otherwise leave it to the per-shape CSS crop rule
    // (.cl-ai-pf[data-shape="…"]) — writing frameAspect()'s ||1 fallback inline
    // would force a square box and beat that crop (inline > stylesheet), which
    // stretched the rectangle frame PNG with its stitch borders showing.
    if (FRAME_ASPECT[shape]) patchframe.style.aspectRatio = String(FRAME_ASPECT[shape]);
    else patchframe.style.removeProperty('aspect-ratio');
    var fr = patchframe.querySelector('.cl-ai-pf__frame[data-frame="' + shape + '"]');
    if (fr) {
      fr.style.setProperty('display', 'block', 'important');
      // Opaque products: frame (the product) sits BEHIND the art (z-index:1) so the
      // design shows on its face; patches keep the frame on top (CSS z-index:2).
      if (frameBehind(shape)) fr.style.setProperty('z-index', '0'); else fr.style.removeProperty('z-index');
    }
    if (pfArt) {
      pfArt.style.left = (win.l * 100) + '%'; pfArt.style.top = (win.t * 100) + '%';
      pfArt.style.width = (win.w * 100) + '%'; pfArt.style.height = (win.h * 100) + '%';
    }
  }
  applyConfigPreviewGeometry();

  setPatchMask(); // initial

  // Map Style/Color selection to a Shopify variant id.
  var variantIdInput = $('[data-cl-ai-variant-id]');
  var ctaPrice = $('[data-cl-ai-cta-price]');
  function resolveVariant() {
    if (!variants.length) return; // no product yet → keep server default
    var si = data.styleOptionIndex, ci = data.colorOptionIndex;
    var match = variants.filter(function (v) {
      var okStyle = !state.style || !si || v['option' + si] === state.style;
      var okColor = !state.color || !ci || v['option' + ci] === state.color;
      return variantMatchesShape(v) && okStyle && okColor;
    });
    var chosen = match.filter(function (v) { return v.available; })[0] || match[0] || variants[0];
    if (chosen) {
      if (variantIdInput) variantIdInput.value = chosen.id;
      if (ctaPrice) ctaPrice.textContent = formatMoney(chosen.price);
      if (SIMPLE) updateTotals();
    }
  }
  /* =====================================================================
   * Colour × quantity grid — one line item per colour, all sharing the same
   * artwork. Mirrors the Custom Hat's "choose colours & quantities" selector.
   * qtySel (variantId → qty) persists across style tabs so a single order can
   * mix styles + colours. Rows are built from the style-filtered swatch buttons.
   * ===================================================================== */
  var qtySel = {};
  var gridEl = $('[data-cl-ai-grid]');
  // SIMPLE mode = single-variant product with no colour×qty grid (e.g. pendant):
  // add one line for the resolved variant instead of iterating the grid.
  var SIMPLE = !gridEl;
  var summaryQty = $('[data-cl-order-qty-input]');
  var summaryMinus = $('[data-cl-order-qty-minus]');
  var summaryPlus = $('[data-cl-order-qty-plus]');
  var simpleQtyEl = $('[data-cl-ai-simple-qty]') || (SIMPLE ? summaryQty : null);
  function simpleQty() {
    var n = parseInt(simpleQtyEl && simpleQtyEl.value, 10);
    return Number.isSafeInteger(n) && n > 0 ? n : 1;
  }
  function setSimpleQty(n) {
    if (simpleQtyEl) simpleQtyEl.value = Number.isSafeInteger(n) && n > 0 ? n : 1;
    if (SIMPLE && summaryQty && summaryQty !== simpleQtyEl) summaryQty.value = simpleQty();
    updateTotals();
  }
  (function () {
    var minus = $('[data-cl-ai-simple-minus]'), plus = $('[data-cl-ai-simple-plus]');
    if (minus) minus.addEventListener('click', function () { setSimpleQty(simpleQty() - 1); });
    if (plus) plus.addEventListener('click', function () { setSimpleQty(simpleQty() + 1); });
    if (SIMPLE && summaryMinus) summaryMinus.addEventListener('click', function () { setSimpleQty(simpleQty() - 1); });
    if (SIMPLE && summaryPlus) summaryPlus.addEventListener('click', function () { setSimpleQty(simpleQty() + 1); });
    var inputs = new Set([simpleQtyEl, SIMPLE ? summaryQty : null]);
    inputs.forEach(function (input) {
      if (!input) return;
      input.addEventListener('input', function () {
        if (input !== simpleQtyEl) simpleQtyEl.value = input.value;
        updateTotals();
      });
      input.addEventListener('blur', function () {
        setSimpleQty(simpleQty());
        input.value = simpleQty();
      });
    });
  })();
  var ctaLabelEl = $('[data-cl-ai-cta-label]');
  var ctaDefaultLabel = ctaLabelEl ? ctaLabelEl.textContent : 'ADD TO CART';

  function variantFor(style, color) {
    var si = data.styleOptionIndex, ci = data.colorOptionIndex;
    var match = variants.filter(function (v) {
      return variantMatchesShape(v) && (!si || v['option' + si] === style) && (!ci || v['option' + ci] === color);
    });
    return match.filter(function (v) { return v.available; })[0] || match[0] || null;
  }
  function basePrice() {
    var p = null;
    variants.forEach(function (v) { if (variantMatchesShape(v) && (p == null || v.price < p)) p = v.price; });
    return p || 0;
  }
  function totalQty() { var t = 0; Object.keys(qtySel).forEach(function (k) { t += qtySel[k]; }); return t; }

  var priceQtyEl = $('[data-cl-ai-price-qty]'), priceUnitEl = $('[data-cl-ai-price-unit]'),
      priceNextEl = $('[data-cl-ai-price-next]'), priceSubEl = $('[data-cl-ai-price-sub]');

  // Live "YOUR CUSTOMIZATION" recap for the bundle summary block. The hooks only
  // exist when cl-customizer-bundle-summary is on the page; a no-op otherwise.
  function updateSummary() {
    updateOrderSummary();
    var dEl = $('[data-cl-ai-summary-design]');
    if (dEl) {
      if (pendingAiArtwork && pendingAiArtwork.detail.styleName) dEl.textContent = 'AI · ' + pendingAiArtwork.detail.styleName;
      else if (!edState.img && !state.artUrl) dEl.textContent = 'Add your design above';
      else if (state.aiSource) dEl.textContent = (lastAiDetail && lastAiDetail.styleName) ? ('AI · ' + lastAiDetail.styleName) : 'AI design';
      else dEl.textContent = 'Your uploaded design';
    }
    var details = $('[data-cl-ai-summary-details]');
    if (details) {
      var shapeLabel = $('[data-cl-ai-summary-shape]', details);
      if (shapeLabel) shapeLabel.textContent = state.shape || 'Rectangle';
      var art = $('[data-cl-ai-summary-art]', details), artRow = $('[data-cl-ai-summary-art-row]', details);
      var src = pendingAiArtwork ? pendingAiArtwork.detail.imageUrl :
        state.localArt || state.artUrl || (edState.img && edState.img.src);
      if (dEl && shapeLabel) dEl.textContent = src ? (state.aiSource ? 'AI Enhanced' : 'Original Photo') : 'Add your design above';
      if (art) {
        art.hidden = !src;
        if (src && art.getAttribute('src') !== src) art.src = src;
        else if (!src) art.removeAttribute('src');
      }
      if (artRow) artRow.hidden = !src;
    }
    var promptRow = $('[data-cl-ai-summary-prompt-row]');
    var promptText = $('[data-cl-ai-summary-prompt]');
    if (promptRow && promptText) {
      var selectedDesign = pendingAiArtwork ? pendingAiArtwork.detail : state.aiSource ? lastAiDetail : null;
      var customerPrompt = (selectedDesign?.customerPrompt || '').trim();
      promptText.textContent = customerPrompt;
      promptRow.hidden = !customerPrompt;
    }
    var tRow = $('[data-cl-ai-summary-text-row]'), tEl = $('[data-cl-ai-summary-text]');
    if (tRow && tEl) {
      if (state.text) { tEl.textContent = state.text; tRow.hidden = false; }
      else { tEl.textContent = ''; tRow.hidden = true; }
    }
  }

  function updateOrderSummary() {
    var card = $('[data-cl-order-summary]'); if (!card) return;
    var selected = variants.filter(function (v) { return (qtySel && qtySel[v.id] || 0) > 0; });
    var styles = [];
    selected.forEach(function (v) { var name = v['option' + data.styleOptionIndex]; if (name && styles.indexOf(name) < 0) styles.push(name); });
    var style = $('[data-cl-order-style]', card), shape = $('[data-cl-order-shape]', card);
    if (style) style.closest('.cl-order-summary__row').hidden = SIMPLE && !data.styleOptionIndex;
    var quantityLabel = $('[data-cl-order-quantity-label]', card);
    var quantitySuffix = $('[data-cl-order-quantity-suffix]', card);
    var shapeLabel = $('[data-cl-order-shape-label]', card);
    if (quantityLabel) quantityLabel.textContent = SIMPLE ? 'Quantity' : 'Colors & Qty';
    if (quantitySuffix) quantitySuffix.hidden = SIMPLE;
    if (shapeLabel) shapeLabel.textContent = SIMPLE ? 'Shape' : 'Patch Shape';
    if (style) style.textContent = styles.length ? styles.join(', ') : (state.style || 'Choose a style');
    if (shape) shape.textContent = state.shape || 'Choose a shape';
    var design = $('[data-cl-order-design]', card), art = $('[data-cl-order-art]', card);
    var src = state.localArt || state.artUrl || (edState.img && edState.img.src);
    if (design) design.textContent = src ? (state.aiSource ? 'AI Enhanced' : 'Original Photo') : 'Add your design';
    if (art) { art.hidden = !src; if (src && art.getAttribute('src') !== src) art.src = src; }
    var colors = $('[data-cl-order-colors]', card);
    if (colors) {
      colors.hidden = SIMPLE;
      colors.textContent = '';
      selected.forEach(function (v) {
        var li = document.createElement('li');
        var name = displayColor(v['option' + data.colorOptionIndex] || v.title || 'Selected hat');
        if (styles.length > 1) name = v['option' + data.styleOptionIndex] + ' — ' + name;
        li.textContent = qtySel[v.id] + ' × ' + name; colors.appendChild(li);
      });
      if (!selected.length) { var empty = document.createElement('li'); empty.textContent = 'No hats selected'; colors.appendChild(empty); }
    }
    var slot = $('[data-cl-order-cta]', card), button = $('[data-cl-ai-cta]');
    var form = button && button.closest('form');
    if (slot && form && form.parentNode !== slot) slot.appendChild(form);
  }

  function updateTotals() {
    updateOrderSummary();
    // Simple products order the resolved variant directly; hat-grid tiers do
    // not determine their price or quantity.
    if (SIMPLE) {
      var variantId = (variantIdInput && variantIdInput.value) || (variants[0] && variants[0].id);
      var variant = variants.filter(function (v) { return String(v.id) === String(variantId); })[0];
      var quantity = simpleQty(), price = variant ? variant.price : basePrice();
      if (priceQtyEl) priceQtyEl.textContent = quantity;
      if (summaryQty) {
        if (document.activeElement !== summaryQty) summaryQty.value = quantity;
        summaryQty.closest('[data-cl-order-qty-stepper]').hidden = false;
        $('[data-cl-order-qty-static]').hidden = true;
        if (summaryMinus) summaryMinus.disabled = quantity <= 1;
        if (summaryPlus) summaryPlus.disabled = quantity >= Number.MAX_SAFE_INTEGER;
      }
      if (priceUnitEl) priceUnitEl.textContent = formatMoney(price);
      if (priceSubEl) priceSubEl.textContent = formatMoney(price * quantity);
      if (ctaPrice) ctaPrice.textContent = formatMoney(price * quantity);
      if (priceNextEl) {
        priceNextEl.textContent = '';
        var savings = priceNextEl.closest('.cl-order-summary__savings');
        if (savings) savings.hidden = true;
      }
      return;
    }
    var q = totalQty();
    var base = basePrice();                                  // cents
    var idx = tierIndex(q);
    var unit = q > 0 ? (base - TIER_OFF[idx] * 100) : 0;     // discounted unit price, cents
    var sub = unit * q;                                      // discounted subtotal, cents
    var orderCard = $('[data-cl-order-summary]');
    if (ctaPrice) ctaPrice.textContent = formatMoney(q ? sub : (orderCard ? 0 : base));
    var lbl = $('[data-cl-ai-cta-label]');
    if (lbl) lbl.textContent = orderCard ? ('Add to Cart' + (q ? ' – ' + q + ' Hat' + (q === 1 ? '' : 's') : '')) : (q ? (ctaDefaultLabel + ' · ' + q + ' hat' + (q === 1 ? '' : 's')) : ctaDefaultLabel);
    // Live "buy more, save more" summary
    if (priceQtyEl) priceQtyEl.textContent = q;
    if (priceUnitEl) priceUnitEl.textContent = formatMoney(unit);
    if (priceSubEl) priceSubEl.textContent = formatMoney(sub);
    if (priceNextEl) {
      if (idx >= TIER_QTYS.length - 1) {
        priceNextEl.textContent = 'You saved ' + formatMoney(TIER_OFF[TIER_OFF.length - 1] * 100) + ' per hat!';
      } else {
        var toNext = TIER_QTYS[idx + 1] - q;
        var nextUnit = (base - TIER_OFF[idx + 1] * 100) / 100;
        priceNextEl.textContent = 'Add ' + toNext + ' more hat' + (toNext === 1 ? '' : 's') + ' to get them at ' + formatMoney(Math.round(nextUnit * 100)) + ' each!';
      }
    }
  }

  function setRowQty(vid, n) {
    n = Math.max(0, Math.min(999, parseInt(n, 10) || 0));
    if (n) qtySel[vid] = n; else delete qtySel[vid];
    var row = gridEl && gridEl.querySelector('[data-vid="' + vid + '"]');
    if (row) { var inp = row.querySelector('[data-cl-ai-grid-qty]'); if (inp && document.activeElement !== inp) inp.value = n; }
    updateTotals();
  }

  function renderGrid() {
    if (!gridEl) return;
    // One row per colour offered in the current style — reuse the style-filtered
    // swatch buttons (they already carry the per-colour image + availability).
    var swatches = $$('[data-cl-ai-color]').filter(function (b) { return !b.hidden; });
    var html = swatches.map(function (b) {
      var v = variantFor(state.style, b.dataset.value);
      // The quantity picker is an ordering surface, so unavailable variants add
      // noise without providing an action. Keep them in the variant data layer,
      // but omit their rows until Shopify reports them available again.
      if (!v || !v.available) return '';
      var disp = displayColor(b.dataset.value);
      var img = b.dataset.swatchImg;
      var qv = qtySel[v.id] || 0;
      return '<div class="cl-ai-b__row" data-cl-ai-row data-vid="' + v.id + '">' +
        '<button type="button" class="cl-ai-b__row-hat" data-cl-ai-image-open data-image="' + esc(img || '') + '" data-label="' + esc(disp) + '" aria-label="View larger image of ' + esc(disp) + '">' +
          (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '') +
        '</button>' +
        '<div class="cl-ai-b__row-name">' + esc(disp) + '</div>' +
        '<div class="cl-ai-b__row-qty">' +
          '<button type="button" class="cl-ai-b__qty-btn" data-cl-ai-grid-minus aria-label="Decrease ' + esc(disp) + '">−</button>' +
          '<input type="text" class="cl-ai-b__qty-input" inputmode="numeric" value="' + qv + '" data-cl-ai-grid-qty aria-label="' + esc(disp) + ' quantity">' +
          '<button type="button" class="cl-ai-b__qty-btn" data-cl-ai-grid-plus aria-label="Increase ' + esc(disp) + '">+</button>' +
        '</div>' +
      '</div>';
    }).join('');
    gridEl.innerHTML = html;
    updateTotals();
  }

  if (gridEl) {
    gridEl.addEventListener('click', function (e) {
      var row = e.target.closest ? e.target.closest('[data-cl-ai-row]') : null; if (!row) return;
      var vid = row.dataset.vid, cur = qtySel[vid] || 0;
      if (e.target.closest('[data-cl-ai-grid-plus]')) setRowQty(vid, cur + 1);
      else if (e.target.closest('[data-cl-ai-grid-minus]')) setRowQty(vid, cur - 1);
    });
    gridEl.addEventListener('input', function (e) {
      var inp = e.target.closest ? e.target.closest('[data-cl-ai-grid-qty]') : null; if (!inp) return;
      var row = inp.closest('[data-cl-ai-row]'); if (!row) return;
      var digits = inp.value.replace(/[^0-9]/g, ''); if (digits !== inp.value) inp.value = digits;
      setRowQty(row.dataset.vid, digits);
    });
  }

  /* Hat thumbnail lightbox. */
  var imgbox = $('[data-cl-ai-imgbox]');
  var imgboxImage = $('[data-cl-ai-imgbox-image]');
  var imgboxTitle = $('[data-cl-ai-imgbox-title]');
  var imgboxLastFocus = null;
  var imgboxBodyOverflow = '';

  function closeImgbox() {
    if (!imgbox || imgbox.hidden) return;
    imgbox.hidden = true;
    document.body.style.overflow = imgboxBodyOverflow;
    if (imgboxImage) { imgboxImage.src = ''; imgboxImage.alt = ''; }
    if (imgboxLastFocus && imgboxLastFocus.focus) imgboxLastFocus.focus();
  }
  function openImgbox(btn) {
    if (!imgbox || !imgboxImage || !btn || !btn.dataset.image) return;
    imgboxLastFocus = btn;
    imgboxImage.src = btn.dataset.image;
    imgboxImage.alt = btn.dataset.label || 'Hat';
    if (imgboxTitle) imgboxTitle.textContent = btn.dataset.label || '';
    imgboxBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    imgbox.hidden = false;
    var close = $('[data-cl-ai-imgbox-close]', imgbox);
    if (close) close.focus();
  }
  document.addEventListener('click', function (e) {
    var opener = e.target && e.target.closest ? e.target.closest('[data-cl-ai-image-open]') : null;
    if (opener) { e.preventDefault(); openImgbox(opener); }
  });
  if (imgbox) {
    $$('[data-cl-ai-imgbox-close]', imgbox).forEach(function (btn) {
      btn.addEventListener('click', function (e) { e.preventDefault(); closeImgbox(); });
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && imgbox && !imgbox.hidden) closeImgbox();
  });

  syncPrompt();           // initial — size guidance for the default shape
  filterColorsForStyle(); // initial — hide colours not offered in the default style
  applyColorLabels();     // strip style prefix from swatch tooltips + the label
  renderThumbs();         // build the rail from the current style's colours
  syncActiveThumb();
  resolveVariant();
  if (SIMPLE) {
    updateTotals();
    if (variantIdInput) variantIdInput.addEventListener('change', updateTotals);
  }
  renderGrid();           // build the colour × quantity grid for the default style

  /* optional patch text — typing re-renders the preview instantly and (debounced)
     rebuilds + re-uploads the print files so the stored artwork always matches. */
  var textToggle = $('[data-cl-ai-text-toggle]');
  var textGroup = $('[data-cl-ai-text-group]');
  var textInput = $('[data-cl-ai-text]');
  var countEl = $('[data-cl-ai-count]');
  var propText = $('[data-cl-ai-prop-text]');
  var propTextColor = $('[data-cl-ai-prop-textcolor]');
  var textFillInput = $('[data-cl-ai-text-fill]');

  function syncText() {
    var on = textToggle ? textToggle.checked : false;
    if (editor) editor.setAttribute('data-cl-text-active', on && !edState.flattenedText ? 'true' : 'false');
    state.text = on && textInput ? textInput.value.trim() : '';
    if (propText) propText.value = state.text;
    updateSummary();
    if (propTextColor) propTextColor.value = state.text ? state.textFill : '';
    if (countEl && textInput) countEl.textContent = String(textInput.value.length);
    // First time text is added, drop it at the shape's default spot so it's visible.
    if (state.text && !edState.textNorm) edState.textNorm = defaultTextNorm(sh(state.shape));
    // Editing happens INSIDE the modal: redraw live there (cheap, no upload).
    // The finished text is baked on "Use this image" (edConfirm → refreshArtwork).
    if (editor && !editor.hidden) edDraw();
    else refreshArtwork();     // fallback (editor closed): debounced re-upload
  }

  if (textToggle && textGroup) {
    textToggle.addEventListener('change', function () {
      textGroup.hidden = !textToggle.checked;
      if (textToggle.checked && textInput) textInput.focus();
      syncText();
    });
  }
  if (textInput) textInput.addEventListener('input', syncText);

  // Full colour picker for the text fill.
  if (textFillInput) textFillInput.addEventListener('input', function () { state.textFill = textFillInput.value; syncText(); });

  // Outline: White / Black / None.
  $$('[data-cl-ai-outline]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      $$('[data-cl-ai-outline]').forEach(function (b) { b.classList.remove('is-active'); b.setAttribute('aria-checked', 'false'); });
      btn.classList.add('is-active'); btn.setAttribute('aria-checked', 'true');
      state.textOutline = btn.dataset.value;
      syncOutlinePicker(); syncText();
    });
  });

  /* =====================================================================
   * AI STUDIO BRIDGE — receive a generated image from Omar's studio.
   * The widget fires `cl:ai-image:selected` on document with the final,
   * full-res, CORS-safe Shopify Files URL. We fetch it as a blob (a blob
   * object URL is same-origin, so the canvas stays untainted and exportable),
   * run it through the SAME ingest as an upload, flag it AI-sourced (no manual
   * text), and record provenance line-item properties.
   * ===================================================================== */
  var propAiGen    = $('[data-cl-ai-prop-aigen]');
  var propAiPrompt = $('[data-cl-ai-prop-aiprompt]');
  var propAiStyle  = $('[data-cl-ai-prop-aistyle]');
  var propAiAspect = $('[data-cl-ai-prop-aiaspect]');
  function setAiProps(d) {
    if (propAiGen)    propAiGen.value    = d.generationId || '';
    if (propAiPrompt) propAiPrompt.value = d.prompt || '';
    if (propAiStyle)  propAiStyle.value  = d.styleName || '';
    if (propAiAspect) propAiAspect.value = d.aspectRatio || '';
  }
  function clearAiProps() {
    [propAiGen, propAiPrompt, propAiStyle, propAiAspect].forEach(function (p) { if (p) p.value = ''; });
  }
  function restorePendingAiArtwork() {
    if (!pendingAiArtwork) return;
    var previous = pendingAiArtwork.previous;
    pendingAiArtwork = null;
    Object.assign(edState, previous.editor);
    state.text = previous.text;
    if (propText) propText.value = previous.text;
    if (propTextColor) propTextColor.value = previous.text ? state.textFill : '';
    state.aiSource = previous.isAi;
    lastAiDetail = previous.detail;
    if (lastAiDetail) setAiProps(lastAiDetail); else clearAiProps();
    updateSummary();
    syncBundleCTA();
  }
  function onAiImageSelected(e) {
    // The same CustomEvent object can reach us on both document and window
    // (a document dispatch bubbles up to window); handle it once.
    if (e.__clHandled) return; e.__clHandled = true;
    var d = (e && e.detail) || {};
    if (!d.imageUrl) return;
    // "Use as-is" hand-off: the studio returns the customer's ORIGINAL photo with
    // source:'upload' (or isAi:false) — load it as a plain upload (keep the text
    // option, write no AI provenance). Anything else is a generated AI design.
    // Default is AI so an event with no flag keeps today's generated-image behavior.
    var isAi = !(d.source === 'upload' || d.isAi === false);
    var caption = pendingEnhanceCaption;
    var selection;
    if (mixAndMatch && isAi) {
      selection = pendingAiArtwork = {
        detail: d,
        previous: pendingAiArtwork ? pendingAiArtwork.previous : {
          editor: Object.assign({}, edState), isAi: state.aiSource, detail: lastAiDetail, text: state.text
        }
      };
      updateSummary();
      syncBundleCTA();
    }
    lastAiDetail = isAi ? d : null;
    setStatus('', isAi ? 'Loading your AI design…' : 'Loading your photo…');
    // AI-generated R2 images require the same CORS-safe reader as cart artwork.
    restoredFileFromUrls([d.imageUrl])
      .then(function (blob) {
        if (selection && selection !== pendingAiArtwork) return;
        var type = /^image\/(png|jpe?g|webp)$/i.test(blob.type) ? blob.type : 'image/jpeg';
        var ext = type.indexOf('png') > -1 ? 'png' : type.indexOf('webp') > -1 ? 'webp' : 'jpg';
        handleFile(new File([blob], (filePrefix || (isAi ? 'ai-design' : 'photo')) + '.' + ext, { type: type }), isAi, caption, false, selection);
        if (pendingEnhanceCaption === caption) pendingEnhanceCaption = null;
      })
      .catch(function () {
        if (selection && selection !== pendingAiArtwork) return;
        restorePendingAiArtwork();
        setStatus('err', 'Could not load the image. Please try again, or upload a file.');
      });
  }
  // Listen on BOTH document and window — the studio currently dispatches on
  // window; listening on both makes the handshake robust either way.
  document.addEventListener('cl:ai-image:selected', onAiImageSelected);
  window.addEventListener('cl:ai-image:selected', onAiImageSelected);

  /* Quantity is now per-colour in the grid above (see renderGrid / qtySel). */

  /* =====================================================================
   * ADD TO CART  (mirrors cl-fixed-bundle.js: POST /cart/add.js, open drawer)
   * ===================================================================== */
  function setCta(disabled, labelText) {
    var cta = $('[data-cl-ai-cta]'); if (!cta) return;
    if (mixAndMatch) {
      cartBusy = disabled;
      syncBundleCTA(disabled ? labelText : null);
      return;
    }
    cta.disabled = disabled;
    // Fixed bundles have no quantity-grid redraw to replace Preparing/Adding.
    // Restore the normal label and totals explicitly when leaving the busy state.
    if (!disabled && labelText == null) {
      updateTotals();
      if (editBatch) labelText = 'Update cart';
      else if (SIMPLE) labelText = ctaDefaultLabel;
    }
    if (labelText != null) { var l = $('[data-cl-ai-cta-label]', cta); if (l) l.textContent = labelText; }
  }
  var mixAndMatch = !!document.querySelector('[data-cl-hat-engine="artwork"]');

  function syncBundleCTA(busyLabel) {
    if (!mixAndMatch) return;
    var cta = $('[data-cl-ai-cta]');
    if (!cta) return;
    var label = $('[data-cl-ai-cta-label]', cta);
    if (cartBusy && busyLabel == null) return;
    var hatsReady = window.CLBundleHatChoices?.complete();
    var next = !state.artUrl ? 'Add Your Artwork' : !hatsReady ? 'Continue to Hat Selection' : '';
    cta.disabled = cartBusy || !!pendingAiArtwork;
    cta.classList.toggle('cl-aibsum__cta--guide', !cartBusy && (!!next || !!pendingAiArtwork));
    if (label) label.textContent = busyLabel || (pendingAiArtwork ? 'Confirm Your Artwork' :
      next || (editBatch ? 'Update cart' : ctaDefaultLabel));
  }

  var artworkCatalogHandles = {
    rectangle: 'image-hat-rectangle-combined',
    square: 'image-hat-square-combined',
    circle: 'image-hat-circle-combined',
    hexagon: 'image-hat-hexagon-combined'
  };
  var artworkCatalogRequests = {};
  var activeArtworkCatalog = '';

  function syncArtworkHatChoices() {
    if (!mixAndMatch || !window.CLBundleHatChoices) return;
    var handle = artworkCatalogHandles[sh(state.shape)];
    if (handle && handle === activeArtworkCatalog) return;
    activeArtworkCatalog = handle;
    if (handle && !artworkCatalogRequests[handle]) {
      var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
      artworkCatalogRequests[handle] = fetch(root + 'products/' + handle + '.js')
        .then(function (response) {
          if (!response.ok) throw new Error('Hat catalog unavailable');
          return response.json();
        }).catch(function (error) {
          delete artworkCatalogRequests[handle];
          if (activeArtworkCatalog === handle) activeArtworkCatalog = '';
          throw error;
        });
    }
    window.CLBundleHatChoices.setDesign(handle ? artworkCatalogRequests[handle] : null);
  }

  function addToCart(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }

    if (mixAndMatch) {
      if (cartBusy || pendingAiArtwork) return;
      if (!state.artUrl) {
        revealBuilderSection(drop);
        return;
      }
      if (!window.CLBundleHatChoices?.complete()) {
        revealBuilderSection($('[data-cl-hat-engine="artwork"]'));
        return;
      }
    }

    // Require artwork before ordering.
    if (!state.artUrl) {
      setStatus('err', 'Please upload your artwork first.');
      if (drop) drop.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    // Require at least one colour with a quantity (grid products only).
    if (!SIMPLE && !totalQty()) {
      setStatus('err', 'Please choose a quantity for at least one colour.');
      if (gridEl) gridEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    var hatProperties;
    if (mixAndMatch) {
      if (!SIMPLE || !window.CLBundleHatChoices) {
        setStatus('err', 'Hat choices could not load. Please reload and try again.');
        return;
      }
      if (editBatch && editLineKeys.length !== 1) {
        setStatus('err', 'We could not load this bundle. Please reopen it from your cart.');
        return;
      }
      hatProperties = window.CLBundleHatChoices.properties();
      if (!hatProperties) return;
    }
    var shapeAtSubmit = state.shape;
    setCta(true, 'Preparing…');

    // A debounced text re-render may still be queued/in-flight — the cart must
    // carry the finished files, never a stale pre-text version.
    settleArtwork().then(function () {
      if (hatProperties && shapeAtSubmit !== state.shape) throw new Error('Patch shape changed before saving');
      var props = {
        'Patch Shape': state.shape,                                   // which InDesign template
        '_Artwork Print': state.failedPrint || (propArt && propArt.value) || state.artUrl, // customer's exact crop, 300 DPI (1200px)
        '_Quality Score': state.score || ''
      };
      // Group id shared by every line from this one add-to-cart (one artwork across
      // the selected colours). Lets edit-in-cart find and replace the whole batch.
      // Hidden from the customer (leading underscore). See CART-EDIT-RECOVERY-SCOPE.md.
      var editorSettings = restoredEditorState;
      if (editorSettings) props['_Artwork Editor'] = JSON.stringify(editorSettings);
      props['_cl_batch'] = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      if (uploadDiagnostics()) props['_Artwork Upload'] = uploadDiagnostics();
      if (propOrig && propOrig.value) props['_Artwork Original'] = propOrig.value; // for Photoshop
      if (propPdf && propPdf.value) props['_Artwork PDF'] = propPdf.value;
      if (propPreview && propPreview.value) props['_Artwork Preview'] = propPreview.value; // framed patch visual
      if (state.aiSource) {                   // AI-studio provenance (set by the bridge)
        // All `_`-prefixed so they're hidden from the customer (cart/checkout)
        // but kept on the order for provenance (admin + exports).
        if (propAiGen && propAiGen.value) props['_AI Generation ID'] = propAiGen.value;
        if (lastAiDetail?.customerPrompt) props['_AI Customer Prompt'] = lastAiDetail.customerPrompt;
        if (propAiPrompt && propAiPrompt.value) props['_AI Prompt'] = propAiPrompt.value;
        if (propAiStyle && propAiStyle.value) props['_AI Style'] = propAiStyle.value;
        if (propAiAspect && propAiAspect.value) props['_AI Aspect Ratio'] = propAiAspect.value;
      }
      if (state.text) { // Save captions independently of AI image provenance.
        props['Custom Text'] = state.text;
        props['Text Color'] = state.textFill;
        props['Text Outline'] = state.textOutline;
      }
      // Bundle parent line: tell the cart transform how many of each component to
      // make (3 components x 2 = the 6-hat pack). Non-bundle products skip this.
      if (bundleMultiplier > 0) props['_component_multiplier'] = String(bundleMultiplier);
      // SIMPLE: one line for the single resolved variant. Otherwise one line item
      // per selected colour — all share the same artwork. The tag-based bulk
      // discount then applies cart-wide across every line.
      var items;
      if (SIMPLE) {
        var vid = (variantIdInput && variantIdInput.value) || (variants[0] && variants[0].id);
        items = [{ id: vid, quantity: simpleQty(), properties: props }];
      } else {
        items = Object.keys(qtySel).filter(function (k) { return qtySel[k] > 0; })
          .map(function (k) { return { id: k, quantity: qtySel[k], properties: props }; });
      }
      if (hatProperties) {
        Object.assign(props, hatProperties);
        if (editBatch) {
          props._cl_batch = editBatch;
          setCta(true, 'Updating…');
          return fetch('/cart/change.js', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ id: editLineKeys[0], quantity: items[0].quantity, properties: props })
          });
        }
      }
      setCta(true, editBatch ? 'Updating…' : 'Adding…');
      // Edit mode: REPLACE — zero out the original batch lines first, then add the
      // new config, so "Update cart" doesn't duplicate the order.
      var pre = (editBatch && editLineKeys.length)
        ? fetch('/cart/update.js', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ updates: editLineKeys.reduce(function (u, k) { u[k] = 0; return u; }, {}) }) })
        : Promise.resolve();
      return pre.then(function () {
        return fetch('/cart/add.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: items })
        });
      });
    }).then(function (r) {
      if (!r.ok) throw new Error('add failed');
      if (!SIMPLE) { qtySel = {}; renderGrid(); }  // clear the batch so re-clicking can't duplicate it
      // Finished an edit: drop the edit state so the next click is a normal add.
      if (editBatch) {
        editBatch = ''; editLineKeys = [];
        var bn = $('[data-cl-ai-edit-banner]'); if (bn && bn.parentNode) bn.parentNode.removeChild(bn);
        try { history.replaceState(null, '', window.location.pathname); } catch (e) {}
      }
      setCta(false);
      if (window.AMP_API && typeof window.AMP_API.OPEN_CART === 'function') {
        window.AMP_API.OPEN_CART();
      } else {
        window.location.href = '/cart';
      }
    }).catch(function () {
      setCta(false);
      alert('Sorry — we couldn’t add your hat. Please try again.');
    });
  }

  // Capture-phase delegation survives any app that clones the ATC button.
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-cl-ai-cta]') : null;
    if (btn) addToCart(e);
  }, true);
  document.addEventListener('submit', function (e) {
    if (e.target && e.target.id === 'cl-ai-hat-form') addToCart(e);
  }, true);

  // ── Edit-in-cart restore (Phase 2) ─────────────────────────────────────────
  // ?cl_edit=<batch> on the product URL = the customer clicked "Edit design" in
  // the cart. Read /cart.js, find that batch's lines, and rebuild the page:
  // quantities, shape, and the artwork (re-opened in the editor). We remember the
  // line keys so Phase 3 can REPLACE them on save. See CART-EDIT-RECOVERY-SCOPE.md.
  var editBatch = (function () { try { return new URLSearchParams(window.location.search).get('cl_edit') || ''; } catch (e) { return ''; } })();
  var editLineKeys = [];   // used by the replace-on-save step (Phase 3)
  // ?cl_reorder=<id> = the customer clicked "Reorder" on the CityLocs reorder page.
  // That page saved the chosen past design in localStorage ('clReorder', 2h TTL).
  // We reuse the edit-in-cart restore below to pre-load it, but as a NEW add: no
  // cart lines are looked up or replaced, quantities stay for the customer to pick.
  // Inert unless the param AND a fresh, valid payload are present.
  var reorderData = (function () {
    try {
      var id = new URLSearchParams(window.location.search).get('cl_reorder');
      if (!id || editBatch) return null;
      var j = JSON.parse(window.localStorage.getItem('clReorder') || 'null');
      if (!j || j.id !== id || !j.design || !/^https:\/\//.test(j.design.print || '')) return null;
      if (!(Date.now() - j.at < 2 * 3600 * 1000)) return null;
      return j;
    } catch (e) { return null; }
  })();
  function reorderLine(d) {
    var ai = d.ai || {};
    return { key: '', variant_id: 0, quantity: 0, properties: {
      'Patch Shape': d.shape || '', '_Artwork Print': d.print || '', '_Artwork Original': d.original || '',
      '_Artwork PDF': d.pdf || '', '_Artwork Preview': d.preview || '', '_Artwork Editor': d.editor || '',
      'Custom Text': d.text || '', 'Text Color': d.textColor || '',
      '_AI Generation ID': ai.generationId || '', '_AI Prompt': ai.prompt || '',
      '_AI Style': ai.style || '', '_AI Aspect Ratio': ai.aspect || ''
    } };
  }
  function showEditBanner(n, text) {
    if ($('[data-cl-ai-edit-banner]')) return;
    // Anchor to the first VISIBLE customizer block (root [data-cl-ai-builder] is the
    // hidden config holder in the split layout).
    var dz = $('[data-cl-ai-drop]');
    var anchor = $('[data-cl-ai-step2]') || (dz && dz.closest('.cl-ai__step, .cl-ai--block, .cl-ai')) || $('[data-cl-ai-preview]');
    // Reorder only: on the split layout those anchors can sit in a hidden GemPages
    // cell (0x0), so the banner would be invisible. Fall back to the colour grid / CTA.
    if (text && (!anchor || !anchor.getBoundingClientRect().width)) anchor = $('[data-cl-ai-grid]') || $('[data-cl-ai-cta]') || anchor;
    if (!anchor || !anchor.parentNode) return;
    var b = document.createElement('div');
    b.setAttribute('data-cl-ai-edit-banner', '');
    b.setAttribute('role', 'status');
    b.style.cssText = 'margin:0 0 14px;padding:12px 16px;border-radius:10px;background:#eef4fb;border:1px solid #bcdcff;color:#15528f;font-size:14px;font-weight:600';
    b.textContent = text || ('Editing your cart item (' + n + ' hat' + (n === 1 ? '' : 's') + '). Make your changes, then "Update cart".');
    anchor.parentNode.insertBefore(b, anchor);
    // Reorder only: on phones the design loads far below the page hero, so bring the notice into view.
    if (text) {
      b.style.scrollMarginTop = '96px';
      var touched = false, mark = function () { touched = true; };
      window.addEventListener('touchstart', mark, { once: true, passive: true });
      window.addEventListener('wheel', mark, { once: true, passive: true });
      var goToNotice = function () { if (!touched && b.isConnected) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      setTimeout(goToNotice, 700);
      setTimeout(goToNotice, 2400);
    }
  }
  function restoreFromCart() {
    (reorderData ? Promise.resolve({ items: [reorderLine(reorderData.design)] })
      : fetch('/cart.js', { credentials: 'same-origin' }).then(function (r) { return r.json(); }))
      .then(function (cart) {
        var lines = (cart.items || []).filter(function (it) {
          return reorderData || (it.properties && it.properties._cl_batch === editBatch);
        });
        if (!lines.length) return;
        if (!reorderData) editLineKeys = lines.map(function (l) { return l.key; });
        var p0 = lines[0].properties || {};
        restoredEditorState = parseEditorState(p0['_Artwork Editor']);
        restoredOriginalUrl = p0['_Artwork Original'] || '';
        restoredPrintUrl = p0['_Artwork Print'] || '';
        state.text = p0['Custom Text'] || (restoredEditorState && restoredEditorState.text) || '';
        restoredHasText = !!state.text.trim();
        state.textFill = p0['Text Color'] || (restoredEditorState && restoredEditorState.textFill) || '#000000';
        state.textOutline = p0['Text Outline'] || (restoredEditorState && restoredEditorState.textOutline) || 'none';
        if (propText) propText.value = state.text;
        if (propTextColor) propTextColor.value = state.text ? state.textFill : '';

        // Shape — click the matching shape control so state + UI stay in sync.
        if (p0['Patch Shape']) {
          var sb = $('[data-cl-ai-shape][data-value="' + p0['Patch Shape'] + '"]');
          if (sb) sb.click();
          else {
            state.shape = p0['Patch Shape'];
            syncArtworkHatChoices();
          }
        }
        if (mixAndMatch && !reorderData) {
          var restoreHats = function () { window.CLBundleHatChoices.restore(p0); };
          if (window.CLBundleHatChoices) restoreHats();
          else document.addEventListener('cl:bundle-hats-ready', restoreHats, { once: true });
        }
        // Quantities (not for a reorder: the customer picks their hats fresh).
        if (reorderData) {
          showEditBanner(0, 'Reordering your design' + (reorderData.orderName ? ' from order ' + reorderData.orderName : '') + '. Choose your ' + (/^image-hat/.test((reorderData.design && reorderData.design.handle) || '') ? 'hats' : 'options') + ', then add to cart.');
        } else {
          if (!SIMPLE) {
            qtySel = {};
            lines.forEach(function (l) { qtySel[String(l.variant_id)] = l.quantity; });
            renderGrid(); updateTotals();
          } else { setSimpleQty(lines[0].quantity); }
          showEditBanner(lines.reduce(function (s, l) { return s + l.quantity; }, 0));
          setCta(false, 'Update cart');
        }
        // Preserve AI provenance when a generated design is reopened and moved.
        // Otherwise re-ingesting the saved image would treat it as a new manual
        // upload and clear these order-production properties.
        if (p0['_AI Generation ID'] || p0['_AI Prompt'] || p0['_AI Style'] || p0['_AI Aspect Ratio']) {
          state.aiSource = true;
          lastAiDetail = {
            generationId: p0['_AI Generation ID'] || '',
            customerPrompt: p0['_AI Customer Prompt'] || '',
            prompt: p0['_AI Prompt'] || '',
            styleName: p0['_AI Style'] || '',
            aspectRatio: p0['_AI Aspect Ratio'] || ''
          };
          setAiProps(lastAiDetail);
        }
        // Artwork — DISPLAY the saved design without fetching it. applyArtwork sets
        // it as a background-image (cross-origin images display without CORS), so this
        // works even before R2 has CORS. We carry the saved URLs on the hidden inputs
        // so "Update cart" reuses the exact same artwork; only a real Replace/Edit
        // needs a new upload. Skip obvious non-images (upload-failed/local-preview).
        var printArt = p0['_Artwork Print'] || '';
        if (printArt && !/^\s*\[(upload-failed|local-preview)\]/i.test(printArt)) {
          applyArtwork(printArt);
          if (propArt) propArt.value = printArt;
          if (propOrig && p0['_Artwork Original']) propOrig.value = p0['_Artwork Original'];
          if (propPdf && p0['_Artwork PDF']) propPdf.value = p0['_Artwork PDF'];
          if (propPreview && p0['_Artwork Preview']) propPreview.value = p0['_Artwork Preview'];
          state.artUrl = printArt;
          // Prefer the uncropped original for a new AI enhancement, then fall
          // back to the saved print image. De-duplicate in case both URLs match.
          restoredEnhanceUrls = [p0['_Artwork Original'] || '', printArt].filter(function (url, i, all) {
            return url && !/^\s*\[(upload-failed|local-preview)\]/i.test(url) && all.indexOf(url) === i;
          });
          restoredFilePromise = null;
          syncBundleCTA();
          if (document.querySelector('[data-cl-guided-artwork-bundle]') && pfArt) {
            // Wait for the guided accordion to initialize before opening Preview.
            var showRestoredPreview = function () {
              requestAnimationFrame(function () { revealBuilderSection(pfArt); });
            };
            if (document.readyState === 'loading') {
              document.addEventListener('DOMContentLoaded', showRestoredPreview, { once: true });
            } else {
              showRestoredPreview();
            }
          }
        }
      })
      .catch(function () {});
  }
  if (mixAndMatch) {
    if (window.CLBundleHatChoices) syncArtworkHatChoices();
    else document.addEventListener('cl:bundle-hats-ready', syncArtworkHatChoices, { once: true });
    document.addEventListener('cl:bundle-hats-ready', function () { syncBundleCTA(); });
    document.addEventListener('cl:bundle-hats-change', function () { syncBundleCTA(); });
    syncBundleCTA();
  }
  if (editBatch || reorderData) restoreFromCart();
})();
