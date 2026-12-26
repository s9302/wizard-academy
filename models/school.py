# What's in the Schoolroom Wing: desks, and whatever each subject needs. A
# dragon's bones for Defence, an organ for the choir, rune stones, crystal
# balls, a telephone box for Muggle Studies; and the teachers' lounge. Run by
# build.sh.
#
# The rooms themselves: shared/src/levels/academySchoolRooms.ts.

import math
import os
import sys

import bmesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import architecture as arch
from architecture import GOLD, IRON, LEAD, OAK, ROOF, TRIM, WALL, slope_uv
from furniture import CLOTH, WOOD, turned
from lib import pack
from lib.shapes import *

BONE = "#e2dcc4:bone"
BRASS = "#b8923a:metal"
SILVER = "#c9ccd8:metal"
PAPER = "#efe6cf:plain"
CHINA = "#e9e6ee:plain"
CLEAR = "#dfeaff:clear+glow"  # glass you can see through (client/src/graphics/clearGlass.ts)
BLACK = "#1d1a22:metal"
RUNE = "#7fd8ff:plain+glow"
TOAD = "#7a8a4a:hide"


def school_desk(name="schoolDesk"):
    """A desk for two, 1.9 m wide. Whoever sits at it looks along +z."""
    p = Piece(name, smooth=36)
    top = [(-0.32, 0.72), (0.18, 0.79), (0.32, 0.79), (0.32, 0.755), (0.18, 0.755), (-0.32, 0.685)]
    p.add(transform(prism(top, -0.95, 0.95, bevel=0.008), rot("Y", -90)), WOOD)
    for x in (-0.86, 0, 0.86):
        side = [(-0.24, 0.0), (0.26, 0.0), (0.26, 0.07), (0.12, 0.14), (0.1, 0.55), (0.28, 0.75), (-0.28, 0.69), (-0.1, 0.52), (-0.08, 0.14), (-0.24, 0.07)]
        p.add(transform(prism(side, -0.025, 0.025, bevel=0.006), move(x, 0, 0) @ rot("Y", -90)), OAK)
    p.add(box(-0.84, 0.84, 0.36, 0.7, 0.15, 0.18, 0), OAK)
    p.add(box(-0.84, 0.84, 0.5, 0.52, -0.2, 0.16, 0), OAK)  # (the shelf for books)
    for s in (-1, 1):
        x = s * 0.72
        p.add(lathe([(0.035, 0), (0.045, 0.02), (0.04, 0.05), (0.02, 0.06), (0.024, 0.07)], 10), "#2a3350:metal", move(x, 0.79, 0.25))
        p.add(tube([(x, 0.83, 0.25), (x + s * 0.03, 0.95, 0.22), (x + s * 0.09, 1.07, 0.17)], [0.004, 0.02, 0.003], 5, flat=0.25), "#f4f0ff:plain+fine")
        sheet = transform(box(-0.15, 0.15, 0, 0.006, -0.19, 0.19, 0), move(s * 0.4, 0.765, -0.06) @ rot("X", -8) @ rot("Y", s * 7))
        p.add(sheet, PAPER + "+fine")
        p.add(box(s * 0.4 - 0.11, s * 0.4 + 0.11, 0.52, 0.6, -0.14, 0.12, 0.008), "#8c2a3c:cloth+fine" if s > 0 else "#2f6fa8:cloth+fine")
    return p


def dragon_bones(name="dragonBones"):
    """A young dragon's skeleton, 7 m from nose to tail, hung from the ceiling
    on wires (y = 0 is its middle, its nose is at +z)."""
    p = Piece(name, on=None, smooth=50)
    spine = []
    for i in range(33):
        t = i / 32
        z = lerp(-3.7, 2.4, t)
        y = 0.16 * math.sin(t * 5.2) + (0.55 * smooth((t - 0.8) / 0.2)) - 0.35 * smooth((0.35 - t) / 0.35)
        x = 0.5 * smooth((0.45 - t) / 0.45) * math.sin(t * 7)
        spine.append((x, y, z))
    p.add(tube(spine, [lerp(0.02, 0.05, smooth(i / 20)) for i in range(33)], 6), BONE)
    for i in range(1, 32):
        a = spine[i]
        k = lerp(0.35, 1.0, smooth(i / 18)) * (1 if i < 27 else 0.75)
        p.add(ball(0.085 * k, 0.075 * k, 0.05, 7, 5), BONE, move(*a))
        p.add(tube([(a[0], a[1], a[2]), (a[0], a[1] + 0.25 * k, a[2] - 0.08)], [0.03 * k, 0.008], 4), BONE)
    for i in range(16, 26):
        x, y, z = spine[i]
        w = 0.52 * math.sin(math.pi * (i - 14) / 13)
        for s in (-1, 1):
            p.add(tube([(x, y, z), (x + s * w * 0.75, y - 0.1, z + 0.03), (x + s * w, y - 0.45, z + 0.08), (x + s * w * 0.65, y - 0.85 * w / 0.52, z + 0.14), (x + s * 0.06, y - 0.95 * w / 0.52, z + 0.18)], [0.028, 0.026, 0.022, 0.018, 0.012], 5), BONE)
    # The skull: a long snout, brow ridges, horns swept back, a jaw hanging open.
    x, y, z = spine[-1]
    head = move(x, y, z) @ rot("X", 12)
    rings = []
    for dz, w, h, up in ((-0.1, 0.13, 0.12, 0), (0.12, 0.23, 0.19, 0.05), (0.35, 0.24, 0.17, 0.05), (0.6, 0.15, 0.11, 0.0), (0.9, 0.12, 0.08, -0.02), (1.08, 0.07, 0.05, -0.02)):
        rings.append([(w * math.cos(TAU * k / 10), up + h * math.sin(TAU * k / 10), dz) for k in range(10)])
    p.add(fix_normals(loft(rings)), BONE, head)
    for s in (-1, 1):
        p.add(ball(0.085, 0.07, 0.09, 8, 6), "#1a1418:plain", head @ move(s * 0.185, 0.09, 0.36))
        p.add(ball(0.025, 0.02, 0.045, 6, 4), "#1a1418:plain", head @ move(s * 0.06, 0.035, 0.98))
        p.add(tube([(s * 0.12, 0.17, 0.15), (s * 0.24, 0.32, -0.15), (s * 0.3, 0.36, -0.5), (s * 0.27, 0.46, -0.8)], [0.06, 0.05, 0.03, 0.006], 6), "#a89c7c:bone", head)
        p.add(tube([(s * 0.2, -0.04, 0.1), (s * 0.19, -0.26, 0.35), (s * 0.1, -0.33, 0.75), (0, -0.33, 0.98)], [0.04, 0.045, 0.035, 0.03], 6), BONE, head)
        for k in range(6):
            dz = 0.5 + k * 0.095
            r = lerp(0.15, 0.07, k / 5)
            p.add(lathe([(0.016, 0), (0.012, -0.05), (0.0, -0.1)], 5, cap=False), "#f4f0e0:bone", head @ move(s * r, -0.05, dz))
            p.add(lathe([(0.014, 0), (0.01, 0.045), (0.0, 0.08)], 5, cap=False), "#f4f0e0:bone", head @ move(s * r * 0.85, -0.31, dz))
    # Wings, half open: one long arm and four fingers each.
    for s in (-1, 1):
        a = (s * 0.18, 0.12, 1.15)
        b, c = (s * 1.05, 0.62, 0.7), (s * 1.75, 0.9, 1.45)
        for u, v, r in ((a, b, 0.045), (b, c, 0.038)):
            p.add(tube([u, tuple(lerp(u[i], v[i], 0.5) for i in range(3)), v], [r * 1.3, r * 0.8, r * 1.3], 6), BONE)
        for j, tip in enumerate([(3.0, 0.75, 0.9), (2.9, 0.3, -0.2), (2.35, 0.0, -1.0), (1.6, -0.1, -1.35)]):
            mid = (s * lerp(1.75, tip[0], 0.5), lerp(0.9, tip[1], 0.45) + 0.18, lerp(1.45, tip[2], 0.5))
            p.add(tube([c, mid, (s * tip[0], tip[1], tip[2])], [0.026, 0.02, 0.006], 5), BONE)
    # Legs, tucked up.
    for z0, k in ((1.0, 0.8), (-0.55, 1.0)):
        for s in (-1, 1):
            hip, knee, heel = (s * 0.2, -0.15, z0), (s * 0.5, -0.55 * k - 0.2, z0 + 0.3), (s * 0.45, -0.95 * k - 0.15, z0 - 0.12)
            p.add(tube([hip, knee], [0.05, 0.045], 6), BONE)
            p.add(tube([knee, heel], [0.042, 0.03], 6), BONE)
            for d in (-0.13, 0, 0.13):
                p.add(tube([heel, (heel[0] + d, heel[1] - 0.12, heel[2] + 0.22), (heel[0] + d * 1.3, heel[1] - 0.24, heel[2] + 0.3)], [0.022, 0.018, 0.004], 5), BONE)
    for z in (-1.8, 0.2, 2.2):
        for s in (-1, 1):
            p.add(tube([(0, 0.15, z), (s * 0.5, 2.2, z)], 0.008, 3), IRON)
    return p


