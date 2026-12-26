# Gryffindor Tower: the keep, the balcony on its front, and what stands along the
# test of courage inside it.
# Run by build.sh.
#
# The sizes come from shared/src/levels/academyLion.ts. Models for the outside
# have their middle in the tower's middle, y = 0 the ground.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import architecture as arch
from architecture import GOLD, IRON, JAMB, LEAD, OAK, SMOOTH, TRIM, WALL, lancet, mould, pinnacle, scaled, slope_uv, vane, window
from academy import corbelled, rib, tall_window
from lib import pack
from lib.clay import Clay, step
from lib.shapes import *

HALF, BASE_X, BASE_Z = 7.5, 5.5, 6.0  # half as wide as the keep, and as its foot
FOOT, FLOOR, GALLERY, TOP = 16.0, 40.0, 45.0, 50.4  # heights
RED = "#8e2230:roof"
GILT = "#d8a13a:metal"  # the lion's face
MANE = "#a9662a:metal"
BRONZE = "#8a5a2e:metal"
IVORY = "#efe4c8:plain"
MARBLE = "#e4dcd0:plain"


def sculpt(p, clay, mat, tris, tone=None):
    """Clay on a model that never moves."""
    bm = clay.skin(tris, tone=tone)
    own = bm.faces.layers.int["own"]
    for f in bm.faces:
        f[own] = 0
    return p.add(bm, mat)


def lock(p, mat, root, way, long, wide, curl, z, dip=0.0, tone=0.0):
    """A lock of the mane: out from `root` the way it points (x, y), swinging
    round by `curl` (radians) toward its tip. z: how far out of the wall it is
    at the root, the middle and the tip."""
    n = 7
    a = math.atan2(way[1], way[0])
    at = Vector((root[0], root[1], z[0]))
    pts, rs = [], []
    for i in range(n + 1):
        t = i / n
        k = t * 2
        depth = lerp(z[0], z[1], k) if k < 1 else lerp(z[1], z[2], k - 1)
        pts.append((at.x, at.y, depth))
        rs.append(wide * (0.62 + 0.38 * math.sin(math.pi * min(1, t * 1.7))) * (1 - t ** 2.2) + 0.015)
        b = a + curl * t - 0.36 * math.sin(t * math.pi * 1.35) * math.copysign(1, curl)
        at += Vector((math.cos(b), math.sin(b) - dip * t, 0)) * long / n
    bm = tube(pts, rs, 5, flat=0.62)
    base = Vector(pts[0])
    return p.add(tint(bm, lambda co: tone - 0.22 + 0.4 * min(1, (co - base).length / long)), mat)


def mane(p, mat, middle, size, rows, mirror=True, skip=None):
    """Locks all round a face. rows: (how many on each side, how far out they
    start and how long they are (of the size), how wide, z's)."""
    r = Rand(31)
    for j, (n, out, long, wide, z) in enumerate(rows):
        for i in range(n):
            t = (i + 0.5 * (j % 2) + 0.25) / n  # 0: straight up, 1: straight down
            a = math.pi / 2 - t * math.pi
            rx, ry = size[0], size[1] if a > 0 else size[2]
            x, y = math.cos(a) * rx * out, middle + math.sin(a) * ry * out
            if skip and skip(x, y):
                continue
            way = Vector((math.cos(a) / rx, math.sin(a) / ry)).normalized()
            curl = (-0.8 if t < 0.72 else 0.35) + r(-0.25, 0.25)
            k = long * r(0.85, 1.15)
            args = (k, wide * r(0.85, 1.15), curl, z, 0.35, r(-0.07, 0.07))
            lock(p, mat, (x, y), way, *args)
            if mirror:
                q = Piece("m", on=None)
                lock(q, mat, (x, y), way, k * r(0.93, 1.07), *args[1:])
                p.put(q, scale(-1, 1, 1))


def tooth(h, r, bend=0.0):
    """Down from y = 0."""
    return tube([(0, 0.12, 0), (0, -h * 0.35, bend * 0.3), (0, -h * 0.75, bend * 0.2), (0, -h, -bend * 0.4)], [r, r * 0.92, r * 0.5, 0.01], 9)


