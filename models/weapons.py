# What people hold: weapons, and the hands and sleeves you see holding yours.
# Run by build.sh.
#
# A weapon's grip is at the origin and runs up y, like a sword held upright.
# Blades are flat toward z. The bow is the exception: its limbs run along y
# and it shoots toward -z.
#
# "skin", "cloth", "trim" and "spell" are colors the game fills in: yours.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import noise

from lib import hand, pack
from lib.body import curve
from lib.shapes import *

STEEL = "#c9d0dc:metal"
DARK = "#5b606c:metal"
GOLD = "#dcaf4c:metal"
LEATHER = "#4b2f20:cloth"
WOOD = "#7d5334:grain"
BONE = "#e6dcc4:plain"

FINE = "+fine"
Piece.small = 0.03  # (held things are small to begin with)


# ---- Parts ----


def blade(sections, fuller=0.0):
    """sections: (y, half its width, half its thickness), hilt to tip.
    fuller: how deep the groove down its middle is, 0..1 of its thickness."""
    rings = []
    end = sections[-1][0]
    start = sections[0][0]
    for y, w, t in sections:
        deep = fuller * (1 - smooth((y - start) / (end - start) * 1.9 - 0.75))
        half = [(w, 0), (0.5 * w, 0.82 * t), (0.3 * w, t), (0.19 * w, t * (1 - deep)), (-0.19 * w, t * (1 - deep)), (-0.3 * w, t), (-0.5 * w, 0.82 * t)]
        rings.append([(x, y, z) for x, z in half] + [(-x, y, -z) for x, z in half])
    return fix_normals(loft(rings))


def wrapped(p, y0, y1, r, mat=LEATHER, turns=7, cord=GOLD, oval=0.82, swell=0.06, at=Matrix.Identity(4)):
    """A grip bound in leather, with a wire twisted round it."""
    rows = 6
    prof = [(r * (1 + swell * math.sin(math.pi * i / rows)), lerp(y0, y1, i / rows)) for i in range(rows + 1)]
    p.add(lathe(prof, 14, sz=oval, cap=False), mat, at)
    if cord:
        steps = turns * 9
        pts = []
        for i in range(steps + 1):
            a = TAU * turns * i / steps
            k = i / steps
            q = r * (1 + swell * math.sin(math.pi * k)) + 0.0006
            pts.append((math.sin(a) * q, lerp(y0 + 0.004, y1 - 0.004, k), math.cos(a) * q * oval))
        p.add(tube(pts, 0.0017, 4, caps=False), cord + FINE, at)


def gem(r, tall=1.0, n=8):
    """A cut stone, lying on z = 0 and facing +z."""
    return transform(lathe([(r, 0), (r, r * 0.25), (r * 0.62, r * 0.55 * tall), (0, r * 0.6 * tall)], n, cap=False, sides=True), rot("X", 90))


def ringlet(y, r, w, out=0.004, n=14, oval=1.0):
    """A band round something: a ferrule, a collar."""
    return lathe([(r, y - w / 2), (r + out, y - w / 2 + 0.002), (r + out, y + w / 2 - 0.002), (r, y + w / 2)], n, sz=oval, cap=False)


def leaf(long, wide, bend=0.35):
    """A leaf growing out along +z from the origin, its face up."""
    rows = [(0, 0.05), (0.22, 0.72), (0.45, 1.0), (0.7, 0.72), (1.0, 0.02)]
    top, polys = [], []
    for t, w in rows:
        y = -bend * long * t * t
        top += [(-w * wide / 2, y + 0.1 * wide * w, t * long), (0, y, t * long), (w * wide / 2, y + 0.1 * wide * w, t * long)]
    for i in range(len(rows) - 1):
        for k in (0, 1):
            a = i * 3 + k
            polys += [(a, a + 3, a + 4, a + 1), (a + 1, a + 4, a + 3, a)]
    n = len(top)
    # Both sides, a hair apart.
    verts = top + [(x, y - 0.0006, z) for x, y, z in top]
    polys = [q if j % 2 == 0 else tuple(i + n for i in q) for j, q in enumerate(polys)]
    bm = new()
    faces(bm, verts, polys)
    return bm


# ---- Weapons ----


def sword(name="sword"):
    p = Piece(name, on=None, smooth=28)
    p.add(blade([(0.142, 0.0315, 0.0088), (0.18, 0.0335, 0.0086), (0.3, 0.033, 0.0082), (0.5, 0.0305, 0.0074), (0.7, 0.0275, 0.0066), (0.86, 0.0235, 0.0056), (0.96, 0.018, 0.0045), (1.02, 0.0105, 0.0032), (1.055, 0.001, 0.0008)], 0.5), STEEL)
    # The guard sweeps up toward the blade, thicker at its ends.
    for s in (-1, 1):
        path = [(s * x, y, 0) for x, y in ((0.0, 0.121), (0.04, 0.1215), (0.08, 0.127), (0.115, 0.139), (0.138, 0.153))]
        p.add(tube(path, [0.0125, 0.0105, 0.0088, 0.0092, 0.0115], 8), GOLD)
        p.add(ball(0.0165, seg=10, rings=6), GOLD, move(s * 0.143, 0.158, 0))
    block = [(-0.034, 0.108), (0.034, 0.108), (0.036, 0.13), (0.0, 0.172), (-0.036, 0.13)]
    p.add(prism(block, -0.0155, 0.0155, bevel=0.004), GOLD)
    for turn in (0, 180):
        p.add(gem(0.0105), "#b3263a:metal+fine", rot("Y", turn) @ move(0, 0.13, 0.0155))
    wrapped(p, -0.098, 0.106, 0.0165)
    p.add(ringlet(0.104, 0.0165, 0.012, oval=0.86), GOLD)
    p.add(ringlet(-0.098, 0.0165, 0.012, oval=0.86), GOLD)
    # A wheel pommel, a stone in each side.
    wheel = lathe([(0, -0.0135), (0.017, -0.0135), (0.029, -0.0075), (0.031, 0), (0.029, 0.0075), (0.017, 0.0135), (0, 0.0135)], 16, cap=False)
    p.add(wheel, GOLD, move(0, -0.131, 0) @ rot("X", 90))
    for turn in (0, 180):
        p.add(gem(0.0115), "#b3263a:metal+fine", rot("Y", turn) @ move(0, -0.131, 0.0125))
    return p


