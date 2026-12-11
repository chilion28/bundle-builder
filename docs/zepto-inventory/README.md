# CityLocs Zepto configuration inventory

Captured December 11, 2026 from the CityLocs workspace and recorded Shopify changes. Use this index to find the source for a product's preview and personalization settings. The dated JSON snapshots are reference copies of the effective configuration in source code at capture time. They are outside the Shopify theme and GemPages runtime.

## Configuration by engine

| Engine | Pulled live | Saved settings and overrides |
| --- | --- | --- |
| GST Fixed and Mix & Match, shared component preview | Fetches the selected design's storefront Zepto settings by Shopify **product ID**. Reads the preview image, left and right text layers, and the font groups. Images and font files load from the CDN. Settings are cached in memory for the page session. | Shopify metafields on the bundle parent control whether to use Zepto, which fields appear, which are required, the allowed font choices, and the text length. The parser expects two distinct side labels, the same base image, and 720 × 720 geometry. One left value, one right value, and one font selection apply across the pairs. GemPages render options control caption, heading, and placement. |
| Hat collection-design bundles | Shopify provides the design collection or explicit design list, product data, and per-design personalization field list. A CityLocs production-template lookup is separate from the preview. Zepto CDN serves referenced image and font files. | The JavaScript preview registry defines artwork, cover layers, fonts, field names, limits, sizes, colors, and geometry for 127 handles. It includes shared layout helpers for work hats, beverage labels, engraved plates, and monograms. Liquid supplies fallback field lists for engraved plates and other supported designs. [Preview registry snapshot](snapshots/2026-12-11/collection-design-bundles.json) |
| License plate and enamel pin Pack Grid | Shopify supplies catalog data and can supply `custom.personalization_fields`. Referenced artwork and fonts can load from the CDN. | The registry has 275 handles, including the generic three-hat preview. It stores image, coordinates, width, size, color, and font. Some bulk plate entries use shared geometry helpers. The generic three-hat layout includes CityLocs visual adjustments. The registry also contains field defaults. [Pack Grid snapshot](snapshots/2026-12-11/pack-grid.json) |
| License Plate Ornament Pack Grid | The import script reads Shopify collection `160727433304` and each product's Zepto data when run. The storefront uses its generated asset. | The generated asset contains 59 handles. It stores mapped text fields, canvas widths, geometry, and artwork references. The pack grid merges it by handle and forces an outline preview for ornament handles because the stored photo is angled. [Generated import snapshot](snapshots/2026-12-11/ornament-import.json) · [Importer](../../scripts/import-zepto-ornament-config.mjs) · [GemPages section](../../sections/gp-section-637917508413817617.liquid) |
| Legacy state-picker Fixed Bundle | Shopify product lookup and CityLocs production-template lookup use the selected handle. The preview uses the shared Pack Grid registry through `CLPlatePreview`. | The legacy engine keeps a 51-entry state-to-featured-design map, field defaults, and production-template fallbacks. These can change independently of the Pack Grid artwork for the same handle. [Legacy mapping snapshot](snapshots/2026-12-11/legacy-fixed-bundle.json) |

## GST Shopify overrides

Both QA bundle products were configured with `custom.bundle_preview_source` set to `zepto`, a shared 14-character limit per side, and the font choices **Old English**, **Cl angil**, and **Oklahoma**. Both engraving sides are required. The source product's Zepto font group resolves the selected display name to its actual font file. The 14-character limit was verified on both live bundle pages on December 11, 2026. It accommodates Praying Hands, whose Zepto settings allow 14 characters per side. The original 16-character setting and font choices are recorded in the [font settings](../../../Dev%20Site/rollbacks/gst-zepto-preview-and-font-live/applied.json) and [left/right field settings](../../../Dev%20Site/rollbacks/gst-left-right-engraving-live/applied.json). See the [dropdown rollout](../../../Dev%20Site/rollbacks/gst-design-dropdowns-live/applied.json) for the choice-collection and picker configuration.

