# Brooms to choose from in the Wardrobe, besides the school's own (that one is
# with the people: people.py). Run by build.sh.
#
# They all point ahead (-z) and you sit at the origin, so the stick has to run
# close to the z axis from the hands (z = -0.75) to the brush (z = 0.7). Only
# the nose and the tail may go their own way.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import noise

from lib import pack
from lib.body import curve
from lib.clothes import ribbon
from lib.shapes import *

GOLD, SILVER, BRONZE, STEEL = "#d8a93c:metal", "#c9ced8:metal", "#a8743a:metal", "#59606e:metal"


def piece(name, tri=2600):
    p = Piece(f"broom_{name}", on=None, smooth=50, tri=tri)
    p.small = 0.03
    return p


def stick(p, mat, points, thick, sides=10, bumps=0.0, steps=40):
    """points: (z, x, y) from the nose to the brush; thick: (z, radius)."""
    path, rad = curve(points), curve(thick)
    a, b = points[0][0], points[-1][0]
    zs = [lerp(a, b, i / steps) for i in range(steps + 1)]
    bm = tube([(*path(z), z) for z in zs], [rad(z) for z in zs], sides)
    if bumps:
        displace(bm, lambda q, n: bumps * noise.noise(Vector((q.x * 50, q.y * 50, q.z * 7))))
    p.add(bm, mat)
    return path, rad


def ring(p, mat, z, r, wide, up=0.004, at=(0, 0), sy=1.0, n=18):
    """A band round the stick (or the brush), r from its middle."""
    prof = [(r - 0.003, -wide / 2), (r + up * 0.7, -wide * 0.42), (r + up, 0), (r + up * 0.7, wide * 0.42), (r - 0.003, wide / 2)]
    p.add(transform(lathe(prof, n, cap=False), move(at[0], at[1], z) @ scale(1, sy, 1) @ rot("X", 90)), mat)


def spiral(p, mat, path, rad, z0, z1, turns, thick, off=0.0, phase=0.0, n=60, sides=5):
    pts = []
    for i in range(n + 1):
        z = lerp(z0, z1, i / n)
        a = phase + TAU * turns * i / n
        x, y = path(z)
        r = rad(z) + off
        pts.append((x + math.cos(a) * r, y + math.sin(a) * r, z))
    p.add(tube(pts, thick, sides), mat)


def brush(p, wide, mats, core, z0, long, count, seed, thick=(0.020, 0.032), sy=1.0, ends=(0.86, 1.04), swirl=0.2, deep=(0.80, 1.05), wave=0.006, bend=None, tip=0.75):
    """A bundle of twigs. wide(0..1): how far they stand out; bend(t): how far
    they're carried up or down on the way."""
    r = Rand(seed)
    bend = bend or (lambda t: 0.0)
    rows = [[(math.sin(TAU * i / 16) * wide(v / 12 * 0.95) * 0.82, math.cos(TAU * i / 16) * wide(v / 12 * 0.95) * 0.82 * sy + bend(v / 12 * 0.95), z0 + long * v / 12 * 0.95) for i in range(16)] for v in range(13)]
    p.add(fix_normals(loft(rows)), core)
    for i in range(count):
        a = TAU * i * 0.618034 + r(-0.1, 0.1)
        d, end, turn = r(*deep), r(*ends), r(-swirl, swirl)
        line = []
        for k in range(7):
            t = k / 6 * end
            q = wide(min(1, t)) * d + wave * math.sin(t * 9 + i)
            b = a + turn * t
            line.append(Vector((math.sin(b) * q, math.cos(b) * q * sy + bend(t), z0 + long * t)))
        out = [Vector((q.x, (q.y - bend(k / 6 * end)) / sy, 0.02)).normalized() for k, q in enumerate(line)]
        p.add(ribbon(list(zip(line, out)), r(*thick), 0.008, lambda k: 0.8 + 0.2 * smooth(k * 4) - tip * smooth((k - 0.55) / 0.45)), mats[i % len(mats)])


