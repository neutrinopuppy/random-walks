"""Draws the page-head plates: engraved mountain ranges on cream, one per page of the site.

    python3 tools/plates.py            # draw any plate that is missing
    python3 tools/plates.py --force    # redraw them all (do this after changing INK)

Quarto runs this before every build (_quarto.yml, pre-render), so a new page gets its plate automatically.
Each plate is seeded from its page's path, so every page gets its own ranges and a redraw is identical.
Plates are written to assets/plates/<folder>-<file>.jpg. tools/plate.lua points each page at its plate.

The ranges are drawn at a fixed pixel scale (W0 x H0) along the bottom of a much wider and taller canvas: the same
pattern carried on to the wider edges, under a deep band of plain cream. The lines fade out upward and are gone by
FADE[0]. The page shows the plate at one fixed size, pins that line just under the nav bar and crops the rest: a
wider window shows more of the ranges at the sides, a narrower one less (assets/theme.scss, .wt-plate img, which
repeats the canvas shape as --wt-plate-img-w / --wt-plate-img-h and FADE[0] / H as --wt-plate-fade).

Adapted from the plate generator Grace wrote for the SQF site. Only the ink colour, the output folder and the way
pages are found differ.
"""
import math
import pathlib
import random
import sys
import zlib
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/plates"

