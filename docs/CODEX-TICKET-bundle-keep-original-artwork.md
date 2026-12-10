# Codex ticket: carry the ORIGINAL photo onto 6-pack bundle component lines

Owner: Codex (citylocs-functions app, `extensions/bundle-cart-transform`).
Priority: low-medium (a theme-side workaround already shipped, see "Current state").
Written: 2026-12-09.

**Status 2026-12-10:** `_Artwork Original` released by Codex (`bundle-original-artwork-20261210`), verified at function output only (no order placed). `_Artwork Editor` not copied.

## Problem

The 6-Pack Custom Image Hat Bundle (`6-pack-custom-ai-image-hat-bundle`, parent variant
68009945530456) is a single parent cart line that the cart transform EXPANDS at checkout into
the three "Bundle Hat" component lines (handle `bundle-hat`). The function copies only these
artwork attributes from the parent line onto each expanded child:

- `Patch Shape`
- `_Artwork Print`
- `_Artwork PDF`
- `_Artwork Preview`

It does NOT copy `_Artwork Original` (the customer's uncropped upload) or `_Artwork Editor`
(the crop/scale/text-layer JSON). So after checkout, a bundle order keeps only the finished
print. Everything downstream that wants the original has to settle for the print:

1. **Reorder workflow** (`/pages/reorder`, built 2026-12-09): "Enhance with AI" on a reordered
   bundle starts from the finished print instead of the original photo, and "Edit image" cannot
   restore the exact crop/text layers (it falls back to the legacy "edit the finished print"
   path). Other products (hats, plates, pendants, pins, ornaments) keep `_Artwork Original`
   and do not have this limitation.
2. **Production**: no original on the order line for Photoshop work (the dashboard shows
   Original for every other custom image product).
3. Re-enhancing a print is lower quality than re-enhancing the original photo.

## Current state (so this is not urgent)

Enhance after a bundle reorder was timing out at the 60s gateway because the AI studio was
handed the saved print PNG. Fixed on the theme side (commit `9c17c42`,
`assets/cl-ai-hat-ai.js` `flattenOpaquePngForAi`): the restored print is flattened to a JPEG
before the hand-off, and Enhance now returns in ~18s. This ticket is the proper
data fix; it improves quality and fidelity but nothing is broken for customers today.

## Goal

After checkout, each expanded `bundle-hat` line carries `_Artwork Original` (and, if
affordable, `_Artwork Editor`) in addition to the four attributes above, exactly like a
normal custom image hat line.

## The constraint that makes this non-trivial

The Function input query has hard caps that we already sit right under (see the comment at
the top of `src/cart_transform_run.graphql` and the memory note for function v70):

- complexity <= 30 (the query is at about 29: every `attribute(key:)` alias costs ~1)
- query text <= 3000 chars (compacted to ~2085)

So adding even ONE alias is borderline and TWO will be rejected. The same function also
serves the fixed 3-hat plate bundle and the Backyard Chillin bundle, so their aliases
(`Plate State`, `Custom Text One..Four`, `_fxb_*`, etc.) cannot be dropped.

## Options

**A. Add one alias (`_Artwork Original`) and see if it fits.**
Smallest change. If the deployed query reports complexity 30 it is allowed; if it is 31 it
is rejected and we need B or C. `_Artwork Editor` would not fit with A.

**B. Pack the artwork into ONE attribute (recommended if A does not fit).**
Theme side (`assets/cl-ai-hat-ai.js`, bundle add-to-cart, `FIXED_SIX`/`bundleMultiplier`
path) writes a single hidden line attribute, e.g. `_artwork_pack`, holding JSON
`{print, pdf, preview, original, editor, shape}`. The function reads that ONE alias and
emits the individual attributes on every child (`_Artwork Print`, `_Artwork PDF`,
`_Artwork Preview`, `_Artwork Original`, `_Artwork Editor`, `Patch Shape`), so the order
looks identical to a normal custom image line and the dashboard needs no change. This frees
3 aliases (print/pdf/preview/shape -> 1) and leaves headroom. Keep reading the legacy
individual attributes as a fallback so carts that were already open at deploy time still
expand correctly. The editor JSON is a few hundred bytes; check Shopify's per-attribute
length limits.

**C. Drop `_Artwork PDF` and regenerate it from the print.**
Not recommended: the dashboard and production use the PDF as saved.

## Acceptance criteria

1. Add the 6-pack bundle to the cart with an uploaded image; `/cart.js` line has the new
   data (A: `_Artwork Original`; B: `_artwork_pack`).
2. Complete a test checkout (or a draft order / checkout preview): the three expanded
   `bundle-hat` lines each carry `Patch Shape`, `_Artwork Print`, `_Artwork PDF`,
   `_Artwork Preview` AND `_Artwork Original` (and `_Artwork Editor` for B).
3. The fixed 3-hat plate bundle and Backyard Chillin bundle expand exactly as before
   (existing exact-order unit tests stay green; add a test for the new attributes).
4. The citylocs-dashboard shows the Original download for the new bundle orders
   (`lib/jobs.js` reads `_Artwork Original` from line properties; no change expected).
5. Reorder check: reorder a NEW bundle order from `/pages/reorder`; the engine restore
   (`restoreFromCart` with the reorder payload) should now have `original` and `editor`,
   so "Edit image" restores the crop and Enhance starts from the original photo. The
   reorder server code (`citylocs-dashboard/lib/reorder.js`, `buildDesigns`) already
   forwards `_Artwork Original` and `_Artwork Editor` when present, so no change is needed
   there.
6. Query stays under the complexity-30 and 3000-char caps (the deploy validates this).

## Rollback

Function: `shopify app release --version citylocs-functions-<previous>` (v70 added the
current artwork attributes; v69 is the version before that). Theme (option B only): the
previous bundle add-to-cart code is the version in git before this change; keep writing the
individual attributes alongside the pack until the new function is confirmed live.

## Coordination

- Codex owns the function and the app deploy (see AGENTS.md section 5).
- Option B touches `assets/cl-ai-hat-ai.js`, which is Claude's area and which is edited
  out-of-band on the live theme: pull it fresh (`shopify theme pull --only
  assets/cl-ai-hat-ai.js`) before editing and push only that file. The repo's local copy is
  stale; a current live copy is saved at
  `docs/cl-ai-hat-ai.LIVE-2026-12-09-flatten.js`.
- Existing past bundle orders cannot be backfilled by this change (the originals are only on
  the parent line, which no longer exists after expansion). If a backfill matters, the
  originals may still be recoverable from R2 by matching the print filename timestamp
  (`image-hat-<shape>-print-<ts>.png` <-> `image-hat-<shape>-original-<ts>-*.png`); that is a
  separate task.

## Related

- Reorder workflow: `docs/REORDER-WORKFLOW.md` (section "Enhance with AI after a reorder").
- Bundle architecture: Claude memory note `ai-image-6hat-bundle` (EXPAND transform, v70,
  query caps) and `fixed-bundle-cart-transform`.
