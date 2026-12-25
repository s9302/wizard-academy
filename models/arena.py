# What the arenas' wooden blocks turn into: crates, barrels, sacks. Run by
# build.sh.
#
# Each fills a cube 1 m on a side (standing on y = 0, middle at x = z = 0):
# levels/dress.ts stretches them to fit the block they stand for, so they
# reach their cube's faces all round. The wood takes the block's color.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import noise

from lib import pack
from lib.shapes import *

PLANKS = "accent:wood"
BOARD = "accent:grain"
IRON = "iron:metal"
ROPE = "#b89a68:cloth"
SACK = "#c2ab7e:cloth"

# The five faces you can see, as turns of a face that looks along +z.
SIDES = [rot("Y", a) for a in (0, 90, 180, 270)]
TOP = move(0, 0.5, 0) @ rot("X", -90) @ move(0, -0.5, 0)


def slat(x0, x1, y0, y1, z0, z1, bevel=0.012, ends=False):
    """A board lying on a face: its front, its worn edges and its long sides
    (ends: the short ones too). Its back can't be seen."""
    bm = new()
    b = min(bevel, (x1 - x0) * 0.3, (y1 - y0) * 0.3)
    outer = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    inner = [(x0 + b, y0 + b), (x1 - b, y0 + b), (x1 - b, y1 - b), (x0 + b, y1 - b)]
    verts = [(x, y, z0) for x, y in outer] + [(x, y, z1 - b) for x, y in outer] + [(x, y, z1) for x, y in inner]
    polys = [(8, 9, 10, 11)]
    upright = y1 - y0 > x1 - x0
    for i in range(4):
        k = (i + 1) % 4
        polys.append((4 + i, 4 + k, 8 + k, 8 + i))
        if ends or (i % 2 == 1) == upright:
            polys.append((i, k, 4 + k, 4 + i))
    faces(bm, verts, polys)
    return bm


def slanted(bm, deg, x=0.0, y=0.5):
    return transform(bm, move(x, y, 0) @ rot("Z", deg) @ move(-x, -y, 0))


def crate(name, brace="slash", seed=1):
    """A slatted crate. brace: slash (one diagonal), cross, or bands (iron)."""
    r = Rand(seed)
    p = Piece(name, smooth=30)
    p.small = 0.05
    deep = 0.45  # where the planks lie, under the frame
    wide = 0.125
    for i, at in enumerate(SIDES + [TOP]):
        panel = new()
        faces(panel, [(-0.44, 0.06, deep), (0.44, 0.06, deep), (0.44, 0.94, deep), (-0.44, 0.94, deep)], [(0, 1, 2, 3)])
        p.add(tint(panel, -0.14), PLANKS, at)
        for x0, x1 in ((-0.5, -0.5 + wide), (0.5 - wide, 0.5)):
            p.add(tint(slat(x0, x1, 0, 1, deep, 0.5), r(-0.08, 0.06)), BOARD, at)
        for y0, y1 in ((0, wide), (1 - wide, 1)):
            p.add(tint(slat(-0.5 + wide, 0.5 - wide, y0, y1, deep, 0.492), r(-0.1, 0.04)), BOARD, at)
        if brace == "slash" or brace == "cross":
            long = (1 - 2 * wide) * 1.32
            turns = (45,) if brace == "slash" else (45, -45)
            for k, deg in enumerate(turns if i % 2 == 0 else [-t for t in turns]):
                b = slat(-long / 2, long / 2, 0.5 - 0.05, 0.5 + 0.05, deep, 0.482 - 0.006 * k)
                p.add(tint(slanted(b, deg), r(-0.12, 0.02)), BOARD, at)
        else:
            for y in (0.3, 0.7) if i < 4 else ():
                p.add(slat(-0.5, 0.5, y - 0.03, y + 0.03, deep, 0.505, 0.006), IRON, at)
    if brace == "bands":
        for at in SIDES[::2]:  # rope handles
            p.add(tube([(-0.16, 0.56, 0.5), (-0.12, 0.49, 0.535), (0, 0.46, 0.55), (0.12, 0.49, 0.535), (0.16, 0.56, 0.5)], 0.018, 5), ROPE + "+fine", at)
    return p