def lion_head(name="lionHead"):
    """A roaring lion's face, for the masks: 15 m from its brow to the end of
    its beard, so scale it down. z = 0 is the wall it's on."""
    p = Piece(name, on=None, smooth=70)
    c = Clay(0.12)
    c.ball((0, 5.7, 0.1), (3.0, 3.35, 2.1), soft=0.3)
    c.ball((2.35, 3.3, 0.5), (1.15, 2.6, 1.35), soft=0.5)  # cheeks
    c.ball((2.0, 5.5, 1.35), (0.85, 0.7, 0.8), soft=0.45)  # cheekbones
    # The muzzle: two whisker pads under a broad nose.
    c.block((0, 4.5, 1.7), (3.5, 1.9, 3.2), soft=0.5, bevel=0.6)
    c.ball((0.98, 4.18, 2.75), (1.22, 0.95, 1.2), soft=0.22)
    c.rod([(0, 5.15, 3.35, 0.72), (0, 6.0, 2.55, 0.8), (0, 7.0, 1.95, 0.95), (0, 8.1, 1.2, 1.1)], soft=0.35, flat=1.15)
    c.rod([(0.42, 6.88, 2.5, 0.42), (1.2, 7.3, 2.45, 0.52), (2.1, 7.5, 1.85, 0.44), (2.8, 7.2, 0.95, 0.25)], soft=0.28)  # brow
    c.ball((0.8, 8.2, 1.5), (0.8, 0.75, 0.5), soft=0.4)
    c.ball((2.55, 8.75, 1.2), (0.8, 1.05, 0.42), soft=0.2, turn=rot("Z", -30))  # ears
    c.ball((2.6, 8.8, 1.62), (0.46, 0.68, 0.32), soft=0.1, turn=rot("Z", -30), dig=True)
    # The lower jaw runs round the balcony.
    c.rod([(2.6, 1.0, 0.2, 0.75), (2.5, 0.0, 1.2, 0.62), (2.05, -0.2, 2.45, 0.52), (1.1, -0.24, 3.2, 0.5), (0, -0.26, 3.4, 0.5)], soft=0.3)
    c.ball((0, -1.1, 2.2), (1.9, 0.95, 1.25), soft=0.5)
    c.ball((0, -0.75, 1.0), (2.4, 0.7, 1.6), soft=0.3)
    # Hollows: the mouth, the eyes, lines beside the nose, the cleft under it.
    c.block((0, 1.68, 1.8), (3.86, 3.5, 6.5), soft=0.12, bevel=0.75, dig=True)
    c.block((0, 4.5, -3.35), (12, 16, 6), soft=0.02, bevel=0.1, dig=True)  # flat at the back: there's a room behind the wall
    c.ball((1.32, 6.55, 2.42), (0.62, 0.4, 0.55), soft=0.14, turn=rot("Z", 14), dig=True)
    for k in range(3):
        c.rod([(0.62 + 0.12 * k, 5.35 + 0.42 * k, 3.35 - 0.42 * k, 0.05), (1.25 + 0.1 * k, 5.05 + 0.5 * k, 3.05 - 0.4 * k, 0.07), (1.8, 4.75 + 0.6 * k, 2.35 - 0.3 * k, 0.03)], soft=0.12, dig=True)
    c.rod([(0, 4.75, 4.05, 0.07), (0, 3.6, 4.05, 0.09)], soft=0.1, dig=True)
    for y, z in ((4.35, 3.9), (4.0, 3.95), (4.2, 3.6)):
        c.ball((0.9 + (4.4 - y) * 0.6, y, z), 0.07, soft=0.04, dig=True)

    def tone(q, n):
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        return -0.25 * step(2.6, 0.6, z) + 0.12 * step(2.4, 3.6, z) - 0.2 * step(0.55, 0.1, np.hypot(x - 1.32, y - 6.5))

    sculpt(p, c, GILT, 1700, tone)
    # The nose.
    n = Clay(0.05)
    n.ball((0, 5.22, 3.92), (0.78, 0.36, 0.36), soft=0.1)
    n.rod([(0, 5.1, 4.05, 0.3), (0, 4.72, 4.02, 0.12)], soft=0.2)
    n.ball((0.42, 5.12, 4.18), (0.2, 0.12, 0.25), soft=0.06, dig=True)
    sculpt(p, n, "#6e3a26:metal", 160)
    # Eyes that burn, slit like a cat's.
    for s in (-1, 1):
        p.add(ball(0.4, 0.34, 0.34, 14, 10), "#ff9a1e:plain+glow", move(s * 1.3, 6.46, 1.98))
        p.add(ball(0.075, 0.27, 0.1, 8, 8), "#2a0e06:plain", move(s * 1.22, 6.46, 2.27))
        # Heavy lids.
        p.add(tint(tube([(s * 0.72, 6.5, 2.42), (s * 1.0, 6.72, 2.46), (s * 1.4, 6.86, 2.3), (s * 1.85, 6.78, 1.85)], [0.08, 0.15, 0.17, 0.08], 7), -0.12), GILT)
        p.add(tint(tube([(s * 0.74, 6.42, 2.42), (s * 1.05, 6.16, 2.42), (s * 1.45, 6.1, 2.26), (s * 1.85, 6.3, 1.85)], [0.06, 0.1, 0.11, 0.06], 6), -0.16), GILT)
    # Fangs.
    for s in (-1, 1):
        p.add(tooth(1.35, 0.27, 0.25), IVORY, move(s * 1.32, 3.5, 3.25))
        p.add(tooth(0.62, 0.2, 0.1), IVORY, move(s * 1.72, 3.5, 2.5))
        p.add(tooth(0.5, 0.18, 0.1), IVORY, move(s * 1.78, 3.5, 1.8))
        p.add(tooth(1.3, 0.27, 0.2), IVORY, move(s * 1.5, 0.1, 2.95) @ rot("Z", 180))
        for x, z, h in ((1.88, 2.25, 0.8), (2.02, 1.6, 0.72), (2.06, 0.95, 0.66)):
            p.add(tooth(h, 0.22, 0.05), IVORY, move(s * x, 0.12, z) @ rot("Z", 180))
        for i, x in enumerate((0.25, 0.68)):
            p.add(tooth(0.42 - 0.05 * i, 0.2), IVORY, move(s * x, 3.42, 3.6 - 0.12 * i))
            p.add(tooth(0.62, 0.2), IVORY, move(s * (x + 0.03), 0.12, 3.35 - 0.1 * i) @ rot("Z", 180))
    # Its tongue.
    p.add(box(-1.9, 1.9, -0.34, -0.015, -0.2, 3.1, 0.05), "#6a1f1c:plain")
    # The mane, in layers, the longest at the back against the wall.
    inside = lambda x, y: abs(x) < 2.7 and -0.6 < y < 4
    mane(p, MANE, 4.5, (3.3, 4.2, 5.0), [
        (10, 1.2, 3.5, 0.74, (0.15, 0.5, 0.15)),
        (9, 1.06, 3.2, 0.72, (0.45, 0.95, 0.5)),
    ], skip=inside)
    mane(p, "#c0803a:metal", 4.7, (3.0, 3.9, 4.6), [(8, 0.93, 1.8, 0.5, (1.0, 1.75, 1.45))], skip=inside)
    # The beard.
    r = Rand(5)
    for z, y, n, long in ((1.0, -0.7, 7, 3.4), (1.9, -1.2, 6, 2.7), (2.7, -1.4, 5, 1.9)):
        for i in range(n):
            x = ((i + 0.5) / n - 0.5) * 3.4 * (1 - z * 0.12)
            lock(p, MANE if z < 2.5 else GILT, (x, y), (x * 0.18, -1), long * (1 - 0.3 * abs(x) / 1.7) * r(0.9, 1.1), 0.44, 0.3 * (1 if x > 0 else -1), (z, z + 0.25, z * 0.55), 0, r(-0.05, 0.05))
    return p


