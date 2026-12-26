#!/usr/bin/env python3
"""BILIM — PWA ikonlaryny öndürýär (marka dili: kagyz zemin, mürekkep çerçeve, biro «B»).

    python3 tools/make_pwa_icons.py

Çeşme: webdäki brand-mark (index.html .brand-mark) bilen bir geometriya.
Pillow gerek:  pip install pillow
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'icons')

PAPER = (255, 255, 255)      # --ground
INK = (17, 17, 17)           # --ink
ACCENT = (10, 59, 209)       # --accent (biro)

FONT_CANDIDATES = [
    '/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/Library/Fonts/Arial Bold.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
]

TARGETS = [
    ('icon-192.png', 192, 1.0),
    ('icon-512.png', 512, 1.0),
    ('icon-maskable-512.png', 512, 0.78),   # howpsuz zolak (80%)
    ('apple-touch-icon.png', 180, 1.0),
]


def find_font():
    for path in FONT_CANDIDATES:
        if os.path.exists(path):
            return path
    raise SystemExit('DejaVu Sans Bold tapylmady — FONT_CANDIDATES içine ýol goşuň')


def draw_mark(size, scale, font_path):
    """Markany 4x ulaldyp çyzýar, soň LANCZOS bilen kiçeldýär (ýumşak gyralar)."""
    big = size * 4
    img = Image.new('RGB', (big, big), PAPER)
    d = ImageDraw.Draw(img)

    def at(v):
        return big * (0.5 + (v - 0.5) * scale)

    # 1px hairline çarçeve (radius 22%) — mürekkep
    d.rounded_rectangle(
        [at(0.09), at(0.09), at(0.91), at(0.91)],
        radius=big * 0.22 * scale,
        outline=INK,
        width=max(1, round(big * 0.042 * scale)),
    )

    # «B» harpy — biro mavisi
    font = ImageFont.truetype(font_path, max(8, round(big * 0.44 * scale)))
    box = d.textbbox((0, 0), 'B', font=font)
    tw, th = box[2] - box[0], box[3] - box[1]
    x = big / 2 - tw / 2 - box[0]
    y = big / 2 - th / 2 - box[1]
    d.text((x, y), 'B', font=font, fill=ACCENT)

    return img.resize((size, size), Image.LANCZOS)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    font_path = find_font()
    for name, size, scale in TARGETS:
        img = draw_mark(size, scale, font_path)
        path = os.path.join(OUT_DIR, name)
        img.save(path, 'PNG', optimize=True)
        print('  %-26s %dx%d  %.1f KB' % (name, size, size, os.path.getsize(path) / 1024))
    print('Ikonlar taýýar:', OUT_DIR)


if __name__ == '__main__':
    main()
