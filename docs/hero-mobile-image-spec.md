# 6-pack bundle hero: mobile image spec

One crop (in `gempages-6pack-hero-shared-template.css`) serves every product on the
shared template, so every product's **mobile** hero image must have the same layout.
Reference: `Hero-Monogram-HAT-mobile2.png` (768 x 1376), the one live on
/products/6-pack-monogram-custom-hat-bundle-mix-and-match.

Needed: Engraved, Work Hats, Beverage Label (the old `hero-*-mobile-2.png` files are
1128 x 1568 with hats low and to the right, and will look cut off with the new crop).

## Layout rules

| Rule | Value |
|---|---|
| Size / ratio | 768 x 1376 px (about 0.558), PNG |
| Hats | Pyramid of 6, centered: 1 on top, 2 in the middle, 3 on the bottom row, all six complete |
| Hat zone | Vertically 40% to 80% of the image height; horizontally 3% to 97% of the width |
| Top 0 to 38% | Empty, dark, soft-focus background. The headline, price and button sit over this area on the page |
| Very top (0 to 8%) | Near black (brightness under 14 out of 255) so it fades into the page color `#05060a` |
| Left and right edges | Nothing bright or sharp touching them in the hat zone |
| Below the hats | A surface (table, floor) running to the bottom edge. It is cropped off at about 85% |
| Patch | Face-on and readable on every hat; same design on all six, shown as the product's sample ("CUSTOM" or "YOUR TEXT") |
| No text, logos, borders or watermarks in the image |

Hat mix in the reference: grey trucker, olive trucker, maroon trucker, camo, black, navy.
Keep that mix so the pages look related.

## Prompt template (give the generator the reference image too)

> Use the attached image as the exact layout reference: same 768x1376 portrait canvas, same
> camera angle, same pyramid of six snapback hats stacked 1-2-3 and centered, hats filling
> the middle 40-80% of the height and almost the full width, a dark moody empty background
> in the top 38%, and a wooden table surface under the hats. Keep the same six hat colors
> (grey, olive, maroon, camo, black, navy) and the same lighting.
> Change only the front patch on every hat to: [PATCH]. Same patch on all six hats,
> facing the camera and sharp. No extra text, no logos, no watermark.

Fill in `[PATCH]`:

- **Engraved:** a natural leather engraved license plate patch reading "YOUR TEXT"
  (copy the plate look from `hero-engraved-mobile-2.png`)
- **Work Hats:** the gold and brown work hat badge used in `hero-work-hat-mobile-2.png`
- **Beverage Label:** the white and blue beverage label patch reading "Your Text"
  (copy the label from `hero-beverage-mobile-2.png`)

## Check before uploading

```bash
python3 docs/hero-crop-preview.py engraved.png workhat.png beverage.png
```

It writes `<name>.preview.png` (the hero crop at 375 px wide) and prints warnings for
wrong aspect ratio, a bright top edge, hats that do not stand out, or bright edges.
Open the previews and confirm all six hats are complete and centered.

## Then

1. Upload to Shopify Files.
2. Set the product metafield `custom.bundle_hero_mobile_image` (and `bundle_hero_image` for
   desktop) on each product. The theme snippet `cl-bundle-hero-content` applies them.
3. Open each product at phone width and check the hero.