def lion_statue(name="lionStatue"):
    """A lion sitting up straight with one paw on a shield, 3.1 m high with its
    plinth. Front +z."""
    p = Piece(name, smooth=65)
    p.add(slope_uv(transform(prismatic([(0.95, 0), (0.95, 0.16), (0.84, 0.24), (0.82, 0.56), (0.92, 0.64), (0.92, 0.74)], 4), scale(0.92, 1, 1.22))), TRIM)
    y = 0.74
    c = Clay(0.024)
    c.ball((0, y + 0.42, -0.52), (0.42, 0.46, 0.5), soft=0.1)
    c.rod([(0, y + 0.45, -0.42, 0.38), (0, y + 0.95, -0.08, 0.38), (0, y + 1.3, 0.16, 0.34)], soft=0.12)
    c.ball((0, y + 1.0, 0.22), (0.36, 0.44, 0.28), soft=0.1)
    c.ball((0.36, y + 0.34, -0.32), (0.2, 0.36, 0.42), soft=0.07, turn=rot("X", 14))  # haunch
    c.rod([(0.4, y + 0.1, -0.1, 0.12), (0.42, y + 0.08, 0.24, 0.11)], soft=0.06)
    c.ball((0.42, y + 0.09, 0.36), (0.13, 0.09, 0.17), soft=0.04)
    c.rod([(0.25, y + 1.0, 0.24, 0.17), (0.25, y + 0.55, 0.42, 0.125), (0.25, y + 0.14, 0.46, 0.1)], soft=0.07)  # forelegs
    c.ball((0.25, y + 0.09, 0.55), (0.14, 0.09, 0.18), soft=0.04)
    for dx in (-0.075, 0, 0.075):
        c.ball((0.25 + dx, y + 0.08, 0.7), (0.045, 0.06, 0.06), soft=0.02)
        c.ball((0.42 + dx, y + 0.08, 0.51), (0.042, 0.055, 0.055), soft=0.02)
    # The head.
    h = y + 1.72
    c.ball((0, h, 0.3), (0.3, 0.33, 0.3), soft=0.06)
    c.block((0, h - 0.1, 0.55), (0.3, 0.27, 0.36), soft=0.07, bevel=0.09)
    c.ball((0.085, h - 0.12, 0.69), (0.11, 0.095, 0.11), soft=0.02)
    c.rod([(0, h + 0.03, 0.72, 0.075), (0, h + 0.12, 0.6, 0.085), (0, h + 0.27, 0.45, 0.1)], soft=0.04)
    c.rod([(0.05, h + 0.12, 0.58, 0.04), (0.14, h + 0.15, 0.56, 0.045), (0.24, h + 0.11, 0.42, 0.03)], soft=0.03)
    c.ball((0, h - 0.25, 0.58), (0.12, 0.07, 0.13), soft=0.04)
    c.ball((0.13, h + 0.055, 0.6), (0.06, 0.035, 0.05), soft=0.012, dig=True)
    c.rod([(0, h - 0.19, 0.83, 0.012), (0.12, h - 0.2, 0.74, 0.014), (0.17, h - 0.16, 0.6, 0.01)], soft=0.01, dig=True)
    c.ball((0.235, h + 0.31, 0.24), (0.09, 0.105, 0.055), soft=0.03)
    sculpt(p, c, MARBLE, 4200)
    p.add(ball(0.075, 0.045, 0.05, 10, 6), "#6e5a4a:plain", move(0, h + 0.03, 0.78))
    for s in (-1, 1):
        p.add(ball(0.034, seg=8, rings=6), "#ffa028:plain+glow", move(s * 0.128, h + 0.055, 0.575))
    q = Piece("mane", on=None)
    mane(q, MARBLE, 0.0, (0.3, 0.33, 0.55), [
        (12, 1.05, 0.44, 0.1, (0.0, -0.02, -0.12)),
        (11, 0.95, 0.38, 0.09, (0.12, 0.16, 0.04)),
        (9, 0.9, 0.27, 0.075, (0.26, 0.3, 0.22)),
    ])
    p.put(q, move(0, h - 0.02, 0.1))
    r = Rand(9)
    for i in range(9):
        x = (i - 4) * 0.075
        lock(p, MARBLE, (x, h - 0.36), (x * 0.4, -1), 0.62 - abs(x) * 0.7, 0.085, 0.3 * (1 if x > 0 else -1), (0.36, 0.52, 0.5), 0, r(-0.05, 0.05))
    p.add(tube([(0.2, y + 0.12, -0.95), (0.55, y + 0.07, -0.8), (0.66, y + 0.07, -0.35), (0.62, y + 0.08, 0.05)], [0.07, 0.055, 0.045, 0.04], 7), MARBLE)
    p.add(ball(0.09, 0.075, 0.15, 9, 6), MARBLE, move(0.61, y + 0.09, 0.14))
    return p


