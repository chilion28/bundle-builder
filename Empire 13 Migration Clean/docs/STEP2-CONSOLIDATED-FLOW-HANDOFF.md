# Image Hat Step 2 + AI Studio — Current Handoff

**Reconstructed:** 2026-10-29  
**Product:** <https://citylocs.com/products/image-hat-test>  
**Live theme:** `Empire 13 Migration Clean` (`153643909208`)  
**Status:** implemented and deployed; end-to-end QA remains

This document records the actual deployed state after the Step 2 consolidation work. It
supersedes the “current state” and work-list portions of
`STEP2-CONSOLIDATED-FLOW-SCOPE.md`, which describe the pre-build state.

## What is live now

The page uses one upload followed by an explicit choice:

1. Customer uploads one to three JPG, PNG, or WebP images.
2. The new Step 2 card appears: **“Great — now what would you like to do?”**
3. With one image:
   - **Use as-is** opens the existing positioning editor.
   - **Enhance with AI** reveals Omar's AI Studio and sends the uploaded file.
4. With two or three images:
   - **Use as-is** is disabled because the editor places one image only.
   - **Enhance with AI** remains available and sends all uploaded files.
5. Selecting a result in AI Studio sends it back to the customizer and opens the same
   positioning editor used by the direct-upload path.

The AI Studio is hidden on initial page load. When Enhance is selected, the engine moves
`.ai-image-studio` from its GemPages Shopify-App grid cell into the full-width mount inside
the Step 2 card. Moving it is intentional: merely hiding and revealing the original
GemPages cell caused that column to collapse to approximately zero width.

## Deployed files

- `snippets/cl-customizer-step2.liquid`
  - Step 2 choice card, uploaded-file summary, multi-image note, AI Studio mount.
  - Contains the Step 2 styles and `.cl-ai-studio-hidden` utility.
- `snippets/cl-customizer-upload.liquid`
  - Shared uploader; accepts up to three images for the AI path.
- `snippets/cl-customizer-preview.liquid`
  - Patch preview and Edit / Replace / Enhance actions.
  - The preview Enhance button was deliberately retained as a **re-enhance** action after
    a photo or generated result has already been positioned.
- `assets/cl-ai-hat-ai.js`
  - Stores `state.files` (maximum three).
  - Shows Step 2 after a new customer upload instead of immediately opening the editor.
  - Reveals and re-homes AI Studio on demand.
  - Dispatches `cl:image:enhance` with both `detail.files` and legacy `detail.file`.
  - Receives `cl:ai-image:selected`, fetches the returned Shopify Files URL, and sends the
    result through the regular positioning and print-art pipeline.
  - Skips Step 2 for an AI-returned image and for cart-edit restoration.

The four local files above were compared with freshly pulled live-theme copies on
2026-10-29 and were byte-for-byte identical.

## Event contract with AI Studio

### Customizer → AI Studio

Event: `cl:image:enhance` on `document`

```js
{
  detail: {
    files: [File, File, File], // one to three images
    file: File,                // first image, retained for backward compatibility
    source: 'customer-photo'
  }
}
```

### AI Studio → customizer

Event: `cl:ai-image:selected` on `document` or `window`

Expected detail includes:

```js
{
  imageUrl: 'https://cdn.shopify.com/...',
  generationId: '...',
  prompt: '...',
  styleName: '...',
  aspectRatio: '...'
}
```

Generated results default to `isAi: true`. To return an original upload as a non-AI
image, AI Studio may send `source: 'upload'` or `isAi: false`.

The customizer listens on both `document` and `window`. It marks an event after the first
handler so a bubbling event is not processed twice.

## AI provenance and cart behavior

Generated AI artwork writes hidden line-item properties when available:

- `_AI Generation ID`
- `_AI Prompt`
- `_AI Style`
- `_AI Aspect Ratio`

Manual customizer text is excluded from AI-generated results. The direct-upload path keeps
the Add Text option and its visible line-item properties.

## Page integration

The Step 2 block is already present in the live DOM as `[data-cl-ai-step2]`. Omar's app is
a GemPages **Shopify App** block, not a Liquid snippet. Its root is `.ai-image-studio`.

Required page elements:

```liquid
{% render 'cl-customizer-ai-bootstrap' %}
{% render 'cl-customizer-upload' %}
{% render 'cl-customizer-step2' %}
{% render 'cl-customizer-preview' %}
```

AI Studio itself remains a Shopify App block in GemPages. Do not replace it with a Liquid
render tag.

## Verification completed

- Live product page loads successfully.
- Step 2 markup is present and hidden before an upload.
- AI Studio markup is present and collapsed before Enhance is selected.
- Live theme and local copies of all four touched files match exactly.
- Static wiring for both custom events and the direct-upload path is present.

## QA still required

The following interactions were **not** fully exercised during handoff reconstruction and
must be tested before calling the feature production-complete:

1. One image → Use as-is → position → use image → add to cart.
2. One image → Enhance → AI Studio receives the correct image → generate → use a result →
   position → add to cart.
3. Two or three images → Use as-is disabled → AI Studio receives every file.
4. Replace after Step 2, after placement, and after an AI result.
5. Preview **Enhance with AI** re-opens the studio without duplicating or resetting it.
6. Mobile layout: Step 2 card, moved Studio, editor modal, and Add to Cart.
7. Cart line properties: correct print/original/preview URLs and AI provenance.
8. Six-hat bundle page uses the same choice flow without regressing component quantities.

## Known cleanup / documentation debt

- `STEP2-CONSOLIDATED-FLOW-SCOPE.md` is a historical pre-build plan; do not use its old
  “current state” as a diagnosis of the live page.
- `IMAGE-CUSTOMIZER-ONBOARDING.md` still shows the older AI-entry/mock-studio layout and
  needs a separate documentation update for the consolidated Step 2 + Shopify App block.
- Step 2 CSS currently lives inside the Liquid snippet rather than
  `assets/cl-ai-hat-ai.css`. This works, but can be extracted later if desired.
- Object URLs created for Step 2 thumbnails are not explicitly revoked. This is low risk
  for a short product session but is a reasonable cleanup item.

## Safe continuation sequence

1. Pull the four live files before editing; live theme is the source of truth.
2. Complete the QA matrix above on `image-hat-test` first.
3. Fix only confirmed failures; push only touched files with `--nodelete`.
4. Re-pull the pushed files and compare them with local copies.
5. Re-run the one-image, multi-image, mobile, cart, and six-hat checks.