def stirrups(p, mat, z=0.42, y=-0.02, wide=0.105, wire=0.0065):
    """Something to put your feet on."""
    for s in (1, -1):
        path = [(s * 0.016, y + 0.012, z - 0.05), (s * 0.05, y - 0.030, z - 0.01), (s * wide * 0.92, y - 0.050, z + 0.05), (s * wide, y - 0.052, z + 0.12), (s * wide * 0.86, y - 0.046, z + 0.165), (s * 0.052, y - 0.018, z + 0.150), (s * 0.016, y + 0.010, z + 0.115)]
        f = curve([(i / 6, *q) for i, q in enumerate(path)])
        p.add(tube([tuple(f(i / 16)) for i in range(17)], wire, 6), mat)


def leaf(p, at, out, size, mat, along=(0, 0, 1)):
    """A pointed leaf (or petal) growing from `at` toward `out`."""
    o, up = Vector(out).normalized(), Vector(along).normalized()
    pts = [(Vector(at) + o * (size * t) + up * (size * 0.22 * t * t), up) for t in (0, 0.25, 0.5, 0.78, 1.0)]
    p.add(ribbon(pts, size * 0.52, size * 0.05, lambda k: 0.12 + 0.95 * math.sin(math.pi * min(1, k * 0.92 + 0.05)) ** 0.8), mat)


def shard(p, at, to, wide, mat, sides=5, belly=0.3):
    """A crystal, or a spike, from `at` to `to`."""
    a, b = Vector(at), Vector(to)
    d = b - a
    m = Matrix.Translation(a) @ Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()
    n = d.length
    p.add(transform(lathe([(wide * 0.55, 0), (wide, n * belly), (wide * 0.62, n * 0.72), (0, n)], sides, sides=True), m), mat)


# ---- Every one of them ----


def cleansweep():
    """Honest and sturdy: ash wood, a square-cut fan of a brush, red cord."""
    p = piece("cleansweep")
    stick(p, "#c39a62:grain", [(-1.02, 0, 0.004), (-0.4, 0, 0), (0.80, 0, 0)], [(-1.02, 0.0215), (-0.3, 0.0205), (0.5, 0.022), (0.80, 0.027)])
    p.add(transform(lathe([(0.0, 0.0), (0.020, 0.004), (0.0265, 0.014), (0.0255, 0.066), (0.0215, 0.072)], 14), move(0, 0.004, -1.035) @ rot("X", 90)), GOLD)
    for z in (-0.60, -0.575, -0.55):
        ring(p, "#9c2430:cloth", z, 0.0205, 0.020, 0.005)
    wide = curve([(0.0, 0.032), (0.10, 0.060), (0.25, 0.086), (0.60, 0.128), (1.0, 0.150)])
    brush(p, wide, ("#dcb765:bark", "#cba14f:bark", "#e8cb86:bark"), "#94692e:bark", 0.70, 0.62, 48, 3, thick=(0.026, 0.036), sy=0.62, ends=(0.97, 1.0), swirl=0.05, wave=0.002, tip=0.12)
    for z in (0.775, 0.90, 1.02):
        w = wide((z - 0.70) / 0.62) * 1.04
        for j in (-1, 0, 1):
            ring(p, "#9c2430:cloth", z + j * 0.013, w, 0.014, 0.006, sy=0.64, n=22)
    ring(p, GOLD, 0.705, 0.034, 0.030, 0.006)
    return p