def cask(p, at, r=0.5, h=1.0, n=12, seed=1):
    """A barrel standing on its end."""
    k = Rand(seed)
    rows = [(0.0, 0.8), (0.17, 0.92), (0.36, 0.99), (0.64, 0.99), (0.83, 0.92), (1.0, 0.8)]
    staves = lathe([(r * w, y * h) for y, w in rows], n, cap=False)
    shade = [k(-0.14, 0.08) for _ in range(n)]
    tint(staves, lambda co: shade[int((math.atan2(co.z, co.x) / TAU % 1) * n) % n])
    p.add(turn_uv(staves), BOARD, at)
    for y, w in ((0.1, 0.875), (0.3, 0.985), (0.7, 0.985), (0.9, 0.875)):
        band = 0.028 * h
        p.add(lathe([(r * w, y * h - band), (r * w + 0.014, y * h - band * 0.8), (r * w + 0.014, y * h + band * 0.8), (r * w, y * h + band)], n, cap=False), IRON, at)
    # The lid sits a little below the rim.
    p.add(tint(lathe([(r * 0.8, h), (r * 0.74, h), (r * 0.74, h - 0.035), (0, h - 0.035)], n, cap=False), -0.1), PLANKS, at)


def barrel(name="barrel"):
    p = Piece(name, smooth=35)
    cask(p, Matrix.Identity(4), 0.49, 1.0, 14, 5)
    return p


def casks(name="casks"):
    """Four small ones on a pallet."""
    p = Piece(name, smooth=35)
    for z in (-0.36, 0, 0.36):
        p.add(tint(box(-0.5, 0.5, 0, 0.05, z - 0.07, z + 0.07), -0.25), BOARD)
    for i in range(5):
        x = -0.4 + i * 0.2
        p.add(tint(box(x - 0.085, x + 0.085, 0.05, 0.085, -0.5, 0.5, 0.008), -0.1), BOARD)
    for i, (x, z) in enumerate(((-0.25, -0.25), (0.25, -0.25), (-0.25, 0.25), (0.25, 0.25))):
        cask(p, move(x, 0.085, z), 0.245, 0.915, 10, 11 + i)
    return p


def sacks(name="sacks", seed=3):
    """Full sacks, piled up."""
    r = Rand(seed)
    p = Piece(name, smooth=60)

    def sack(x, y, z, w, h, d, turn):
        bm = ball(1, seg=12, rings=7)
        soft = 0.55

        def q(v):
            return math.copysign(abs(v) ** soft, v)

        for v in bm.verts:
            c = v.co
            pinch = 1 - 0.14 * abs(c.x) ** 3
            v.co = Vector((q(c.x) * w / 2, q(c.y) * h / 2 * pinch, q(c.z) * d / 2 * pinch))
        displace(bm, lambda co, n: 0.03 * noise.noise(co * 5 + Vector((x * 7, y * 9, z * 5))))
        at = move(x, y + h / 2, z) @ rot("Y", turn) @ rot("X", r(-4, 4))
        p.add(tint(bm, lambda co: 0.16 * noise.noise(co * 3 + Vector((x, y, z))) + 0.1 * co.y / h), SACK, at)
        p.add(tube([(w * 0.46, 0, 0), (w * 0.53, 0.015, 0)], [0.045, 0.065], 6), SACK + "+fine", at)

    for j in range(3):
        y = j * 0.33
        for i in range(2):
            s = -0.25 + i * 0.5
            if j % 2:
                sack(s, y, 0, 0.98, 0.36, 0.5, 90 + r(-4, 4))
            else:
                sack(0, y, s, 0.98, 0.36, 0.5, r(-4, 4))
    return p


def build():
    out = [(crate("crate1", "slash", 1), 0.35, 24), (crate("crate2", "cross", 2), 0.35, 24), (crate("crate3", "bands", 3), 0.35, 24)]
    out += [(barrel(), 0.4, 24), (casks(), 0.4, 24), (sacks(), 0.4, 24)]
    return out


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
