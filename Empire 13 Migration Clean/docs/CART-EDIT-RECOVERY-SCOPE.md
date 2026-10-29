# Scope: edit-in-cart / cart recovery for the image customizer

**Date:** 2026-10-29 · **Approach:** Option 1 — edit-via-link + replace (like the
fixed bundle's `cl-fixed-bundle-cart-editor.js`). Applies to the split customizer
(`cl-ai-hat-ai.js` + `cl-customizer-*` blocks): single-hat customizer AND the 6-hat
bundle.

## Goal
A customer adds a customized order, goes to the cart/drawer, returns to the product
page, and can EDIT it: the page restores their artwork + per-colour quantities +
shape + text, and on "Add to cart" it REPLACES the old cart line(s) instead of
duplicating.

## Why it's non-trivial
The customizer adds **multiple line items in one session** — one per selected colour,
all sharing ONE artwork (e.g. 3 Black + 2 Red = 2 lines). So "edit" must find and
replace the whole GROUP. Today the lines carry the artwork props but **no shared
group id**, so there's nothing to group/replace on.

## Design

### 1. Batch id (engine — new)
At add-to-cart, generate one id per session and stamp it on every line:
`properties['_cl_batch'] = '<uuid>'` (underscore = hidden from customer). All lines
from one "Add to cart" share it. `cl-ai-hat-ai.js addToCart()` builds the id once and
adds it to `props` before building `items`.

### 2. Edit link in the cart (markup — new)
Add an "Edit" control to the customizer's cart line items, carrying the data the
product page needs:
- `data-cl-ai-edit-batch="<_cl_batch>"`, `data-cl-ai-edit-handle="<product handle>"`.
- Cart PAGE: `snippets/cart-item.liquid` — render the Edit link when the line has a
  `_cl_batch` property (and only once per batch, on the first line of the group).
- Cart DRAWER (AMP/iCart): app-rendered; may not support a custom link cleanly (same
  limitation the fixed bundle hit). SCOPE: do the cart page first; investigate the
  drawer separately. Fallback: the cart page edit link is the supported path.
- On click → navigate to `/<handle>?cl_edit=<batch>` (and/or stash the line data in
  sessionStorage, mirroring the fixed-bundle editor, to avoid a huge URL).

### 3. Restore on load (engine — new)
On the product page, if `?cl_edit=<batch>` (or the sessionStorage payload) is present:
- `fetch('/cart.js')`, collect all lines whose `properties._cl_batch === batch`.
- Restore ARTWORK from the group's shared `_Artwork Print` (R2 URL): fetch -> blob ->
  `handleFile(file, isAi?)` — the SAME path `onAiImageSelected` already uses. Also
  restore Patch Shape, Custom Text, Text Color, and the AI provenance (if `_AI *`
  present, flag AI-sourced). NOTE: in the Step 2 flow, a restore should skip Step 2
  and go straight to the placed preview.
- Restore QUANTITIES: for each line, map `variant_id -> colour -> qtySel[variant] = qty`
  (the grid rebuild reads qtySel). For SIMPLE products, set the qty stepper.
- Show an "Editing your cart item" banner + change the CTA to "Update cart".
- Remember the batch keys to remove on save.

### 4. Replace on save (engine — new)
In edit mode, `addToCart()`:
1. Remove the old batch lines first — `fetch('/cart/update.js', { updates: { <key>: 0 } })`
   for each stored line key (or `/cart/change.js` per line).
2. Then add the new config as normal (fresh `_cl_batch`).
3. Open the drawer / confirm. Clear the edit state + URL param.
Guard against double-submits and against the old lines re-appearing.

### 5. Artwork reuse
If the restored artwork is unchanged, REUSE the existing `_Artwork Print` R2 URL on
save (no re-upload). Only re-upload if the customer replaces/edits the image. The
engine already keeps `state.artUrl`; set it from the restored line and skip the
upload when `settleArtwork` sees an unchanged hosted URL.

## Files to touch
- `assets/cl-ai-hat-ai.js` — batch id on add; restore-on-load; replace-on-save; edit banner.
- `snippets/cart-item.liquid` (+ its CSS host `cart-item-list.liquid`) — the Edit link.
- Possibly a small `snippets/cl-customizer-edit-banner.liquid` or reuse Step 2 markup.
- NO backend/app change for the single-hat path. (Bundle edit interacts with the cart
  transform — the parent line carries `_cl_batch`; replacing the parent line is enough
  since the transform re-expands. Verify.)

## Open questions / risks
- **AMP/iCart drawer edit link**: app-rendered; confirm whether we can inject the Edit
  control there or only on the /cart page. (Fixed bundle left the drawer out.)
- **Bundle vs single-hat**: the bundle adds ONE parent line (not per-colour), so its
  edit is simpler (restore artwork + qty, replace the one parent line). Confirm the
  cart transform re-expands fine after a replace.
- **Multiple separate batches** of the same product in the cart — the Edit link is
  per-batch, so this is handled by the id, but test it.
- **Stale R2 URL**: if the artwork was an `[upload-failed]`/local-preview placeholder,
  don't try to restore it as art — fall back to "re-upload".

## Build phases
1. Batch id on add (tiny, unlocks everything). Ship + verify lines carry `_cl_batch`.
2. Cart-page Edit link + restore-on-load (read-only recovery: artwork + qty + shape).
3. Replace-on-save (the true edit). 
4. Edit banner / CTA label + drawer investigation + bundle verification.

See [[ai-image-6hat-bundle]] (split blocks), [[image-customizer-rebuild]] (events),
and `assets/cl-fixed-bundle-cart-editor.js` (the reference edit pattern).