def cage(name="birdCage"):
    """A brass cage with a dome, 0.62 m high."""
    p = Piece(name, smooth=50)
    p.add(lathe([(0.24, 0), (0.25, 0.02), (0.23, 0.05), (0, 0.05)], 20, cap=False), BRASS)
    for i in range(16):
        a = TAU * i / 16
        c, s = math.cos(a), math.sin(a)
        p.add(tube([(c * 0.21, 0.04, s * 0.21), (c * 0.21, 0.36, s * 0.21), (c * 0.15, 0.49, s * 0.15), (0, 0.55, 0)], 0.005, 4), BRASS)
    for y in (0.2, 0.36):
        p.add(tube([(math.cos(TAU * i / 20) * 0.212, y, math.sin(TAU * i / 20) * 0.212) for i in range(21)], 0.006, 4), BRASS)
    p.add(tube([(0.045 * math.sin(TAU * i / 10), 0.59 - 0.045 * math.cos(TAU * i / 10), 0) for i in range(11)], 0.007, 5), BRASS)
    p.add(tube([(-0.2, 0.17, 0), (0.2, 0.17, 0)], 0.01, 5), WOOD)
    return p


def pot_shape(p, m, k=1.0, mat=CHINA, trim="accent:plain"):
    p.add(lathe([(0.05, 0), (0.1, 0.03), (0.12, 0.09), (0.09, 0.15), (0.05, 0.165)], 16), mat, m @ scale(k))
    p.add(lathe([(0.055, 0.163), (0.045, 0.185), (0.012, 0.195), (0.018, 0.215), (0, 0.225)], 12, cap=False), trim, m @ scale(k))
    p.add(tube([(0.1, 0.06, 0), (0.17, 0.09, 0), (0.2, 0.165, 0)], [0.024, 0.016, 0.012], 7), mat, m @ scale(k))
    p.add(tube([(-0.1, 0.13, 0), (-0.17, 0.14, 0), (-0.175, 0.08, 0), (-0.11, 0.05, 0)], 0.01, 6), trim, m @ scale(k))


def cup_shape(p, m, tea=True):
    p.add(lathe([(0.03, 0), (0.075, 0.008), (0.08, 0.014), (0.03, 0.01)], 14, cap=False), CHINA, m)
    p.add(lathe([(0.02, 0.012), (0.036, 0.03), (0.045, 0.07), (0.04, 0.07), (0.03, 0.035)], 12, cap=False), CHINA, m)
    if tea:
        p.add(lathe([(0.039, 0.06), (0, 0.06)], 12, cap=False), "#7a4a22:plain", m)
    p.add(tube([(0.042, 0.06, 0), (0.066, 0.055, 0), (0.06, 0.03, 0), (0.036, 0.03, 0)], 0.005, 5), "accent:plain", m)


def tea_set(name="teaSet"):
    """A pot, three cups and a plate of biscuits, for a table."""
    p = Piece(name, smooth=50)
    pot_shape(p, move(0, 0, -0.02))
    for x, z, a in ((0.27, 0.14, 40), (-0.27, 0.12, 200), (0.05, -0.27, 100)):
        cup_shape(p, move(x, 0, z) @ rot("Y", a))
    p.add(lathe([(0.05, 0), (0.12, 0.012), (0.125, 0.02), (0.05, 0.01), (0, 0.01)], 16, cap=False), CHINA, move(0.02, 0, 0.27))
    r = Rand(5)
    for i in range(6):
        p.add(lathe([(0.03, 0), (0.032, 0.006), (0.028, 0.012), (0, 0.013)], 9), "#c08a48:plain", move(0.02 + r(-0.05, 0.05), 0.014 + i * 0.006, 0.27 + r(-0.05, 0.05)))
    return p


def tortoise_pot(name="tortoisePot"):
    """Somebody's homework: it was a tortoise. It's mostly a teapot now."""
    p = Piece(name, smooth=50)
    p.add(lathe([(0.07, 0.05), (0.16, 0.07), (0.175, 0.1), (0.14, 0.17), (0.06, 0.215)], 14), "#6f7f3f:scales")
    p.add(lathe([(0.062, 0.213), (0.05, 0.235), (0.014, 0.245), (0.02, 0.268), (0, 0.28)], 12, cap=False), CHINA)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.add(tube([(sx * 0.09, 0.09, sz * 0.09), (sx * 0.14, 0.05, sz * 0.13), (sx * 0.15, 0.0, sz * 0.14)], [0.03, 0.03, 0.034], 7), "#8a8f5a:hide")
    p.add(tube([(0.13, 0.11, 0), (0.22, 0.12, 0), (0.26, 0.2, 0)], [0.035, 0.022, 0.017], 8), CHINA)
    p.add(tube([(-0.13, 0.12, 0), (-0.22, 0.13, 0), (-0.27, 0.16, 0)], [0.025, 0.026, 0.034], 8), "#8a8f5a:hide")
    p.add(ball(0.045, 0.036, 0.036, 9, 6), "#8a8f5a:hide", move(-0.29, 0.17, 0))
    for s in (-1, 1):
        p.add(ball(0.009, seg=6, rings=4), "#14110e:plain", move(-0.315, 0.183, s * 0.022))
    return p


def crystal_ball(name="crystalBall"):
    """On three brass claws, with something moving in it. 0.36 m high."""
    p = Piece(name, smooth=60)
    p.add(lathe([(0.12, 0), (0.125, 0.02), (0.09, 0.04), (0.06, 0.06), (0, 0.06)], 18, cap=False), BRASS)
    for i in range(3):
        a = TAU * i / 3
        c, s = math.cos(a), math.sin(a)
        p.add(tube([(c * 0.07, 0.04, s * 0.07), (c * 0.13, 0.09, s * 0.13), (c * 0.148, 0.17, s * 0.148), (c * 0.13, 0.22, s * 0.13)], [0.016, 0.014, 0.011, 0.004], 6), BRASS)
    p.add(ball(0.14, seg=22, rings=14), CLEAR, move(0, 0.2, 0))
    r = Rand(9)
    for i in range(3):
        a = r(0, TAU)
        p.add(tube([(0.07 * math.cos(a + t * 1.3) * (1 - t * 0.12), 0.13 + t * 0.035, 0.07 * math.sin(a + t * 1.3) * (1 - t * 0.12)) for t in range(5)], [0.004, 0.018, 0.024, 0.016, 0.003], 6), ["#c9a6ff:plain+glow", "#8fd0ff:plain+glow", "#ffd0f0:plain+glow"][i])
    return p


def pouf(name="pouf"):
    """A fat round cushion to sit on, 0.42 m high."""
    p = Piece(name, smooth=60)
    n = 16
    bm = lathe([(0.26, 0), (0.37, 0.05), (0.4, 0.2), (0.36, 0.35), (0.22, 0.415), (0.04, 0.405), (0, 0.395)], n * 2, cap=False)
    displace(bm, lambda co, no: 0.012 * math.cos(math.atan2(co.z, co.x) * n) if co.y > 0.02 and math.hypot(co.x, co.z) > 0.1 else 0.0)
    p.add(bm, CLOTH)
    p.add(ball(0.035, 0.015, 0.035, 8, 5), GOLD, move(0, 0.405, 0))
    p.add(tube([(math.cos(TAU * i / 24) * 0.405, 0.2, math.sin(TAU * i / 24) * 0.405) for i in range(25)], 0.014, 5), GOLD)
    return p


