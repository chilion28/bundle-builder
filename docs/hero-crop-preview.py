#!/usr/bin/env python3
"""Preview how a 6-pack bundle hero MOBILE image will look in the hero.

Applies the same crop as the phone CSS in gempages-6pack-hero-shared-template.css
(size 100u wide, x 0, y -55u, box 98u tall, top fade 15%, bottom fade 10%,
1u = 1% of a 375px screen) and checks the layout rules in hero-mobile-image-spec.md.

Usage:  python3 hero-crop-preview.py image.png [more.png ...]
Writes  <name>.preview.png next to each image (375px wide, on the page color).
Needs:  Pillow (pip install pillow)
"""
import sys
from pathlib import Path
from PIL import Image

U = 3.75                      # px per unit at 375px wide
BOX_W, BOX_H = 100 * U, 98 * U
IMG_W = 100 * U
Y_OFF = 55 * U
PAGE = (5, 6, 10)             # #05060a


def lum(px):
    r, g, b = px[:3]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def check(im):
    """Return a list of warnings against the layout spec."""
    w, h = im.size
    warns = []
    ratio = w / h
    if not 0.54 <= ratio <= 0.58:
        warns.append(f"aspect {ratio:.3f}, expected about 0.558 (768x1376)")
    g = im.convert("L")

    def band(y0, y1, x0=0.0, x1=1.0):
        reg = g.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))
        px = list(reg.getdata())
        return sum(px) / len(px)

    top = band(0.0, 0.08)
    if top > 14:
        warns.append(f"top of image too bright ({top:.0f}); it must be near black (<14) to fade into the page")
    space = band(0.10, 0.36)
    hats = band(0.45, 0.78, 0.15, 0.85)
    if hats < space * 1.3:
        warns.append("hats do not stand out from the 10-36% band; keep the 0-38% band dark and empty and the hats in 40-80%")
    for name, (x0, x1) in {"left edge": (0.0, 0.03), "right edge": (0.97, 1.0)}.items():
        if band(0.40, 0.80, x0, x1) > 70:
            warns.append(f"{name} is bright in the hat zone; hats must stay inside x 3% to 97%")
    return warns


def preview(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    scaled = im.resize((round(IMG_W), round(IMG_W * h / w)), Image.LANCZOS)
    box = Image.new("RGB", (round(BOX_W), round(BOX_H)), PAGE)
    box.paste(scaled, (0, -round(Y_OFF)))
    # vertical fade: transparent->opaque over top 15%, opaque->transparent over bottom 10%
    out = Image.new("RGB", box.size, PAGE)
    px_in, px_out = box.load(), out.load()
    H = box.size[1]
    for y in range(H):
        t = y / H
        a = min(1.0, t / 0.15) if t < 0.15 else (1.0 if t <= 0.90 else max(0.0, (1 - t) / 0.10))
        for x in range(box.size[0]):
            c = px_in[x, y]
            px_out[x, y] = tuple(round(PAGE[i] + (c[i] - PAGE[i]) * a) for i in range(3))
    dest = Path(path).with_suffix(".preview.png")
    out.save(dest)
    return im, dest


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for p in sys.argv[1:]:
        im, dest = preview(p)
        warns = check(im)
        print(f"{p}: {im.size[0]}x{im.size[1]} -> {dest}")
        print("  OK, matches the layout" if not warns else "\n".join("  WARN: " + x for x in warns))