def besom():
    """What a witch in a wood makes herself: a crooked branch, a messy bundle, a
    lantern at the nose and a toadstool or two."""
    p = piece("besom", 3000)
    path, rad = stick(p, "#5b4430:bark", [(-1.20, 0.030, 0.150), (-1.10, 0.034, 0.082), (-0.98, 0.014, 0.020), (-0.72, -0.008, -0.006), (-0.25, 0.006, -0.008), (0.25, -0.004, 0.004), (0.80, 0.0, 0.0)], [(-1.20, 0.010), (-1.10, 0.018), (-0.9, 0.0225), (-0.2, 0.021), (0.3, 0.0235), (0.80, 0.030)], bumps=0.006, steps=54)
    for z, a, n in ((-0.90, 1.9, 0.085), (0.30, 0.7, 0.060), (0.52, 2.6, 0.075)):  # twigs nobody cut off
        x, y = path(z)
        d = Vector((math.cos(a), math.sin(a), 0.5)).normalized()
        q = Vector((x, y, z))
        p.add(tube([tuple(q), tuple(q + d * n * 0.55 + Vector((0, 0.004, 0))), tuple(q + d * n + Vector((0.006, 0.012, 0.01)))], [0.010, 0.007, 0.003], 6), "#5b4430:bark")
        leaf(p, q + d * n, d + Vector((0.3, 0.4, 0)), 0.050, "#7f8f3a:leaf")
        leaf(p, q + d * n * 0.7, Vector((-d.y, d.x, 0.5)), 0.042, "#a8762e:leaf")
    wide = curve([(0.0, 0.034), (0.08, 0.075), (0.25, 0.110), (0.50, 0.165), (0.75, 0.175), (1.0, 0.120)])
    brush(p, wide, ("#7a5a34:bark", "#94703e:bark", "#5f4629:bark", "#8a7a3e:bark"), "#4a3520:bark", 0.70, 0.74, 60, 21, thick=(0.012, 0.024), ends=(0.72, 1.14), swirl=0.8, deep=(0.72, 1.22), wave=0.020)
    for i, z in enumerate((0.750, 0.768, 0.786, 0.850, 0.866)):
        ring(p, "#8d8468:cloth", z, wide((z - 0.70) / 0.74) * 1.04, 0.016, 0.006)
    for x, y, z, k in ((0.018, 0.022, 0.42, 1.0), (-0.012, 0.024, 0.47, 0.7)):  # toadstools
        m = move(x, y - 0.004, z) @ scale(k)
        p.add(lathe([(0.007, 0.0), (0.005, 0.022), (0.006, 0.030)], 8, cap=False), "#e8dcc0:plain", m)
        p.add(lathe([(0.0, 0.026), (0.022, 0.024), (0.020, 0.034), (0.010, 0.044), (0.0, 0.046)], 12), "#b8322a:plain", m)
    # The lantern hangs from the hook the nose makes.
    lamp = (0.030, 0.020, -1.185)
    p.add(tube([(0.030, 0.146, -1.185), (0.030, 0.106, -1.187), (0.030, 0.078, -1.185)], 0.0032, 5), STEEL)
    at = move(*lamp)
    p.add(lathe([(0.0, 0.060), (0.010, 0.054), (0.036, 0.036), (0.038, 0.030), (0.0, 0.030)], 8), STEEL, at)
    p.add(lathe([(0.0, -0.052), (0.034, -0.052), (0.036, -0.044), (0.0, -0.044)], 8), STEEL, at)
    p.add(lathe([(0.021, -0.044), (0.027, -0.010), (0.021, 0.030)], 8, cap=False), "#ffc25a:plain+glow", at)
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        p.add(tube([(math.sin(a) * 0.031, -0.046, math.cos(a) * 0.031), (math.sin(a) * 0.033, 0.032, math.cos(a) * 0.033)], 0.0032, 4), STEEL, at)
    return p


def willow():
    """Pale wood that never quite stopped growing: a vine winds along it, and it
    flowers."""
    p = piece("willow", 3400)
    path, rad = stick(p, "#e2d5bd:grain", [(-1.14, 0.0, 0.052), (-1.0, 0.0, 0.016), (-0.7, 0, 0), (0.80, 0, 0)], [(-1.14, 0.012), (-1.0, 0.0185), (-0.3, 0.019), (0.80, 0.026)], bumps=0.002)
    spiral(p, "#5d7f3e:plain", path, rad, -1.10, 0.74, 5.5, 0.0052, 0.002, n=110)
    r = Rand(5)
    for i in range(24):  # leaves, everywhere but where you hold it and sit
        k = i / 23
        z = lerp(-1.08, -0.86, k * 2) if k < 0.5 else lerp(0.26, 0.72, k * 2 - 1)
        a = TAU * 5.5 * (z + 1.10) / 1.84 + r(-0.5, 0.5)
        x, y = path(z)
        d = Vector((math.cos(a), math.sin(a), r(0.1, 0.8)))
        leaf(p, (x + math.cos(a) * 0.020, y + math.sin(a) * 0.020, z), d, r(0.040, 0.060), ("#7fae52:leaf", "#5f9446:leaf")[i % 2])
    wide = curve([(0.0, 0.030), (0.12, 0.066), (0.35, 0.120), (0.65, 0.135), (1.0, 0.075)])
    droop = lambda t: -0.075 * t * t
    brush(p, wide, ("#a9c46a:bark", "#c6d58c:bark", "#8aae56:bark"), "#6f8a42:bark", 0.70, 0.86, 52, 12, thick=(0.014, 0.024), ends=(0.78, 1.10), swirl=0.55, wave=0.012, bend=droop)

    def flower(at, out, size):
        o = Vector(out).normalized()
        side = o.cross(Vector((0, 0, 1))).normalized()
        up = side.cross(o)
        for j in range(5):
            a = TAU * j / 5
            leaf(p, at, side * math.cos(a) + up * math.sin(a) + o * 0.45, size, ("#f3a9c4:leaf", "#f7c4d6:leaf")[j % 2], o)
        p.add(ball(size * 0.20, seg=8, rings=5), "#f2cf5a:plain", Matrix.Translation(Vector(at) + o * size * 0.12))

    for i in range(13):
        t, a = r(0.10, 0.88), TAU * i * 0.618 + 0.4
        q = wide(t) * 1.03
        flower((math.sin(a) * q, math.cos(a) * q + droop(t), 0.70 + 0.86 * t), (math.sin(a), math.cos(a), 0.15), r(0.026, 0.038))
    for z, a in ((-1.06, 1.2), (-0.93, 2.4), (0.36, 1.0), (0.55, 2.2)):
        x, y = path(z)
        flower((x + math.cos(a) * 0.022, y + math.sin(a) * 0.022, z), (math.cos(a), math.sin(a), 0), 0.027)
    for z in (0.735, 0.752, 0.769):
        ring(p, "#5d7f3e:plain", z, wide((z - 0.70) / 0.86) * 1.05, 0.014, 0.006)
    return p