def seer_table(name="seerTable"):
    """A little round table under a fringed shawl, 1.2 m across, 0.56 high."""
    p = Piece(name, smooth=60)
    n = 40
    rings = []
    for r, y, fold in ((0.0, 0.56, 0), (0.56, 0.56, 0), (0.6, 0.545, 0), (0.63, 0.4, 0.02), (0.65, 0.2, 0.04), (0.66, 0.12, 0.045)):
        rings.append([((r + fold * math.sin(TAU * k * 10 / n)) * math.cos(TAU * k / n), y, (r + fold * math.sin(TAU * k * 10 / n)) * math.sin(TAU * k / n)) for k in range(n)])
    p.add(fix_normals(loft(rings[1:], caps=False)), CLOTH)
    p.add(prism(circle(0, 0, 0.565, n), -0.555, -0.56 + 0.001), CLOTH, rot("X", 90))
    for r in (0.5, 0.3):
        p.add(tube([(math.cos(TAU * i / n) * r, 0.562, math.sin(TAU * i / n) * r) for i in range(n + 1)], 0.007, 4), GOLD)
    for k in range(n):
        a = TAU * k / n
        r = 0.66 + 0.045 * math.sin(TAU * k * 10 / n)
        p.add(tube([(r * math.cos(a), 0.13, r * math.sin(a)), (r * math.cos(a), 0.05, r * math.sin(a))], 0.009, 3), GOLD + "+fine")
    p.add(turned([(0.05, 0.1), (0.04, 0.3), (0.05, 0.54)], 8), OAK)
    for i in range(3):
        a = TAU * i / 3
        p.add(tube([(0, 0.14, 0), (math.cos(a) * 0.3, 0.02, math.sin(a) * 0.3)], [0.035, 0.025], 6), OAK)
    return p