def dagger(name="dagger"):
    p = Piece(name, on=None, smooth=28)
    p.add(blade([(0.082, 0.0125, 0.0062), (0.105, 0.0165, 0.0062), (0.15, 0.0205, 0.0058), (0.21, 0.0215, 0.0052), (0.28, 0.0175, 0.0042), (0.33, 0.0105, 0.0032), (0.366, 0.0008, 0.0008)], 0.45), STEEL)
    for s in (-1, 1):
        p.add(tube([(0, 0.07, 0), (s * 0.026, 0.069, 0), (s * 0.046, 0.076, 0), (s * 0.056, 0.09, 0)], [0.0105, 0.0085, 0.0068, 0.0045], 7), DARK)
        p.add(ball(0.0072, seg=8, rings=5), GOLD, move(s * 0.057, 0.092, 0))
    p.add(ball(0.0145, 0.0125, 0.0125, 10, 6), GOLD, move(0, 0.073, 0))
    wrapped(p, -0.052, 0.064, 0.0135, "#33262f:cloth", 6, "#8d94a3:metal")
    p.add(lathe([(0.0125, -0.05), (0.017, -0.056), (0.0185, -0.066), (0.013, -0.077), (0.0, -0.083)], 10, cap=False), GOLD)
    return p


# Wands, 35 cm or so: held near the thick end, like a conductor's baton.
def wand(name, wood, knob, rings, shaft, bumps=0.0004, bend=0.0):
    """knob: the end and the handle, as (radius, y); rings: (y, radius, color);
    shaft: (y, radius) from the handle to the tip."""
    p = Piece(name, on=None, smooth=40, tri=1100)
    p.add(lathe(knob, 14, cap=False), wood)
    rad = curve(shaft)
    a, b = shaft[0][0], shaft[-1][0]
    ys = [lerp(a, b, i / 26) for i in range(27)]
    bm = tube([(bend * math.sin((y - a) * 26), y, bend * 0.7 * math.sin((y - a) * 19 + 1)) for y in ys], [rad(y) for y in ys], 10)
    displace(bm, lambda q, n: bumps * noise.noise(Vector((q.x * 160, q.y * 34, q.z * 160))))
    p.add(bm, wood)
    for y, r, color in rings:
        p.add(ringlet(y, r, 0.0042, 0.0018), color)
    return p


def wands():
    # Holly: plain, turned on a lathe, with a leather-dark band.
    yield wand("wand0", "#8a5a34:grain", [(0.0, -0.066), (0.009, -0.064), (0.0125, -0.056), (0.0105, -0.046), (0.0118, -0.02), (0.0126, 0.02), (0.0112, 0.05), (0.0135, 0.058), (0.0135, 0.066), (0.0085, 0.074)],
               [(-0.047, 0.0108, "#3a2418:grain"), (0.052, 0.0114, "#3a2418:grain")], [(0.07, 0.0088), (0.18, 0.0066), (0.292, 0.0032)])
    # Elder: a string of carved berries down its length.
    elder = wand("wand1", "#a5917a:grain", [(0.0, -0.07), (0.011, -0.067), (0.0145, -0.058), (0.0115, -0.047), (0.0105, -0.03), (0.0122, 0.0), (0.0105, 0.035), (0.0095, 0.05)],
                 [], [(0.045, 0.0092), (0.16, 0.0064), (0.31, 0.0029)])
    for y, r in ((-0.044, 0.0142), (0.052, 0.0152), (0.108, 0.0122), (0.164, 0.0102), (0.214, 0.0085)):
        elder.add(ball(r, r * 0.95, r, 12, 8), "#8b7860:grain", move(0, y, 0))
        elder.add(ringlet(y, r, 0.0022, 0.0009), "#5c4c3a:grain")
    yield elder
    # Vine: crooked, a tendril wound up its handle.
    vine = wand("wand2", "#6a4a2c:bark", [(0.0, -0.064), (0.010, -0.061), (0.0135, -0.05), (0.0118, -0.03), (0.0124, 0.02), (0.0105, 0.06), (0.0082, 0.085)],
                [], [(0.08, 0.0085), (0.17, 0.0068), (0.285, 0.0033)], 0.0014, 0.0035)
    turns = [(math.cos(k * 0.42) * lerp(0.0135, 0.0088, k / 60), lerp(-0.045, 0.15, k / 60), math.sin(k * 0.42) * lerp(0.0135, 0.0088, k / 60)) for k in range(61)]
    vine.add(tube(turns, 0.0021, 5), "#4b6b34:bark")
    yield vine
    # Blackthorn: nearly black, silver at both ends of the grip.
    yield wand("wand3", "#2b2328:grain", [(0.0, -0.07), (0.0075, -0.068), (0.0118, -0.054), (0.0112, -0.03), (0.012, 0.0), (0.0112, 0.04), (0.0096, 0.066)],
               [(-0.052, 0.0118, "#c9ced8:metal"), (-0.045, 0.0116, "#c9ced8:metal"), (0.05, 0.0106, "#c9ced8:metal"), (0.06, 0.0100, "#c9ced8:metal")], [(0.06, 0.0094), (0.17, 0.0067), (0.30, 0.0028)])


