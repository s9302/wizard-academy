# What the library's hall needs (shared/src/levels/academyLibrary.ts): its
# roof and gables, which are the great roof's in another size, and what
# librarians use: a ladder on wheels, a green reading lamp, piles of books.
# Run by build.sh.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import architecture as arch
from architecture import GOLD, IRON, OAK
from furniture import BOOKS, WOOD
from lib import pack
from lib.shapes import *

# Half its width, where its roof starts, and the ridge.
HALF, FOOT, TOP = 11.1, 17.0, 28.6


def sized(make, *args, **kw):
    """One of the great roof's parts, made to the library's measurements."""
    old = arch.NAVE, arch.NAVE_FOOT, arch.NAVE_TOP
    arch.NAVE, arch.NAVE_FOOT, arch.NAVE_TOP = HALF, FOOT, TOP
    try:
        return make(*args, **kw)
    finally:
        arch.NAVE, arch.NAVE_FOOT, arch.NAVE_TOP = old


def ladder(name="bookLadder", h=4.0, lean=0.95):
    """A ladder on brass wheels, leaning on a bookcase behind it. It stands on
    y = 0, its top at z = 0; front +z."""
    p = Piece(name, smooth=40)
    for s in (-1, 1):
        x = s * 0.24
        p.add(tube([(x, 0.1, lean), (x, h, 0.02)], 0.028, 6), WOOD)
        p.add(tube([(x, h - 0.12, 0.05), (x, h + 0.03, -0.02), (x, h - 0.05, -0.1)], 0.014, 5), GOLD)
        p.add(transform(lathe([(0.0, -0.018), (0.075, -0.018), (0.075, 0.018), (0.0, 0.018)], 14, cap=False), rot("Z", 90)), GOLD, move(x, 0.075, lean))
    n = 12
    for i in range(n):
        t = (i + 0.7) / n
        y, z = lerp(0.1, h, t), lerp(lean, 0.02, t)
        p.add(box(-0.23, 0.23, y - 0.014, y + 0.014, z - 0.045, z + 0.045, 0), OAK)
    return p


def reading_lamp(name="readingLamp"):
    """A brass lamp with a green glass shade, 0.5 m."""
    p = Piece(name, smooth=50)
    p.add(lathe([(0.11, 0), (0.11, 0.015), (0.05, 0.035), (0.016, 0.06), (0.014, 0.2), (0.024, 0.23), (0.013, 0.26), (0.013, 0.42)], 14), GOLD)
    p.add(lathe([(0.17, 0.32), (0.155, 0.38), (0.1, 0.44), (0.03, 0.465), (0.0, 0.468)], 18, cap=False), "#2f9e5a:plain")
    p.add(lathe([(0.0, 0.33), (0.165, 0.322)], 18, cap=False), "#fff0c0:plain+glow")
    p.add(ball(0.018, seg=8, rings=5), GOLD, move(0, 0.485, 0))
    return p


def book_pile(name="bookPile", seed=5):
    """Books somebody meant to put back, 0.6 m high."""
    r = Rand(seed)
    p = Piece(name, smooth=30)
    y = 0.0
    for i in range(9):
        t, w, d = r(0.045, 0.09), r(0.2, 0.27), r(0.28, 0.36)
        m = move(r(-0.03, 0.03), y, r(-0.03, 0.03)) @ rot("Y", r(-24, 24))
        cover = f"{BOOKS[int(r(0, len(BOOKS)))]}:plain"
        for lo, hi in ((0, 0.008), (t - 0.008, t)):
            p.add(box(-w / 2, w / 2, lo, hi, -d / 2, d / 2, 0), cover, m)
        p.add(box(-w / 2, -w / 2 + 0.01, 0, t, -d / 2, d / 2, 0), cover, m)
        p.add(box(-w / 2 + 0.01, w / 2 - 0.012, 0.008, t - 0.008, -d / 2 + 0.01, d / 2 - 0.01, 0), "#e6dcc0:plain", m)
        y += t
    return p


def build():
    """Everything in library.pack: (piece, how far shade reaches, rays)."""
    return [
        (sized(arch.nave_roof, "libraryRoof", 12.0, 2), 1.1, 28),
        (sized(arch.nave_gable, "libraryGable", 21.4, 2.4), 1.1, 28),
        (ladder(), 0.2, 16),
        (reading_lamp(), 0.1, 16),
        (book_pile(), 0.12, 16),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