def nimbus():
    """Black lacquer and gold, and a brush like a drop of water: made to win."""
    p = piece("nimbus")
    stick(p, "#1d1a22:metal", [(-1.16, 0, 0.034), (-1.0, 0, 0.012), (-0.7, 0, 0), (0.45, 0, 0), (0.80, 0, 0.004)], [(-1.16, 0.009), (-1.08, 0.0165), (-0.7, 0.0195), (0.2, 0.0205), (0.80, 0.030)], sides=12)
    for z, w in ((-0.98, 0.016), (-0.945, 0.007), (0.30, 0.016), (0.335, 0.007)):
        ring(p, GOLD, z, 0.0205, w, 0.0035, at=(0, 0.010 if z < 0 else 0))
    # Leather where the hands go.
    for i in range(9):
        ring(p, "#4a2a22:grain", -0.70 + i * 0.030, 0.0195, 0.027, 0.0045)
    wide = curve([(0.0, 0.034), (0.12, 0.074), (0.32, 0.112), (0.50, 0.110), (0.78, 0.060), (1.0, 0.012)])
    brush(p, wide, ("#7a4a26:bark", "#8f5a2e:bark", "#653a1c:bark"), "#54301a:bark", 0.70, 0.88, 50, 8, thick=(0.022, 0.030), ends=(0.94, 1.0), swirl=0.10, wave=0.0015, deep=(0.92, 1.03))
    for z, w in ((0.715, 0.034), (0.775, 0.012), (0.880, 0.018), (0.915, 0.008)):
        ring(p, GOLD, z, wide((z - 0.70) / 0.88) * 1.04, w, 0.007, n=24)
    stirrups(p, GOLD)
    return p