def mace(name="mace"):
    p = Piece(name, on=None, smooth=30)
    p.add(lathe([(0.0165, -0.13), (0.0175, 0.0), (0.0165, 0.2), (0.0155, 0.43)], 12, cap=False, vfrom="y"), WOOD)
    wrapped(p, -0.125, 0.1, 0.0185, turns=8, cord="#7a5a3c:cloth", oval=1.0, swell=0.03)
    p.add(lathe([(0.0, -0.165), (0.012, -0.162), (0.024, -0.15), (0.024, -0.138), (0.0185, -0.126)], 12, cap=False), GOLD)
    p.add(ringlet(0.104, 0.017, 0.014), GOLD)
    p.add(lathe([(0.0155, 0.40), (0.026, 0.41), (0.026, 0.424), (0.021, 0.432), (0.03, 0.446), (0.03, 0.455), (0.022, 0.462)], 12, cap=False), GOLD)
    p.add(lathe([(0.022, 0.455), (0.036, 0.485), (0.038, 0.62), (0.026, 0.655), (0.03, 0.664), (0.03, 0.674), (0.017, 0.686), (0.012, 0.708), (0.0, 0.742)], 12, cap=False), STEEL)
    # Seven flanges, each a thick blade.
    side = [(0.03, 0.478), (0.066, 0.505), (0.106, 0.556), (0.102, 0.572), (0.078, 0.592), (0.058, 0.624), (0.03, 0.65)]
    for i in range(7):
        bm = prism(side, -0.0065, 0.0065)
        for v in bm.verts:  # thinner toward its edge
            v.co.z *= lerp(1.0, 0.3, smooth((v.co.x - 0.04) / 0.06))
        p.add(bm, STEEL, rot("Y", i * 360 / 7))
    return p


def twisted(path, r, n, seed, rough, rows):
    """A stick that grew this way: knots and hollows. path: f(t) -> point."""
    pts = [path(i / rows) for i in range(rows + 1)]
    radii = [r(i / rows) for i in range(rows + 1)]
    bm = tube(pts, radii, n)
    return displace(bm, lambda co, no: rough * noise.noise(Vector((co.x * 22, co.y * 9 + seed, co.z * 22))))


def staff(name="staff"):
    p = Piece(name, on=None, smooth=45)
    grain = "#6f4a30:bark"

    def shaft(t):
        y = lerp(-0.42, 0.9, t)
        a = t * 9
        k = 0.010 * smooth(abs(y) / 0.25 - 0.3)
        return (math.sin(a) * k, y, math.cos(a * 1.1) * k)

    p.add(twisted(shaft, lambda t: 0.0245 + 0.004 * math.sin(t * 21) * smooth(t * 3 - 1) + 0.006 * t, 10, 3, 0.012, 22), grain)
    # It opens into branches that close round the crystal.
    r = Rand(5)
    for i in range(4):
        a0 = i * TAU / 4 + 0.4
        lean = r(0.9, 1.1)

        def branch(t, a0=a0, lean=lean, top=r(1.19, 1.25)):
            y = lerp(0.84, top, t)
            out = 0.012 + 0.082 * lean * math.sin(min(1, t * 1.12) * math.pi) ** 0.75 + 0.024 * smooth(t * 4 - 3)
            a = a0 + 1.5 * t * t
            return (math.sin(a) * out, y, math.cos(a) * out)

        p.add(twisted(branch, lambda t: 0.0165 * (1 - t) ** 0.7 + 0.0035, 7, i * 7, 0.005, 12), grain)
    p.add(tube([(0.02, 0.62, 0.01), (0.055, 0.67, 0.02), (0.075, 0.735, 0.012), (0.062, 0.79, 0.0)], [0.011, 0.008, 0.0055, 0.002], 6), grain + FINE)
    for y, w in ((0.795, 0.02), (0.13, 0.014), (-0.125, 0.014)):
        p.add(ringlet(y, 0.0315, w, 0.005), GOLD)
    wrapped(p, -0.12, 0.125, 0.0325, "#3a2a3f:cloth", 9, "#8a6a3a:cloth", 1.0, 0.02)
    p.add(lathe([(0.0, -0.47), (0.012, -0.455), (0.026, -0.42), (0.027, -0.385), (0.024, -0.375)], 10, cap=False), DARK)
    # The crystal: six long faces, and a few splinters.
    ice = "#8fe3ff:plain+glow"
    p.add(prismatic([(0.0, 0.985), (0.034, 1.03), (0.042, 1.09), (0.0, 1.185)], 6), ice)
    for a, h, d in ((40, 0.08, 0.03), (160, 0.065, 0.034), (280, 0.075, 0.03)):
        p.add(prismatic([(0.0, 0), (0.011, 0.012), (0.012, h * 0.65), (0.0, h)], 5), ice, rot("Y", a) @ move(0, 0.985, d) @ rot("X", 26))
    return p


