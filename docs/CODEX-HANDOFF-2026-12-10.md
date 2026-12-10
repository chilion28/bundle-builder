# Handoff for Codex: work from Dec 8 to Dec 10, 2026 (written by Claude)

This is for awareness. Nothing here asks you to change anything, except the open ticket below if
Diane wants it picked up. Live theme: `153643909208` (store citylocs). Pull before you edit.

Repos (all under `/Volumes/CL Media Server/WEB/Shopify/`):
- Theme: `Live Site` (branch `pack-builder-cart-fixes`). Theme files are in `Empire 13 Migration Clean/`.
- Dashboard: `Custom App/citylocs-dashboard`
- Shared rollback index (live theme too): `Dev Site/rollbacks/README.md`

## Shipped and live

**Artwork dashboard and invoice**
- Items are grouped by design as "Image A/B/C", with a printable production sheet. Lines follow the
  invoice order. The earlier line-number columns were removed.
- Artwork uploads can no longer overwrite stored files.
- The matching grouped invoice template is `docs/order-printer-invoice-grouped.liquid`. It has to be
  pasted into Order Printer by hand; I have not confirmed that was done.

**Reorder a past design** (details: `docs/REORDER-WORKFLOW.md`)
- `/pages/reorder`: order number + checkout email, or "Your past designs" when logged in.
  My Account has Reorder links.
- Works for image hats, metal and mini plates, swap patch, pendant, enamel pin, ornament,
  6-hat bundle and tin sign.
- `snippets/cl-reorder-embed.liquid` puts the same form beside an upload form (inline or pop-up),
  placed with a GemPages Custom Code element.
- Lookup is `/api/reorder` in the dashboard app. It also accepts this store's preview addresses.
- "Enhance with AI" no longer times out on a reordered bundle design (opaque PNG is flattened to JPEG).

**Pendant page**
- Reorder now loads the saved design (it showed an empty upload form).
- A GemPages publish had dropped the pendant set sidebar. It is now rendered from the top of
  `snippets/cl-customizer-pricing.liquid`, with a smaller preview. Do not add it back in GemPages,
  or it shows twice.

## Things that can bite you

- `Empire 13 Migration Clean/assets/cl-ai-hat-ai.js` in the repo is about 1000 lines behind live.
  Never push the local copy. Pull live and apply your change to that.
- The reorderable product list is in three places: dashboard `lib/reorder.js`,
  `sections/cl-reorder.liquid` and `sections/account.liquid`.
- Hat engine (`cl-ai-hat-ai.js`) and pin designer engine (`cl-pin-designer-engine.js`, used by
  enamel pin and pendant) are separate. A change to one does not reach the other.
- GemPages publishes can drop code added straight to a section file. A baseline of every section
  that renders a `cl-` snippet is in
  `Dev Site/rollbacks/claude-gempages-custom-code-baseline-20261210/`.

## Open

- **Bundle original photo:** done by you on Dec 10 (`bundle-original-artwork-20261210`), seen in the function log only. `_Artwork Editor` is still not copied, and the function query is at 30 of 30 cost points.
- Not tested: a checkout from a reorder, the 6-pack checkout expansion on a reordered line, and a
  real past order on every product type.

## Process

`AGENTS.md` now has a "Rollbacks" section pointing at your shared index. Claude's entries and
backup folders are prefixed `claude-`.
