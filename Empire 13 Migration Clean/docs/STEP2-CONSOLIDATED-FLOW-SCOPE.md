# Scope: consolidated single-upload Step 2 flow (match the mockup)

**Date:** 2026-10-28 (to build 2026-10-29)
**Goal:** make the image customizer match the approved mockup — one upload, then an
explicit Step 2 two-choice ("Use my photo as-is" / "Enhance with AI"), with Omar's AI
studio revealed only when the customer picks Enhance. Applies to both the single-hat
page (`image-hat-test`) and the 6-hat bundle (same split blocks / `cl-ai-hat-ai.js`).

## Current state (live, after Omar's 2026-10-28 studio update)
- Our uploader works: upload -> "Position your artwork" modal -> "Use this image" ->
  pick hat/colour -> add to cart. This IS the as-is path, just implicit.
- Omar's studio renders as an **always-visible** block in our page DOM (class
  `.ai-image-studio`, same document — NOT a locked iframe). "Create my designs" generates
  Vintage/Cartoon/Graphic from the uploaded photo, then "Choose your favorite" -> our
  positioning modal. So his listener for the uploaded image now works.
- Our `[data-cl-ai-enhance]` "Enhance with AI" button also exists on the preview
  (fires `cl:image:enhance`). So there are TWO enhance entry points right now
  (his always-on studio + our button) — a redundancy to remove.

## Target flow (mockup)
1. Step 1 (ours): "Add your image" uploader.
2. Step 2 (ours, NEW): "Great — now what would you like to do?" card showing the
   uploaded file + two choices:
   - **Use my photo as-is** -> straight into our positioning editor (keeps Add-text),
     then hat/colour -> cart. (Already works; just needs to be the explicit button.)
   - **Enhance with AI** -> reveal Omar's studio (hidden by default) + fire
     `cl:image:enhance` to hand it the image. Studio generates -> choose favorite ->
     our positioning modal.

## Work items (OUR side — the plan)
1. **New Step 2 block** `snippets/cl-customizer-step2.liquid` (GemPages-placeable):
   the two-choice card (uploaded-file chip + "Use as-is" + "Enhance with AI"). Hidden
   until an upload exists; engine reveals it after `handleFile`.
2. **Engine (`cl-ai-hat-ai.js`):**
   - Show the Step 2 card after upload; hide the raw dropzone tips once uploaded.
   - "Use as-is" button -> open positioning editor directly (existing path).
   - "Enhance with AI" button -> reveal `.ai-image-studio` + fire `cl:image:enhance`.
   - Default-hide `.ai-image-studio` (add a wrapper/flag we control so it only shows
     on demand).
   - Remove/retire the duplicate preview `[data-cl-ai-enhance]` button (route through
     Step 2 instead), OR keep it as the "re-enhance" affordance after first use —
     decide during build.
3. **Hide Omar's studio by default:** since `.ai-image-studio` is in our DOM, we can
   `display:none` it via our CSS and toggle it on the Enhance choice. CONFIRM his studio
   doesn't need an explicit "open" call beyond being visible + receiving the image event.

## IMPORTANT: how Omar's studio is embedded (Diane, 2026-10-28)
Omar's AI studio is loaded via a **GemPages "Shopify App" block** (a GemPages element that
embeds a Shopify app block), NOT a `{% render %}` Liquid snippet. So `.ai-image-studio`
lives inside a GemPages Shopify-app container in the page DOM. Our hide-by-default +
reveal-on-Enhance must target that container (the GemPages app wrapper OR `.ai-image-studio`
inside it) — still doable with our CSS/JS since it's same-document, but the selector is the
GemPages app element, not a clean snippet root. Identify it first (see below).

## Verify-first (start of build tomorrow)
- Identify the GemPages Shopify-App wrapper that holds `.ai-image-studio` and confirm we
  can `display:none` it by default and reveal it on the Enhance click without breaking the
  app block's own init.
- Confirm the exact wrapper/selector for Omar's studio on the live page and that
  hiding it (display:none) + revealing on click works, and that revealing + firing
  `cl:image:enhance` makes it load the uploaded image. (His studio may key off its own
  upload rather than our event — check which, so we feed it the right way.)
- Confirm whether "Create my designs" currently consumes our uploaded File (via
  `cl:image:enhance`) or reads it some other way — that determines the reveal handoff.

## Files to touch
- NEW `snippets/cl-customizer-step2.liquid`
- `assets/cl-ai-hat-ai.js` (reveal logic + as-is/enhance wiring + hide studio)
- `assets/cl-ai-hat-ai.css` (Step 2 card styles + hide `.ai-image-studio` by default)
- Possibly `snippets/cl-customizer-preview.liquid` (retire/relocate the enhance button)

## Notes
- This is mostly OUR work; likely **no change from Omar** (his studio already accepts
  the image). If his studio can't be cleanly hidden/revealed, that one piece becomes a
  small ask to him (studio starts hidden, opens on `cl:image:enhance`).
- See [[image-customizer-rebuild]] for the event contract and [[ai-image-6hat-bundle]]
  for the split-block architecture this plugs into.