def holy(name="holy"):
    """A sunburst on a turned handle: gold round a stone full of light."""
    p = Piece(name, on=None, smooth=30)
    y = 0.235
    p.add(lathe([(0.0, -0.118), (0.014, -0.114), (0.019, -0.102), (0.013, -0.09), (0.0125, -0.082), (0.0165, -0.07), (0.017, 0.0), (0.0155, 0.06), (0.0125, 0.072), (0.02, 0.084), (0.02, 0.092), (0.0115, 0.104), (0.013, 0.13), (0.021, 0.145)], 14, cap=False), GOLD)
    wrapped(p, -0.066, 0.056, 0.0172, "#f0e6d2:cloth", 6, GOLD, 1.0, 0.02)
    ring = [(math.sin(a) * 0.082, y + math.cos(a) * 0.082, 0) for a in (TAU * i / 28 for i in range(29))]
    p.add(tube(ring, 0.0088, 8, caps=False), GOLD)
    inner = [(math.sin(a) * 0.054, y + math.cos(a) * 0.054, 0) for a in (TAU * i / 24 for i in range(25))]
    p.add(tube(inner, 0.0045, 6, caps=False), GOLD + FINE)
    for i in range(16):
        long = 0.075 if i % 4 == 0 else 0.052 if i % 2 == 0 else 0.036
        ray = prismatic([(0.0085 if i % 2 == 0 else 0.006, 0), (0.0062 if i % 2 == 0 else 0.004, long * 0.45), (0.0, long)], 4)
        p.add(ray, GOLD, move(0, y, 0) @ rot("Z", -i * 22.5) @ move(0, 0.088, 0) @ scale(1, 1, 0.6))
    for i in range(8):
        p.add(tube([(0, 0.05, 0), (0, 0.078, 0)], 0.0035, 5, caps=False), GOLD + FINE, move(0, y, 0) @ rot("Z", i * 45))
    p.add(ball(0.046, seg=16, rings=9), "#ffe9a0:plain+glow", move(0, y, 0) @ scale(1, 1, 0.62))
    return p


def thorns(name="thorns"):
    """A wand of living wood: two vines grown round each other."""
    p = Piece(name, on=None, smooth=45)
    bark = "#5d4129:bark"
    green = "#4c7a35:bark"
    r = Rand(9)

    def vine(turns, phase, out):
        def at(t):
            y = lerp(-0.125, 0.4, t)
            a = phase + turns * TAU * t
            k = out * (1 - 0.45 * t) + 0.004 * math.sin(t * 17 + phase)
            return (math.sin(a) * k, y, math.cos(a) * k)

        return at

    one, two = vine(2.6, 0, 0.0095), vine(2.6, math.pi, 0.0105)
    p.add(twisted(one, lambda t: 0.0135 * (1 - 0.6 * t), 8, 1, 0.004, 24), bark)
    p.add(twisted(two, lambda t: 0.0105 * (1 - 0.6 * t), 7, 8, 0.003, 24), green)
    for i in range(9):
        t = 0.34 + i * 0.066
        q = Vector((one if i % 2 else two)(t))
        a = math.degrees(math.atan2(q.x, q.z))
        p.add(lathe([(0.0042, 0), (0.0026, 0.008), (0.0, 0.021)], 5, cap=False), "#8c6a3e:plain" + FINE, move(*q) @ rot("Y", a) @ rot("X", 64) @ move(0, 0.006, 0))
    for i, (t, a, k) in enumerate(((0.42, 20, 0.9), (0.55, 150, 1.0), (0.66, 270, 1.05), (0.78, 60, 0.95), (0.88, 200, 0.9), (0.95, 330, 0.8))):
        p.add(tint(leaf(0.095 * k, 0.05 * k, 0.3), lambda co: r(-0.08, 0.1)), "#58a84a:plain", move(0, lerp(-0.125, 0.4, t), 0) @ rot("Y", a) @ rot("X", -34) @ move(0, 0, 0.008))
    # A bud about to open.
    p.add(lathe([(0.0, 0.392), (0.02, 0.405), (0.03, 0.43), (0.024, 0.462), (0.0, 0.495)], 12, cap=False), "#8be070:plain+glow")
    for i in range(5):
        p.add(tint(leaf(0.075, 0.042, -0.55), -0.12), "#3f8a3f:plain", move(0, 0.392, 0) @ rot("Y", i * 72 + 15) @ rot("X", -48) @ move(0, 0, 0.006))
    return p


def sickle(name="sickle"):
    p = Piece(name, on=None, smooth=30)
    p.add(lathe([(0.0, -0.118), (0.014, -0.115), (0.02, -0.1), (0.0165, -0.075), (0.0155, -0.02), (0.018, 0.03), (0.0165, 0.09), (0.0145, 0.13)], 12, cap=False, vfrom="y"), WOOD)
    p.add(lathe([(0.0145, 0.125), (0.0185, 0.13), (0.0185, 0.16), (0.013, 0.172), (0.0, 0.176)], 12, cap=False), DARK)
    p.add(ringlet(-0.078, 0.0163, 0.01), DARK)
    # The blade: a thick back, thinning to the edge inside its curve.
    rows = 20
    rings = []
    for i in range(rows + 1):
        t = i / rows
        a = math.radians(lerp(186, -28, t ** 0.92))
        r = 0.148 + 0.012 * math.sin(t * math.pi)
        cx, cy = 0.139 + math.cos(a) * r, 0.205 + math.sin(a) * r
        wide = lerp(0.019, 0.046, smooth(t * 3.2)) * (1 - smooth(t * 1.5 - 0.5)) + 0.0015
        thick = 0.0052 * (1 - 0.75 * t)
        n = (math.cos(a), math.sin(a))
        rings.append([(cx + n[0] * o * wide, cy + n[1] * o * wide, z * thick) for o, z in ((0.5, 0.7), (0.3, 1), (-0.1, 0.62), (-0.5, 0), (-0.1, -0.62), (0.3, -1), (0.5, -0.7))])
    p.add(fix_normals(loft(rings)), STEEL)
    p.add(tube([(0, 0.165, 0), (-0.003, 0.182, 0), (-0.006, 0.2, 0)], [0.011, 0.0095, 0.007], 8), DARK)
    return p