## GST Custom live Zepto baseline

Captured December 11, 2026 from the public Zepto storefront endpoint for GST Custom (Plain), Aztec Calendar, Pinstripe, Praying Hands, and Remains. The [baseline](snapshots/2026-12-11/gst-custom-live-zepto/baseline.json) lists product IDs, preview images, engraving layers, and font groups. It links each product to its original response in the [raw captures](snapshots/2026-12-11/gst-custom-live-zepto/raw/) by filename and SHA-256 checksum. All five responses passed the bundle preview parser's requirements for left and right layers, shared artwork, 720 × 720 geometry, and the three configured font names.

## Maintaining a Zepto baseline

Use this workflow whenever you add a design, change Zepto settings, or investigate a preview regression. The latest verified capture gives you a reference for the product and the engines that use it.

1. **Capture and compare.** Identify the Shopify product ID and handle, the engines that use the design, and where each engine gets its settings. Capture the current Zepto response. Compare it with the last verified snapshot for an existing design or with a supported design for a new one. Check field labels, required fields, text limits, allowed options, font mappings, and preview artwork and geometry where applicable.
2. **Check the engine configuration.** Compare the Zepto settings with any Shopify metafields, GemPages render options, and saved engine overrides. An engine that fetches Zepto live can pick up supported artwork and layout changes. For an engine that uses imported settings, refresh the relevant import or saved config when needed. Confirm that the engine supports the new design's fields and preview format before adding it to the assortment.
3. **Verify the affected customer flows.** Start on a phone, then check tablet and desktop. Use the relevant product template and test design selection, personalization, and the preview. For a bundle with shared inputs, verify that each selected item supports the same values and that the preview applies them correctly. Where the engine supports both Fixed and Mix & Match, check both modes.
4. **Save the next verified baseline.** Create a new dated snapshot and keep the previous one. Record the product IDs and handles, the affected engines, what changed, any overrides, and the verification results. Save the original responses alongside the parsed settings and checksums, then link the new capture from this inventory.

For a preview regression, compare the current Zepto response with the last verified capture. If the relevant values match, check the engine's saved configuration, Shopify metafields, and GemPages render options.

### First example — GST Custom sunglasses

Use the [five-design GST baseline](snapshots/2026-12-11/gst-custom-live-zepto/baseline.json) when adding or editing a GST Custom design. The shared bundle preview reads each design's artwork and engraving placement live from Zepto. Both bundles require **Custom Text Left** and **Custom Text Right**, allow **14 characters per side**, and offer **Old English**, **Cl angil**, and **Oklahoma**. Praying Hands sets the shared ceiling at 14. The other four current designs allow 16 per side in Zepto. A new design with a shorter limit or a missing shared font needs that mismatch resolved before it joins the assortment.

In GemPages, use the candidate design for both pairs in Fixed. In Mix & Match, pair it with a different design and switch preview tabs, then select it for both pairs and confirm that the preview collapses to one. Enter distinct left and right text, check that both fields stop at 14 characters, and change the font. Confirm that the preview uses the correct artwork and applies the text and font to each pair.

## Using the snapshots

Search the JSON by Shopify product handle. If the same handle appears in multiple snapshots, compare the layout used by each engine before changing its settings. For a new capture, use a dated folder and record the source file and any CityLocs adjustments. Keep an available original Zepto payload alongside future imports so the source values can be compared with the transformed settings.

The snapshots preserve the imported values and local overrides that are still present in the workspace. They reference artwork and fonts by filename or URL. The older imported registries reflect the workspace capture. Original raw payloads and Shopify IDs that those imports did not retain are absent. The GST baseline above includes fresh storefront responses.

Source theme files used for the capture are in the [Dev Site theme assets](../../../Dev%20Site/Empire%2013%20Migration%20Clean/assets/) and the [generated ornament asset](../../assets/cl-ornament-zepto-config.js).
