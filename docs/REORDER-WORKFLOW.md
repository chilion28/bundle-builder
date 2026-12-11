# Custom-image reorder (built 2026-12-09, LIVE)

Customer enters order # + checkout email -> sees that order's designs -> "Reorder" opens the hat page with the
artwork pre-loaded (qty empty, normal Add to Cart, new line) -> checkout. No staff work.

Pieces (all additive / inert until enabled):
1. Dashboard repo `api/reorder.js`, `lib/reorder.js`, middleware exemption (commit 89d3e8e). Read-only; Origin-gated;
   generic not-found; fail-closed rate limits (per IP 20/h, per order# 6/h); returns no email/price.
2. Theme NEW files: sections/cl-reorder.liquid, assets/cl-reorder.js|css, templates/page.cl-reorder.json.
3. Engine edit (the only change to an existing live file): `assets/cl-ai-hat-ai.js`, gated on `?cl_reorder=` + a fresh
   localStorage 'clReorder' payload. Patch = docs/reorder-engine-patch.diff (against LIVE as of 2026-12-09).
   Full file = docs/cl-ai-hat-ai.REORDER-based-on-live-2026-12-09.js. The repo's local engine file is STALE vs live
   (~1000 lines): never push it. Re-pull live and re-apply the patch if live changed since.

Tested on unpublished theme "reorder-dev" 189610491992 (safe to delete): lookup page (stubbed API), Reorder click,
artwork restore, banner, add-to-cart line properties. Live theme verified unchanged.

To go live (in order): push dashboard (Diane) -> push the 4 new theme files + the engine file -> create a Page with
template "cl-reorder" (e.g. /pages/reorder), unlinked at first -> test with a real order -> add menu/email links.
Rollback: unpublish the page; revert engine = re-push live copy saved before (engine-live-original).


## Status 2026-12-09 (live)
- Live: reorder page (guest lookup + logged-in "Your past designs" via customer.orders, Newer/Older pager),
  hat-page prefill (engine patch), My Account button + per-order Reorder links (sections/account.liquid,
  backup of the pre-change file: scratchpad account.liquid.BACKUP-before-reorder), `?order=#123` filter.
- Reorderable products: image-hat* (prefix), custom-image-metal-license-plate, custom-image-mini-license-plate, image-swap-patch (ec0a8da; tested on dev theme incl. add-to-cart). image-pendant (live 2026-12-09; tested on dev theme). Pendant/pin pages run a different engine (assets/cl-pin-designer-engine.js + cl-pin-set.js): reorder loads the chosen design into slot 1 via CL_PIN_DESIGNER.loadReorder (gated on ?cl_reorder + fresh localStorage clReorder). Enamel pin (custom-image-enamel-pin) uses the same engine; added to the 3 lists and tested on dev theme incl. pricing check + add-to-cart (live 2026-12-09). Ornament (custom-image-ornament) uses the hat engine; added to the 3 lists, tested on dev theme incl. add-to-cart (live 2026-12-09). 6-hat bundle: order lines are 'bundle-hat' components (artwork copied by the cart transform); cl-reorder.js maps bundle-hat to /products/6-pack-custom-ai-image-hat-bundle, which runs the hat engine in bundle mode (tested on dev theme: one parent line, $124.99, _component_multiplier 2; live 2026-12-09). Handle also in the 3 lists. Checkout expansion not re-tested (same line shape as the confirmed pilot).
  The list lives in THREE places that must stay in sync: lib/reorder.js DEFAULT_HANDLE_PATTERN (server),
  sections/cl-reorder.liquid (cl_reorder_handles), sections/account.liquid (cl_rh).
- Dashboard endpoint plate support = commit ca4f476 (needs Diane's Push origin to take effect for guest lookups).
- Tested: hat + metal plate (AI design) on dev theme incl. add-to-cart. Mini plate NOT yet tested.
- Next: swap patch, pendant/ornament, enamel pins (_cl_pin_set), bundle-hat (different page).
- Banner says "hats" only for image-hat* handles, otherwise "options".


## Enhance with AI after a reorder (fix 2026-12-09)

Reordered designs are handed to the AI studio as the saved PRINT (bundle orders have no
original). The print is an opaque RGBA PNG; the studio request timed out (Shopify 60s
gateway, shown as "The image service returned an unexpected response") on it, while the same
picture as a flat JPEG finished in ~18s. `assets/cl-ai-hat-ai.js` now flattens an OPAQUE
restored PNG to a JPEG in `getRestoredFile()` (Enhance hand-off only; transparent or huge
images, or any failure, keep the original file). Live; patch in `docs/enhance-flatten-patch.diff`
(apply to a fresh live pull; the repo's local engine copy is stale).

## Embedding the form beside an upload form (2026-12-10)

`snippets/cl-reorder-embed.liquid` (theme-owned, GemPages-safe). In GemPages add a Custom
Code element with one line:

    {% render 'cl-reorder-embed' %}
    {% render 'cl-reorder-embed', display: 'modal', trigger_style: 'outline', align: 'center' %}

Options (all optional) are listed at the top of the snippet: display (inline/modal), heading,
show_heading, intro, show_intro, heading_size, align, style (card/plain), collapsed (default true: accordion),
trigger_text, trigger_style (button/outline/link), submit_text, accent, max_width.
No `<form>` tag (may sit inside a product form). Embed rules use the doubled class
`.cl-reorder.cl-reorder--embed` because GemPages' `.gps button` reset otherwise wins.
Place the element in a block shown on BOTH desktop and mobile.

## Pendant uses the pin designer engine (fix 2026-12-10)

The pendant page runs cl-pin-designer-engine.js WITHOUT a pin set, so the loader that
cl-pin-set.js calls never ran and Reorder showed an empty upload form. The engine now handles
`?cl_reorder` itself on pages with no `[data-cl-pin-set]` (waits for `.cl-wf-grid-target`,
shows the banner, scrolls to it). If a product moves to another engine, re-test its reorder.

**Pendant set sidebar (2026-12-10):** a GemPages publish dropped the `cl-pin-set-builder` lines from the pendant page element. They now live at the top of `snippets/cl-customizer-pricing.liquid` (pendant only, with a 270px preview cap). Do not add them back in GemPages or the set shows twice.

## Bundle lines keep the original photo (2026-12-10, Codex)

Orders placed after `bundle-original-artwork-20261210` should carry `_Artwork Original` on bundle hat lines. On reorder, preview and "Edit image" still use the print (no `_Artwork Editor`); Enhance with AI starts from the original. Older bundle orders have no original. Not yet confirmed on a real order.

## Phone: scroll to the notice (2026-12-11)

On phones the design loaded far down the page, so reorder now scrolls to the notice (`goToNotice` in `cl-ai-hat-ai.js` showEditBanner and `cl-pin-set.js` tryReorder; skipped once the customer touches or scrolls). Patch: `docs/reorder-scroll-to-notice.patch`. Tested at 375px on all nine product pages.