def shield(name="shield"):
    """A knight's shield, its painted face toward -z. You see the back of
    yours: boards, straps, and your arm."""
    p = Piece(name, on=None, smooth=35)
    top, low = 0.455, -0.29

    def half(y):  # half its width at a height
        t = (y - low) / (top - low)
        return 0.285 * min(1.0, math.sin(min(1.0, t * 1.42) * math.pi / 2) ** 0.8)

    def bulge(x, y):  # how far forward the face is
        return -0.085 * (1 - (x / 0.3) ** 2) - 0.012 * (1 - ((y - 0.1) / 0.4) ** 2)

    rows, cols = 12, 10
    ys = [low + (top - low) * (i / rows) ** 0.85 for i in range(rows + 1)]

    def rise(x, y):  # the top edge dips between its points
        return y + (0.022 * (abs(x) / 0.285) ** 2 - 0.006 if y > top - 0.001 else 0)

    def skin(z, flip):
        verts, polys = [], []
        for y in ys:
            w = max(half(y), 0.004)
            for k in range(cols + 1):
                x = w * (2 * k / cols - 1)
                verts.append((x, rise(x, y), bulge(x, y) + z))
        for i in range(rows):
            for k in range(cols):
                a = i * (cols + 1) + k
                q = (a, a + 1, a + cols + 2, a + cols + 1)
                polys.append(q[::-1] if flip else q)
        bm = new()
        faces(bm, verts, polys)
        return bm

    p.add(skin(-0.012, True), "#2c4a9c:plain")
    p.add(skin(0.006, False), "#8a5f3c:grain")
    # A gold rim, following its edge.
    edge = [(half(y), y) for y in ys]
    loop = [(x, rise(x, y)) for x, y in edge] + [(x, rise(x, top)) for x in (0.19, 0.095, 0.0, -0.095, -0.19)] + [(-x, rise(x, y)) for x, y in reversed(edge)]
    p.add(tube([(x, y, bulge(x, y) - 0.003) for x, y in loop], 0.0125, 7, caps=False), GOLD)

    def band(x0, x1, y0, y1, n, along):
        """A raised strip on the painted face."""
        bm = new()
        verts, polys = [], []
        for i in range(n + 1):
            t = i / n
            for k, out in ((0, -0.011), (0.12, -0.021), (0.88, -0.021), (1, -0.011)):
                x, y = (lerp(x0, x1, k), lerp(y0, y1, t)) if along == "y" else (lerp(x0, x1, t), lerp(y0, y1, k))
                verts.append((x, y, bulge(x, y) + out))
        for i in range(n):
            for k in range(3):
                a = i * 4 + k
                q = (a, a + 1, a + 5, a + 4)
                polys.append(q[::-1] if along == "y" else q)
        faces(bm, verts, polys)
        return bm

    p.add(band(-0.03, 0.03, -0.24, 0.44, 8, "y"), GOLD)
    p.add(band(-0.27, 0.27, 0.17, 0.23, 10, "x"), GOLD)
    p.add(lathe([(0.062, 0), (0.058, 0.012), (0.036, 0.026), (0.0, 0.032)], 16, cap=False), GOLD, move(0, 0.2, bulge(0, 0.2) - 0.016) @ rot("X", -90))
    p.add(gem(0.024, 1.2), "#dfe9ff:metal" + FINE, move(0, 0.2, bulge(0, 0.2) - 0.044) @ rot("Y", 180))
    for x, y in ((0.2, 0.4), (-0.2, 0.4), (0.235, 0.08), (-0.235, 0.08), (0.12, -0.17), (-0.12, -0.17)):
        p.add(ball(0.011, seg=8, rings=5), GOLD + FINE, move(x, y, bulge(x, y) - 0.012))
    # Straps on the back, for the forearm and the hand.
    for x, w in ((0.115, 0.05), (-0.105, 0.034)):
        path = [(x, 0.1 + math.cos(a) * 0.062, bulge(x, 0.1) + 0.006 + math.sin(a) * 0.066) for a in (math.pi * i / 9 for i in range(10))]
        strap = sweep([(-0.002, -w / 2), (0.003, -w / 2), (0.003, w / 2), (-0.002, w / 2)], path, up=(1, 0, 0))
        p.add(strap, LEATHER)
    for y in (0.36, -0.12):  # battens
        w = half(y) - 0.02
        pts = [(x, y, bulge(x, y) + 0.012) for x in (lerp(-w, w, i / 8) for i in range(9))]
        p.add(tube(pts, 0.012, 5), "#5f3f28:grain")
    return p


# ---- The bow ----


def bow_grip(name="bowGrip"):
    p = Piece(name, on=None, smooth=40)
    wood = "#6d4327:grain"
    rows = [(-0.115, 0.0125, 0.0105, -0.003), (-0.085, 0.0155, 0.0145, 0.0), (-0.055, 0.0165, 0.018, 0.002), (0.0, 0.0165, 0.0195, 0.003), (0.05, 0.0165, 0.018, 0.002), (0.066, 0.0195, 0.019, 0.0), (0.085, 0.0155, 0.0145, -0.001), (0.115, 0.0125, 0.0105, -0.003)]
    rings = [[(math.cos(a) * x, y, z + math.sin(a) * d) for a in (TAU * i / 12 for i in range(12))] for y, x, d, z in rows]
    p.add(turn_uv(fix_normals(loft(rings))), wood)
    wrapped(p, -0.052, 0.05, 0.0185, "#3b2a1c:cloth", 7, "#8a6a3a:cloth", 1.16, 0.03, move(0, 0, 0.0025))
    for y in (-0.08, 0.08):
        p.add(ringlet(y, 0.0158, 0.012, 0.0035, 12, 0.95), GOLD)
    return p