def firebolt():
    """Mahogany and bronze: every twig chosen by hand, swept back to a point."""
    p = piece("firebolt", 3200)
    stick(p, "#7c2a1a:grain", [(-1.22, 0, 0.066), (-1.08, 0, 0.026), (-0.85, 0, 0.002), (-0.5, 0, -0.002), (0.35, 0, 0), (0.60, 0, 0.008), (0.80, 0, 0.010)], [(-1.22, 0.006), (-1.12, 0.0165), (-0.8, 0.021), (0.2, 0.0205), (0.80, 0.031)], sides=12)
    p.add(transform(lathe([(0.0, 0.0), (0.008, 0.012), (0.0135, 0.050), (0.0165, 0.090), (0.0135, 0.094)], 12), move(0, 0.071, -1.235) @ rot("X", 106)), GOLD)
    for i, z in enumerate((-0.905, -0.885, 0.262, 0.282)):
        ring(p, GOLD, z, 0.021, 0.010, 0.004, at=(0, 0.004 if z < 0 else 0))
    wide = curve([(0.0, 0.036), (0.10, 0.084), (0.24, 0.112), (0.45, 0.106), (0.75, 0.060), (1.0, 0.014)])
    lift = lambda t: 0.010 + 0.075 * t * t
    brush(p, wide, ("#c8793a:bark", "#dd9346:bark", "#a9582a:bark", "#e8ad58:bark"), "#7a3a1c:bark", 0.70, 0.98, 64, 14, thick=(0.016, 0.024), ends=(0.86, 1.04), swirl=0.30, wave=0.003, deep=(0.90, 1.08), bend=lift)
    # The ironwork round the brush: two hoops, and ribs between them.
    for z, w in ((0.712, 0.036), (0.905, 0.018)):
        t = (z - 0.70) / 0.98
        ring(p, BRONZE, z, wide(t) * 1.05, w, 0.008, at=(0, lift(t)), n=24)
    for i in range(6):
        a = TAU * i / 6
        line = []
        for k in range(9):
            t = lerp(0.012, 0.30, k / 8)
            b = a + 0.5 * math.sin(math.pi * k / 8)
            q = wide(t) * 1.09 + 0.003
            line.append((math.sin(b) * q, math.cos(b) * q + lift(t), 0.70 + 0.98 * t))
        p.add(tube(line, [0.0065 - 0.0035 * smooth((k - 5) / 3) for k in range(9)], 5), BRONZE)
    # Embers between the twigs.
    r = Rand(9)
    for i in range(12):
        t, a = r(0.45, 0.98), TAU * i * 0.618
        q = wide(t) * 1.02
        at = Vector((math.sin(a) * q, math.cos(a) * q + lift(t), 0.70 + 0.98 * t))
        shard(p, at, at + Vector((0, 0.006, 0.075)), 0.0065, "#ff8a2a:plain+glow", 4)
    stirrups(p, BRONZE, y=-0.016)
    return p


def storm():
    """Steel and storm crystal."""
    p = piece("storm", 3000)
    path, rad = stick(p, "#39415a:metal", [(-1.10, 0, 0.0), (0.80, 0, 0)], [(-1.10, 0.016), (-0.7, 0.0195), (0.3, 0.0205), (0.80, 0.030)], sides=6)
    spiral(p, "#7fd8ff:plain+glow", path, rad, -1.02, -0.80, 2.0, 0.0034, 0.0015, n=30, sides=4)
    spiral(p, "#7fd8ff:plain+glow", path, rad, 0.22, 0.68, 3.0, 0.0034, 0.0015, n=44, sides=4)
    # A crystal at the nose, in three claws.
    shard(p, (0, 0, -1.085), (0, 0.012, -1.30), 0.028, "#9be6ff:plain+glow", 6)
    ring(p, SILVER, -1.085, 0.020, 0.040, 0.006)
    for i in range(3):
        a = TAU * i / 3 + 0.5
        f = lambda r, z: (math.cos(a) * r, math.sin(a) * r, z)
        p.add(tube([f(0.022, -1.08), f(0.040, -1.12), f(0.036, -1.17), f(0.022, -1.205)], [0.007, 0.007, 0.005, 0.002], 5), SILVER)
    # Its brush: blades of steel, swept back, and lightning between them.
    r = Rand(4)
    for i in range(30):
        a, lay = TAU * i * 0.618034, i % 3
        d = Vector((math.sin(a), math.cos(a), 0))
        at = d * 0.026 + Vector((0, 0, 0.70 + 0.05 * lay))
        end = d * r(0.075, 0.170) + Vector((0, 0, r(1.16, 1.50)))
        mid = d * r(0.090, 0.135) + Vector((0, 0, r(0.92, 1.02)))
        f = curve([(0, *at), (0.45, *mid), (1, *end)])
        line = [(Vector(f(k / 6)), d) for k in range(7)]
        p.add(ribbon(line, r(0.030, 0.042), 0.006, lambda k: 0.55 + 0.45 * smooth(k * 3) - 0.95 * smooth((k - 0.5) / 0.5) + 0.02, flat=True), ("#4c5674:metal", "#6b7796:metal", "#38405a:metal")[lay])
    for i in range(7):
        a = TAU * i / 7 + 0.3
        pts, q = [], 0.05
        for k in range(8):
            t = k / 7
            b = a + (0.16 if k % 2 else -0.16)
            q = 0.050 + 0.105 * math.sin(math.pi * min(1, t * 0.8 + 0.08)) + 0.012 * (k % 2)
            pts.append((math.sin(b) * q, math.cos(b) * q, 0.76 + 0.70 * t))
        p.add(tube(pts, [0.0055 * (1 - 0.8 * k / 7) for k in range(8)], 4), "#9be6ff:plain+glow")
    for z, w, q in ((0.700, 0.050, 0.034), (0.765, 0.018, 0.052)):
        ring(p, SILVER, z, q, w, 0.007, n=12)
    stirrups(p, STEEL, y=-0.01)
    return p