def organ(name="organ"):
    """The choir's organ, 4.4 m wide and 6 m high: its back is at z = 0, and
    whoever plays it sits in front."""
    p = Piece(name, on=["ground", "wall"], smooth=45)
    p.add(box(-2.2, 2.2, 0, 1.5, 0, 0.8, 0.02), OAK)
    p.add(box(-2.28, 2.28, 1.5, 1.64, -0.0, 0.88, 0.03), WOOD)
    for x in (-1.75, -1.2, 1.2, 1.75):
        p.add(transform(prism(rounded(0.46, 1.1, 0.05), 0, 0.03, [rounded(0.32, 0.94, 0.04)], bevel=0.01, back=False), move(x, 0.76, 0.8)), WOOD)
    # The keys: three rows of them, and the pedals below.
    p.add(box(-0.86, 0.86, 0.62, 0.74, 0.8, 1.32, 0.015), WOOD)
    for s in (-1, 1):
        p.add(box(s * 0.92 - 0.07, s * 0.92 + 0.07, 0, 1.28, 0.8, 1.3, 0.02), OAK)
        for k in range(8):
            p.add(lathe([(0.018, 0), (0.026, 0.03), (0, 0.034)], 7), "#efe6cf:plain+fine", move(s * (0.64 + 0.09 * (k % 2)), 1.16 + 0.07 * (k // 2), 0.84) @ rot("X", 90))
    for row in range(3):
        y, z = 0.76 + row * 0.12, 1.12 - row * 0.15
        p.add(box(-0.56, 0.56, y - 0.03, y, z - 0.16, z + 0.12, 0), "#f0ead8:plain")
        for k in range(22):
            if k % 7 not in (2, 6):
                x = -0.56 + (k + 1) * 1.12 / 23
                p.add(box(x - 0.012, x + 0.012, y, y + 0.014, z - 0.14, z + 0.03, 0), "#16131a:plain+fine")
    for k in range(13):
        x = -0.6 + k * 0.1
        p.add(box(x - 0.03, x + 0.03, 0.05, 0.09, 0.85, 1.35, 0), WOOD + "+fine")
    p.add(transform(box(-0.4, 0.4, 0, 0.5, 0, 0.02, 0), move(0, 1.2, 0.84) @ rot("X", -14)), WOOD)
    for s in (-1, 1):
        p.add(transform(box(s * 0.17 - 0.16, s * 0.17 + 0.16, 0.03, 0.42, 0.02, 0.028, 0), move(0, 1.2, 0.84) @ rot("X", -14)), PAPER)
    # Pipes: a tower in the middle, one at either end, and wings between them.
    def pipe(x, z, h, r):
        p.add(lathe([(r * 0.35, 0), (r, 0.28), (r, h), (r * 0.86, h), (r * 0.86, h - 0.15)], 12, cap=False), "#c8c6cf:metal", move(x, 1.64, z))
        p.add(lathe([(r * 1.04, 0.28), (r * 1.04, 0.33)], 12, cap=False), GOLD, move(x, 1.64, z))
        p.add(transform(prism([(-r * 0.5, 0.36), (r * 0.5, 0.36), (0, 0.36 + r * 2.4)], 0, 0.012, back=False), move(x, 1.64, z + r * 0.96)), "#2a2630:plain")
    for x0, tall, count, r in ((0, 3.7, 5, 0.125), (-1.8, 3.2, 3, 0.115), (1.8, 3.2, 3, 0.115)):
        for i in range(count):
            t = i - (count - 1) / 2
            pipe(x0 + t * r * 2.12, 0.5 - abs(t) * 0.09, tall - abs(t) * 0.26, r)
        w = count * r * 1.12
        top = 1.64 + tall
        p.add(box(x0 - w, x0 + w, top + 0.02, top + 0.16, 0.04, 0.72, 0.025), OAK)
        p.add(transform(prism([(-w, 0), (w, 0), (w * 0.55, 0.22), (0, 0.55), (-w * 0.55, 0.22)], 0, 0.08, bevel=0.015), move(x0, top + 0.16, 0.5)), OAK)
        p.add(ball(0.07, 0.1, 0.07, 9, 6), GOLD, move(x0, top + 0.78, 0.54))
        for s in (-1, 1):
            p.add(box(x0 + s * w - 0.035, x0 + s * w + 0.035, 1.64, top + 0.02, 0.1, 0.62, 0.012), OAK)
    for s in (-1, 1):
        for i in range(6):
            pipe(s * (0.8 + i * 0.112), 0.4, 1.55 + 0.17 * abs(i - 2.5) + 0.35, 0.05)
        p.add(box(min(s * 0.72, s * 1.42), max(s * 0.72, s * 1.42), 1.64, 1.8, 0.3, 0.52, 0.01), OAK)
    p.add(box(-2.1, 2.1, 1.64, 4.3, 0.0, 0.06, 0), OAK)
    return p


def harp(name="harp"):
    """A gilt harp, 1.85 m high. (It plays itself, when it's in the mood.)"""
    p = Piece(name, smooth=50)
    p.add(transform(prism(rounded(0.34, 0.66, 0.08), 0, 0.09, bevel=0.02), rot("X", -90)), OAK)
    p.add(tube([(0, 0.08, 0.27), (0, 0.9, 0.36), (0, 1.62, 0.42)], [0.05, 0.036, 0.045], 9), GOLD)
    neck = [(0, 1.62, 0.42), (0, 1.8, 0.33), (0, 1.76, 0.14), (0, 1.55, -0.06), (0, 1.5, -0.26), (0, 1.56, -0.4)]
    p.add(tube(neck, [0.055, 0.05, 0.045, 0.045, 0.045, 0.03], 8), GOLD)
    p.add(ball(0.075, seg=10, rings=7), GOLD, move(0, 1.86, 0.4))
    foot, top = Vector((0, 0.08, 0.12)), Vector((0, 1.52, -0.38))
    p.add(tube([tuple(foot), tuple(foot.lerp(top, 0.5)), tuple(top)], [0.13, 0.09, 0.045], 10), WOOD)
    for i in range(17):
        t = (i + 0.5) / 17
        b = Vector(neck[min(len(neck) - 2, int((t) * 4.6))]).lerp(Vector(neck[min(len(neck) - 1, int(t * 4.6) + 1)]), t * 4.6 % 1)
        a = foot.lerp(top, 0.06 + t * 0.88)
        p.add(tube([tuple(a), tuple(b)], 0.004, 3), "#8c2a3c:plain" if i % 7 == 0 else "#f0e6c8:plain")
    return p


def music_stand(name="musicStand"):
    p = Piece(name, smooth=50)
    for i in range(3):
        a = TAU * i / 3 + 0.5
        p.add(tube([(0, 0.24, 0), (math.cos(a) * 0.12, 0.16, math.sin(a) * 0.12), (math.cos(a) * 0.26, 0, math.sin(a) * 0.26)], 0.012, 5), BLACK)
    p.add(tube([(0, 0.2, 0), (0, 1.12, 0)], 0.013, 6), BLACK)
    m = move(0, 1.08, 0) @ rot("X", -18)
    p.add(box(-0.27, 0.27, 0, 0.36, -0.01, 0.01, 0), BLACK, m)
    p.add(box(-0.27, 0.27, 0, 0.015, 0, 0.06, 0), BLACK, m)
    for s in (-1, 1):
        p.add(box(s * 0.125 - 0.12, s * 0.125 + 0.12, 0.02, 0.33, 0.012, 0.018, 0), PAPER, m)
        for k in range(5):
            p.add(box(s * 0.125 - 0.1, s * 0.125 + 0.1, 0.07 + k * 0.052, 0.08 + k * 0.052, 0.018, 0.02, 0), "#3a3340:plain+fine", m)
    return p


def choir_toad(name="choirToad"):
    """A large toad on a velvet cushion: the choir's bass section. (+z)"""
    p = Piece(name, smooth=60)
    p.add(transform(ball(0.28, 0.075, 0.24, 16, 8), move(0, 0.075, 0)), CLOTH)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.add(ball(0.022, seg=6, rings=4), GOLD, move(sx * 0.21, 0.08, sz * 0.17))
    p.add(ball(0.17, 0.115, 0.17, 14, 9), TOAD, move(0, 0.225, -0.02) @ rot("X", -16))
    p.add(ball(0.125, 0.08, 0.1, 12, 8), TOAD, move(0, 0.29, 0.12))
    p.add(ball(0.095, 0.075, 0.07, 12, 8), "#cfcf94:hide", move(0, 0.215, 0.145))
    for s in (-1, 1):
        p.add(ball(0.036, seg=9, rings=6), TOAD, move(s * 0.07, 0.36, 0.12))
        p.add(ball(0.024, seg=8, rings=6), "#e8b830:plain", move(s * 0.083, 0.366, 0.14))
        p.add(ball(0.012, 0.007, 0.012, 6, 4), "#100c08:plain", move(s * 0.093, 0.368, 0.156))
        p.add(tube([(s * 0.13, 0.22, -0.08), (s * 0.23, 0.2, 0.0), (s * 0.16, 0.145, 0.05)], [0.055, 0.045, 0.03], 7), TOAD)
        p.add(tube([(s * 0.1, 0.22, 0.09), (s * 0.15, 0.17, 0.14), (s * 0.13, 0.14, 0.19)], [0.03, 0.022, 0.026], 6), TOAD)
    r = Rand(12)
    for i in range(14):
        a, b = r(0, TAU), r(0.2, 1.2)
        p.add(ball(r(0.008, 0.016), seg=5, rings=3), "#5f6d36:hide+fine", move(0.165 * math.cos(a) * math.cos(b), 0.225 + 0.11 * math.sin(b), -0.03 + 0.165 * math.sin(a) * math.cos(b)))
    return p


# Strokes on a 1 x 2 grid: runes are only straight lines, being made with an axe.
RUNES = [
    [(0, 0, 0, 2), (0, 2, 0.8, 1.6), (0, 1.4, 0.8, 1.0)],
    [(0, 0, 0, 2), (0, 2, 0.8, 1.3), (0.8, 1.3, 0.8, 0)],
    [(0, 0, 0, 2), (0, 1.5, 0.7, 1.05), (0.7, 1.05, 0, 0.6)],
    [(0.4, 0, 0.4, 2), (0.4, 2, 0, 1.4), (0.4, 2, 0.8, 1.4)],
    [(0, 0, 0, 2), (0, 2, 0.7, 1.6), (0.7, 1.6, 0, 1.1), (0, 1.1, 0.8, 0)],
    [(0.7, 2, 0, 1), (0, 1, 0.7, 0)],
    [(0, 0, 0.8, 2), (0, 2, 0.8, 0)],
    [(0, 0, 0, 2), (0.8, 0, 0.8, 2), (0, 1.3, 0.8, 0.7)],
    [(0.4, 0, 0.4, 2), (0.05, 0.7, 0.75, 1.3)],
    [(0, 0, 0, 2), (0.8, 0, 0.8, 2), (0, 2, 0.8, 1), (0.8, 2, 0, 1)],
]


def rune_stone(name, seed, h=2.3, w=1.1):
    """A standing stone with writing on it that hasn't gone out yet. (+z)"""
    p = Piece(name, smooth=20)
    r = Rand(seed)
    side = [(-w / 2, 0), (w / 2, 0), (w / 2 + r(-0.06, 0.05), h * 0.45), (w / 2 - r(0.05, 0.16), h * 0.86), (r(-0.12, 0.12), h), (-w / 2 + r(0.05, 0.2), h * 0.88), (-w / 2 + r(-0.05, 0.06), h * 0.5)]
    p.add(prism(side, -0.16, 0.14, bevel=0.045), "#7f7c8c:rock")
    p.add(cube(w + 0.3, 0.16, 0.62, 0.04), "dark:rock")
    rows, cols = int((h * 0.72) / 0.42), 3
    for i in range(rows):
        for k in range(cols):
            x0, y0 = (k - 1) * w * 0.27 - 0.06, 0.4 + i * 0.4
            q = 0.13
            for x1, y1, x2, y2 in RUNES[int(r(0, 9.99))]:
                a, b = Vector((x0 + x1 * q, y0 + y1 * q, 0)), Vector((x0 + x2 * q, y0 + y2 * q, 0))
                d = (b - a).normalized()
                e = Vector((-d.y, d.x, 0)) * 0.011
                quad = [(a - e - d * 0.01), (b - e + d * 0.01), (b + e + d * 0.01), (a + e - d * 0.01)]
                p.add(prism([(v.x, v.y) for v in quad], 0.13, 0.148, back=False), RUNE)
    return p


def number_wheel(name="numberWheel", r=1.35):
    """A great brass reckoning dial for a wall: rings that turn against each
    other, with a pointer. Its back is at z = 0, its middle at y = 0."""
    p = Piece(name, on="wall", smooth=45)
    p.add(prism(circle(0, 0, r, 48), 0, 0.05, bevel=0.01, back=False), "#26304f:plain")
    for a, b, z in ((1.0, 0.93, 0.13), (0.74, 0.69, 0.12), (0.47, 0.43, 0.11), (0.2, 0.0, 0.14)):
        holes = [circle(0, 0, r * b, 40)] if b else []
        p.add(prism(circle(0, 0, r * a, 48), 0.03, z, holes, bevel=0.012, back=False), BRASS)
    for n, r0, r1, wide in ((36, 0.86, 0.92, 0.012), (12, 0.78, 0.92, 0.024), (24, 0.62, 0.68, 0.012), (9, 0.5, 0.68, 0.022), (7, 0.25, 0.42, 0.02)):
        for i in range(n):
            p.add(box(-wide, wide, r * r0, r * r1, 0.05, 0.075, 0), "#efd98a:metal", rot("Z", -360 * i / n))
    for i in range(12):
        a = TAU * i / 12
        p.add(prism(foil(r * 0.965 * math.sin(a), r * 0.965 * math.cos(a), 0.035, 4, 3), 0.12, 0.145, back=False), "#fff0b8:plain+fine")
    for turn, long, wide in ((38, 0.9, 0.05), (161, 0.64, 0.06), (262, 0.4, 0.05)):
        p.add(prism([(-wide * 0.5, -0.18), (wide * 0.5, -0.18), (wide, r * long * 0.6), (0, r * long), (-wide, r * long * 0.6)], 0.14, 0.17, bevel=0.006), "#8c2a3c:metal", rot("Z", -turn))
    p.add(ball(0.09, 0.09, 0.06, 12, 7), GOLD, move(0, 0, 0.17))
    return p


def abacus(name="abacus", w=1.9, h=1.9):
    """One to stand in front of."""
    p = Piece(name, smooth=50)
    for s in (-1, 1):
        p.add(turned([(0.05, 0), (0.06, 0.06), (0.035, 0.12), (0.04, h - 0.1), (0.055, h - 0.04), (0.03, h), (0.05, h + 0.06), (0, h + 0.12)], 10), OAK, move(s * w / 2, 0, 0))
        p.add(box(s * w / 2 - 0.045, s * w / 2 + 0.045, 0, 0.07, -0.3, 0.3, 0.02), OAK)
    for y in (0.4, h - 0.12):
        p.add(box(-w / 2, w / 2, y - 0.03, y + 0.03, -0.025, 0.025, 0.01), OAK)
    r = Rand(3)
    for i in range(7):
        y = 0.55 + i * 0.185
        p.add(tube([(-w / 2, y, 0), (w / 2, y, 0)], 0.008, 4), IRON)
        left = int(r(1, 8.9))
        color = ["#8c2a3c:plain", "#d9a520:plain", "#2f6fa8:plain", "#3b8c5a:plain", "#7a3b9e:plain"][i % 5]
        for k in range(10):
            x = -w / 2 + 0.13 + k * 0.088 if k < left else w / 2 - 0.13 - (9 - k) * 0.088
            p.add(ball(0.04, 0.062, 0.062, 7, 4), color, move(x, y, 0))
    return p


def phone_box(name="phoneBox"):
    """How Muggles talk to each other, apparently: 0.95 m square, 2.55 high."""
    p = Piece(name, smooth=36)
    red = "#c0202a:plain"
    w = 0.47
    p.add(cube(0.98, 0.12, 0.98, 0.015), "#3a3540:plain")
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.add(box(sx * w - 0.055, sx * w + 0.055, 0.12, 2.2, sz * w - 0.055, sz * w + 0.055, 0.012), red)
    p.add(box(-w - 0.07, w + 0.07, 2.15, 2.42, -w - 0.07, w + 0.07, 0.03), red)
    dome = [[(sx * a, y, sz * a) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for a, y in ((0.52, 2.42), (0.47, 2.5), (0.32, 2.57), (0.1, 2.6))]
    p.add(fix_normals(loft(dome)), red)
    for a in (0, 90, 180, 270):
        m = rot("Y", a)
        p.add(box(-0.34, 0.34, 2.21, 2.34, w + 0.065, w + 0.078, 0), "#fff3cf:plain+glow", m)
        for k in range(-3, 4):
            p.add(box(k * 0.085 - 0.018, k * 0.085 + 0.018, 2.24, 2.31, w + 0.078, w + 0.082, 0), "#1c1820:plain+fine", m)
        if a == 180:
            p.add(box(-w, w, 0.12, 2.15, w - 0.02, w + 0.02, 0), red, m)
            continue
        p.add(box(-w, w, 0.12, 0.42, w - 0.025, w + 0.025, 0.008), red, m)
        for y in (0.42, 0.76, 1.1, 1.44, 1.78, 2.12):
            p.add(box(-w, w, y - 0.014, y + 0.014, w - 0.018, w + 0.018, 0), red, m)
        for x in (-0.24, 0.24):
            p.add(box(x - 0.014, x + 0.014, 0.42, 2.15, w - 0.018, w + 0.018, 0), red, m)
        p.add(box(-w + 0.04, w - 0.04, 0.44, 2.12, w - 0.004, w + 0.004, 0), CLEAR, m)
    p.add(box(-0.2, 0.2, 1.05, 1.62, -w + 0.02, -w + 0.16, 0.02), BLACK)
    p.add(lathe([(0.085, 0), (0.085, 0.02), (0.03, 0.025), (0, 0.025)], 14, cap=False), SILVER, move(0.04, 1.3, -w + 0.16) @ rot("X", 90))
    p.add(tube([(-0.14, 1.2, -w + 0.22), (-0.14, 1.32, -w + 0.2), (-0.14, 1.46, -w + 0.22)], [0.035, 0.02, 0.035], 8), BLACK)
    return p


def television(name="television"):
    """A box with little people in it. It isn't plugged in. It's on."""
    p = Piece(name, smooth=40)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.add(tube([(sx * 0.28, 0.3, sz * 0.14), (sx * 0.36, 0, sz * 0.2)], [0.022, 0.012], 7), OAK)
    p.add(box(-0.42, 0.42, 0.28, 0.88, -0.24, 0.22, 0.03), WOOD)
    p.add(transform(prism(rounded(0.56, 0.46, 0.09, 4), 0, 0.03, [rounded(0.48, 0.38, 0.08, 4)], bevel=0.01, back=False), move(-0.1, 0.58, 0.215)), "#d8d2c0:plain")
    p.add(transform(prism(rounded(0.5, 0.4, 0.08, 4), 0, 0.012, back=False), move(-0.1, 0.58, 0.215)), "#9fc4d8:plain+glow")
    for y in (0.72, 0.6):
        p.add(lathe([(0.045, 0), (0.04, 0.03), (0, 0.032)], 12), BRASS, move(0.3, y, 0.22) @ rot("X", 90))
    for k in range(5):
        p.add(box(0.24, 0.36, 0.4 + k * 0.025, 0.41 + k * 0.025, 0.22, 0.226, 0), "#2a2018:plain+fine")
    p.add(ball(0.05, 0.03, 0.05, 9, 5), BLACK, move(0, 0.89, -0.02))
    for s in (-1, 1):
        p.add(tube([(0, 0.9, -0.02), (s * 0.3, 1.4, -0.06)], [0.006, 0.004], 4), SILVER)
        p.add(ball(0.012, seg=6, rings=4), SILVER, move(s * 0.3, 1.4, -0.06))
    return p


def bicycle(name="bicycle"):
    """A broom with wheels. 1.75 m long (along x), on its stand."""
    p = Piece(name, smooth=55)
    frame = "#2f7d6a:metal"
    r = 0.33
    back, front = (-0.52, r, 0), (0.55, r, 0)
    for x, y, z in (back, front):
        p.add(tube([(x + r * math.cos(TAU * i / 28), y + r * math.sin(TAU * i / 28), z) for i in range(29)], 0.02, 6), "#1c1a20:plain")
        p.add(tube([(x + (r - 0.03) * math.cos(TAU * i / 24), y + (r - 0.03) * math.sin(TAU * i / 24), z) for i in range(25)], 0.01, 5), SILVER)
        for i in range(14):
            a = TAU * i / 14
            p.add(tube([(x, y, z), (x + (r - 0.03) * math.cos(a), y + (r - 0.03) * math.sin(a), z)], 0.0028, 3), SILVER + "+fine")
        p.add(lathe([(0.022, -0.045), (0.022, 0.045)], 8), SILVER, move(x, y, z) @ rot("X", 90))
    crank, seat, head, low = (-0.08, 0.29, 0), (-0.22, 0.78, 0), (0.36, 0.84, 0), (0.4, 0.68, 0)
    for a, b, q in ((crank, seat, 0.018), (seat, head, 0.018), (crank, low, 0.02), (head, low, 0.022)):
        p.add(tube([a, b], q, 7), frame)
    for s in (-1, 1):
        p.add(tube([(back[0], back[1], s * 0.045), (seat[0], seat[1] - 0.04, s * 0.015)], 0.009, 5), frame)
        p.add(tube([(back[0], back[1], s * 0.045), (crank[0], crank[1], s * 0.03)], 0.009, 5), frame)
        p.add(tube([(front[0], front[1], s * 0.045), (0.44, 0.6, s * 0.045), (low[0], low[1], s * 0.01)], 0.011, 5), frame)
        p.add(tube([(0.34, 0.98, 0), (0.33, 1.0, s * 0.18), (0.18, 0.98, s * 0.27)], 0.011, 6), SILVER)
        p.add(tube([(0.24, 0.985, s * 0.255), (0.12, 0.975, s * 0.285)], 0.018, 7), "#3a2a20:plain")
        p.add(tube([(crank[0], crank[1], s * 0.05), (crank[0] + s * 0.13, crank[1] - s * 0.1, s * 0.055)], 0.009, 5), SILVER)
        p.add(box(crank[0] + s * 0.13 - 0.045, crank[0] + s * 0.13 + 0.045, crank[1] - s * 0.1 - 0.012, crank[1] - s * 0.1 + 0.012, min(s * 0.06, s * 0.15), max(s * 0.06, s * 0.15), 0.004), BLACK)
    p.add(tube([head, (0.34, 0.98, 0)], 0.013, 6), SILVER)
    p.add(tube([seat, (-0.245, 0.88, 0)], 0.012, 6), SILVER)
    p.add(tube([(-0.38, 0.9, 0), (-0.26, 0.905, 0), (-0.1, 0.9, 0)], [0.075, 0.06, 0.02], 8, flat=0.45), "#4a2f20:hide")
    p.add(lathe([(0.075, -0.006), (0.075, 0.006)], 16), SILVER, move(*crank) @ move(0, 0, 0.045) @ rot("X", 90))
    p.add(box(0.4, 0.66, 0.78, 0.98, -0.16, 0.16, 0.02), "#b08a50:cloth")
    p.add(tube([(-0.16, 0.3, 0.03), (-0.2, 0.0, 0.2)], 0.01, 5), SILVER)
    return p


def gramophone(name="gramophone"):
    """0.75 m high, for a table; its horn opens toward +z."""
    p = Piece(name, smooth=50)
    p.add(cube(0.42, 0.05, 0.42, 0.012), OAK)
    p.add(box(-0.18, 0.18, 0.05, 0.18, -0.18, 0.18, 0.012), WOOD)
    p.add(cube(0.4, 0.025, 0.4, 0.008), OAK, move(0, 0.18, 0))
    p.add(lathe([(0.155, 0.21), (0.155, 0.222), (0.05, 0.224), (0, 0.224)], 24, cap=False), "#17141b:plain")
    p.add(lathe([(0.05, 0.224), (0.05, 0.227), (0, 0.227)], 14, cap=False), "#8c2a3c:plain")
    p.add(tube([(0.0, 0.24, -0.02), (0.0, 0.3, -0.14), (0, 0.42, -0.17), (0, 0.5, -0.1)], [0.014, 0.018, 0.022, 0.03], 8), BRASS)
    horn = []
    n = 16
    for t, r in ((0, 0.03), (0.3, 0.05), (0.6, 0.1), (0.85, 0.19), (1.0, 0.29)):
        c = Vector((0, 0.5 + t * 0.12, -0.1 + t * 0.42))
        tilt = math.radians(16)
        ring = []
        for k in range(n):
            a = TAU * k / n
            q = r * (1 + (0.06 * math.cos(a * 8) if t > 0.7 else 0))
            ring.append((c.x + q * math.cos(a), c.y + q * math.sin(a) * math.cos(tilt), c.z - q * math.sin(a) * math.sin(tilt)))
        horn.append(ring)
    for inside in (False, True):
        bm = loft(horn, caps=False)
        if inside:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        p.add(bm, "#c9a045:metal")
    p.add(tube([(0.2, 0.12, 0), (0.28, 0.12, 0), (0.28, 0.05, 0.03), (0.33, 0.05, 0.03)], 0.009, 5), SILVER)
    return p


def desire_mirror(name="desireMirror"):
    """The tall old mirror in the room nobody uses: 1.9 m wide, 3.3 high, on
    clawed feet, with words round its frame that nobody has read out loud."""
    p = Piece(name, smooth=45)
    w, spring = 1.45, 1.95
    inner = pointed(w, spring, 10, 0.75, 0.28)
    outer = pointed(w + 0.36, spring, 10, 0.75, 0.1)
    p.add(prism(outer, -0.09, 0.07, [inner], bevel=0.025), GOLD)
    p.add(prism(pointed(w + 0.12, spring, 10, 0.75, 0.22), 0.06, 0.1, [pointed(w + 0.02, spring, 10, 0.75, 0.27)], bevel=0.012, back=False), "#e8cf80:metal")
    p.add(prism(inner, -0.03, 0.0), "#aebfd4:metal")
    top = arch_top(w + 0.36, spring, 0.75)
    sheen = [(-0.5, 0.5), (-0.28, 0.5), (0.36, 2.2), (0.14, 2.2)]
    p.add(prism(sheen, 0.0, 0.002, back=False), "#cfdcec:metal")
    p.add(prism([(-0.16, 0.5), (-0.08, 0.5), (0.52, 2.1), (0.44, 2.1)], 0.0, 0.002, back=False), "#cfdcec:metal")
    for s in (-1, 1):
        x = s * (w / 2 + 0.27)
        p.add(turned([(0.09, 0.12), (0.06, 0.2), (0.075, 0.3), (0.05, 0.42), (0.05, spring - 0.1), (0.08, spring), (0.05, spring + 0.08), (0.07, spring + 0.2), (0.02, spring + 0.42), (0, spring + 0.5)], 12), GOLD, move(x, 0, 0))
        for z in (-1, 1):
            p.add(tube([(x, 0.16, 0), (x + s * 0.02, 0.17, z * 0.2), (x + s * 0.03, 0.06, z * 0.36)], [0.07, 0.055, 0.05], 8), GOLD)
            for d in (-0.04, 0, 0.04):
                p.add(tube([(x + s * 0.03 + d, 0.06, z * 0.37), (x + s * 0.03 + d * 1.4, 0.05, z * 0.45), (x + s * 0.03 + d * 1.5, 0.0, z * 0.48)], [0.022, 0.017, 0.004], 5), GOLD)
        p.add(tube([(s * 0.12, top + 0.02, 0), (s * 0.32, top + 0.1, 0), (s * 0.42, top - 0.04, 0), (s * 0.33, top - 0.1, 0)], [0.04, 0.035, 0.03, 0.015], 7), GOLD)
    p.add(prism(foil(0, top + 0.12, 0.15, 4, 5), -0.04, 0.05, bevel=0.015), GOLD)
    p.add(ball(0.055, 0.055, 0.04, 10, 6), "#7a2a4a:plain", move(0, top + 0.12, 0.05))
    # The words: little marks along the frame.
    r = Rand(17)
    line = pointed(w + 0.24, spring, 26, 0.75, 0.6, close=False)
    for (x0, y0), (x1, y1) in zip(line, line[1:]):
        a = math.degrees(math.atan2(y1 - y0, x1 - x0))
        p.add(box(-0.012, 0.012, -r(0.015, 0.035), r(0.02, 0.035), 0.07, 0.078, 0), "#5a3a10:plain+fine", move((x0 + x1) / 2, (y0 + y1) / 2, 0) @ rot("Z", a))
    return p


def pigeonholes(name="pigeonholes", w=2.6, h=2.1):
    """The teachers' letters, a hole each: stands against a wall, on a chest
    of drawers. 3 m high with it."""
    p = Piece(name, on=["ground", "wall"], smooth=36)
    p.add(box(-w / 2, w / 2, 0, 0.86, 0, 0.5, 0.015), OAK)
    p.add(box(-w / 2 - 0.05, w / 2 + 0.05, 0.86, 0.92, 0, 0.55, 0.012), WOOD)
    for i in range(4):
        for y in (0.12, 0.48):
            x = (i - 1.5) * (w / 4)
            p.add(box(x - w / 8 + 0.03, x + w / 8 - 0.03, y, y + 0.32, 0.5, 0.52, 0.01), WOOD)
            p.add(ball(0.022, seg=7, rings=4), GOLD, move(x, y + 0.16, 0.535))
    y0 = 0.92
    p.add(box(-w / 2, w / 2, y0, y0 + h, 0, 0.03, 0), OAK)
    cols, rows = 7, 5
    for i in range(cols + 1):
        x = -w / 2 + i * w / cols
        p.add(box(x - 0.014, x + 0.014, y0, y0 + h, 0, 0.32, 0), WOOD)
    for j in range(rows + 1):
        y = y0 + j * h / rows
        p.add(box(-w / 2, w / 2, y - 0.014, y + 0.014, 0, 0.33, 0), WOOD)
    p.add(box(-w / 2 - 0.06, w / 2 + 0.06, y0 + h, y0 + h + 0.1, 0, 0.4, 0.03), OAK)
    r = Rand(23)
    colors = [PAPER, "#e4d3a4:plain", "#d8d4e4:plain", "#c8323c:plain"]
    for i in range(cols):
        for j in range(rows):
            x, y = -w / 2 + (i + 0.5) * w / cols, y0 + j * h / rows + 0.016
            p.add(box(x - 0.07, x + 0.07, y - 0.024, y - 0.004, 0.33, 0.336, 0), BRASS + "+fine")
            for k in range(int(r(0, 4.4))):
                hh = r(0.12, 0.24)
                p.add(box(-0.12, 0.12, 0, hh, 0, 0.008, 0), colors[int(r(0, 3.25))], move(x + r(-0.03, 0.03), y, 0.12 + k * 0.045) @ rot("X", r(-14, 4)) @ rot("Z", r(-6, 6)))
    return p


def coat_stand(name="coatStand"):
    """Cloaks and hats of whoever's in. 2.1 m high."""
    p = Piece(name, smooth=55)
    p.add(turned([(0.05, 0.1), (0.06, 0.2), (0.03, 0.3), (0.028, 1.5), (0.05, 1.6), (0.03, 1.7), (0.05, 1.86), (0, 1.94)], 10), OAK)
    for i in range(4):
        a = TAU * i / 4 + 0.4
        c, s = math.cos(a), math.sin(a)
        p.add(tube([(c * 0.03, 0.2, s * 0.03), (c * 0.18, 0.16, s * 0.18), (c * 0.3, 0.02, s * 0.3)], [0.026, 0.024, 0.026], 6), OAK)
    for i in range(6):
        a = TAU * i / 6
        c, s = math.cos(a), math.sin(a)
        p.add(tube([(c * 0.03, 1.62, s * 0.03), (c * 0.18, 1.62, s * 0.18), (c * 0.24, 1.76, s * 0.24)], [0.016, 0.014, 0.018], 6), OAK)
    for a, color, long in ((0, "#2f5f4a:cloth", 1.25), (120, "#4a3a6e:cloth", 1.15), (240, "#6e4a2a:cloth", 1.0)):
        rings = []
        for t in range(7):
            u = t / 6
            y = 1.66 - u * long
            wide, deep = lerp(0.07, 0.24, smooth(u * 1.4)), lerp(0.05, 0.11, u)
            rings.append([((wide * (1 + 0.16 * math.sin(k * 2.1 + a) * u)) * math.cos(TAU * k / 14), y + 0.02 * math.sin(k * 1.7) * u, deep * (1 + 0.3 * math.cos(k * 3.0) * u) * math.sin(TAU * k / 14)) for k in range(14)])
        p.add(fix_normals(loft(rings)), color, rot("Y", a) @ move(0, 0, 0.21))
    hat = lathe([(0.24, 0), (0.25, 0.012), (0.12, 0.03), (0.09, 0.14), (0.045, 0.3), (0.0, 0.42)], 16, cap=False)
    displace(hat, lambda co, no: Vector((0.1 * max(0, co.y - 0.12), 0, 0)))
    p.add(hat, "#2a2540:cloth", move(0.21, 1.74, 0.12) @ rot("Z", -12))
    p.add(lathe([(0.2, 0), (0.21, 0.012), (0.1, 0.03), (0.095, 0.16), (0.06, 0.2), (0, 0.205)], 14, cap=False), "#7a2f3a:cloth", move(-0.22, 1.76, 0.0) @ rot("Z", 10))
    return p


def armillary(name="armillary"):
    """The great sphere of rings on the astronomers' roof: 3.1 m high."""
    p = Piece(name, smooth=50)
    p.add(prismatic([(0.95, 0), (0.95, 0.16), (0.8, 0.2), (0.62, 0.24), (0.55, 0.75), (0.66, 0.85), (0.66, 0.95)], 8), "trim:rock")
    p.add(lathe([(0.3, 0.95), (0.16, 1.05), (0.1, 1.2), (0.14, 1.26)], 14), BRASS)
    c = 2.15
    def ring(r, wide, thick, m, mat=BRASS):
        prof = [(r - thick, -wide), (r + thick, -wide), (r + thick, wide), (r - thick, wide), (r - thick, -wide)]
        p.add(lathe(prof, 40, cap=False), mat, move(0, c, 0) @ m)
    ring(0.98, 0.035, 0.018, rot("X", 90))
    ring(0.93, 0.03, 0.016, rot("Z", 90) @ rot("X", 24))
    ring(0.88, 0.075, 0.012, rot("Z", 23.5), GOLD)
    ring(0.9, 0.022, 0.014, Matrix.Identity(4))
    ring(0.62, 0.02, 0.012, rot("X", 38) @ rot("Z", 20), SILVER)
    ring(0.42, 0.016, 0.01, rot("X", -28) @ rot("Z", -14), GOLD)
    p.add(tube([(0, c - 1.12, 0), (0, c + 1.12, 0)], 0.014, 6), IRON, move(0, c, 0) @ rot("Z", 23.5) @ move(0, -c, 0))
    p.add(ball(0.17, seg=16, rings=10), "#ffd27a:plain+glow", move(0, c, 0))
    p.add(ball(0.06, seg=10, rings=7), "#5a8fd0:plain", move(0.46, c + 0.35, 0.22))
    p.add(ball(0.045, seg=10, rings=7), "#d06a4a:plain", move(-0.33, c - 0.05, 0.26))
    for a in (45, 135, 225, 315):
        p.add(tube([(0.1, 1.2, 0), (0.55, 1.2, 0), (0.92, 1.62, 0), (0.99, 2.0, 0)], [0.03, 0.026, 0.022, 0.018], 6), BRASS, rot("Y", a))
    return p


def square_top(name, half, h):
    """What goes on top of a square tower: a cornice, battlements and a steep
    roof with a lantern. (y = 0 is the top of its walls; half: from its middle
    to their outside.)"""
    p = Piece(name, on=None, smooth=32)
    loop = [(half, 0, half), (half, 0, -half), (-half, 0, -half), (-half, 0, half)]
    for y, prof in ((-0.7, [(0, 0), (0.36, 0.28), (0.36, 0.5), (0, 0.56)]), (-3.0, [(0, 0), (0.16, 0.12), (0.16, 0.28), (0, 0.44)])):
        p.add(sweep(prof + [prof[0]], [(x, y, z) for x, _, z in loop], closed=True, up=(0, 1, 0)), TRIM)
    b = arch.parapet(w=2.0)
    n = max(2, round((2 * half - 0.8) / 2))
    w = (2 * half - 0.8) / n
    for a in (0, 90, 180, 270):
        p.put(b, *[rot("Y", a) @ move((i - (n - 1) / 2) * w, 0, half) @ scale(w / 2.0, 1, 1) for i in range(n)])
    post = arch.pinnacle("p", w=0.7, shaft=1.5, spire=2.6)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.put(post, move(sx * (half - 0.05), 0, sz * (half - 0.05)))
    q = h * 0.42
    prof = [(half - 0.25, -0.1), (half - 0.75, 0.9), (half * 0.6, q), (half * 0.12, h)]
    rings = [[(sx * r, y, sz * r) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for r, y in prof]
    p.add(slope_uv(fix_normals(loft(rings))), ROOF)
    for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
        p.add(tube([(sx * r, y + 0.03, sz * r) for r, y in prof[1:]], 0.11, 6), LEAD)
    d = arch.dormer(w=1.3, wall=1.4, deep=2.6)
    for a in (0, 90, 180, 270):
        p.put(d, *[rot("Y", a) @ move(x, 1.5, half - 1.1) for x in (0,)])
    p.add(ball(half * 0.12 + 0.12, 0.2, half * 0.12 + 0.12, 10, 6), LEAD, move(0, h, 0))
    p.put(arch.vane(1.9), move(0, h + 0.1, 0) @ scale(1.25))
    return p


def seer_dome(name="seerDome", half=7.0):
    """The open top of the Divination tower, for reading the stars: a cornice
    and battlements with a turret at each corner, columns, and on them a dome of
    brass ribs with nothing between them but sky. (y = 0 is its floor; half: from
    its middle to the walls' outside.)"""
    p = Piece(name, on=None, smooth=36)
    loop = [(half, 0, half), (half, 0, -half), (-half, 0, -half), (-half, 0, half)]
    for y, prof in ((-0.7, [(0, 0), (0.36, 0.28), (0.36, 0.5), (0, 0.56)]), (-3.0, [(0, 0), (0.16, 0.12), (0.16, 0.28), (0, 0.44)])):
        p.add(sweep(prof + [prof[0]], [(x, y, z) for x, _, z in loop], closed=True, up=(0, 1, 0)), TRIM)
    b = arch.parapet(w=2.0)
    n = round((2 * half - 0.8) / 2)
    w = (2 * half - 0.8) / n
    turret = arch.bartizan("t", r=1.1, h=4.6, roof=5.4)
    for a in (0, 90, 180, 270):
        p.put(b, *[rot("Y", a) @ move((i - (n - 1) / 2) * w, 0, half) @ scale(w / 2.0, 1, 1) for i in range(n)])
        p.put(turret, rot("Y", a) @ move(half + 0.32, -2.2, half + 0.32) @ rot("Y", 45))
    # Eight columns in a ring, and the stone ring they carry.
    R, y = 5.5, 3.5
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        p.add(prismatic([(0.4, 0), (0.4, 0.3), (0.3, 0.42), (0.22, 0.48), (0.2, y - 0.5), (0.27, y - 0.42), (0.3, y - 0.24), (0.42, y - 0.1), (0.42, y)], 8), TRIM, move(math.sin(a) * R, 0, math.cos(a) * R) @ rot("Y", math.degrees(a)))
    p.add(lathe([(R - 0.4, y), (R + 0.4, y), (R + 0.46, y + 0.14), (R + 0.36, y + 0.4), (R - 0.3, y + 0.4), (R - 0.4, y)], 40, cap=False), TRIM)
    dome = lambda t: (R * math.cos(t) ** 0.85, y + 0.36 + 5.2 * math.sin(t))
    for i in range(16):
        s, c = math.sin(TAU * i / 16), math.cos(TAU * i / 16)
        p.add(tube([(s * r, h, c * r) for r, h in (dome(math.pi / 2 * k / 10.5) for k in range(11))], 0.075, 6, caps=False), BRASS)
    for t in (0.36, 0.74, 1.1):
        r, h = dome(t)
        p.add(tube([(math.sin(TAU * i / 40) * r, h, math.cos(TAU * i / 40) * r) for i in range(41)], 0.05, 6, caps=False), BRASS)
    star = [(0.24 * (1 if i % 2 == 0 else 0.42) * math.cos(TAU * i / 10 + math.pi / 2), 0.24 * (1 if i % 2 == 0 else 0.42) * math.sin(TAU * i / 10 + math.pi / 2)) for i in range(10)]
    for t, m in ((0.36, 8), (0.74, 8)):
        r, h = dome(t)
        for i in range(m):
            p.add(prism(star, -0.025, 0.025), "#ffe9a8:plain+glow", rot("Y", 360 * (i + 0.5) / m) @ move(0, h, r) @ rot("X", -math.degrees(t)))
    h = dome(math.pi / 2)[1]
    p.add(lathe([(0.75, h - 0.3), (0.8, h - 0.08), (0.3, h + 0.14), (0.1, h + 0.5), (0.26, h + 0.8), (0.1, h + 1.1), (0, h + 1.3)], 16, cap=False), BRASS)
    p.put(arch.vane(1.9), move(0, h + 1.1, 0) @ scale(1.25))
    return p


def triwizard_cup(name="triwizardCup"):
    """The Triwizard Cup on its plinth, 2.05 m high in all: a crystal bowl that
    glows blue from inside, held by three silver dragons' necks."""
    p = Piece(name, smooth=46)
    p.add(prismatic([(0.5, 0), (0.5, 0.12), (0.38, 0.2), (0.3, 0.28), (0.28, 0.78), (0.36, 0.88), (0.42, 0.94), (0.42, 1.0)], 8), TRIM)
    p.add(lathe([(0.2, 1.0), (0.21, 1.04), (0.1, 1.09), (0.05, 1.16), (0.075, 1.22), (0.045, 1.28), (0.09, 1.36), (0, 1.36)], 20, cap=False), SILVER)
    p.add(lathe([(0.05, 1.34), (0.17, 1.44), (0.23, 1.6), (0.235, 1.8), (0.28, 1.98), (0.26, 1.98), (0.215, 1.8), (0.2, 1.6), (0.12, 1.47), (0, 1.42)], 24, cap=False), "#3f9dff:clear+glow")
    p.add(ball(0.15, 0.22, 0.15, 14, 10), "#2f8cff:plain+glow", move(0, 1.66, 0))
    p.add(tube([(math.sin(TAU * i / 28) * 0.275, 1.98, math.cos(TAU * i / 28) * 0.275) for i in range(29)], 0.016, 6, caps=False), SILVER)
    for a in (0, 120, 240):
        neck = [(0, 1.3, 0.07), (0, 1.38, 0.24), (0, 1.55, 0.36), (0, 1.75, 0.37), (0, 1.92, 0.31), (0, 2.02, 0.35), (0, 2.03, 0.44)]
        p.add(tube(neck, [0.018, 0.03, 0.034, 0.03, 0.026, 0.036, 0.014], 7), SILVER, rot("Y", a))
        for s in (-1, 1):
            p.add(tube([(s * 0.015, 2.03, 0.34), (s * 0.035, 2.1, 0.29)], [0.012, 0.002], 5), SILVER, rot("Y", a))
    return p


def goblet(name="goblet"):
    """The Goblet of Fire on its plinth: a big, roughly hewn wooden cup, full
    of flames (the game's own: they start at y = 2.12)."""
    p = Piece(name, smooth=30)
    p.add(prismatic([(1.1, 0), (1.1, 0.18), (1.04, 0.24), (0, 0.24)], 8, cap=False), TRIM)
    p.add(prismatic([(0.5, 0.24), (0.5, 0.36), (0.38, 0.46), (0.32, 0.54), (0.32, 0.92), (0.4, 1.02), (0.48, 1.08), (0.48, 1.18), (0, 1.18)], 8, cap=False), TRIM)
    # Eleven sides and no two alike: it was cut with an axe.
    r = Rand(31)
    cup = lathe([(0.27, 1.18), (0.28, 1.25), (0.15, 1.32), (0.09, 1.42), (0.12, 1.5), (0.09, 1.58), (0.2, 1.7), (0.31, 1.86), (0.36, 2.06), (0.4, 2.28), (0.35, 2.28), (0.31, 2.08), (0.24, 1.94), (0, 1.9)], 11, cap=False, sides=True)
    for v in cup.verts:
        if math.hypot(v.co.x, v.co.z) > 0.05:
            k = r(0.94, 1.06)
            v.co.x *= k
            v.co.z *= k
    p.add(cup, "#7a5230:wood")
    for y, rad in ((1.5, 0.125), (2.16, 0.385)):  # iron bands, runes round the upper one
        p.add(tube([(math.sin(TAU * i / 22) * rad, y, math.cos(TAU * i / 22) * rad) for i in range(23)], 0.018, 5, caps=False), BRASS)
    for i in range(11):
        p.add(box(-0.018, 0.018, -0.05, 0.05, 0, 0.012, 0.003), "#7fc4ff:plain+glow", rot("Y", 360 * i / 11) @ move(0, 1.98, 0.338) @ rot("X", 12))
    p.add(lathe([(0, 2.1), (0.3, 2.1)][::-1], 16, cap=False), "#2f8cff:plain+glow")
    return p


def age_line(name="ageLine", r=2.9):
    """The Age Line: a thin gold ring on the floor, with runes inside it."""
    p = Piece(name, smooth=30)
    for rad, w in ((r, 0.05), (r - 0.42, 0.02)):
        p.add(lathe([(rad + w, 0), (rad + w * 0.6, 0.008), (rad - w * 0.6, 0.008), (rad - w, 0)], 72, cap=False), "#ffd25a:plain+glow")
    q = Rand(7)
    for i in range(36):
        m = rot("Y", 10 * i) @ move(0, 0, r - 0.21)
        for k in range(3):
            p.add(box(-0.012, 0.012, 0, 0.006, -0.1, 0.1), "#ffd25a:plain+glow", m @ move(q(-0.06, 0.06), 0, 0) @ rot("Y", (0, 40, -40)[k] + q(-12, 12)) @ scale(1, 1, q(0.5, 1)))
    return p


def golden_egg(name="goldenEgg"):
    """The golden egg from the First Task, in a nest on a pedestal, 1.6 m in all."""
    p = Piece(name, smooth=46)
    p.add(prismatic([(0.4, 0), (0.4, 0.12), (0.3, 0.2), (0.26, 0.28), (0.26, 0.8), (0.34, 0.9), (0.4, 0.96), (0.4, 1.04), (0, 1.04)], 8, cap=False), TRIM)
    r = Rand(5)
    for i in range(46):
        a, rad = r(0, TAU), r(0.17, 0.32)
        p.add(tube([(math.cos(a) * rad, 1.05 + r(0, 0.09), math.sin(a) * rad), (math.cos(a + 0.7) * (rad + 0.03), 1.06 + r(0, 0.11), math.sin(a + 0.7) * (rad + 0.03))], 0.011, 3), "#b8954a:plain+fine")
    m = move(0, 1.35, 0)
    p.add(ball(0.2, 0.28, 0.2, 24, 16), GOLD, m)
    for a in (0, 60, 120):  # the seams it opens along
        ring = [(math.sin(TAU * i / 32) * 0.203, math.cos(TAU * i / 32) * 0.284, 0) for i in range(33)]
        p.add(tube(ring, 0.006, 4, caps=False), BRASS, m @ rot("Y", a))
    p.add(tube([(math.sin(TAU * i / 28) * 0.202, 0, math.cos(TAU * i / 28) * 0.202) for i in range(29)], 0.009, 5, caps=False), BRASS, m)
    p.add(lathe([(0.06, 0.25), (0.05, 0.285), (0.025, 0.3), (0.035, 0.33), (0, 0.355)], 12, cap=False), BRASS, m)
    return p


def build():
    """Everything in school.pack: (piece, how far shade reaches, rays)."""
    return [
        (school_desk(), 0.3, 20),
        (dragon_bones(), 0.3, 16),
        (cage(), 0.1, 12),
        (tea_set(), 0.08, 12),
        (tortoise_pot(), 0.1, 16),
        (crystal_ball(), 0.1, 12),
        (pouf(), 0.2, 16),
        (seer_table(), 0.2, 12),
        (organ(), 0.5, 24),
        (harp(), 0.25, 16),
        (music_stand(), 0.15, 12),
        (choir_toad(), 0.12, 16),
        (rune_stone("runeStone1", 4), 0.6, 20),
        (rune_stone("runeStone2", 11, 1.8, 0.95), 0.6, 20),
        (number_wheel(), 0.2, 16),
        (abacus(), 0.2, 12),
        (phone_box(), 0.4, 20),
        (television(), 0.25, 16),
        (bicycle(), 0.2, 12),
        (gramophone(), 0.15, 16),
        (desire_mirror(), 0.35, 20),
        (pigeonholes(), 0.25, 20),
        (coat_stand(), 0.3, 16),
        (armillary(), 0.4, 20),
        (square_top("stairTop", 3.4, 8.5), 1.0, 24),
        (seer_dome(), 1.0, 24),
        (triwizard_cup(), 0.25, 20),
        (goblet(), 0.3, 24),
        (age_line(), 0.05, 8),
        (golden_egg(), 0.2, 20),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