def bow_limb(name="bowLimb"):
    """The upper limb. (The lower one is the same, turned over.) Its tip, where
    the string is tied, is at BOW_TIP (see WeaponModels.ts)."""
    p = Piece(name, on=None, smooth=40)
    wood = "#7d4c2b:grain"
    # Back toward you, then the tip curls ahead again.
    line = [(0.1, -0.002), (0.17, -0.004), (0.25, 0.008), (0.33, 0.032), (0.41, 0.064), (0.47, 0.085), (0.515, 0.092), (0.55, 0.084), (0.575, 0.064), (0.585, 0.044)]
    rings = []
    for i, (y, z) in enumerate(line):
        t = i / (len(line) - 1)
        y0, z0 = line[max(0, i - 1)]
        y1, z1 = line[min(len(line) - 1, i + 1)]
        long = math.hypot(y1 - y0, z1 - z0)
        ny, nz = -(z1 - z0) / long, (y1 - y0) / long
        w = lerp(0.0165, 0.0085, t ** 0.8) * (1 if t < 0.95 else 0.7)
        d = lerp(0.0088, 0.0048, t)
        rings.append([(math.cos(a) * w, y + ny * math.sin(a) * d, z + nz * math.sin(a) * d) for a in (TAU * k / 10 for k in range(10))])
    p.add(turn_uv(fix_normals(loft(rings))), wood)
    for i, y in ((1, 0.17), (4, 0.41)):
        z = line[i][1]
        k = 0.019 if i == 1 else 0.0145
        lean = math.degrees(math.atan2(line[i + 1][1] - line[i - 1][1], line[i + 1][0] - line[i - 1][0]))
        p.add(lathe([(k * 0.9, -0.012), (k, -0.009), (k, 0.009), (k * 0.9, 0.012)], 10, sz=0.6, cap=False), "#c0392f:cloth", move(0, y, z) @ rot("X", lean))
    p.add(ball(0.0095, 0.012, 0.0095, 8, 6), GOLD, move(0, 0.583, 0.046))
    p.add(tube([(0, 0.508, 0.086), (0, 0.515, 0.1), (0, 0.522, 0.086)], 0.0032, 5), "#efe8d6:cloth")
    return p


def arrow(name="arrow"):
    """Lies along z, its point ahead at -z, its nock at z = 0.36."""
    p = Piece(name, on=None, smooth=30)
    lie = rot("X", -90)
    p.add(turn_uv(lathe([(0.0054, -0.35), (0.0054, 0.3)], 7, cap=False, vfrom="y")), "#c9a36b:grain", lie)
    p.add(lathe([(0.0058, -0.362), (0.0066, -0.356), (0.0066, -0.336), (0.0054, -0.332)], 7), "#2f2a30:plain", lie)
    p.add(lathe([(0.0072, 0.29), (0.0072, 0.312), (0.0048, 0.322)], 7, cap=False), DARK, lie)
    head = [(0.002, 0.305), (0.0185, 0.318), (0.0145, 0.345), (0.0, 0.405), (-0.0145, 0.345), (-0.0185, 0.318), (-0.002, 0.305)]
    bm = prism(head, -0.0022, 0.0022)
    for v in bm.verts:
        v.co.z *= 1 - 0.85 * smooth(abs(v.co.x) / 0.016)
    p.add(bm, STEEL, lie, lie @ rot("Y", 90))
    vane = [(0.004, -0.335), (0.021, -0.325), (0.0235, -0.31), (0.017, -0.26), (0.0045, -0.215)]
    for i in range(3):
        p.add(prism(vane, -0.0009, 0.0009), "#d8dbe6:cloth" if i else "#c8402f:cloth", lie @ rot("Y", 90 + i * 120))
    p.add(lathe([(0.0062, -0.212), (0.0062, -0.2)], 7, cap=False), "#c8402f:cloth", lie)
    return p


# ---- Hands ----
#
# Right hands, holding a weapon whose grip runs up y through the origin. The
# game mirrors them for the left.


def finish_hand(p, bm, at, turn=hand.HOLD, wraps=False):
    """Smooths a hand, puts the point `at` of it (y, z) at the origin, turned
    to hold a weapon. wraps: strips of cloth round its palm, as fighters wear."""
    layer = bm.verts.layers.float["tint"]
    if not is_far():
        bm = rounder(bm)
        layer = bm.verts.layers.float["tint"]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z > -0.0008 for v in f.verts)], context="FACES")
    m = turn @ move(0, -at[0], -at[1])
    if wraps:
        # Wound round it at a slant, each turn lapping over the last.
        wide = 0.0165
        for i in range(-1, 9):
            strip = bm.copy()
            rest, thumb, tone = (strip.verts.layers.float[n] for n in ("rest", "thumb", "tint"))

            def across(v, i=i, rest=rest):  # 0..1 over the strip
                return (-v[rest] + (v.co.x if i % 2 else -v.co.x) * 0.22 - (i - 0.4) * wide) / (wide * 1.22)

            trim_to(strip, lambda v: min((v[rest] + 0.108) * 40, (0.55 - v[thumb]) * 2, across(v) * 1.2, (1 - across(v)) * 1.2))
            if not strip.faces:
                strip.free()
                continue
            strip.normal_update()
            for v in strip.verts:
                k = max(0.0, min(1.0, across(v)))
                v.co += v.normal * (0.0016 + 0.0024 * k + 0.0003 * (i % 3))
                v[tone] = 0.1 - 0.3 * smooth(1 - k * 4) - 0.05 * (i % 2)
            p.add(transform(strip, m), "wrap:cloth")
    p.add(transform(bm, m), "skin:plain")
    p.tri = 700 if is_far() else 3800 if wraps else 3000
    # Where the forearm joins on.
    p.extra["wrist"] = [round(c, 4) for c in m @ Vector((0, 0, 0))]


