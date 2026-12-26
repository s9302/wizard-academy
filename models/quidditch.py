# The Ditchquid stadium (shared/src/levels/ditchfield.ts): the tall towers
# hung with a house's colors, the low stands between them, and the hoops'
# poles. Run by build.sh.
#
# A stand's front is its z = 0, and it goes back from there; the numbers are
# the same as STAND and TOWER in ditchfield.ts.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import pack
from lib.shapes import *

OAK = "#6b4a31:grain"
DARK = "#4a3323:grain"
PLANK = "#8a6343:wood"
GOLD = "#d9b04a:metal"
CREAM = "#dccfae:cloth"
CLOTH = "accent:cloth"

# The low stands: rows of benches, each this much deeper and higher.
FRONT, ROWS, DEEP, RISE, FIRST = 3.2, 5, 0.95, 0.55, 1.2
BACK = FIRST + ROWS * DEEP
# The towers: half their width, and the floor of the box on top.
HALF, FLOOR = 2.9, 20.0

# The house's color, and the one that goes with it.
HOUSES = {
    "Gryffindor": ("#a3202f:cloth", "#e2b33c:cloth"),
    "Slytherin": ("#1c6b3a:cloth", "#c3c8d2:cloth"),
    "Ravenclaw": ("#1f4796:cloth", "#b98a50:cloth"),
    "Hufflepuff": ("#dfb02c:cloth", "#2b2530:cloth"),
    "Staff": ("#4b2f7d:cloth", "#d9b04a:cloth"),
}


def strips(p, x0, x1, n, y0, y1, colors, place, bulge=0.16, tail=0.0):
    """Lengths of cloth side by side, each a fold that swells out along +z.
    tail: they end in points hanging this far below."""
    w = (x1 - x0) / n
    k = 2 if is_far() else 6
    for i in range(n):
        a = x0 + w * i
        out = [(a, 0.08)] + [(a + w * t / k, -0.02 - bulge * math.sin(math.pi * t / k)) for t in range(k + 1)] + [(a + w, 0.08)]
        c = colors[i % len(colors)]
        p.add(prism(out, y0, y1), c, place @ rot("X", -90))
        if tail:
            p.add(prism([(a, y0 + 0.02), (a + w / 2, y0 - tail), (a + w, y0 + 0.02)], 0.0, 0.05), c, place)