# ---- The keep ----


def recolor(piece, **colors):
    """The same piece in other materials: roof=..., iron=..."""
    piece.mats = [next((to for role, to in colors.items() if m.startswith(role + ":")), m) for m in piece.mats]
    return piece


def band(p, y, hx, hz, profile, mat=TRIM, sides=(0, 90, 180, 270)):
    """A string course round a square tower. profile: (out, up)."""
    for a in sides:
        w, d = (hx, hz) if a % 180 == 0 else (hz, hx)
        rings = []
        for s in (-1, 1):
            rings.append([(s * (w + o), y + u, d + o) for o, u in profile])
        p.add(fix_normals(loft(rings)), mat, rot("Y", a))


BAND = [(-0.05, 0), (0.2, 0.14), (0.2, 0.32), (-0.05, 0.56)]


def hung_turret(name, r=1.55, h=27.0, roof=9.5, lights_=()):
    """A round turret hung on a corner of the keep; y = 0 is where it's wide."""
    p = Piece(name, on=None, smooth=40)
    p.put(recolor(arch.bartizan("t", r, h, roof, 14), roof=RED), move())
    small = lancet(w=0.55, spring=1.5, frame=0.55)
    for a, y in lights_:
        p.put(small, rot("Y", a) @ move(0, y, r - 0.03))
    for y in (h * 0.33, h * 0.68):
        p.add(lathe([(r - 0.02, y - 0.15), (r + 0.15, y), (r + 0.15, y + 0.14), (r - 0.02, y + 0.32)], 14, cap=False), TRIM)
    return p