def trim_to(bm, inside):
    """Cuts a mesh along the line where inside(corner) is 0, and keeps the part
    where it's more."""
    value = {v: inside(v) for v in bm.verts}
    to = {}
    for v, k in value.items():
        if k > 0:
            continue
        # Corners just past the line are pulled back onto it.
        near = [v.co.lerp(u.co, -k / (value[u] - k)) for u in (e.other_vert(v) for e in v.link_edges) if value[u] > 0]
        if near:
            to[v] = sum(near, Vector()) / len(near)
    kept = [f for f in bm.faces if any(value[v] > 0 for v in f.verts)]
    for f in kept:
        for v in f.verts:
            if value[v] <= 0 and v not in to:
                beside = [to[u] for u in f.verts if u in to]
                to[v] = sum(beside, Vector()) / len(beside)
    keep = set(kept)
    for v, co in to.items():
        v.co = co
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context="FACES")


def rounder(bm):
    """One step of Catmull-Clark smoothing (Blender's subdivision surface)."""
    mesh = bpy.data.meshes.new("tmp")
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new("tmp", mesh)
    bpy.context.scene.collection.objects.link(ob)
    s = ob.modifiers.new("s", "SUBSURF")
    s.levels = s.render_levels = 1
    pack._apply(ob)
    out = bmesh.new()
    out.from_mesh(ob.data)
    mesh = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(mesh)
    return out


def holding(name, r):
    """Closed round a grip of radius r."""
    p = Piece(name, on=None, smooth=80)
    curl, at = hand.grip(r)
    finish_hand(p, hand.posed(curl, hand.over(at, r), 40), at)
    return p


def fist(name="handFist"):
    p = Piece(name, on=None, smooth=80)
    finish_hand(p, hand.posed([(84, 98, 62)] * 4, [hand.THUMB[0], (0.047, 0.036, -0.074), (0.036, 0.057, -0.105), (0.012, 0.057, -0.124)], 50), (0.02, -0.09), wraps=True)
    return p


# An open hand, fingers up, its palm to the front (-z).
UP = rot("X", 90) @ rot("Z", 180)


def palm(name="handPalm"):
    """Raised, open: stop."""
    p = Piece(name, on=None, smooth=80)
    bm = hand.posed([(4, 8, 6), (6, 10, 6), (8, 12, 8), (10, 14, 10)], [hand.THUMB[0], (0.052, 0.020, -0.080), (0.078, 0.028, -0.108), (0.097, 0.030, -0.132)], 0, (4, 1, -2, -6))
    finish_hand(p, bm, (0.0, -0.09), turn=UP, wraps=True)
    return p


def cupped(name="handCupped"):
    """Palm up, fingers a little curled: something floats above it."""
    p = Piece(name, on=None, smooth=80)
    bm = hand.posed([(16, 26, 18), (20, 30, 20), (26, 34, 22), (34, 38, 24)], [hand.THUMB[0], (0.052, 0.030, -0.076), (0.078, 0.052, -0.098), (0.092, 0.072, -0.118)], 20, (6, 2, -2, -7))
    # (The palm, +y already, stays up; the fingers point ahead.)
    finish_hand(p, bm, (0.0, -0.1), turn=Matrix.Identity(4))
    return p


def drawing(name="handDraw"):
    """Three fingers hooked round a bowstring that runs up y."""
    p = Piece(name, on=None, smooth=80)
    curl = [(22, 88, 52), (24, 92, 54), (22, 90, 52), (58, 84, 50)]
    bm = hand.posed(curl, [hand.THUMB[0], (0.050, 0.028, -0.076), (0.045, 0.046, -0.108), (0.027, 0.046, -0.134)], 40)
    finish_hand(p, bm, (0.020, -0.158))
    return p


# ---- Sleeves ----
#
# The wrist is at the origin and the arm runs back along +z. As with real
# robes, the sleeve is wide at the hand.


def sleeve(name="sleeve"):
    p = Piece(name, on=None, smooth=60)
    n = 26 if not is_far() else 10
    rows = [(-0.012, 0.071), (0.01, 0.067), (0.05, 0.061), (0.1, 0.057), (0.16, 0.056), (0.23, 0.058), (0.31, 0.062), (0.4, 0.068), (0.5, 0.075)]

    def ring(z, r, folds, drop):
        pts = []
        for i in range(n):
            a = TAU * i / n
            f = folds * (0.55 * math.sin(a * 5 + z * 13) + 0.45 * math.sin(a * 8 - z * 21 + 1.7))
            q = r * (1 + f)
            # Cloth hangs: longer below the arm than above it.
            pts.append((math.sin(a) * q, math.cos(a) * q * 0.96 - drop, z))
        return pts

    def cloth(rows, inset=0.0, folds=0.05):
        rings = []
        for z, r in rows:
            t = max(0.0, z + 0.012) / 0.5
            rings.append(ring(z, r - inset, folds * (1 - 0.5 * t), 0.016 * (1 - smooth(t * 3))))
        # The cuff is cut at a slant.
        for i, (z, _) in enumerate(rows):
            lean = 0.5 * (1 - smooth((z + 0.012) / 0.12))
            rings[i] = [(x, y, zz - lean * (0.03 - y) * 0.55 + 0.016 * lean) for x, y, zz in rings[i]]
        return rings

    p.add(fix_normals(loft(cloth(rows), caps=False)), "cloth:cloth")
    inside = loft(cloth(rows[:5], 0.004), caps=False)
    fix_normals(inside)
    bmesh.ops.reverse_faces(inside, faces=inside.faces[:])
    p.add(tint(inside, lambda co: -0.35 - 0.4 * smooth(co.z / 0.08)), "cloth:cloth")
    # A band of trim round the cuff, and a thinner one behind it.
    for z0, z1, out in ((-0.014, 0.012, 0.0035), (0.022, 0.028, 0.003)):
        at = [z0, z0 + 0.001, z1 - 0.001, z1]
        r = [lerp(0.071, 0.067, (z + 0.012) / 0.022) if z < 0.01 else lerp(0.067, 0.061, (z - 0.01) / 0.04) for z in at]
        rings = cloth([(at[0], r[0] - 0.003), (at[1], r[1] + out), (at[2], r[2] + out), (at[3], r[3] - 0.003)])
        p.add(fix_normals(loft(rings, caps=False)), "trim:cloth")
    return p