W0, H0 = 2400, 1100                     # the size the pattern is drawn at
W, H = 9600, 1800                       # the canvas: wide enough for a very wide window, tall enough for the cream
SAVE = .56                              # saved at this fraction of the canvas: twice the size the page shows it at
Y0 = H - H0                             # the pattern sits on the bottom edge; plain paper above it
INK = (196, 89, 47)                     # the orange; the SQF wine was (122, 34, 44)
PAPER = (242, 236, 224)
LAYERS = ((.42, 95, .22), (.5, 75, .38), (.58, 55, .56), (.66, 40, .74))  # (base, height, darkness), far to near
SPACING, W_MIN, W_MAX = 17, 2.2, 12.5   # line pitch and weights, px at full size
BEND = 2.0                              # how strongly lines rise over each crest
FADE = (Y0 + 122, Y0 + 560)             # the lines pale upward and are gone at FADE[0]; plain cream above it
MIN_RUN = 50                            # drop line fragments shorter than this, px

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
ys = yy - Y0                            # height within the pattern


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def stretched_noise(rng, sx, sy):
    a = rng.normal(0, 1, (sy, sx * W // 3200)).astype(np.float32)
    a = (a - a.min()) / np.ptp(a)
    return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255 - .5


def paper(rng):
    tex = stretched_noise(rng, 213, 120) * .025 + stretched_noise(rng, 27, 15) * .03 + .01 * np.sin(2 * np.pi * yy / 9)
    return np.ones((H, W, 3), np.float32) * np.asarray(PAPER, np.float32) * (1 + tex)[..., None]


def ridge(r, base, amp, octaves=3, rough=2.4):
    """A broad ridgeline: a few low octaves, lightly smoothed."""
    xs = (np.arange(W) - (W - 3200) / 2) / W0     # measured from the middle, so widening the canvas only adds edges
    p = np.zeros(W)
    for o in range(octaves):
        f = r.uniform(.9, 1.5) * 2 ** o
        p += np.sin(2 * np.pi * (xs * f + r.random())) / (rough ** o)
        p += .5 * np.abs(np.sin(2 * np.pi * (xs * f * 1.7 + r.random()))) / (rough ** (o + 1))
    p = np.convolve(p, np.ones(31) / 31, mode="same")
    return Y0 + H0 * base - p * amp


def scene(seed, sky=(.3, .03), glow=.06):
    """Tone (0 paper .. 1 ink) and the vertical bend each line takes as it crosses the ranges."""
    r = random.Random(seed)
    top = min(b for b, _, _ in LAYERS)
    T = sky[0] + (sky[1] - sky[0]) * smooth(np.clip(ys / (H0 * (top + .08)), 0, 1)) ** .75
    T = T - glow * np.exp(-((ys - H0 * (top + .04)) / 70) ** 2)     # soft light along the far horizon
    D = np.zeros((H, W), np.float32)
    for base, amp, dark in LAYERS:                                 # back to front
        prof = ridge(r, base, amp)[None, :]
        below = yy > prof
        depth = np.clip((yy - prof) / 420, 0, 1)
        T = np.where(below, dark + .1 * depth - .035 * np.exp(-(yy - prof) / 40), T)
        D = np.where(below, (prof - Y0 - H0 * base) * .24 * np.exp(-(yy - prof) / 300), D)
    lim = 40.0                                                     # smooth the bend so lines never kink
    q = Image.fromarray(np.clip((D / lim + 1) * 127.5, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(46))
    D = (np.asarray(q, np.float32) / 127.5 - 1) * lim
    return np.clip(T, 0, 1), D


def engrave(T, D, S=4):
    """Horizontal rules whose weight carries the tone; widths dithered so tones never band."""
    lay = Image.new("L", (W * S, H * S), 0)
    d = ImageDraw.Draw(lay)
    jit = random.Random(7)
    for y in range(0, H, SPACING):
        run, prev = [], None

        def commit():
            if len(run) >= 2 and (run[-1][0][0] - run[0][0][0]) / S >= MIN_RUN:
                for p, q, w in run:
                    d.line([p, q], fill=255, width=w)

        for x in range(0, W + 6, 6):
            yo = float(D[min(H - 1, y), min(W - 1, x)]) * BEND
            dark = T[min(H - 1, max(0, int(y + yo))), min(W - 1, x)]
            if dark <= .015:
                commit(); run, prev = [], None
                continue
            w = max(1, int((W_MIN + (W_MAX - W_MIN) * dark) * S + jit.random()))
            p = (x * S, (y + yo) * S)
            if prev:
                run.append((prev, p, w))
            prev = p
        commit()
    return np.asarray(lay.resize((W, H), Image.BOX), np.float32) / 255


def draw(page):
    seed = zlib.crc32(page.encode()) % 10_000
    rng = np.random.default_rng(seed)
    T, D = scene(seed)
    T = np.clip(T * .95, 0, 1)
    T = np.where(T < .015, 0, T)
    cov = engrave(T, D) * .9
    cov *= smooth((yy - FADE[0]) / (FADE[1] - FADE[0]))   # the sky pales to plain paper; lines keep their weight
    img = paper(rng) * (1 - cov[..., None]) + np.asarray(INK, np.float32) * cov[..., None]
    img = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7))
    img = img.resize((round(W * SAVE), round(H * SAVE)), Image.LANCZOS)
    img = np.asarray(img, np.float32) + rng.normal(0, 1.0, (img.height, img.width, 3))
    out = OUT / (page + ".jpg")
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(out, quality=84, optimize=True, progressive=True)
    return f"drew {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)"


def slug(path):
    """textbook/01-conditional-expectation.qmd -> textbook-01-conditional-expectation (tools/plate.lua does the same)."""
    return "-".join(pathlib.Path(path).with_suffix("").parts)


def pages():
    skip = ("_", ".")
    found = []
    for f in sorted(ROOT.rglob("*.qmd")):
        rel = f.relative_to(ROOT)
        if not any(part.startswith(skip) for part in rel.parts):
            found.append(slug(rel))
    return found


def main(args):
    OUT.mkdir(parents=True, exist_ok=True)
    force = "--force" in args
    names = [slug(a) for a in args if not a.startswith("--")] or pages()
    todo = [n for n in names if force or not (OUT / (n + ".jpg")).exists()]
    if not todo:
        print("plates: all present")
        return
    with Pool() as pool:
        for line in pool.imap_unordered(draw, todo):
            print(line)


if __name__ == "__main__":
    main(sys.argv[1:])
