# Where the house-elves sleep, off the kitchens: double bunks their own size
# under patchwork quilts, and a line of odd socks. Run by build.sh.
# (The room: shared/src/levels/academyElves.ts.)

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import GOLD, IRON, LINEN, OAK, WOOD, beam, pillow, turned
from lib import pack
from lib.shapes import *

LONG, DEEP = 1.7, 0.94  # a bunk
BEDS = (0.32, 1.22)  # how high the two mattresses are
TOP = 2.02
PATCHES = ["#a8483b", "#c9a227", "#3b6f8c", "#4f8a4f", "#8a5a9e", "#d9c39a", "#b8692f", "#5a7f86"]


def quilt(p, y, seed):
    """A patchwork quilt over the lower two thirds of a mattress, hanging a
    little over its front edge."""
    x0, x1 = -LONG / 2 + 0.56, LONG / 2 - 0.09
    n, m = 6, 4
    z0, z1 = -DEEP / 2 + 0.09, DEEP / 2 - 0.07

    def at(u, v):
        x, z = lerp(x0, x1, u), lerp(z0, z1 + 0.16, v)
        lift = 0.035 * math.sin(math.pi * min(1, v * 1.05)) + 0.012 * math.sin(u * 9 + seed)
        over = max(0.0, z - z1)
        return (x, y + 0.085 + lift - over * 1.15, z1 + over * 0.12 if over else z)

    for i in range(n):
        for j in range(m):
            bm = new()
            k = 2
            v = [at((i + a / k) / n, (j + b / k) / m) for b in range(k + 1) for a in range(k + 1)]
            quads = [(b * (k + 1) + a, (b + 1) * (k + 1) + a, (b + 1) * (k + 1) + a + 1, b * (k + 1) + a + 1) for b in range(k) for a in range(k)]
            faces(bm, v, quads)
            p.add(bm, PATCHES[(i * 3 + j * 5 + seed + (i * j) % 3) % len(PATCHES)] + ":cloth")


def bunk(name, seed):
    """Two beds, one over the other, heads at -x, front +z, a ladder at the foot."""
    p = Piece(name, smooth=42)
    L, D = LONG / 2, DEEP / 2
    post = [(0.05, 0), (0.05, 0.12), (0.036, 0.2), (0.036, 1.9), (0.052, 1.96), (0.03, TOP)]
    for x in (-L + 0.05, L - 0.05):
        for z in (-D + 0.05, D - 0.05):
            p.add(turned(post, 8), OAK, move(x, 0, z))
            p.add(ball(0.05, 0.055, 0.05, 8, 5), WOOD, move(x, TOP + 0.03, z))
    for k, y in enumerate(BEDS):
        p.add(box(-L, L, y - 0.14, y - 0.02, -D, D, 0.015), OAK)
        p.add(box(-L + 0.06, L - 0.06, y - 0.03, y + 0.07, -D + 0.07, D - 0.05, 0.03), LINEN)
        for x in (-L + 0.05, L - 0.05):
            p.add(box(x - 0.02, x + 0.02, y - 0.02, y + 0.34, -D + 0.06, D - 0.06, 0.012), WOOD)
        p.add(box(-L + 0.05, L - 0.05, y - 0.02, y + 0.3, -D + 0.01, -D + 0.05, 0.01), WOOD)
        p.add(pillow(0.34, 0.13, 0.66, 0.42, 12, 6), LINEN, move(-L + 0.29, y + 0.13, 0) @ rot("Z", 8))
        # (A tea towel for a pillowcase: it has the stripes.)
        for z in (-0.2, 0.2):
            p.add(pillow(0.348, 0.134, 0.05, 0.42, 12, 6), "#a8483b:cloth", move(-L + 0.29, y + 0.13, z) @ rot("Z", 8))
        quilt(p, y, seed + k * 4)
    # A rail to keep you in, up there, and the ladder.
    p.add(beam((-L + 0.05, BEDS[1] + 0.27, D - 0.05), (L - 0.5, BEDS[1] + 0.27, D - 0.05), 0.045, 0.03), WOOD)
    for x in (L - 0.44, L - 0.12):
        p.add(beam((x, 0, D + 0.2), (x, BEDS[1] + 0.34, D + 0.01), 0.045, 0.035), WOOD)
    for i in range(5):
        t = (i + 0.7) / 6
        y, z = t * (BEDS[1] + 0.34), lerp(D + 0.2, D + 0.01, t)
        p.add(beam((L - 0.44, y, z), (L - 0.12, y, z), 0.035, 0.035), WOOD)
    # A name plate, and a candle-end on a bracket at the head.
    p.add(box(-L + 0.2, -L + 0.46, BEDS[0] - 0.12, BEDS[0] - 0.045, D, D + 0.014, 0.004), GOLD)
    return p


SOCKS = ["#c9a227", "#a8483b", "#3b6f8c", "#e6dcc4", "#4f8a4f", "#8a5a9e", "#d97f3a", "#2f4f7a", "#c86a8a"]


def sock(p, x, y, color, stripe, turn, k):
    """One sock, hung by its cuff."""
    m = move(x, y, 0) @ rot("Y", turn) @ scale(k)
    leg = tube([(0, 0, 0), (0, -0.12, 0), (0, -0.21, 0.005), (0.018, -0.265, 0.01), (0.075, -0.285, 0.01), (0.135, -0.285, 0.01)], [0.05, 0.047, 0.046, 0.05, 0.043, 0.032], 9, flat=0.55)
    p.add(leg, color + ":cloth", m)
    p.add(tube([(0, 0.006, 0), (0, -0.04, 0)], 0.054, 9, flat=0.6), stripe + ":cloth", m)
    p.add(tube([(0, -0.09, 0), (0, -0.12, 0)], 0.0505, 9, flat=0.6), stripe + ":cloth", m)
    p.add(box(-0.012, 0.012, -0.03, 0.05, -0.022, 0.022, 0.004), WOOD, m)


def sock_line(name="sockLine", w=4.0):
    """Washing line with socks, no two alike, along x: hooks at y = 0."""
    p = Piece(name, smooth=50)

    def rope(t):
        return (lerp(-w / 2, w / 2, t), -0.26 * (1 - (2 * t - 1) ** 2), 0)

    p.add(tube([rope(i / 16) for i in range(17)], 0.009, 5), "#cbb994:cloth")
    for s in (-1, 1):
        p.add(ball(0.035, 0.035, 0.035, 8, 5), IRON, move(s * w / 2, 0, 0))
    for i in range(11):
        t = (i + 0.9 + 0.22 * math.sin(i * 2.3)) / 11.9
        x, y, _ = rope(t)
        sock(p, x, y - 0.02, SOCKS[(i * 4) % len(SOCKS)], SOCKS[(i * 4 + 3) % len(SOCKS)], 14 * math.sin(i * 1.9), 0.85 + 0.25 * abs(math.sin(i * 1.3)))
    return p


def build():
    """Everything in elves.pack: (piece, how far shade reaches, rays)."""
    return [(bunk("elfBunk1", 0), 0.35, 24), (bunk("elfBunk2", 3), 0.35, 24), (sock_line(), 0.15, 24)]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