def lion_keep(name="lionKeep"):
    """Everything on the outside up to the battlements but the plain walls: a
    sturdy foot (the castle is at +x and at -z), deep brackets, and the keep
    they carry, half as wide again."""
    p = Piece(name, on=None, smooth=32)
    p.block.append(box(-BASE_X, BASE_X, 0, FOOT, -BASE_Z, BASE_Z))
    p.block.append(box(-HALF, HALF, FOOT, TOP, -HALF, HALF))
    # The foot: a battered plinth and clasping pilasters.
    path = [(BASE_X, 0, 2.9), (BASE_X, 0, BASE_Z), (-BASE_X, 0, BASE_Z), (-BASE_X, 0, -BASE_Z)]
    for (x0, _, z0), (x1, _, z1), a in ((path[1], path[2], 0), (path[2], path[3], -90)):
        w = BASE_X if a == 0 else BASE_Z
        d = BASE_Z if a == 0 else BASE_X
        gaps = [(-w - 0.4, -2.3), (2.3, w + 0.4)] if a == 0 else [(-w - 0.4, w + 0.4)]
        for g0, g1 in gaps:
            p.add(slope_uv(fix_normals(loft([[(g, 0, d - 0.1), (g, 0, d + 0.75), (g, 1.5, d + 0.42), (g, 3.2, d), (g, 3.2, d - 0.1)] for g in (g0, g1)]))), WALL, rot("Y", a))
    for a in (0, -90):
        w, d = (BASE_X, BASE_Z) if a == 0 else (BASE_Z, BASE_X)
        for y in (7.6, ):
            p.add(fix_normals(loft([[(s * (w + o), y + u, d + o) for o, u in BAND] for s in (-1, 1)])), TRIM, rot("Y", a))
    for x, z in ((-BASE_X, BASE_Z), (BASE_X, BASE_Z), (-BASE_X, -BASE_Z + 0.4)):
        sx, sz = math.copysign(1, x), math.copysign(1, z)
        for y0, y1, o in ((0, 7.6, 0.55), (7.6, 13.4, 0.35)):
            c = move(x + sx * (o - 1.0), 0, z + sz * (o - 1.0))
            p.add(slope_uv(prismatic([(1.0, y0), (1.0, y0 + 0.9), (1.0, y1 - 0.9), (1.0, y1)], 4, cap=False)), WALL, c)
            p.add(prismatic([(1.06, y1 - 0.02), (1.06, y1 + 0.1), (0.5, y1 + 0.75)], 4, cap=False), TRIM, c)
    # Brackets, with little arches between them, round what they carry.
    for a, w, base, deep in ((0, HALF, BASE_Z, HALF - BASE_Z), (-90, HALF, BASE_X, HALF - BASE_X), (180, HALF, BASE_Z, HALF - BASE_Z)):
        n = 9
        spots = [rot("Y", a) @ move(((i + 0.5) / n - 0.5) * (2 * w - 0.8), FOOT + 0.05, base - 0.05) for i in range(n) if abs(((i + 0.5) / n - 0.5) * (2 * w - 0.8)) < (BASE_X if a % 180 == 0 else BASE_Z) + 0.6]
        p.add(corbelled(0.62, 3.0 if a else 2.6, deep + 0.05), TRIM, *spots)
    for x, z in ((-1, 1), (-1, -1), (1, 1)):
        p.add(corbelled(0.8, 3.4, 2.75), TRIM, move(x * (BASE_X - 0.2), FOOT + 0.05, z * (BASE_Z - 0.2)) @ rot("Y", math.degrees(math.atan2(x, z))))
    p.add(box(-HALF - 0.12, HALF + 0.12, FOOT - 0.08, FOOT + 0.42, -HALF - 0.12, HALF + 0.12, 0.08), TRIM)
    for y in (24.2, 32.2):
        band(p, y, HALF, HALF, BAND)
    band(p, FLOOR - 0.7, HALF, HALF, BAND)
    band(p, TOP - 1.1, HALF, HALF, BAND)
    # Shallow ribs, and windows between them.
    for a in (0, 90, 180, 270):
        for x in (-2.35, 2.35):
            for y0, y1 in ((FOOT + 0.4, 24.2), (24.7, 32.2), (32.7, FLOOR - 0.7)):
                p.add(rib(0.34, y0, y1, HALF - 0.15, HALF + 0.22), WALL, rot("Y", a) @ move(x, 0, 0))
    big = tall_window("w", 1.7, 3.6, 2, frame=0.85, transoms=())
    small = lancet(w=0.8, spring=2.2, frame=0.75)
    for a in (0, 90, 180, 270):
        if a != 90:
            p.put(big, rot("Y", a) @ move(0, 17.9, HALF))
            p.put(small, *[rot("Y", a) @ move(s * 4.4, 18.9, HALF) for s in (-1, 1)])
        p.put(big, rot("Y", a) @ move(0, 25.7, HALF))
        p.put(small, *[rot("Y", a) @ move(s * 4.4, 26.6, HALF) for s in (-1, 1)])
        p.put(small, *[rot("Y", a) @ move(x, 34.4, HALF) for x in (-4.4, 0, 4.4)])
    # The front of the common room, either side of the balcony and over it.
    p.put(tall_window("w", 1.7, 2.2, 2, frame=0.85, transoms=()), move(0, 44.9, HALF))
    p.put(small, *[move(s * 4.4, y, HALF) for s in (-1, 1) for y in (FLOOR + 0.8, GALLERY + 0.7)])
    p.put(window("w", 1.7, 2.6, 2), move(0, 8.9, BASE_Z), rot("Y", -90) @ move(0, 9.0, BASE_X), rot("Y", -90) @ move(0, 3.8, BASE_X))
    p.put(small, *[move(s * 3.2, 9.4, BASE_Z) for s in (-1, 1)])
    # What's inside: the pit and the rooms over it.
    i = HALF - 0.9
    p.hollow((-i, FOOT + 1, -i), (i, TOP - 0.01, i))
    return p