def bracer(name="bracer"):
    """A close-fitting sleeve under a leather bracer, laced on the inside."""
    p = Piece(name, on=None, smooth=50)
    n = 10 if is_far() else 20
    arm = [(-0.01, 0.0335, 0.0275), (0.02, 0.034, 0.029), (0.06, 0.0365, 0.033), (0.12, 0.043, 0.040), (0.2, 0.049, 0.047), (0.27, 0.050, 0.048), (0.36, 0.049, 0.048), (0.5, 0.053, 0.052)]

    def at(z):
        for (z0, x0, y0), (z1, x1, y1) in zip(arm, arm[1:]):
            if z <= z1:
                k = smooth((z - z0) / (z1 - z0))
                return lerp(x0, x1, k), lerp(y0, y1, k)
        return arm[-1][1:]

    def ring(z, out=0.0, creases=0.0):
        x, y = at(z)
        pts = []
        for i in range(n):
            a = TAU * i / n
            q = 1 + creases * (0.6 * math.sin(z * 150 + 2.2 * math.sin(a * 2)) + 0.4 * math.sin(a * 4 + z * 60))
            pts.append((math.cos(a) * (x + out) * q, math.sin(a) * (y + out) * q, z))
        return pts

    p.add(ball(0.027, 0.021, 0.026, 12, 8), "skin:plain")  # (a bent wrist leaves no gap)
    # Cloth, creased where it's pushed up; a cuff; the leather over it.
    p.add(fix_normals(loft([ring(z, 0.001, 0.022) for z in (0.17 + 0.33 * i / 18 for i in range(19))], caps=False)), "cloth:cloth")
    p.add(fix_normals(loft([ring(z, o) for z, o in ((-0.016, -0.004), (-0.017, 0.0008), (0.004, 0.0018), (0.012, 0.0005))], caps=False)), "cloth:cloth")
    plate = [(0.006, 0.0005), (0.007, 0.0045), (0.013, 0.0058), (0.02, 0.0038), (0.06, 0.0034), (0.1, 0.0036), (0.15, 0.0038), (0.176, 0.0058), (0.182, 0.0045), (0.183, 0.0005)]
    p.add(fix_normals(loft([ring(z, o) for z, o in plate], caps=False)), LEATHER)
    for z in (0.045, 0.145):  # straps with a buckle on the back of the arm
        strap = [(z - 0.0075, 0.0032), (z - 0.0068, 0.0062), (z + 0.0068, 0.0062), (z + 0.0075, 0.0032)]
        p.add(fix_normals(loft([ring(a, o) for a, o in strap], caps=False)), "#2e1d14:cloth")
        x, y = at(z)
        for deg in (62, 118):
            a = math.radians(deg)
            p.add(rounded_ring(0.011, 0.0075, 0.0016), GOLD + FINE, move(math.cos(a) * (x + 0.0075), math.sin(a) * (y + 0.0075), z) @ rot("Z", deg - 90) @ rot("X", -90))
    return p


def rounded_ring(w, h, r):
    """A buckle, lying flat on z = 0."""
    corners = [(w, h * 0.6), (w * 0.7, h), (-w * 0.7, h), (-w, h * 0.6), (-w, -h * 0.6), (-w * 0.7, -h), (w * 0.7, -h), (w, -h * 0.6)]
    return tube([(x, y, 0) for x, y in corners + corners[:1]], r, 5, caps=False)


def bare(name="armBare"):
    """A bare forearm, strips of cloth wound round its wrist."""
    p = Piece(name, on=None, smooth=70)
    rows = [(-0.004, 0.026, 0.0205), (0.03, 0.0262, 0.0215), (0.08, 0.031, 0.027), (0.14, 0.039, 0.036), (0.2, 0.043, 0.041), (0.27, 0.0425, 0.041), (0.36, 0.04, 0.039), (0.46, 0.043, 0.042), (0.5, 0.045, 0.044)]
    p.add(fix_normals(loft([[(math.cos(a) * x, math.sin(a) * y, z) for a in (TAU * i / 16 for i in range(16))] for z, x, y in rows], caps=False)), "skin:plain")
    turns = 7
    rings = []
    shades = []
    for i in range(turns * 3 + 1):
        k = i / (turns * 3)
        z = lerp(-0.012, 0.155, k)
        t = i % 3
        x = lerp(0.0285, 0.0435, smooth((z - 0.01) / 0.15))
        y = lerp(0.0235, 0.0405, smooth((z - 0.01) / 0.15))
        out = (0.0, 0.0022, 0.0012)[t]
        rings.append([(math.cos(a) * (x + out), math.sin(a) * (y + out), z + 0.006 * math.sin(a)) for a in (TAU * j / 16 for j in range(16))])
        shades.append((z, -0.2 if t == 0 else 0.08))
    bm = fix_normals(loft(rings, caps=False))
    p.add(tint(bm, lambda co: min(shades, key=lambda s: abs(s[0] - co.z + 0.006 * co.y / 0.03))[1]), "wrap:cloth")
    p.add(tint(ball(0.0285, 0.0235, 0.027, 14, 8), -0.08), "wrap:cloth")  # (a bent wrist leaves no gap)
    return p


def build():
    held = (sword(), dagger(), mace(), staff(), holy(), thorns(), sickle(), shield(), bow_grip(), bow_limb(), arrow(), *wands())
    hands = (holding("handGrip", 0.0165), holding("handStaff", 0.029), fist(), palm(), cupped(), drawing())
    return [(m, 0.12, 24) for m in held] + [(m, 0.06, 24) for m in hands] + [(m, 0.12, 24) for m in (sleeve(), bracer(), bare())]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