def beam(p, a, b, thick, mat, place=None):
    """A square timber from one point to another."""
    d = Vector(b) - Vector(a)
    m = move(*a) @ Vector((0, 1, 0)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    p.add(cube(thick, d.length, thick), mat, (place or Matrix.Identity(4)) @ m)


def tower(house):
    main, second = HOUSES[house]
    p = Piece(f"pitchTower{house}", smooth=40)
    h = HALF
    sides = [rot("Y", a) for a in (0, 90, 180, 270)]
    # The frame: bare at the foot, where you can see the timbers crossing.
    for x in (-h, h):
        for z in (-h, h):
            p.add(cube(0.42, FLOOR + 4.3, 0.42, 0.03), OAK, move(x, 0, z))
            p.add(cube(0.8, 0.5, 0.8, 0.05), "#77727f:rock", move(x, 0, z))
    for m in sides:
        for y0, y1 in ((0.4, 3.4), (3.4, 6.4)):
            beam(p, (-h, y0, h), (h, y1, h), 0.2, DARK, m)
            beam(p, (h, y0, h - 0.12), (-h, y1, h - 0.12), 0.2, DARK, m)
            p.add(box(-h, h, y1 - 0.13, y1 + 0.13, h - 0.13, h + 0.13), OAK, m)
        # The cloth, in long folds, gathered twice on its way down.
        for y0, y1, tail in ((13.2, 19.3, 0), (6.6, 13.2, 0.9)):
            strips(p, -h + 0.05, h - 0.05, 6, y0, y1, [main, second, main, main, second, main], m @ move(0, 0, h + 0.06), 0.17, tail)
        p.add(box(-h - 0.24, h + 0.24, 13.05, 13.35, h, h + 0.34, 0.03), OAK, m)
        # Brackets under the box on top.
        for x in (-h, -h / 3, h / 3, h):
            beam(p, (x, 18.4, h + 0.1), (x, FLOOR - 0.1, h + 0.75), 0.17, OAK, m)
        o = h + 0.65
        p.add(box(-o, o, FLOOR - 0.35, FLOOR - 0.05, o - 0.3, o, 0.03), OAK, m)
        # Its parapet, with a frill of points, and a rail.
        strips(p, -o, o, 8, FLOOR - 0.1, FLOOR + 1.1, [second, main], m @ move(0, 0, o), 0.07, 0.75)
        p.add(box(-o - 0.08, o + 0.08, FLOOR + 1.08, FLOOR + 1.22, o - 0.14, o + 0.16, 0.03), OAK, m)
        # Under the eaves: braces, and another frill.
        for s in (-1, 1):
            beam(p, (s * h, FLOOR + 3.2, h), (s * (h - 1.1), FLOOR + 4.2, h), 0.14, OAK, m)
        e = h + 0.95
        p.add(box(-e, e, FLOOR + 4.15, FLOOR + 4.4, e - 0.24, e, 0.03), OAK, m)
        strips(p, -e, e, 8, FLOOR + 3.85, FLOOR + 4.3, [main, second], m @ move(0, 0, e), 0.05, 0.5)
        # The roof: a tent, each side in two colors.
        steps = 3 if is_far() else 8
        for s, c in ((-1, main), (1, second)):
            rows = []
            for i in range(steps + 1):
                t = i / steps
                r = (e + 0.12) * ((1 - t) ** 1.55) + 0.06
                y = FLOOR + 4.35 + 7.4 * t
                rows.append([(0, y, r), (s * r, y, r)] if s > 0 else [(-r, y, r), (0, y, r)])
            p.add(loft(rows, closed=False), c, m)
    p.add(box(-h - 0.6, h + 0.6, FLOOR - 0.3, FLOOR, -h - 0.6, h + 0.6), PLANK)
    p.add(box(-h - 0.9, h + 0.9, FLOOR + 4.2, FLOOR + 4.34, -h - 0.9, h + 0.9), DARK)
    for i, z in enumerate((0.35, -1.25)):  # two steps up, to see over the heads in front
        p.add(box(-h + 0.25, h - 0.25, FLOOR, FLOOR + 0.5 * (i + 1), -h + 0.2, z + 0.75), PLANK)
    top = FLOOR + 11.6
    p.add(tube([(0, top, 0), (0, top + 2.6, 0)], 0.055, 6), GOLD)
    p.add(ball(0.24, 0.24, 0.24, 10, 6), GOLD, move(0, top + 0.2, 0))
    p.add(prism([(0.05, top + 1.3), (2.1, top + 1.75), (0.05, top + 2.5)], -0.02, 0.02), main)
    return p


def stand(name, wide, more):
    """Low stands: `wide` meters at the front, and `more` for each meter back
    (the ones round the ends are wedges)."""
    p = Piece(name, smooth=40)

    def half(d):
        return (wide + more * d) / 2

    def slab(y0, y1, d0, d1, mat):
        bm = box(-1, 1, y0, y1, -d1, -d0)
        for v in bm.verts:
            v.co.x *= half(-v.co.z)
        p.add(bm, mat)

    # The front: cloth to the ground, a frill, and a rail with knobs.
    n = 8
    strips(p, -half(0), half(0), n, 0.05, FRONT + 0.75, [CLOTH, CLOTH, CREAM, CLOTH], Matrix.Identity(4), 0.13)
    strips(p, -half(0), half(0), n * 2, FRONT + 0.35, FRONT + 0.8, [CREAM, CLOTH], move(0, 0, 0.15), 0.04, 0.6)
    slab(FRONT + 0.78, FRONT + 0.92, -0.22, 0.16, OAK)
    for s in (-1, 1):
        p.add(cube(0.24, FRONT + 1.35, 0.3, 0.03), OAK, move(s * (half(0) - 0.12), 0, 0.12))
        p.add(ball(0.17, 0.17, 0.17, 8, 5), GOLD, move(s * (half(0) - 0.12), FRONT + 1.48, 0.12))
    # Where they stand, and the rows behind it.
    slab(FRONT - 0.2, FRONT, 0.1, FIRST, PLANK)
    for i in range(ROWS):
        y = FRONT + RISE * (i + 1)
        d = FIRST + DEEP * i
        slab(y - RISE - 0.15, y, d, d + DEEP, PLANK)
        slab(y + 0.36, y + 0.44, d + 0.5, d + 0.86, DARK)
        slab(y, y + 0.38, d + 0.64, d + 0.72, OAK)
    # The back: boards at the top, cloth behind those, timbers under them.
    top = FRONT + RISE * ROWS
    slab(top - 0.3, top + 1.3, BACK, BACK + 0.12, PLANK)
    slab(top + 1.28, top + 1.42, BACK - 0.1, BACK + 0.3, OAK)
    away = move(0, 0, -BACK - 0.14) @ rot("Y", 180)
    strips(p, -half(BACK), half(BACK), 8, top - 1.1, top + 1.3, [CLOTH, CREAM], away, 0.1, 0.8)
    for t in (-1, 0, 1):
        for d in (0.6, BACK - 0.15):
            x = t * (half(d) - 0.15)
            y = FRONT - 0.2 if d < 1 else top - 0.4
            p.add(cube(0.26, y, 0.26), OAK, move(x, 0, -d))
    b = BACK - 0.15
    for s in (-1, 1):
        w = half(b) - 0.15
        beam(p, (0, 0.2, -b), (s * w, top - 1, -b), 0.17, DARK)
        beam(p, (s * w, 0.2, -b + 0.1), (0, top - 1, -b + 0.1), 0.17, DARK)
        beam(p, (s * (half(0.6) - 0.15), 0.3, -0.6), (s * w, top - 1, -b), 0.17, DARK)
    slab(2.4, 2.6, b - 0.1, b + 0.1, OAK)
    return p


def pole():
    """A hoop's pole, 10 m high (stretched to fit), and its foot."""
    p = Piece("hoopPole", smooth=40)
    p.add(lathe([(0.2, 0), (0.15, 5), (0.11, 10)], 12), GOLD)
    return p


def pole_foot():
    p = Piece("hoopFoot", smooth=40)
    p.add(lathe([(1.0, 0), (1.0, 0.22), (0.75, 0.3), (0.7, 0.55), (0.42, 0.66), (0.3, 1.3), (0.36, 1.4), (0.2, 1.55)], 20), "#b8923a:metal")
    return p


def collar():
    """What holds the hoop: its middle at y = 0."""
    p = Piece("hoopCollar", on=None, smooth=40)
    p.add(lathe([(0.12, -0.75), (0.24, -0.6), (0.16, -0.4), (0.26, -0.16), (0.14, 0.0)], 12), GOLD)
    return p


def sand():
    """The scoring area: a disc 1 m in radius, stretched to fit."""
    p = Piece("pitchSand", on=None, smooth=40)
    p.add(lathe([(1.03, 0.0), (1.03, 0.09), (0.99, 0.09)], 56, sides=True, cap=False), "#ece8dc:plain")
    p.add(lathe([(0.99, 0.0), (0.99, 0.085), (0.0, 0.085)], 56, sides=True, cap=False), "#c9b078:sand")
    return p


CURVE = 2 * math.tan(math.pi / 32)  # 16 stands round each end


def build():
    """Everything in quidditch.pack: (piece, how far shade reaches, rays)."""
    return [(tower(h), 1.6, 28) for h in HOUSES] + [
        (stand("pitchStand", 10.0, 0), 1.4, 28),
        (stand("pitchStandCurve", 45 * CURVE, CURVE), 1.4, 28),
        (pole(), 0.2, 12),
        (pole_foot(), 0.3, 20),
        (collar(), 0.2, 16),
        (sand(), 0.1, 4),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