def lion_top(name="lionTop"):
    """Battlements, four corner turrets, and a great crimson roof with gold
    along its edges."""
    p = Piece(name, on=None, smooth=32)
    p.block.append(box(-HALF, HALF, FLOOR - 14, TOP + 0.4, -HALF, HALF))
    b = arch.parapet(w=1.78)
    k = 7
    w = (2 * HALF - 2.2) / k
    for a in (0, 90, 180, 270):
        p.put(b, *[rot("Y", a) @ move((i + 0.5 - k / 2) * w, TOP + 0.45, HALF) @ scale(w / 1.78, 1, 1) for i in range(k)])
    t = hung_turret("t", lights_=((0, 5.5), (0, 14.5), (0, 23.4), (60, 9), (-60, 19), (80, 23.4), (-80, 23.4)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.put(t, move(sx * (HALF - 0.15), 26.0, sz * (HALF - 0.15)) @ rot("Y", math.degrees(math.atan2(sx, sz))))
    p.put(recolor(arch.spire("s", 2 * HALF - 1.6, 2 * HALF - 1.6, 21.0, flag=RED), roof=RED, iron=GOLD), move(0, TOP + 0.75, 0))
    return p


def lion_balcony(name="lionBalcony", w=3.8, h=3.4):
    """The balcony on the front of the common room: an arch in the wall, and a
    stone floor on brackets with a carved rail round it. y = 0 the common
    room's floor, z = 0 the wall."""
    p = Piece(name, on=None, smooth=40)
    p.block.append(box(-HALF, HALF, -8, -0.42, -1, 0))
    # The arch. (The hole in the wall is square: stone in its upper corners.)
    sharp = 0.62
    spring = h - arch_top(w, 0, sharp)
    p.add(mould(pointed(w, spring, 12, sharp), scaled(JAMB, 1.5)), TRIM)
    p.add(mould(pointed(w + 0.86, spring, 12, sharp, close=False), [(0, 0), (0, 0.26), (0.1, 0.36), (0.22, 0.28), (0.24, 0)]), TRIM)
    left = [(-w / 2 - 0.02, spring)] + pointed(w, spring, 12, sharp, close=False)[:13] + [(0, h + 0.03), (-w / 2 - 0.02, h + 0.03)]
    for flip in (1, -1):
        p.add(transform(prism(left, -0.92, 0.0), scale(flip, 1, 1)), WALL)
    # The floor, and what carries it.
    p.add(box(-2.7, 2.7, -0.42, -0.02, 0, 3.4, 0.05), TRIM)
    p.add(corbelled(0.5, 2.1, 3.0), TRIM, *[move(x, -0.4, -0.05) for x in (-2.2, -0.75, 0.75, 2.2)])
    # The rail.
    p.put(arch.balustrade(w=1.46), *[move(x, 0, 3.15) for x in (-1.46, 0, 1.46)])
    p.put(arch.balustrade(w=1.44), *[move(s * 2.4, 0, 0.8 + 1.44 * i) @ rot("Y", 90) for s in (-1, 1) for i in range(2)])
    p.add(cube(0.36, 1.25, 0.36, 0.03), TRIM, *[move(s * 2.4, 0, 3.15) for s in (-1, 1)])
    p.add(ball(0.18, seg=10, rings=6), GOLD, *[move(s * 2.4, 1.39, 3.15) for s in (-1, 1)])
    return p


def lion_gate(name="lionGate", w=3.2, h=3.9):
    """The way in, on the front of the keep's foot: a deep arch set with fangs,
    a lion's mask over it. y = 0 the ground, z = 0 the wall."""
    p = Piece(name, on="ground", smooth=40)
    spring = h - arch_top(w, 0, 0.85)
    for k, (o, z, mat) in enumerate(((0.0, 0.0, TRIM), (0.34, 0.12, WALL), (0.7, 0.26, TRIM))):
        p.add(transform(mould(pointed(w + 2 * o, spring, 12, 0.85), scaled(JAMB, 1.35)), move(0, 0, z)), mat)
    p.add(transform(mould(pointed(w + 1.9, spring, 12, 0.85, close=False), [(0.1, 0), (0.1, 0.45), (0.22, 0.56), (0.36, 0.45), (0.4, 0)]), move()), GILT)
    # (The hole in the wall is square: stone in its upper corners.)
    left = [(-w / 2 - 0.02, spring)] + pointed(w, spring, 12, 0.85, close=False)[:13] + [(0, h + 0.03), (-w / 2 - 0.02, h + 0.03)]
    for flip in (1, -1):
        p.add(transform(prism(left, -1.0, 0.0), scale(flip, 1, 1)), WALL)
    # Fangs round the arch, longest at its corners; two from below.
    line = [Vector((x, y, 0)) for x, y in pointed(w - 0.04, spring, 10, 0.85, close=False)]
    n = len(line)
    for i in range(1, n - 1):
        d = line[i + 1] - line[i - 1]
        inward = Vector((d.y, -d.x, 0)).normalized()
        if inward.dot(Vector((0, spring * 0.6, 0)) - line[i]) < 0:
            inward = -inward
        inward = (inward + Vector((0, -0.7, 0))).normalized()
        long = 0.62 if i in (4, n - 5) else 0.34
        p.add(tube([tuple(line[i] - inward * 0.1), tuple(line[i] + inward * long * 0.5), tuple(line[i] + inward * long)], [0.12, 0.09, 0.008], 7), IVORY, move(0, 0, 0.05))
    for s in (-1, 1):
        p.add(tooth(0.95, 0.19, 0.1), IVORY, move(s * 1.33, 0, 0.1) @ rot("Z", 180))
    p.put(lion_head("m"), move(0, h + 0.45, -0.05) @ scale(0.2))
    # Steps, worn in the middle.
    p.add(box(-2.6, 2.6, 0, 0.12, 0, 1.5, 0.04), TRIM)
    return p


# ---- The test of courage ----


def lion_mask(name="lionMask"):
    """The lion that watches you from the wall of the pit, 6 m high."""
    p = Piece(name, on=None, smooth=70)
    p.put(lion_head("m"), scale(0.42))
    p.add(box(-0.85, 0.85, -0.1, 1.5, -0.06, 0.02), "#2a0c08:plain")
    return p


def paw(r, mat, p, *places):
    """A lion's paw print, flat on y = 0."""
    flat = rot("X", -90)
    p.add(transform(prism([(math.cos(a) * r * (0.52 + 0.06 * math.cos(3 * a + 1.57)), math.sin(a) * r * 0.42 - r * 0.22) for a in (TAU * i / 14 for i in range(14))], 0, 0.012, back=False), flat), mat, *places)
    for x, y, k in ((-0.56, 0.2, 0.19), (-0.2, 0.5, 0.21), (0.2, 0.5, 0.21), (0.56, 0.2, 0.19)):
        p.add(transform(prism(circle(x * r, y * r, k * r, 10), 0, 0.012, back=False), flat), mat, *places)


def brave_stone(name="braveStone", w=1.3):
    """A stepping stone nobody sees until they're on it. Its top is y = 0."""
    p = Piece(name, on=None, smooth=30)
    r = Rand(3)
    rings = []
    for y, k in ((0, 0.94), (-0.05, 1.0), (-0.2, 0.97), (-0.42, 0.66), (-0.62, 0.22)):
        rings.append([(math.sin(a) * w * 0.56 * k * (1 + 0.09 * math.sin(a * 3 + 1) + r(-0.03, 0.03)), y, math.cos(a) * w * 0.56 * k * (1 + 0.06 * math.cos(a * 4))) for a in (TAU * i / 11 for i in range(11))])
    p.add(fix_normals(loft(rings)), "#5b4a44:rock")
    paw(0.46, "#ffb347:plain+glow", p, move(0, 0.004, 0))
    return p


def flame_gate(name="flameGate", w=1.8):
    """An iron trough across the bridge that flames leap out of, a lion's claw
    at either end of it. It faces +z."""
    p = Piece(name, smooth=40)
    for z in (-0.17, 0.17):
        p.add(box(-w / 2, w / 2, 0, 0.05, z - 0.03, z + 0.03, 0.01), IRON)
    p.add(box(-w / 2, w / 2, 0.0, 0.012, -0.15, 0.15), "#ff7a1e:plain+glow")
    for i in range(9):
        p.add(cube(0.03, 0.045, 0.34), IRON, move((i - 4) * w / 9.4, 0.0, 0))
    for s in (-1, 1):
        p.add(tube([(s * w / 2, -0.3, 0), (s * (w / 2 + 0.13), 0.5, 0), (s * (w / 2 + 0.16), 1.5, 0), (s * (w / 2 + 0.02), 2.5, 0), (s * (w / 2 - 0.3), 3.05, 0)], [0.13, 0.11, 0.09, 0.065, 0.012], 8), IRON)
        for y in (0.45, 1.3, 2.1):
            p.add(ball(0.13, 0.05, 0.13, 10, 5), GOLD, move(s * (w / 2 + (0.13 if y < 1 else 0.15 if y < 2 else 0.08)), y, 0))
    return p


def leap_plank(name="leapPlank", long=3.4, w=1.0):
    """A plank out over the pit: along +z, from under the ledge (z = 0). Its
    top is y = 0."""
    p = Piece(name, on=None, smooth=30)
    r = Rand(12)
    for i in range(3):
        x0 = (i / 3 - 0.5) * w
        end = long - (0.0, 0.12, 0.05)[i]
        p.add(tint(box(x0 + 0.008, x0 + w / 3 - 0.008, -0.13, r(-0.012, 0), -0.6, end, 0.018), r(-0.1, 0.08)), "#6a4630:grain")
    for z in (0.5, 1.7, 2.9):
        p.add(box(-w / 2 - 0.03, w / 2 + 0.03, -0.165, -0.125, z - 0.05, z + 0.05, 0.01), IRON)
    p.add(tube([(0, -1.3, -0.1), (0, -0.55, 0.7), (0, -0.17, 1.7)], [0.1, 0.09, 0.07], 7), IRON)
    paw(0.34, "#ffb347:plain+glow", p, move(0, 0.006, long - 0.5) @ rot("Y", 180))
    return p


# ---- The common room ----


def hearth(name="lionHearth", r=1.55):
    """The ring in the middle of the common room that you come up through: a
    low rim of stone round a hole down to the fire."""
    p = Piece(name, on=None, smooth=35)
    k = 8
    p.add(prismatic([(r + 0.66, 0.0), (r + 0.52, 0.12), (r + 0.52, 0.32), (r + 0.58, 0.42), (r + 0.5, 0.5), (r + 0.06, 0.5), (r, 0.42), (r, -0.62)], k, cap=False), TRIM)
    p.add(prismatic([(r - 0.012, 0.25), (r - 0.005, -0.61)], k, cap=False), "#3a2622:rock")
    p.add(prismatic([(r + 0.4, 0.505), (r + 0.4, 0.52), (r + 0.12, 0.52), (r + 0.12, 0.505)], k, cap=False), GOLD)
    c = 1 / math.cos(math.pi / k)
    for i in range(k):
        m = rot("Y", 360 * (i + 0.5) / k) @ move(0, 0, (r + 0.3) * c)
        p.add(cube(0.5, 0.62, 0.5, 0.04), TRIM, m @ rot("Y", 22.5 * 0))
        # A lion's paw at each corner.
        p.add(ball(0.2, 0.13, 0.26, 10, 6), GILT, m @ move(0, 0.66, 0.02))
        for x in (-0.12, 0, 0.12):
            p.add(ball(0.066, 0.085, 0.1, 7, 5), GILT, m @ move(x, 0.65, 0.22))
            p.add(tube([(x, 0.64, 0.28), (x, 0.6, 0.37), (x, 0.54, 0.38)], [0.026, 0.018, 0.003], 5), IVORY + "+fine", m)
    return p


def hearth_rug(name="hearthRug", r0=2.25, r1=4.7):
    """A crimson carpet all round it, with a ring of paw prints in gold."""
    p = Piece(name, smooth=60)
    ring = lambda a, b, y, mat: p.add(lathe([(b, 0), (b, y), (a, y), (a, 0)], 48, cap=False), mat)
    ring(r0, r1, 0.014, "#7c1d2a:cloth")
    for a, b in ((r0 + 0.08, r0 + 0.2), (r1 - 0.24, r1 - 0.1), (r1 - 0.42, r1 - 0.36), (r0 + 0.32, r0 + 0.37)):
        ring(a, b, 0.02, "#c9973a:cloth")
    n = 12
    paw(0.52, "#c9973a:cloth", p, *[rot("Y", 360 * i / n) @ move((0.2 if i % 2 else -0.2), 0.014, (r0 + r1) / 2) @ rot("Y", 90) for i in range(n)])
    return p


def build():
    """Everything in liondor.pack: (piece, how far shade reaches, rays)."""
    return [
        (lion_keep(), 1.1, 28),
        (lion_top(), 1.1, 28),
        (lion_balcony(), 0.8, 32),
        (lion_gate(), 0.6, 28),
        (lion_statue(), 0.35, 28),
        (lion_mask(), 0.6, 24),
        (brave_stone(), 0.3, 20),
        (flame_gate(), 0.3, 20),
        (leap_plank(), 0.3, 20),
        (hearth(), 0.35, 24),
        (hearth_rug(), 0.05, 12),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