def wyrmfrost():
    """A dragon's bones, and the winter it brought with it."""
    p = piece("wyrmfrost", 3200)
    path, rad = stick(p, "#cfd6d4:bone", [(-1.06, 0, 0.022), (-0.8, 0, 0), (0.80, 0, 0)], [(-1.06, 0.022), (-0.7, 0.0195), (0.3, 0.0215), (0.80, 0.030)], bumps=0.002)
    for i in range(7):  # joints of the spine, each with a thorn
        z = 0.24 + i * 0.068
        ring(p, "#dfe4e0:bone", z, 0.023 + i * 0.0010, 0.034, 0.008, n=10)
        shard(p, (0, 0.024, z), (0, 0.062 + 0.007 * i, z + 0.040), 0.010, "#dfe4e0:bone", 5, 0.15)
    # The nose: a wyrm's horned head, small.
    head = move(0, 0.030, -1.10) @ rot("X", 8)
    p.add(ball(0.030, 0.027, 0.050, 12, 8), "#dfe4e0:bone", head)
    p.add(ball(0.020, 0.015, 0.046, 10, 7), "#cfd6d4:bone", head @ move(0, -0.006, -0.052))
    p.add(ball(0.016, 0.009, 0.040, 10, 6), "#bcc6c6:bone", head @ move(0, -0.024, -0.040) @ rot("X", 12))
    for s in (1, -1):
        p.add(ball(0.0085, 0.0075, 0.0095, 8, 6), "#7fe0ff:plain+glow", head @ move(s * 0.0215, 0.010, -0.024))
        q = [head @ Vector(v) for v in ((s * 0.016, 0.018, 0.012), (s * 0.034, 0.044, 0.040), (s * 0.040, 0.056, 0.084), (s * 0.034, 0.074, 0.118))]
        p.add(tube([tuple(v) for v in q], [0.010, 0.008, 0.005, 0.0015], 7), "#9aa8b4:bone")
        for j in range(4):
            shard(p, head @ Vector((s * (0.016 - 0.002 * j), -0.016, -0.045 - 0.013 * j)), head @ Vector((s * (0.016 - 0.002 * j), -0.030, -0.047 - 0.013 * j)), 0.0030, "#ffffff:bone", 4, 0.1)
    # The brush is all ice.
    r = Rand(17)
    for i in range(46):
        a, lay = TAU * i * 0.618034, i / 45
        d = Vector((math.sin(a), math.cos(a), 0))
        z = lerp(0.98, 0.70, lay)
        out = lerp(0.050, 0.165, lay) * r(0.8, 1.1)
        long = lerp(0.62, 0.34, lay) * r(0.85, 1.15)
        shard(p, d * 0.022 + Vector((0, 0, z)), d * out + Vector((0, 0, z + long)), lerp(0.030, 0.020, lay) * r(0.85, 1.15), ("#bfe6f7:metal", "#8fc9ea:metal", "#e2f5fc:metal", "#a6f0ff:plain+glow")[i % 4 if i % 8 else 0], 5, 0.35)
    for z in (0.700, 0.735):
        ring(p, "#dfe4e0:bone", z, 0.036, 0.034, 0.009, n=12)
    for z, a in ((-0.92, 0.6), (-0.86, 2.2), (0.20, 1.9)):  # frost creeping along it
        x, y = path(z)
        d = Vector((math.cos(a), math.sin(a), 0.4))
        shard(p, (x, y, z), Vector((x, y, z)) + d * 0.055, 0.008, "#bfe6f7:metal", 5)
    return p


BROOMS = [cleansweep, besom, willow, nimbus, firebolt, storm, wyrmfrost]


def make():
    for thing in BROOMS:
        yield thing(), 0.10, 30


if __name__ == "__main__":
    pack.build(make, sys.argv[-1])
