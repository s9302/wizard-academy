# Things standing about, outdoors and in: lamps, torches, the fountain,
# books, chairs, beds, armor. Run by build.sh.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import pack
from lib.shapes import *

TRIM = "trim:rock"
STONE = "stone:rock"
SMOOTH = "trim:plain"
IRON = "iron:metal"
GOLD = "gold:metal"
WOOD = "wood:grain"
OAK = "darkwood:grain"
CLOTH = "accent:cloth"
LINEN = "#efe6cf:cloth"
FLAME = "#ffd98a:plain+glow"
WAX = "#f4efe0:plain"
BOOKS = ["#7a3b9e", "#2f6fa8", "#a8483b", "#3b8c5a", "#c9a227", "#5b3a2a", "#2a5b5b", "#8a2f4a"]


def turned(profile, n=10):
    """Wood shaped on a lathe: its grain runs along it."""
    return turn_uv(lathe(profile, n, cap=False))


def beam(a, b, w, d, bevel=0.01):
    """A bar from a to b."""
    a, b = Vector(a), Vector(b)
    v = b - a
    m = Matrix.Translation((a + b) / 2) @ v.to_track_quat("Y", "Z").to_matrix().to_4x4()
    return transform(box(-w / 2, w / 2, -v.length / 2, v.length / 2, -d / 2, d / 2, bevel), m)


def pillow(w, h, d, soft=0.42, seg=16, rings=8):
    """A stuffed cushion, middle at the origin."""
    bm = ball(1, seg=seg, rings=rings)

    def p(v):
        return math.copysign(abs(v) ** soft, v)

    for v in bm.verts:
        v.co = Vector((p(v.co.x) * w / 2, p(v.co.y) * h / 2, p(v.co.z) * d / 2))
    return bm


def curl(cx, cy, r, a0, turns, thick, n=14, shrink=0.25, z=0.0):
    """A wrought-iron scroll."""
    pts = []
    for i in range(n + 1):
        t = i / n
        a = math.radians(a0) + TAU * turns * t
        k = r * lerp(1, shrink, t)
        pts.append((cx + math.cos(a) * k, cy + math.sin(a) * k, z))
    return tube(pts, [thick * lerp(1, 0.6, i / n) for i in range(n + 1)], 5)


# ---- Outdoors ----


def lamppost(name="lampPost"):
    """An iron street lamp, its light at y = 3.05."""
    p = Piece(name, smooth=40)
    p.add(prismatic([(0.27, 0), (0.27, 0.2), (0.21, 0.27), (0.2, 0.34)], 8), TRIM)
    p.add(lathe([(0.15, 0.33), (0.16, 0.42), (0.1, 0.52), (0.13, 0.62), (0.075, 0.74), (0.062, 1.15), (0.09, 1.19), (0.09, 1.25), (0.056, 1.3), (0.045, 2.35), (0.075, 2.42), (0.05, 2.5), (0.05, 2.62), (0.11, 2.7), (0.16, 2.76)], 10, cap=False), IRON)
    p.add(tube([(-0.32, 2.46, 0), (0.32, 2.46, 0)], 0.018, 6), IRON)
    for s in (-1, 1):
        p.add(transform(ball(0.035, seg=7, rings=5), move(s * 0.33, 2.46, 0)), IRON)
        p.add(transform(curl(0, 0, 0.1, 90, -0.85, 0.013, 10), move(s * 0.14, 2.57, 0) @ scale(s, 1, 1)), IRON + "+fine")
    # The lantern: six panes, wider at the top.
    p.add(prismatic([(0.13, 2.74), (0.18, 2.78), (0.18, 2.82)], 6), IRON)
    p.add(prismatic([(0.135, 2.82), (0.2, 3.24)], 6, cap=False), FLAME)
    for i in range(6):
        a = TAU * (i + 0.5) / 6
        k = 1 / math.cos(math.pi / 6)
        p.add(tube([(math.sin(a) * 0.14 * k, 2.8, math.cos(a) * 0.14 * k), (math.sin(a) * 0.207 * k, 3.26, math.cos(a) * 0.207 * k)], 0.014, 4, caps=False), IRON)
    p.add(prismatic([(0.27, 3.22), (0.26, 3.27), (0.17, 3.36), (0.09, 3.5), (0.06, 3.52), (0.07, 3.58), (0.03, 3.62), (0.045, 3.68), (0, 3.8)], 6, cap=False), IRON)
    p.add(prismatic([(0.02, 3.235), (0.262, 3.235)], 6, cap=False), IRON)
    return p


def basket(p, y, r=0.2, h=0.24, bars=8):
    """An iron fire basket, its rim at y."""
    p.add(lathe([(r * 0.32, y - h), (r * 0.62, y - h * 0.86), (r * 0.7, y - h * 0.7), (r * 0.5, y - h * 0.62), (0.0, y - h * 0.62)], 10, cap=False), IRON)
    for yy, k in ((y, 1.0), (y - h * 0.42, 0.9)):
        ring = [(math.cos(a) * r * k, yy, math.sin(a) * r * k) for a in (TAU * i / 14 for i in range(15))]
        p.add(tube(ring, 0.016 if yy == y else 0.011, 5, caps=False), IRON)
    for i in range(bars):
        a = TAU * i / bars
        c, s = math.cos(a), math.sin(a)
        pts = [(c * r * 0.6, y - h * 0.84, s * r * 0.6), (c * r * 0.93, y - h * 0.5, s * r * 0.93), (c * r, y, s * r), (c * r * 1.18, y + 0.055, s * r * 1.18)]
        p.add(tube(pts, [0.011, 0.012, 0.011, 0.004], 4), IRON)
    p.add(transform(ball(r * 0.66, 0.05, r * 0.66, 9, 5), move(0, y - h * 0.4, 0)), "#2a1a14:rock")


def torch(name="torch"):
    """A standing torch: its flame starts at y = 1.85."""
    p = Piece(name, smooth=42)
    for i in range(3):
        a = TAU * i / 3 + 0.3
        c, s = math.cos(a), math.sin(a)
        p.add(tube([(c * 0.02, 0.62, s * 0.02), (c * 0.08, 0.42, s * 0.08), (c * 0.24, 0.12, s * 0.24), (c * 0.31, 0.02, s * 0.31)], [0.018, 0.02, 0.017, 0.012], 5), IRON)
        p.add(transform(ball(0.028, 0.02, 0.028, 6, 4), move(c * 0.31, 0.018, s * 0.31)), IRON)
    p.add(turned([(0.03, 0.28), (0.042, 0.6), (0.036, 1.1), (0.045, 1.6)], 8), OAK)
    for y in (0.6, 1.15, 1.58):
        p.add(lathe([(0.04, y - 0.03), (0.055, y - 0.015), (0.055, y + 0.015), (0.04, y + 0.03)], 9, cap=False), IRON)
    basket(p, 1.86)
    return p


def sconce(name="sconce"):
    """A torch on a wall: the flame starts at y = -.03 and the wall is .25
    behind it."""
    p = Piece(name, on=None, smooth=42)
    z = -0.25
    shield = [(-0.09, 0.16), (-0.1, 0.02), (-0.06, -0.24), (0, -0.36), (0.06, -0.24), (0.1, 0.02), (0.09, 0.16), (0, 0.24)]
    p.add(prism(shield, z, z + 0.025, bevel=0.008, back=False), IRON)
    p.add(transform(ball(0.03, 0.03, 0.02, 7, 5), move(0, 0.08, z + 0.03)), GOLD)
    p.add(tube([(0, -0.12, z + 0.02), (0, -0.27, z + 0.08), (0, -0.31, z + 0.17), (0, -0.26, 0), (0, -0.2, 0)], [0.018, 0.018, 0.016, 0.016, 0.02], 6), IRON)
    p.add(transform(curl(0, 0, 0.07, 200, 0.9, 0.011, 10), move(0, -0.18, z + 0.09) @ rot("Y", 90)), IRON + "+fine")
    basket(p, -0.02, 0.15, 0.19, 7)
    return p


def fountain(name="fountain", r=3.5):
    """An eight-sided pool with two stone bowls in it. y = 0: what it stands on."""
    p = Piece(name, smooth=38)
    p.add(prismatic([(r + 0.16, 0), (r + 0.16, 0.08), (r, 0.16), (r - 0.04, 0.36), (r + 0.04, 0.44), (r + 0.1, 0.52), (r + 0.06, 0.6), (r - 0.36, 0.6), (r - 0.4, 0.54), (r - 0.36, 0.12)], 8, cap=False), TRIM)
    k = 1 / math.cos(math.pi / 8)
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        at = move(math.sin(a) * (r - 0.12) * k, 0, math.cos(a) * (r - 0.12) * k) @ rot("Y", math.degrees(a))
        p.add(cube(0.62, 0.68, 0.62, 0.04), STONE, at)
        p.add(ball(0.17, seg=10, rings=6), TRIM, at @ move(0, 0.84, 0))
        # A carved panel on each side.
        b = TAU * i / 8
        side = rot("Y", math.degrees(b)) @ move(0, 0.26, r - 0.02)
        p.add(prism(rounded(1.5, 0.2, 0.08), 0, 0.035, [foil(0, 0, 0.09, 4, 3)], bevel=0.012, back=False), TRIM + "+fine", side)
    p.add(lathe([(0.75, 0), (0.75, 0.18), (0.6, 0.26), (0.42, 0.34), (0.3, 0.6), (0.36, 0.8), (0.3, 0.92), (0.44, 1.02)], 16, cap=False), TRIM)
    p.add(lathe([(0.3, 0.98), (0.8, 1.08), (1.25, 1.24), (1.5, 1.42), (1.56, 1.5), (1.5, 1.55), (1.4, 1.5), (1.1, 1.36), (0.2, 1.3)], 24, cap=False), SMOOTH)
    p.add(lathe([(0.34, 1.28), (0.3, 1.42), (0.18, 1.55), (0.15, 1.85), (0.2, 1.98), (0.15, 2.06), (0.26, 2.14)], 14, cap=False), TRIM)
    p.add(lathe([(0.2, 2.1), (0.5, 2.18), (0.72, 2.32), (0.78, 2.4), (0.73, 2.44), (0.62, 2.38), (0.1, 2.3)], 20, cap=False), SMOOTH)
    p.add(lathe([(0.16, 2.28), (0.1, 2.42), (0.08, 2.55), (0.14, 2.66), (0.1, 2.76), (0.0, 2.84)], 12, cap=False), TRIM)
    # Lions' heads would be nice; carved shells do.
    for i in range(8):
        a = TAU * i / 8
        p.add(ball(0.11, 0.09, 0.07, 8, 5), TRIM + "+fine", rot("Y", 45 * i) @ move(0, 1.44, 1.52))
    return p


def bench(name="bench"):
    """A stone bench, 2 m."""
    p = Piece(name, smooth=38)
    side = [(-0.24, 0), (0.24, 0), (0.24, 0.07), (0.16, 0.13), (0.12, 0.26), (0.2, 0.38), (-0.2, 0.38), (-0.12, 0.26), (-0.16, 0.13), (-0.24, 0.07)]
    p.add(transform(prism(side, -0.09, 0.09, bevel=0.015), rot("Y", 90)), TRIM, move(-0.72, 0, 0), move(0.72, 0, 0))
    p.add(box(-1.02, 1.02, 0.38, 0.5, -0.27, 0.27, 0.03), STONE)
    return p


def urn(name="urn"):
    """A stone urn on a foot (plants go in it)."""
    p = Piece(name, smooth=40)
    p.add(cube(0.62, 0.42, 0.62, 0.03), STONE)
    p.add(transform(cube(0.72, 0.09, 0.72, 0.02), move(0, 0.42, 0)), TRIM)
    p.add(lathe([(0.2, 0.5), (0.2, 0.55), (0.1, 0.62), (0.12, 0.68), (0.3, 0.82), (0.38, 1.0), (0.36, 1.08), (0.3, 1.12), (0.34, 1.2), (0.42, 1.24), (0.4, 1.28), (0.3, 1.26), (0.0, 1.2)], 18, cap=False), TRIM)
    p.add(transform(ball(0.3, 0.06, 0.3, 10, 4), move(0, 1.22, 0)), "#3a2a20:rock")
    return p


def lectern(name="lectern"):
    """The Spellbook's stand: an open book on carved oak. Its front (where you
    read from) is -z, toward the reader."""
    p = Piece(name, smooth=38)
    p.add(prismatic([(0.42, 0), (0.42, 0.08), (0.34, 0.14), (0.3, 0.2)], 8), OAK)
    p.add(turned([(0.14, 0.18), (0.2, 0.3), (0.1, 0.44), (0.085, 0.8), (0.13, 0.92), (0.09, 1.0), (0.2, 1.1)], 12), OAK)
    for i in range(4):
        p.add(transform(curl(0, 0, 0.12, 180, -0.8, 0.02, 9), rot("Y", 45 + 90 * i) @ move(0.2, 0.3, 0)), GOLD + "+fine")
    tilt = move(0, 1.18, 0) @ rot("X", -24)
    p.add(box(-0.52, 0.52, -0.04, 0.03, -0.38, 0.38, 0.015), OAK, tilt)
    p.add(box(-0.52, 0.52, 0.03, 0.08, -0.4, -0.35, 0.01), GOLD, tilt)
    book(p, tilt @ move(0, 0.035, 0.0), 0.46, 0.6)
    p.add(tube([(0.4, 0.03, 0.2), (0.4, 0.19, 0.2)], 0.022, 6), WAX, tilt @ rot("X", 24))
    return p


def book(p, at, w=0.46, h=0.6, cover="accent:plain"):
    """An open book, w to each side of its spine."""
    p.add(box(-w - 0.02, w + 0.02, 0, 0.02, -h / 2 - 0.02, h / 2 + 0.02, 0.006), cover, at)
    for s in (-1, 1):
        top = []
        for i in range(9):
            t = i / 8
            top.append((s * w * t, 0.02 + 0.06 * math.sin(math.pi * min(1, 0.12 + t * 0.88)) ** 0.6 * (1 - 0.35 * t)))
        shape = top + [(s * w, 0.02), (0, 0.02)]
        p.add(prism(shape, -h / 2, h / 2), "#efe3c4:plain", at)
        # Lines of writing.
        for k in range(9):
            z = -h * 0.36 + k * h * 0.085
            a, b = 0.16, 0.86 if (k * 7 + (s > 0)) % 4 else 0.6
            pts = [(s * w * lerp(a, b, q / 3), 0.0225 + 0.06 * math.sin(math.pi * min(1, 0.12 + lerp(a, b, q / 3) * 0.88)) ** 0.6 * (1 - 0.35 * lerp(a, b, q / 3))) for q in range(4)]
            bm = new()
            v = [(x, y + 0.0015, z) for x, y in pts] + [(x, y + 0.0015, z + 0.014) for x, y in pts]
            faces(bm, v, [(q, q + 4, q + 5, q + 1) if s > 0 else (q, q + 1, q + 5, q + 4) for q in range(3)])
            p.add(bm, "#4a3a5a:plain+fine", at)


def wardrobe(name="wardrobe"):
    """A tall carved wardrobe with a mirror. Its front is +z."""
    p = Piece(name, smooth=35)
    w, h, d = 1.6, 2.5, 0.55
    p.add(box(-w / 2 - 0.05, w / 2 + 0.05, 0.06, 0.24, -d / 2 - 0.03, d / 2 + 0.05, 0.02), OAK)
    for s in (-1, 1):
        for z in (-1, 1):
            p.add(ball(0.07, 0.06, 0.07, 8, 5), OAK, move(s * (w / 2 - 0.05), 0.05, z * (d / 2 - 0.05)))
    p.add(box(-w / 2, w / 2, 0.24, h - 0.2, -d / 2, d / 2 - 0.03, 0.015), "wood:wood")
    cornice = [(0, 0), (0, 0.05), (0.07, 0.1), (0.07, 0.15), (0.13, 0.2), (0.13, 0.24), (0, 0.24)]
    loop = [(w / 2, h - 0.24, d / 2), (w / 2, h - 0.24, -d / 2), (-w / 2, h - 0.24, -d / 2), (-w / 2, h - 0.24, d / 2)]
    p.add(sweep(cornice + [cornice[0]], loop, closed=True, up=(0, 1, 0)), OAK)
    p.add(box(-w / 2, w / 2, h - 0.03, h, -d / 2, d / 2, 0), OAK)
    crest = [(-0.62, 0), (-0.55, 0.1), (-0.3, 0.12), (-0.16, 0.26), (0, 0.34), (0.16, 0.26), (0.3, 0.12), (0.55, 0.1), (0.62, 0)]
    p.add(transform(prism(crest, -0.03, 0.03, [circle(0, 0.15, 0.07, 10)], bevel=0.012), move(0, h, d / 2 - 0.02)), OAK)
    p.add(ball(0.06, 0.06, 0.03, 8, 5), GOLD, move(0, h + 0.15, d / 2 - 0.02))
    # A mirror between two narrow paneled doors.
    p.add(transform(prism([(-0.33, 0.36), (0.33, 0.36), (0.33, 1.72)] + arc(0, 1.72, 0.33, 0, 180, 12)[1:-1] + [(-0.33, 1.72)], 0, 0.012, back=False), move(0, 0, d / 2 - 0.03)), "#cfe0f2:metal")
    ring = [(-0.33, 0.36), (-0.33, 1.72)] + list(reversed(arc(0, 1.72, 0.33, 0, 180, 12)))[1:-1] + [(0.33, 1.72), (0.33, 0.36)]
    prof = [(0, 0), (0, 0.04), (0.03, 0.06), (0.07, 0.04), (0.08, 0)]
    p.add(sweep(prof + [prof[0]], [(x, y, d / 2 - 0.03) for x, y in reversed(ring)], closed=True), GOLD)
    for s in (-1, 1):
        for y0, y1 in ((0.36, 1.1), (1.2, 2.1)):
            x0, x1 = s * 0.49, s * 0.72
            p.add(box(min(x0, x1), max(x0, x1), y0, y1, d / 2 - 0.04, d / 2, 0.018), OAK)
        p.add(ball(0.025, 0.025, 0.025, 7, 5), GOLD, move(s * 0.47, 1.15, d / 2))
        p.add(lathe([(0.05, 0.24), (0.035, 0.34), (0.03, 1.1), (0.045, 1.2), (0.03, 1.3), (0.035, 2.1), (0.05, 2.24)], 8, cap=False), OAK, move(s * (w / 2 - 0.03), 0, d / 2 - 0.02))
    return p


def noticeboard(name="noticeBoard"):
    """The Chronicle: a big board of parchment under a little roof (front +z)."""
    p = Piece(name, smooth=35)
    for s in (-1, 1):
        p.add(cube(0.2, 2.35, 0.2, 0.02), OAK, move(s * 1.42, 0, 0))
        p.add(cube(0.34, 0.24, 0.34, 0.03), STONE, move(s * 1.42, 0, 0))
        p.add(beam((s * 1.42, 1.95, 0), (s * 1.05, 2.3, 0), 0.08, 0.08), OAK)
    p.add(box(-1.4, 1.4, 0.78, 2.12, -0.05, 0.05, 0.01), "wood:wood")
    for y in (0.74, 2.16):
        p.add(box(-1.44, 1.44, y - 0.06, y + 0.06, -0.08, 0.08, 0.015), OAK)
    for s in (-1, 1):
        roof = [(-1.72, 2.22, s * 0.46), (1.72, 2.22, s * 0.46), (1.72, 2.62, 0), (-1.72, 2.62, 0)]
        thick = [(x, y - 0.06, z) for x, y, z in roof]
        bm = new()
        pts = roof if s > 0 else roof[::-1]
        low = thick if s > 0 else thick[::-1]
        faces(bm, pts + low, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (3, 2, 6, 7), (0, 3, 7, 4)], [[(-1.7, 0), (1.7, 0), (1.7, 0.6), (-1.7, 0.6)]] * 2 + [[(0, 0), (0.1, 0), (0.1, 0.1), (0, 0.1)]] * 4)
        p.add(fix_normals(bm), "roof:roof")
    p.add(tube([(-1.76, 2.64, 0), (1.76, 2.64, 0)], 0.045, 6), OAK)
    r = Rand(5)
    for i, (x, y, w, h) in enumerate(((-0.95, 1.5, 0.62, 0.86), (-0.22, 1.62, 0.54, 0.68), (0.42, 1.42, 0.5, 0.9), (1.03, 1.6, 0.56, 0.7), (-0.25, 1.05, 0.44, 0.34), (1.02, 1.05, 0.5, 0.3))):
        a = rot("Z", r(-5, 5))
        at = move(x, y, 0.052 + 0.002 * i) @ a
        bm = new()
        n = 5
        v = [((j % 2 - 0.5) * w, (j // 2 / n - 0.5) * h, 0.004 + 0.03 * (abs(j // 2 / n - 0.5) * 2) ** 3) for j in range(2 * n + 2)]
        faces(bm, v, [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(n)])
        p.add(bm, "#e2d2a4:plain", at)
        for k in range(int(h / 0.09) - 1):
            p.add(box(-w * 0.38, w * r(0.1, 0.38), h * 0.36 - k * 0.09, h * 0.36 - k * 0.09 + 0.016, 0.0, 0.009, 0), "#54422e:plain+fine", at)
        p.add(ball(0.022, seg=6, rings=4), "#b8323c:plain", at @ move(0, h * 0.45, 0.02))
    return p


def telescope(name="telescope"):
    """A brass telescope on three legs, looking up along +z."""
    p = Piece(name, smooth=42)
    top = 1.35
    for i in range(3):
        a = TAU * i / 3 + 0.5
        p.add(beam((0, top - 0.06, 0), (math.sin(a) * 0.55, 0, math.cos(a) * 0.55), 0.05, 0.05), OAK)
        p.add(ball(0.04, seg=6, rings=4), GOLD, move(math.sin(a) * 0.55, 0.03, math.cos(a) * 0.55))
    p.add(lathe([(0.09, top - 0.16), (0.11, top - 0.06), (0.06, top), (0.05, top + 0.1)], 12, cap=False), GOLD)
    tilt = move(0, top + 0.14, 0) @ rot("X", 52)
    p.add(lathe([(0.05, -1.15), (0.06, -1.13), (0.06, -1.02), (0.045, -1.0), (0.045, -0.75), (0.07, -0.72), (0.07, 0.1), (0.095, 0.13), (0.1, 1.05), (0.13, 1.08), (0.13, 1.2), (0.11, 1.2), (0.1, 1.12), (0, 1.12)], 16, cap=False), GOLD, tilt)
    for y in (-0.4, 0.1, 0.6):
        p.add(lathe([(0.07, y - 0.03), (0.118, y - 0.02), (0.118, y + 0.02), (0.07, y + 0.03)], 14, cap=False), IRON, tilt)
    return p


# ---- Inside: light ----


def chandelier(name="chandelier", r=1.8, n=10):
    """A wrought-iron ring of candles: y = 0 is the ring, it hangs from y = 1.3."""
    p = Piece(name, on=None, smooth=42)
    for rr, y, t in ((r, 0, 0.04), (r, -0.16, 0.022), (r * 0.5, 0.46, 0.028)):
        p.add(tube([(math.cos(TAU * i / 28) * rr, y, math.sin(TAU * i / 28) * rr) for i in range(29)], t, 6, caps=False), IRON)
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        at = move(c * r, 0, s * r)
        p.add(lathe([(0.02, -0.02), (0.11, 0.05), (0.12, 0.075), (0.03, 0.06)], 10, cap=False), IRON, at)
        p.add(lathe([(0.042, 0.05), (0.04, 0.26), (0.02, 0.27), (0, 0.262)], 8, cap=False), WAX, at)
        p.add(transform(curl(0, 0, 0.13, 90, 0.75, 0.013, 8), move(c * r, -0.06, s * r) @ rot("Y", -math.degrees(a) + 90)), IRON + "+fine")
        if i % 2 == 0:
            p.add(tube([(c * r, 0, s * r), (c * r * 0.78, 0.2, s * r * 0.78), (c * r * 0.5, 0.46, s * r * 0.5), (c * r * 0.2, 0.86, s * r * 0.2), (0, 1.12, 0)], 0.02, 5), IRON)
    p.add(lathe([(0, 0.98), (0.1, 1.06), (0.13, 1.14), (0.06, 1.24), (0.03, 1.32)], 10, cap=False), IRON)
    p.add(lathe([(0, 0.2), (0.07, 0.3), (0.1, 0.42), (0.04, 0.52), (0.03, 1.0)], 10, cap=False), IRON)
    return p


def chain(name="chain"):
    """Half a meter of chain, hanging down from y = 0."""
    p = Piece(name, on=None, smooth=70)
    link = [(0.03 * math.cos(a), 0.062 * math.sin(a), 0) for a in (TAU * i / 6 for i in range(7))]
    p.add(tube(link, 0.011, 3, caps=False), IRON, *[move(0, -0.05 - 0.1 * i, 0) @ rot("Y", 90 * (i % 2)) for i in range(5)])
    return p


def candle(name="candle"):
    p = Piece(name, smooth=45)
    p.add(lathe([(0.09, 0), (0.095, 0.012), (0.06, 0.02), (0.04, 0.035)], 12, cap=False), GOLD)
    p.add(lathe([(0.036, 0.03), (0.036, 0.19), (0.028, 0.2), (0.008, 0.192), (0, 0.19)], 9, cap=False), WAX)
    p.add(ball(0.011, 0.03, 0.011, 5, 4), WAX, move(0.034, 0.15, 0.008), move(-0.02, 0.165, 0.028))
    p.add(tube([(0, 0.19, 0), (0.002, 0.212, 0)], 0.0035, 4), "#1a1412:plain")
    return p


def candelabra(name="candelabra"):
    """Three candles on a tall iron stand (flames at y = 1.72 and 1.62)."""
    p = Piece(name, smooth=42)
    for i in range(3):
        a = TAU * i / 3 + math.pi / 6
        c, s = math.cos(a), math.sin(a)
        p.add(tube([(0, 0.34, 0), (c * 0.1, 0.2, s * 0.1), (c * 0.24, 0.05, s * 0.24), (c * 0.28, 0.02, s * 0.28)], [0.018, 0.016, 0.014, 0.012], 5), IRON)
    p.add(lathe([(0.02, 0.25), (0.03, 0.4), (0.018, 0.6), (0.018, 0.9), (0.04, 0.95), (0.018, 1.0), (0.016, 1.45)], 8, cap=False), IRON)
    for x, y in ((0, 1.45), (-0.26, 1.35), (0.26, 1.35)):
        if x:
            p.add(tube([(0, 1.12, 0), (x * 0.5, 1.08, 0), (x, 1.18, 0), (x, y, 0)], 0.013, 5), IRON)
        at = move(x, y, 0)
        p.add(lathe([(0.015, -0.03), (0.07, 0.01), (0.075, 0.03), (0.02, 0.02)], 9, cap=False), IRON, at)
        p.add(lathe([(0.026, 0.015), (0.026, 0.24), (0.018, 0.25), (0, 0.243)], 7, cap=False), WAX, at)
    return p


# ---- Inside: books and furniture ----


def shut_book(x0, x1, y0, y1, z0, z1):
    """A book on a shelf: only its spine, top and sides (nobody sees the rest)."""
    bm = new()
    v = [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)]
    faces(bm, v, [(0, 1, 2, 3), (3, 2, 6, 7), (4, 0, 3, 7), (1, 5, 6, 2)][: 2 if is_far() else 4])
    return bm


def bookcase(name, h=4.4, w=2.0, d=0.55, seed=1, magic=False):
    """A tall bookcase full of books (front +z), made to stand in rows.
    magic: some of the books shine."""
    r = Rand(seed)
    p = Piece(name, smooth=35)
    p.add(box(-w / 2, w / 2, 0, 0.16, -d / 2, d / 2 + 0.03, 0.012), OAK)
    for s in (-1, 1):
        p.add(box(s * w / 2 - 0.045, s * w / 2 + 0.045, 0.1, h - 0.16, -d / 2, d / 2, 0.01), WOOD)
    p.add(box(-w / 2, w / 2, 0.1, h - 0.1, -d / 2, -d / 2 + 0.03, 0), "darkwood:wood")
    prof = [(0, 0), (0.05, 0.04), (0.05, 0.09), (0.11, 0.15), (0.11, 0.2), (0, 0.2)]
    p.add(transform(prism([(o, y) for o, y in prof], -w / 2, w / 2), rot("Y", -90) @ move(d / 2, h - 0.2, 0)), OAK)
    p.add(box(-w / 2, w / 2, h - 0.2, h, -d / 2, d / 2, 0), OAK)
    rows = round((h - 0.4) / 0.62)
    step = (h - 0.4) / rows
    for j in range(rows):
        y = 0.16 + step * j
        if j:
            p.add(box(-w / 2 + 0.04, w / 2 - 0.04, y - 0.025, y + 0.02, -d / 2 + 0.02, d / 2 - 0.02, 0), WOOD)
        x = -w / 2 + 0.06
        end = w / 2 - 0.06
        while x < end - 0.05:
            t = r(0.045, 0.12)
            if is_far():  # several books in one
                t = min(end - x, r(0.22, 0.36))
            if x + t > end + 1e-6:
                break
            kind = 1 if is_far() else r()
            if kind < 0.05 and x + 0.22 < end:  # a gap, one book leaning into it
                p.add(box(-0.025, 0.025, 0, 0.4, -0.14, 0.12, 0), f"{BOOKS[int(r(0, len(BOOKS)))]}:plain", move(x + 0.1, y + 0.02, d / 2 - 0.2) @ rot("Z", -16))
                x += 0.22
                continue
            bh = min(step - 0.1, r(0.34, 0.52))
            z1 = d / 2 - r(0.05, 0.11)
            color = BOOKS[int(r(0, len(BOOKS)))]
            shut = shut_book(x + 0.002, x + t - 0.002, y + 0.02, y + 0.02 + bh, z1 - 0.2, z1)
            tint(shut, r(-0.18, 0.14))
            p.add(shut, "#9a5aff:plain+glow" if magic and r() < 0.16 else f"{color}:plain")
            if t > 0.075 and not is_far():  # gilt bands on its spine
                for q in (0.2, 0.78):
                    band = new()
                    a, b, lo, hi = x + 0.004, x + t - 0.004, y + 0.02 + bh * q, y + 0.035 + bh * q
                    faces(band, [(a, lo, z1 + 0.004), (b, lo, z1 + 0.004), (b, hi, z1 + 0.004), (a, hi, z1 + 0.004)], [(0, 1, 2, 3)])
                    p.add(band, "gold:plain+fine")
            x += t
    return p


def chair(name="chair", high=False, mat=WOOD, seat=CLOTH):
    """A carved chair, facing +z."""
    p = Piece(name, smooth=40)
    s0, top = 0.46, 1.35 if high else 1.02
    leg = [(0.028, 0), (0.024, 0.05), (0.035, 0.12), (0.022, 0.2), (0.034, 0.32), (0.034, s0)]
    for x in (-0.21, 0.21):
        p.add(turned(leg, 7), mat, move(x, 0, 0.2))
        p.add(beam((x, 0, -0.24), (x, s0, -0.2), 0.045, 0.045, 0.006), mat)
        p.add(beam((x, s0, -0.2), (x * 0.96, top, -0.31), 0.045, 0.045, 0.006), mat)
        p.add(ball(0.03, seg=6, rings=4), mat, move(x * 0.96, top + 0.02, -0.313))
        p.add(beam((x, 0.16, -0.22), (x, 0.16, 0.2), 0.025, 0.03, 0), mat)
    p.add(box(-0.26, 0.26, s0 - 0.05, s0 + 0.01, -0.24, 0.25, 0.012), mat)
    p.add(pillow(0.46, 0.09, 0.44, 0.35, 12, 6), seat, move(0, s0 + 0.03, 0.0))
    back = lambda y: -0.2 - 0.11 * (y - s0) / (1.02 - s0)
    rail = [(-0.22, 0), (0.22, 0), (0.22, 0.06), (0.1, 0.13), (0, 0.16), (-0.1, 0.13), (-0.22, 0.06)]
    p.add(transform(prism(rail, -0.02, 0.02, bevel=0.006), move(0, top - 0.12, back(top - 0.1) + 0.002)), mat)
    p.add(beam((-0.21, s0 + 0.16, back(s0 + 0.16)), (0.21, s0 + 0.16, back(s0 + 0.16)), 0.03, 0.03, 0), mat)
    if high:
        p.add(pillow(0.36, 0.56, 0.08, 0.35, 12, 6), seat, move(0, s0 + 0.48, back(s0 + 0.48) + 0.02) @ rot("X", -11))
    else:
        for x in (-0.1, 0, 0.1):
            p.add(turned([(0.014, 0), (0.022, 0.13), (0.014, 0.28)], 6), mat, move(x, s0 + 0.16, back(s0 + 0.16)) @ rot("X", -11))
    return p


def armchair(name="armchair", w=1.05):
    """A stuffed wingback chair (or, wide, a sofa), facing +z."""
    p = Piece(name, smooth=50)
    for x in (-w / 2 + 0.1, w / 2 - 0.1):
        for z in (-0.38, 0.38):
            p.add(turned([(0.025, 0), (0.045, 0.05), (0.03, 0.14)], 7), OAK, move(x, 0, z))
    p.add(box(-w / 2 + 0.04, w / 2 - 0.04, 0.12, 0.36, -0.44, 0.44, 0.04), CLOTH)
    n = max(1, round((w - 0.4) / 0.62))
    cw = (w - 0.36) / n
    for i in range(n):
        x = (i + 0.5 - n / 2) * cw
        p.add(pillow(cw * 0.98, 0.22, 0.78, 0.36, 14, 7), CLOTH, move(x, 0.42, 0.07))
        p.add(pillow(cw * 0.98, 0.72, 0.24, 0.42, 14, 7), CLOTH, move(x, 0.82, -0.3) @ rot("X", -9))
    outline = [(-w / 2 + 0.03, 0.3), (-w / 2 + 0.03, 1.02), (-w / 2 + 0.16, 1.18), (0, 1.26), (w / 2 - 0.16, 1.18), (w / 2 - 0.03, 1.02), (w / 2 - 0.03, 0.3)]
    p.add(transform(prism(outline, -0.08, 0.08, bevel=0.04), move(0, 0, -0.44) @ rot("X", -6)), CLOTH)
    for s in (-1, 1):
        x = s * (w / 2 - 0.1)
        p.add(box(x - 0.09, x + 0.09, 0.14, 0.6, -0.42, 0.42, 0.04), CLOTH)
        p.add(transform(lathe([(0.0, -0.45), (0.105, -0.44), (0.11, -0.3), (0.11, 0.4), (0.1, 0.44), (0, 0.45)], 12, cap=False), move(x, 0.62, 0.0) @ rot("X", 90)), CLOTH)
        p.add(ball(0.03, 0.03, 0.015, 7, 4), GOLD, move(x, 0.62, 0.45))
    return p


def table(name="table", w=1.6, d=1.0, h=0.85):
    """A table on turned legs."""
    p = Piece(name, smooth=38)
    p.add(box(-w / 2, w / 2, h - 0.07, h, -d / 2, d / 2, 0.016), "wood:wood")
    p.add(box(-w / 2 + 0.08, w / 2 - 0.08, h - 0.17, h - 0.07, -d / 2 + 0.08, d / 2 - 0.08, 0.01), OAK)
    k = (h - 0.1) / 0.75
    leg = [(0.04, 0), (0.05, 0.04), (0.032, 0.09), (0.055, 0.2), (0.06, 0.3), (0.035, 0.42), (0.05, 0.47), (0.04, 0.52), (0.058, 0.56), (0.058, 0.75)]
    p.add(turned([(r, y * k) for r, y in leg], 9), OAK, *[move(sx * (w / 2 - 0.14), 0, sz * (d / 2 - 0.14)) for sx in (-1, 1) for sz in (-1, 1)])
    return p


def desk(name="desk"):
    """A headmaster's desk, 4 m by 1.7 (its front, with the carving, is +z)."""
    p = Piece(name, smooth=36)
    w, d, h = 4.0, 1.6, 1.02
    for s in (-1, 1):
        p.add(box(s * 1.35 - 0.5, s * 1.35 + 0.5, 0.08, h - 0.08, -d / 2 + 0.06, d / 2 - 0.06, 0.02), "darkwood:wood")
        p.add(box(s * 1.35 - 0.55, s * 1.35 + 0.55, 0, 0.12, -d / 2, d / 2, 0.02), OAK)
        for y in (0.2, 0.47, 0.74):
            p.add(box(s * 1.35 - 0.42, s * 1.35 + 0.42, y, y + 0.22, -d / 2 + 0.02, -d / 2 + 0.08, 0.015), WOOD)
            p.add(ball(0.03, seg=7, rings=4), GOLD, move(s * 1.35, y + 0.11, -d / 2 + 0.01))
        for x in (s * 1.35 - 0.52, s * 1.35 + 0.52):
            p.add(turned([(0.05, 0.1), (0.035, 0.18), (0.035, 0.75), (0.05, 0.92)], 8), OAK, move(x, 0, d / 2 - 0.04))
    p.add(box(-0.9, 0.9, 0.2, h - 0.08, d / 2 - 0.12, d / 2 - 0.08, 0), "darkwood:wood")
    for x in (-1.35, 0, 1.35):
        p.add(transform(prism(rounded(0.78, 0.6, 0.06), 0, 0.03, [rounded(0.6, 0.42, 0.05)], bevel=0.012, back=False), move(x, 0.55, d / 2 - (0.06 if x else 0.08))), OAK)
        p.add(transform(prism(foil(0, 0, 0.17, 4, 4), 0, 0.025, bevel=0.01, back=False), move(x, 0.55, d / 2 - (0.06 if x else 0.08))), GOLD)
    p.add(box(-w / 2 - 0.06, w / 2 + 0.06, h - 0.08, h, -d / 2 - 0.06, d / 2 + 0.06, 0.025), OAK)
    p.add(box(-w / 2 + 0.2, w / 2 - 0.2, h, h + 0.006, -d / 2 + 0.16, d / 2 - 0.16, 0), "accent:plain")
    return p


def bed(name="bed"):
    """A four-poster (2.2 long, 1.4 wide), its head at -x, with curtains."""
    p = Piece(name, smooth=45)
    L, W, H = 2.2, 1.4, 2.4
    post = [(0.05, 0), (0.06, 0.1), (0.04, 0.2), (0.055, 0.5), (0.035, 0.6), (0.03, 1.9), (0.05, 2.05), (0.035, 2.15), (0.045, H)]
    for x in (-L / 2 + 0.05, L / 2 - 0.05):
        for z in (-W / 2 + 0.05, W / 2 - 0.05):
            p.add(turned(post, 8), OAK, move(x, 0, z))
            p.add(ball(0.055, 0.07, 0.055, 8, 5), GOLD, move(x, H + 0.1, z))
    p.add(box(-L / 2, L / 2, 0.24, 0.44, -W / 2, W / 2, 0.02), OAK)
    head = [(-W / 2 + 0.05, 0), (W / 2 - 0.05, 0), (W / 2 - 0.05, 0.5), (0.3, 0.62), (0, 0.78), (-0.3, 0.62), (-W / 2 + 0.05, 0.5)]
    p.add(transform(prism(head, -0.03, 0.03, bevel=0.012), move(-L / 2 + 0.05, 0.44, 0) @ rot("Y", 90)), OAK)
    p.add(pillow(L - 0.16, 0.26, W - 0.12, 0.2, 16, 6), LINEN, move(0, 0.55, 0))
    p.add(pillow(L * 0.7, 0.17, W - 0.04, 0.2, 16, 7), CLOTH, move(L * 0.14, 0.64, 0))
    p.add(box(-L * 0.24, -L * 0.13, 0.7, 0.735, -W / 2 + 0.02, W / 2 - 0.02, 0.012), LINEN)
    p.add(pillow(0.42, 0.18, 0.86, 0.42, 12, 6), LINEN, move(-L / 2 + 0.34, 0.76, 0) @ rot("Z", 12))
    p.add(box(-L / 2 - 0.02, L / 2 + 0.02, H - 0.02, H + 0.05, -W / 2 - 0.02, W / 2 + 0.02, 0.01), OAK)

    def cloth(path, y0, y1, waves, deep, lower=0.0):
        """Hanging folds along a path (x, z)."""
        bm = new()
        n = waves * 4
        rows = 3
        v = []
        for j in range(rows + 1):
            t = j / rows
            for i in range(n + 1):
                s = i / n
                x, z = lerp(path[0][0], path[1][0], s), lerp(path[0][1], path[1][1], s)
                k = math.sin(s * waves * TAU) * deep * lerp(0.6, 1.2, 1 - t)
                nx, nz = path[1][1] - path[0][1], -(path[1][0] - path[0][0])
                l = math.hypot(nx, nz)
                y = lerp(y0 - lower * (1 - abs(2 * s - 1)), y1, t)
                v.append((x + nx / l * k, y, z + nz / l * k))
        polys = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(rows) for i in range(n)]
        faces(bm, v, polys + [q[::-1] for q in polys])
        return bm

    # A valance all round, and curtains tied at the posts.
    for a, b in (((-L / 2, -W / 2 - 0.02), (L / 2, -W / 2 - 0.02)), ((L / 2 + 0.02, -W / 2), (L / 2 + 0.02, W / 2)), ((L / 2, W / 2 + 0.02), (-L / 2, W / 2 + 0.02))):
        p.add(cloth((a, b), H - 0.34, H, 6, 0.018), CLOTH)
    for z in (-W / 2, W / 2):
        p.add(cloth(((-L / 2 + 0.02, z), (-L / 2 + 0.44, z)), 0.3, H - 0.05, 4, 0.03), CLOTH)
        p.add(cloth(((L / 2 - 0.3, z), (L / 2 - 0.02, z)), 0.3, H - 0.05, 3, 0.03), CLOTH)
    return p


def trunk(name="trunk"):
    """A traveling trunk with a rounded lid (1 m by .6), front +z."""
    p = Piece(name, smooth=38)
    p.add(box(-0.5, 0.5, 0.03, 0.34, -0.3, 0.3, 0.015), "wood:wood")
    lid = [(0.3 * math.cos(math.radians(a)), 0.34 + 0.15 * math.sin(math.radians(a))) for a in range(0, 181, 20)]
    p.add(transform(prism(lid, -0.5, 0.5), rot("Y", -90)), "wood:wood")
    for x in (-0.44, 0, 0.44):
        band = [(z * 1.03, y + (0.012 if y > 0.34 else 0)) for z, y in lid]
        p.add(transform(prism(band, -0.035, 0.035), move(x, 0, 0) @ rot("Y", -90)), IRON)
        p.add(box(x - 0.035, x + 0.035, 0.02, 0.35, -0.312, 0.312, 0), IRON)
    p.add(box(-0.06, 0.06, 0.24, 0.38, 0.3, 0.335, 0.01), GOLD)
    return p


def wall_fireplace(name="fireplace", w=3.8, h=6.4, d=0.9):
    """A great stone fireplace against a wall (front +z): the opening is 2.2 m
    wide and 1.75 high, its chimney breast narrows as it rises."""
    p = Piece(name, on=["ground", "wall"], smooth=38)
    a, b = 1.1, w / 2
    arch = list(reversed(pointed(2 * a, 1.05, 8, 0.62)))
    p.add(prism([(-b, 0), (-b, 2.05), (b, 2.05), (b, 0), (a, 0)] + arch[1:-1] + [(-a, 0)], 0, d), "dark:brick")
    prof = [(-0.02, 0), (-0.02, 0.06), (0.08, 0.14), (0.2, 0.1), (0.24, 0)]
    path = [(x, y, d) for x, y in reversed(pointed(2 * a, 1.05, 8, 0.62))]
    p.add(sweep(prof + [prof[0]], path), TRIM)
    p.add(box(-a, a, 0, 1.8, 0.02, 0.06, 0), "#17131c:rock")
    for s in (-1, 1):
        x = s * (a + 0.42)
        p.add(lathe([(0.17, 0), (0.17, 0.12), (0.12, 0.2), (0.11, 1.6), (0.15, 1.66), (0.19, 1.82), (0.19, 1.9)], 12, cap=False), TRIM, move(x, 0, d + 0.12))
    shelf = [(0, 1.9), (d + 0.3, 1.9), (d + 0.36, 1.98), (d + 0.36, 2.1), (d + 0.3, 2.14), (0, 2.14)]
    p.add(transform(prism(shelf, -b - 0.16, b + 0.16, bevel=0.015), rot("Y", -90)), TRIM)
    # The breast: upright as far as the painting that hangs on it, then
    # sloping in to the flue.
    y0, y1, front = 2.14, h, d - 0.06
    rings = [[(-w_, y, 0), (w_, y, 0), (w_, y, f), (-w_, y, f)] for y, w_, f in ((y0, b - 0.1, front), (y0 + 2.7, b - 0.35, front), (y1 - 0.35, b - 1.0, d * 0.5), (y1, b - 1.0, d * 0.5))]
    p.add(fix_normals(loft(rings, uvs=False)), "dark:brick")
    ledge = [(-b + 0.3, y0 + 2.7, 0), (-b + 0.3, y0 + 2.7, front), (b - 0.3, y0 + 2.7, front), (b - 0.3, y0 + 2.7, 0)]
    p.add(sweep([(-0.05, -0.08), (0.06, -0.08), (0.12, 0.0), (0.06, 0.08), (-0.05, 0.12), (-0.05, -0.08)], ledge[::-1], up=(0, 1, 0)), TRIM)
    p.add(box(-b, b, 0, 0.1, d, d + 0.95, 0.03), TRIM)
    for s in (-1, 1):  # fire dogs
        p.add(tube([(s * 0.42, 0.04, d - 0.1), (s * 0.42, 0.34, d - 0.08)], 0.02, 6), IRON)
        p.add(ball(0.04, seg=7, rings=5), IRON, move(s * 0.42, 0.38, d - 0.08))
        p.add(tube([(s * 0.42, 0.12, d - 0.1), (s * 0.42, 0.12, 0.2)], 0.018, 5), IRON)
    return p


def logs(name="logs"):
    """What a log fire burns on."""
    p = Piece(name, smooth=45)
    r = Rand(3)
    for a, y, z in ((14, 0.12, 0.1), (-18, 0.12, -0.1), (4, 0.27, 0.0)):
        bm = turned([(0.0, -0.5), (0.085, -0.5), (0.095, -0.2), (0.085, 0.25), (0.09, 0.5), (0.0, 0.5)], 9)
        displace(bm, lambda co, n: r(-0.008, 0.008))
        p.add(transform(bm, move(0, y, z) @ rot("Y", a) @ rot("Z", 90)), "#4a2e1c:bark")
    p.add(ball(0.42, 0.05, 0.24, 12, 5), "#ff6a1f:plain+glow", move(0, 0.03, 0))
    return p


def armor(name="armor"):
    """A suit of armor, 2.45 m with its plume, holding a halberd (front +z)."""
    p = Piece(name, smooth=48)
    steel, dark = "#a3a9ba:metal", "#4d5262:metal"
    for s in (-1, 1):
        x = s * 0.145
        p.add(transform(ball(0.085, 0.06, 0.17, 10, 6), move(x, 0.05, 0.05)), steel)
        p.add(lathe([(0.075, 0.06), (0.065, 0.14), (0.088, 0.34), (0.075, 0.52), (0.085, 0.56)], 11, cap=False), steel, move(x, 0, 0))
        p.add(ball(0.095, 0.085, 0.1, 10, 6), steel, move(x, 0.62, 0.02))
        p.add(lathe([(0.085, 0.66), (0.11, 0.85), (0.115, 1.05), (0.09, 1.1)], 11, cap=False), steel, move(x, 0, 0))
        # Hip plates.
        p.add(transform(ball(0.13, 0.17, 0.12, 9, 5), move(s * 0.17, 1.1, 0.02) @ rot("Z", s * 12)), dark)
        # Arms: shoulder, upper arm, elbow, forearm, gauntlet.
        for k in range(3):
            p.add(transform(ball(0.155 - 0.018 * k, 0.075, 0.15 - 0.015 * k, 11, 6), move(s * (0.33 + 0.02 * k), 1.92 - 0.065 * k, 0) @ rot("Z", s * -22)), steel)
        elbow = Vector((s * 0.45, 1.42, 0.02))
        hand = Vector((s * 0.42, 1.2, 0.26)) if s > 0 else Vector((s * 0.43, 1.12, 0.1))
        p.add(tube([(s * 0.37, 1.8, 0), tuple(elbow)], [0.07, 0.062], 9), dark)
        p.add(ball(0.08, seg=9, rings=6), steel, move(*elbow))
        p.add(tube([tuple(elbow), tuple(elbow.lerp(hand, 0.55)), tuple(hand)], [0.055, 0.075, 0.055], 9), steel)
        p.add(ball(0.065, 0.07, 0.065, 8, 5), dark, move(*hand))
    body = [(0.17, 1.02), (0.2, 1.1), (0.185, 1.24), (0.19, 1.32), (0.26, 1.55), (0.285, 1.72), (0.25, 1.9), (0.13, 2.0)]
    p.add(lathe(body, 18, sz=0.76, cap=False), steel)
    p.add(transform(prism([(-0.012, 0), (0.012, 0), (0.012, 0.6), (-0.012, 0.6)], 0, 0.03), move(0, 1.3, 0.19) @ rot("X", -2)), dark)
    for y, k in ((1.24, 0.195), (1.16, 0.205), (1.08, 0.215)):
        p.add(lathe([(k, y - 0.045), (k + 0.025, y - 0.04), (k + 0.005, y + 0.045), (k - 0.01, y + 0.045)], 18, sz=0.78, cap=False), dark)
    # The helmet: a visor with slits, a crest, a plume.
    p.add(lathe([(0.1, 1.97), (0.155, 2.03), (0.13, 2.08), (0.15, 2.18), (0.15, 2.28), (0.11, 2.38), (0.0, 2.43)], 16, sz=1.12, cap=False), steel)
    visor = lathe([(0.12, 2.09), (0.165, 2.14), (0.175, 2.24), (0.165, 2.28)], 14, arc=math.pi * 0.95, phase=-math.pi * 0.475, sz=1.22, cap=False)
    p.add(visor, dark)
    p.add(box(-0.11, 0.11, 2.225, 2.24, 0.15, 0.212, 0), "#0d0b12:plain")
    p.add(transform(prism([(x, y) for x, y in arc(0, 0, 0.17, 20, 165, 8)] + [(x, y) for x, y in arc(0, 0, 0.145, 165, 20, 8)], -0.008, 0.008), move(0, 2.27, 0) @ rot("Y", -90)), "gold:metal")
    plume = [(0, 2.43, -0.02), (0, 2.6, -0.06), (0, 2.62, -0.2), (0, 2.46, -0.33), (0, 2.26, -0.36)]
    p.add(tube(plume, [0.025, 0.065, 0.075, 0.06, 0.012], 8), CLOTH)
    # The halberd.
    hx, hz = 0.42, 0.28
    p.add(turned([(0.018, 0.0), (0.02, 1.2), (0.018, 2.5)], 7), OAK, move(hx, 0, hz))
    blade = [(0.02, 0.0), (0.2, -0.1), (0.28, 0.14), (0.2, 0.36), (0.02, 0.24)]
    p.add(transform(prism(blade, -0.008, 0.008), move(hx, 2.2, hz) @ rot("Y", -50)), steel)
    p.add(transform(prism([(-0.02, 0.04), (-0.17, 0.12), (-0.02, 0.2)], -0.008, 0.008), move(hx, 2.2, hz) @ rot("Y", -50)), steel)
    p.add(lathe([(0.028, 2.42), (0.03, 2.56), (0.0, 2.86)], 6, cap=False), steel, move(hx, 0, hz))
    return p


def statue(name="statue"):
    """Orrin Vale in stone: a robed wizard with a staff, 3 m with his hat (on
    a plinth of 1.2). Front +z."""
    p = Piece(name, smooth=48)
    p.add(cube(2.0, 0.22, 2.0, 0.04), STONE)
    p.add(transform(cube(1.6, 0.86, 1.6, 0.04), move(0, 0.22, 0)), "wall:brick")
    p.add(transform(cube(1.8, 0.14, 1.8, 0.04), move(0, 1.08, 0)), TRIM)
    p.add(transform(prism(rounded(1.0, 0.4, 0.05), 0, 0.03, bevel=0.01, back=False), move(0, 0.65, 0.8)), GOLD)
    y = 1.22
    mat = SMOOTH
    # The robe: folds that deepen toward the hem.
    rings = []
    for h, rx, rz, fold in ((0.0, 0.62, 0.56, 0.055), (0.15, 0.57, 0.52, 0.05), (0.7, 0.46, 0.4, 0.035), (1.15, 0.36, 0.29, 0.016), (1.3, 0.35, 0.27, 0.008), (1.62, 0.42, 0.27, 0.0), (1.82, 0.38, 0.23, 0.0), (1.93, 0.17, 0.15, 0.0)):
        ring = []
        for i in range(40):
            a = TAU * i / 40
            k = 1 + fold * 3.2 * math.sin(a * 9 + h) * (0.6 + 0.4 * math.sin(a * 4 + 1))
            ring.append((math.sin(a) * rx * k, y + h, math.cos(a) * rz * k))
        rings.append(ring)
    p.add(fix_normals(loft(rings)), mat)
    p.add(lathe([(0.355, 1.2), (0.375, 1.24), (0.375, 1.3), (0.355, 1.33)], 24, sz=0.78, cap=False), mat, move(0, y, 0))
    # Sleeves: the right hand on a staff, the left holding a book.
    for s, hand in ((1, (0.62, 1.42, 0.34)), (-1, (-0.3, 1.36, 0.42))):
        pts = [(s * 0.36, y + 1.74, 0), (s * 0.52, y + 1.46, 0.05), (hand[0] * 0.95, y + hand[1] - 0.02, hand[2] * 0.8), (hand[0], y + hand[1], hand[2])]
        p.add(tube(pts, [0.13, 0.12, 0.15, 0.17], 12), mat)
        p.add(ball(0.075, 0.09, 0.07, 9, 6), mat, move(hand[0], y + hand[1] + 0.01, hand[2] + 0.09))
    p.add(transform(box(-0.2, 0.2, -0.26, 0.26, -0.045, 0.045, 0.015), move(-0.3, y + 1.52, 0.52) @ rot("X", -22)), mat)
    p.add(turned([(0.03, 0), (0.035, 1.5), (0.03, 2.35)], 8), mat, move(0.64, y, 0.45))
    p.add(transform(curl(0, 0, 0.17, 250, 1.1, 0.035, 14, 0.35), move(0.64, y + 2.5, 0.45)), mat)
    p.add(ball(0.075, seg=10, rings=7), "#9fd8ff:plain+glow", move(0.64, y + 2.5, 0.45))
    # The head, a long beard, a wide pointed hat.
    p.add(ball(0.165, 0.2, 0.18, 16, 10), mat, move(0, y + 2.1, 0.02))
    p.add(ball(0.035, 0.05, 0.05, 8, 5), mat, move(0, y + 2.08, 0.2))
    beard = [[(math.sin(a) * w, y + yy, 0.03 + dz + math.cos(a) * w * 0.7) for a in (TAU * i / 14 for i in range(14))] for yy, w, dz in ((2.06, 0.13, 0.05), (1.95, 0.15, 0.09), (1.76, 0.12, 0.15), (1.54, 0.07, 0.19), (1.36, 0.015, 0.21))]
    p.add(fix_normals(loft(beard)), mat)
    p.add(lathe([(0.4, 2.2), (0.41, 2.22), (0.24, 2.26), (0.2, 2.26), (0.18, 2.42), (0.13, 2.62), (0.07, 2.84), (0.0, 3.02)], 20, cap=False), mat, move(0, y, 0) @ rot("X", -4))
    p.add(lathe([(0.02, 2.21), (0.4, 2.2)], 20, cap=False), mat, move(0, y, 0) @ rot("X", -4))
    return p


def cauldron(name="cauldron"):
    """A pot-bellied cauldron on three feet; its brew is at y = .74."""
    p = Piece(name, smooth=50)
    p.add(lathe([(0.0, 0.1), (0.2, 0.12), (0.4, 0.24), (0.5, 0.42), (0.47, 0.6), (0.37, 0.72), (0.36, 0.78), (0.42, 0.82), (0.42, 0.86), (0.36, 0.86), (0.33, 0.8), (0.34, 0.7)], 20, cap=False), "#24202a:metal")
    for i in range(3):
        a = TAU * i / 3
        c, s = math.cos(a), math.sin(a)
        p.add(tube([(c * 0.26, 0.2, s * 0.26), (c * 0.34, 0.1, s * 0.34), (c * 0.36, 0.0, s * 0.36)], [0.06, 0.04, 0.045], 6), "#24202a:metal")
    for s in (-1, 1):
        ring = [(s * 0.47 + s * 0.05 + 0.075 * math.cos(a), 0.55 + 0.075 * math.sin(a), 0) for a in (TAU * i / 10 for i in range(11))]
        p.add(tube(ring, 0.013, 5, caps=False), IRON)
        p.add(ball(0.035, seg=6, rings=4), IRON, move(s * 0.475, 0.62, 0))
    for y, r in ((0.42, 0.503), (0.6, 0.473)):
        p.add(tube([(math.cos(TAU * i / 20) * r, y, math.sin(TAU * i / 20) * r) for i in range(21)], 0.012, 4, caps=False), "#3a3442:metal")
    p.add(ball(0.02, 0.02, 0.012, 6, 4), "#3a3442:metal+fine", *[rot("Y", 30 * i) @ move(0, 0.51, 0.495) for i in range(12)])
    return p


def globe_stand(name="globeStand"):
    """What the library's globe turns in (its middle is at y = 1.3)."""
    p = Piece(name, smooth=45)
    for i in range(3):
        a = TAU * i / 3
        c, s = math.cos(a), math.sin(a)
        p.add(tube([(c * 0.04, 0.42, s * 0.04), (c * 0.16, 0.3, s * 0.16), (c * 0.34, 0.08, s * 0.34), (c * 0.42, 0.03, s * 0.42)], [0.035, 0.04, 0.03, 0.035], 6), OAK)
    p.add(turned([(0.05, 0.3), (0.07, 0.45), (0.04, 0.55), (0.06, 0.68), (0.03, 0.78)], 10), OAK)
    hoop = [(0.52 * math.sin(math.radians(a)), 1.3 - 0.52 * math.cos(math.radians(a)), 0) for a in range(-8, 172, 12)]
    p.add(tube(hoop, 0.02, 6), GOLD)
    p.add(lathe([(0.5, -0.02), (0.6, -0.02), (0.6, 0.02), (0.5, 0.02), (0.5, -0.02)], 28, cap=False), OAK, move(0, 1.3, 0))
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        p.add(tube([(math.cos(a) * 0.05, 0.62, math.sin(a) * 0.05), (math.cos(a) * 0.42, 0.95, math.sin(a) * 0.42), (math.cos(a) * 0.55, 1.28, math.sin(a) * 0.55)], 0.016, 5), GOLD)
    return p


def perch(name="perch"):
    """The phoenix's stand: a brass T, its bar at y = 1.6."""
    p = Piece(name, smooth=45)
    p.add(lathe([(0.34, 0), (0.34, 0.03), (0.2, 0.07), (0.06, 0.12), (0.035, 0.2), (0.03, 0.85), (0.06, 0.9), (0.03, 0.95), (0.026, 1.52), (0.05, 1.56), (0.03, 1.6)], 14, cap=False), GOLD)
    p.add(transform(turned([(0.0, -0.42), (0.03, -0.41), (0.024, -0.3), (0.024, 0.3), (0.03, 0.41), (0, 0.42)], 8), move(0, 1.6, 0) @ rot("Z", 90)), OAK)
    for s in (-1, 1):
        p.add(ball(0.045, seg=8, rings=5), GOLD, move(s * 0.44, 1.6, 0))
        p.add(transform(curl(0, 0, 0.11, 90, 0.7, 0.012, 9), move(s * 0.12, 1.47, 0) @ scale(s, 1, 1)), GOLD + "+fine")
    return p


def trophy(name="trophy"):
    """A two-handled cup on a pedestal of 1.1 m (the cup in the accent color)."""
    p = Piece(name, smooth=42)
    p.add(prismatic([(0.45, 0), (0.45, 0.12), (0.36, 0.2), (0.32, 0.26), (0.32, 0.88), (0.38, 0.96), (0.44, 1.02), (0.44, 1.1)], 8), TRIM)
    cup = "accent:metal"
    p.add(lathe([(0.15, 1.1), (0.15, 1.14), (0.07, 1.18), (0.035, 1.24), (0.05, 1.3), (0.035, 1.35), (0.14, 1.42), (0.21, 1.58), (0.23, 1.8), (0.25, 1.83), (0.22, 1.83), (0.19, 1.6), (0.0, 1.46)], 18, cap=False), cup)
    for s in (-1, 1):
        p.add(tube([(s * 0.22, 1.76, 0), (s * 0.34, 1.78, 0), (s * 0.37, 1.66, 0), (s * 0.28, 1.54, 0), (s * 0.18, 1.5, 0)], 0.018, 6), cup)
    return p


def crown(name="crown"):
    """A jeweled crown on a cushion, on a stone stand (1.1 m)."""
    p = Piece(name, smooth=40)
    p.add(prismatic([(0.42, 0), (0.42, 0.1), (0.3, 0.2), (0.24, 0.3), (0.24, 0.86), (0.34, 0.98), (0.4, 1.04), (0.4, 1.1)], 8), TRIM)
    p.add(pillow(0.62, 0.16, 0.62, 0.4, 14, 7), CLOTH, move(0, 1.16, 0))
    n = 8
    ring = []
    for i in range(n * 4):
        a = TAU * i / (n * 4)
        h = (0.13, 0.17, 0.27, 0.17)[i % 4]
        ring.append((a, h))
    for r0, r1, flip in ((0.215, 0.24, False), (0.2, 0.225, True)):
        bm = new()
        v = []
        for a, h in ring:
            v += [(math.sin(a) * r0, 1.22, math.cos(a) * r0), (math.sin(a) * r1, 1.22 + h, math.cos(a) * r1)]
        m = len(ring)
        polys = [(2 * i, 2 * ((i + 1) % m), 2 * ((i + 1) % m) + 1, 2 * i + 1) for i in range(m)]
        faces(bm, v, [q[::-1] for q in polys] if flip else polys)
        p.add(bm, GOLD)
    p.add(tube([(math.sin(TAU * i / 24) * 0.216, 1.235, math.cos(TAU * i / 24) * 0.216) for i in range(25)], 0.02, 6, caps=False), GOLD)
    for i in range(n):
        a = TAU * (i + 0.5) / n
        p.add(ball(0.026, seg=8, rings=5), GOLD, move(math.sin(a) * 0.243, 1.5, math.cos(a) * 0.243))
        p.add(ball(0.024, 0.032, 0.018, 7, 5), ("#d8323c:plain+glow", "#3a7cff:plain+glow")[i % 2], move(math.sin(a) * 0.226, 1.3, math.cos(a) * 0.226) @ rot("Y", math.degrees(a)))
    return p


def potion_shelf(name="potionShelf", w=2.6, h=3.6):
    """Shelves of bottles and jars (front +z)."""
    r = Rand(17)
    p = Piece(name, smooth=42)
    for s in (-1, 1):
        p.add(box(s * w / 2 - 0.05, s * w / 2 + 0.05, 0, h, -0.22, 0.22, 0.012), OAK)
    p.add(box(-w / 2, w / 2, 0.05, h - 0.02, -0.22, -0.19, 0), "darkwood:wood")
    p.add(box(-w / 2 - 0.08, w / 2 + 0.08, h - 0.04, h + 0.08, -0.24, 0.27, 0.02), OAK)
    brews = ["#7dff5a", "#ff5a8b", "#5ad1ff", "#ffd25a", "#ff8a3a", "#b48cff"]
    rows = 5
    for j in range(rows):
        y = 0.12 + j * (h - 0.3) / rows
        p.add(box(-w / 2 + 0.05, w / 2 - 0.05, y - 0.03, y + 0.02, -0.2, 0.2, 0), WOOD)
        x = -w / 2 + 0.2
        while x < w / 2 - 0.16:
            k = r()
            c = brews[int(r(0, 6))]
            at = move(x, y + 0.02, r(-0.05, 0.07))
            if k < 0.45:  # a round flask
                q = r(0.075, 0.11)
                p.add(lathe([(q * 0.5, 0), (q, q * 0.7), (q * 0.9, q * 1.3), (q * 0.3, q * 1.9), (q * 0.28, q * 2.7), (q * 0.42, q * 2.8), (0, q * 2.8)], 10, cap=False), c + (":plain+glow" if k < 0.2 else ":metal"), at)
                p.add(lathe([(q * 0.26, q * 2.7), (q * 0.3, q * 3.1), (0, q * 3.15)], 7, cap=False), "#a9825a:plain", at)
                x += q * 2 + 0.08
            elif k < 0.8:  # a jar
                q = r(0.07, 0.1)
                hh = r(0.2, 0.36)
                p.add(lathe([(q * 0.9, 0), (q, 0.03), (q, hh * 0.8), (q * 0.75, hh * 0.9), (q * 0.75, hh)], 10, cap=False), "#cfd8c8:metal" if k < 0.62 else c + ":metal", at)
                p.add(lathe([(q * 0.85, hh), (q * 0.85, hh + 0.04), (0, hh + 0.06)], 9, cap=False), "wood:plain", at)
                x += q * 2 + 0.08
            else:  # a box of herbs
                p.add(cube(0.24, 0.17, 0.2, 0.01), WOOD, at @ rot("Y", r(-8, 8)))
                x += 0.34
    return p


# ---- Doors, arches and stairs inside ----


def great_door(name="greatDoor", w=2.95, h=7.6):
    """One leaf of the great doors (they stand open): it hangs from x = 0
    toward +x, studded oak with iron straps; both faces are the same."""
    p = Piece(name, smooth=36)
    r = 2 * w * 0.7
    spring = h - math.sqrt(r * r - (r - w) ** 2)
    top = []
    for i in range(9):
        a = math.acos((r - w) / r) * i / 8
        top.append((w - (r * math.cos(a) - (r - w)), spring + r * math.sin(a)))
    p.add(prism([(0, 0.02)] + top + [(w, 0.02)], -0.07, 0.07, bevel=0.015), "wood:wood")
    for f in (0, 180):
        side = rot("Y", f) if not f else move(w, 0, 0) @ rot("Y", 180)
        flip = (lambda x: x) if not f else (lambda x: w - x)
        for y in (0.7, 2.4, 4.1):
            a, b = sorted((flip(0.03), flip(w * 0.9)))
            p.add(box(a, b, y - 0.07, y + 0.07, 0.07, 0.095, 0.01), IRON, side)
            p.add(ball(0.11, 0.14, 0.02, 9, 5), IRON, side @ move(flip(w * 0.9), y, 0.085))
            p.add(ball(0.035, 0.035, 0.03, 6, 4), IRON + "+fine", *[side @ move(flip(w * (0.1 + 0.19 * i)), y, 0.1) for i in range(5)])
        ring = [(0.13 * math.cos(a), 0.13 * math.sin(a), 0) for a in (TAU * i / 14 for i in range(15))]
        p.add(tube(ring, 0.02, 6, caps=False), IRON, side @ move(flip(w - 0.28), 1.5, 0.12))
        p.add(ball(0.07, 0.07, 0.05, 8, 5), IRON, side @ move(flip(w - 0.28), 1.64, 0.09))
        for x0, x1, y0, y1 in ((0.0, 0.16, 0.02, spring), (w - 0.16, w, 0.02, h - 0.3), (0.0, w, 0.02, 0.24)):
            a, b = sorted((flip(x0), flip(x1)))
            p.add(box(a, b, y0, y1, 0.065, 0.09, 0.008), OAK, side)
    return p


def doorway(name, w, h, d=0.6, sharp=0.8):
    """A stone arch lining a square opening in a wall d thick (centered)."""
    p = Piece(name, smooth=40)
    r = w * sharp
    rise = math.sqrt(r * r - (r - w / 2) ** 2)
    k = min(1.0, (h - 1.6) / rise)
    spring = h - rise * k
    pts = [(x, spring + (y - spring) * k) for x, y in pointed(w, spring, 9, sharp)]
    arch = pts[1:-1]
    half = len(arch) // 2
    left = [(-w / 2 - 0.02, spring)] + arch[: half + 1] + [(0, h + 0.02), (-w / 2 - 0.02, h + 0.02)]
    for flip in (1, -1):
        p.add(transform(prism(left, -d / 2 - 0.02, d / 2 + 0.02), scale(flip, 1, 1)), TRIM)
    prof = [(-0.02, 0), (-0.02, 0.08), (0.05, 0.16), (0.14, 0.17), (0.22, 0.1), (0.3, 0.12), (0.34, 0)]
    path = [(x, y, 0) for x, y in reversed(pts)]
    m = sweep(prof + [prof[0]], path)
    p.add(m, TRIM, move(0, 0, d / 2), rot("Y", 180) @ move(0, 0, d / 2))
    for f in (0, 180):
        p.add(ball(0.13, 0.17, 0.09, 9, 6), "accent:plain", rot("Y", f) @ move(0, h + 0.16, d / 2 + 0.12))
    return p


def stair_rail(name="stairRail", run=10.21, rise=7.32, first=0.28):
    """The stone rail of the grand staircase: it climbs toward +x from the
    origin's newel post (y = 0: the floor), up to the floor above, whose own
    railing takes over from there."""
    p = Piece(name, on=None, smooth=42)
    n = 24
    b = [(0.075, 0.0), (0.075, 0.06), (0.045, 0.12), (0.08, 0.3), (0.08, 0.38), (0.04, 0.56), (0.055, 0.62), (0.045, 0.68), (0.07, 0.84)]
    spots = []
    end = 0.9  # where its handrail meets the floor above
    for i in range(n):
        t = (i + 0.7) / (n + 0.4)
        if t < end - 0.02:
            spots.append(move(run * t, first + rise * t - 0.02, 0))
    p.add(lathe(b, 7, cap=False), TRIM, *spots)
    a = math.atan2(rise, run)
    long = math.hypot(run, rise) * end
    slope = move(0, first, 0) @ rot("Z", math.degrees(a))
    p.add(transform(prism([(-0.14, 0.0), (0.14, 0.0), (0.16, 0.06), (0.1, 0.15), (-0.1, 0.15), (-0.16, 0.06)], 0, long), move(0, 0.8, 0) @ slope @ rot("Y", 90)), TRIM)
    p.add(transform(box(0, long, -0.14, 0.04, -0.14, 0.14, 0.02), slope), TRIM)
    # Newels with lamps, bottom and top.
    for x, y, h in ((-0.12, 0, 1.35), (run + 0.2, rise + first, 1.2)):
        at = move(x, y, 0)
        p.add(cube(0.44, 0.16, 0.44, 0.02), TRIM, at)
        p.add(cube(0.34, h - 0.16, 0.34, 0.02), STONE, at @ move(0, 0.16, 0))
        p.add(cube(0.46, 0.1, 0.46, 0.02), TRIM, at @ move(0, h, 0))
        p.add(lathe([(0.12, 0), (0.05, 0.06), (0.04, 0.16), (0.1, 0.22)], 9, cap=False), IRON, at @ move(0, h + 0.1, 0))
        p.add(ball(0.17, seg=14, rings=9), FLAME, at @ move(0, h + 0.46, 0))
        p.add(tube([(math.cos(TAU * i / 14) * 0.175, h + 0.46, math.sin(TAU * i / 14) * 0.175) for i in range(15)], 0.012, 4, caps=False), IRON, at)
    return p


def grille(name="grille", w=2.0, h=4.0):
    """Wrought-iron railings, floor to spear tips."""
    p = Piece(name, smooth=45)
    n = 6
    for i in range(n):
        x = ((i + 0.5) / n - 0.5) * w
        p.add(tube([(x, 0, 0), (x, h - 0.2, 0)], 0.02, 6, caps=False), IRON)
        p.add(lathe([(0.02, h - 0.26), (0.05, h - 0.2), (0.045, h - 0.12), (0.0, h + 0.1)], 6, cap=False), IRON, move(x, 0, 0))
        p.add(ball(0.036, seg=7, rings=5), IRON, move(x, 1.35, 0), move(x, 2.75, 0))
    for y in (0.12, 1.2, 1.5, 2.6, 2.9, h - 0.42):
        p.add(box(-w / 2, w / 2, y - 0.025, y + 0.025, -0.022, 0.022, 0), IRON)
    for i in range(n - 1):
        x = ((i + 1) / n - 0.5) * w
        for y in (1.35, 2.75):
            p.add(tube([(x + 0.1 * math.cos(a), y + 0.1 * math.sin(a), 0) for a in (TAU * k / 10 for k in range(11))], 0.011, 4, caps=False), IRON + "+fine")
        for up in (1, -1):
            p.add(transform(curl(0, 0, 0.12, 90, 0.8, 0.012, 9), move(x, 2.05 + up * 0.24, 0) @ scale(1, up, 1)), IRON + "+fine")
    return p


def chess(name="chessTable"):
    """A chess table with a game left standing on it."""
    p = Piece(name, smooth=40)
    top = 0.8
    p.add(prismatic([(0.78, top - 0.06), (0.8, top - 0.03), (0.78, top)], 8), OAK)
    p.add(turned([(0.3, 0.0), (0.26, 0.06), (0.09, 0.14), (0.07, 0.3), (0.12, 0.42), (0.06, 0.55), (0.1, 0.66), (0.24, top - 0.06)], 12), OAK)
    for i in range(3):
        a = TAU * i / 3
        c, s = math.cos(a), math.sin(a)
        p.add(tube([(c * 0.1, 0.24, s * 0.1), (c * 0.3, 0.16, s * 0.3), (c * 0.46, 0.03, s * 0.46)], [0.05, 0.045, 0.035], 6), OAK)
    q = 0.125
    light, dark = "#eadfc6:plain", "#3a2a26:plain"
    p.add(box(-4 * q - 0.04, 4 * q + 0.04, top, top + 0.012, -4 * q - 0.04, 4 * q + 0.04, 0), OAK)
    for mat, odd in ((light, 0), (dark, 1)):
        tiles = [move((i - 3.5) * q, top + 0.012, (j - 3.5) * q) for i in range(8) for j in range(8) if (i + j) % 2 == odd]
        p.add(box(-q / 2, q / 2, 0, 0.004, -q / 2, q / 2, 0), mat, *tiles)
    pawn = [(0.036, 0), (0.036, 0.012), (0.018, 0.03), (0.014, 0.06), (0.024, 0.066), (0.014, 0.072), (0.022, 0.088), (0.016, 0.106), (0, 0.112)]
    rook = [(0.04, 0), (0.04, 0.016), (0.024, 0.034), (0.02, 0.085), (0.032, 0.095), (0.032, 0.125), (0, 0.125)]
    king = [(0.042, 0), (0.042, 0.016), (0.024, 0.036), (0.017, 0.11), (0.03, 0.12), (0.018, 0.128), (0.032, 0.168), (0.012, 0.178), (0.008, 0.205), (0, 0.206)]
    bishop = [(0.04, 0), (0.04, 0.016), (0.022, 0.034), (0.016, 0.09), (0.028, 0.098), (0.016, 0.104), (0.025, 0.128), (0.006, 0.156), (0, 0.158)]
    at = lambda i, j: move((i - 3.5) * q, top + 0.016, (j - 3.5) * q)
    for mat, side, men in (
        (light, 1, ((pawn, ((0, 1), (1, 1), (2, 3), (4, 3), (6, 1), (7, 2))), (rook, ((0, 0), (5, 0))), (king, ((6, 0), (3, 2))), (bishop, ((2, 0), (5, 3))))),
        (dark, -1, ((pawn, ((0, 6), (1, 5), (3, 4), (5, 6), (6, 6), (7, 6))), (rook, ((3, 7), (0, 7))), (king, ((6, 7), (2, 5))), (bishop, ((4, 5),)))),
    ):
        for shape, spots in men:
            p.add(lathe(shape, 8, cap=False), mat, *[at(i, j) for i, j in spots])
    return p


def basin(name="basin"):
    """The scrying basin: a stone bowl of shining water (at y = .98)."""
    p = Piece(name, smooth=42)
    p.add(prismatic([(0.5, 0), (0.5, 0.1), (0.38, 0.18), (0.22, 0.26), (0.2, 0.62), (0.3, 0.72)], 8), TRIM)
    p.add(lathe([(0.26, 0.68), (0.5, 0.76), (0.72, 0.92), (0.76, 1.02), (0.7, 1.05), (0.62, 1.0), (0.3, 0.86), (0, 0.84)], 24, cap=False), SMOOTH)
    p.add(lathe([(0.0, 0.98), (0.64, 0.98)][::-1], 24, cap=False), "#9ad8ff:plain+glow")
    for i in range(8):  # runes round its rim
        p.add(box(-0.05, 0.05, 0.0, 0.05, 0, 0.012, 0.004), GOLD, rot("Y", 45 * i + 22.5) @ move(0, 0.93, 0.725) @ rot("X", 24))
    return p


def podium(name="podium"):
    """One step of a winners' podium, 1.6 m across and 1 m high (stretched)."""
    p = Piece(name, smooth=36)
    p.add(prismatic([(0.8, 0), (0.8, 0.14), (0.74, 0.2), (0.72, 0.8), (0.8, 0.9), (0.8, 1.0)], 8), "accent:metal")
    return p


def shrine(name="shrine"):
    """The frost shrine: crystals of ice grown out of a stone bowl."""
    r = Rand(23)
    p = Piece(name, smooth=30)
    p.add(prismatic([(0.72, 0), (0.72, 0.14), (0.6, 0.22), (0.42, 0.34), (0.4, 0.7), (0.6, 0.86), (0.74, 0.92), (0.74, 1.0), (0.58, 1.0), (0.5, 0.92)], 8, cap=False), TRIM)
    p.add(prismatic([(0.54, 0.95), (0.0, 0.97)], 8, cap=False), "#dff6ff:plain")
    for i in range(9):
        a, k = i * 2.4, 0.42 * math.sqrt(i / 9)
        tall = lerp(1.35, 0.45, i / 9) * r(0.85, 1.1)
        w = 0.13 * r(0.75, 1.1)
        shard = prismatic([(w, 0), (w * 0.92, tall * 0.72), (0.0, tall)], 6, cap=False)
        tint(shard, lambda co, t=tall: -0.35 + 0.5 * co.y / t)
        p.add(shard, "#bfeeff:plain+glow", move(math.cos(a) * k, 0.94, math.sin(a) * k) @ rot("Y", -math.degrees(a)) @ rot("Z", -36 * k - r(0, 8)))
    return p


def open_book(name="openBook"):
    p = Piece(name, smooth=40)
    book(p, move(), 0.3, 0.42)
    return p


def desk_things(name="deskSet"):
    """Papers, an inkwell with a quill, a few books in a pile."""
    p = Piece(name, smooth=40)
    for x, z, a, c in ((-0.5, 0.05, 12, "#f4efe6:plain"), (-0.12, -0.08, -9, "#ebe2cc:plain"), (-0.3, 0.12, 3, "#f0e6d0:plain")):
        p.add(box(-0.21, 0.21, 0, 0.008, -0.3, 0.3, 0), c, move(x, 0.002 + abs(a) * 0.0007, z) @ rot("Y", a))
        for k in range(8):
            p.add(box(-0.15, 0.05 + 0.03 * ((k * 5) % 4), 0.008, 0.0095, -0.2 + 0.05 * k, -0.19 + 0.05 * k, 0), "#4a3a5a:plain+fine", move(x, 0.002 + abs(a) * 0.0007, z) @ rot("Y", a))
    p.add(lathe([(0.07, 0), (0.075, 0.05), (0.04, 0.08), (0.045, 0.1), (0, 0.095)], 10, cap=False), "#2a3a6b:metal", move(0.42, 0, 0.02))
    feather = [(-0.004, 0), (0.004, 0), (0.05, 0.16), (0.055, 0.3), (0.0, 0.46), (-0.028, 0.3), (-0.02, 0.14)]
    p.add(transform(prism(feather, -0.003, 0.003), move(0.42, 0.07, 0.02) @ rot("Z", -24) @ rot("X", -14)), "#f4efe6:plain")
    y = 0.0
    for w, d, h, a, c in ((0.34, 0.46, 0.09, 8, 0), (0.3, 0.42, 0.07, -11, 3), (0.27, 0.38, 0.08, 20, 4)):
        at = move(0.86, y, -0.05) @ rot("Y", a)
        p.add(box(-w / 2, w / 2, 0, h, -d / 2, d / 2, 0.012), f"{BOOKS[c]}:plain", at)
        p.add(box(-w / 2 + 0.02, w / 2 + 0.004, 0.012, h - 0.012, -d / 2 - 0.003, d / 2 + 0.003, 0), "#efe3c4:plain", at)
        y += h
    return p


def phoenix(name="phoenix"):
    """The Headmaster's phoenix, sitting on its perch (bar at y = 0, front +z)."""
    p = Piece(name, on=None, smooth=55)
    red, deep, gold = "#ff5a2a:plain+glow", "#c42a14:cloth", "#ffb84a:plain+glow"

    def ring(cx, y, z, rx, rz, tilt=0.0):
        return [(cx + math.sin(a) * rx, y + math.cos(a) * rz * math.sin(tilt), z + math.cos(a) * rz * math.cos(tilt)) for a in (TAU * i / 12 for i in range(12))]

    body = [ring(0, 0.02, -0.06, 0.05, 0.05), ring(0, 0.1, -0.03, 0.115, 0.13), ring(0, 0.2, 0.02, 0.135, 0.15), ring(0, 0.3, 0.05, 0.105, 0.115), ring(0, 0.38, 0.055, 0.066, 0.07), ring(0, 0.45, 0.075, 0.062, 0.068), ring(0, 0.51, 0.085, 0.056, 0.062), ring(0, 0.555, 0.08, 0.02, 0.025)]
    p.add(fix_normals(loft(body)), deep)
    p.add(transform(lathe([(0.026, 0), (0.018, 0.045), (0.0, 0.085)], 7, cap=False), move(0, 0.49, 0.135) @ rot("X", 105)), gold)
    p.add(ball(0.011, seg=6, rings=4), "#fff2c8:plain+glow", move(0.043, 0.51, 0.12), move(-0.043, 0.51, 0.12))

    def feather(length, w, m, mat, curve=0.0):
        rows = 5
        bm = new()
        v = []
        for i in range(rows + 1):
            t = i / rows
            ww = w * math.sin(math.pi * min(1, 0.18 + 0.82 * t)) ** 0.7 if i < rows else 0.002
            v += [(-ww, length * t, curve * t * t), (0, length * t, curve * t * t + 0.012 * (1 - t)), (ww, length * t, curve * t * t)]
        quads = []
        for i in range(rows):
            for k in (0, 1):
                a, b = 3 * i + k, 3 * i + k + 1
                quads.append((a, b, b + 3, a + 3))
        faces(bm, v, quads + [q[::-1] for q in quads])
        p.add(bm, mat, m)

    for s in (-1, 1):  # folded wings: three rows of feathers down its sides
        for row, (count, long) in enumerate(((5, 0.3), (5, 0.25), (4, 0.17))):
            for i in range(count):
                m = move(s * (0.125 + 0.012 * row), 0.3 - 0.02 * i, 0.06 - 0.045 * i) @ rot("Z", s * 7) @ rot("X", 205 + 9 * i - 10 * row) @ rot("Y", s * 72)
                feather(long * (1 - 0.05 * i), 0.04, m, (red, deep, gold)[row], 0.02)
    for i in range(5):  # crest
        feather(0.15 - 0.012 * abs(i - 2), 0.012, move(0, 0.55, 0.07) @ rot("Z", (i - 2) * 11) @ rot("X", -28 - 5 * i), gold, -0.05)
    for i in range(7):  # a long tail, hanging behind the perch
        a = (i - 3) * 7
        feather(0.62 - 0.05 * abs(i - 3), 0.036, move(0, 0.06, -0.11) @ rot("Z", a * 0.8) @ rot("X", 200 - abs(i - 3) * 3), gold if i % 2 else red, 0.12)
    for s in (-1, 1):
        for k in (-0.016, 0.0, 0.016):
            p.add(tube([(s * 0.05, 0.05, -0.01), (s * 0.05 + k, 0.03, 0.03), (s * 0.05 + k, 0.0, 0.038)], 0.007, 4), "#d9a03a:plain")
    return p


def rug(name="rug", w=4.0, d=3.0):
    """A woven rug: a border, a field, a star in the middle, fringes at its
    short ends."""
    p = Piece(name, smooth=30)

    def flat(outline, y, holes=()):
        return transform(prism(outline, 0, 0.004, holes, back=False), move(0, y, 0) @ rot("X", -90))

    def rect(a, b):
        return [(-a, -b), (a, -b), (a, b), (-a, b)]

    a, b = w / 2 - 0.12, d / 2
    p.add(flat(rect(a, b), 0.008), "accent:cloth")
    p.add(flat(rect(a - 0.1, b - 0.1), 0.012, [rect(a - 0.16, b - 0.16)]), "gold:cloth")
    inner = flat(rect(a - 0.34, b - 0.34), 0.012)
    p.add(inner, "#241a3a:cloth")
    p.add(flat(rect(a - 0.4, b - 0.4), 0.016, [rect(a - 0.44, b - 0.44)]), "gold:cloth")
    n = 16
    star = [((0.9 if i % 2 == 0 else 0.52) * 0.95 * math.cos(TAU * i / n), (0.9 if i % 2 == 0 else 0.52) * 0.95 * math.sin(TAU * i / n)) for i in range(n)]
    p.add(flat(star, 0.016), "accent:cloth")
    p.add(flat(circle(0, 0, 0.42, 24), 0.02, [circle(0, 0, 0.37, 24)]), "gold:cloth")
    p.add(flat(foil(0, 0, 0.3, 6, 4), 0.02), "gold:cloth")
    for sx in (-1, 1):  # quarter flowers in the corners, a chain of diamonds round the edge
        for sz in (-1, 1):
            x, z = sx * (a - 0.72), sz * (b - 0.72)
            p.add(flat([(x + 0.2 * (1 if i % 2 == 0 else 0.4) * math.cos(TAU * i / 8), z + 0.2 * (1 if i % 2 == 0 else 0.4) * math.sin(TAU * i / 8)) for i in range(8)], 0.016), "accent:cloth")
    spots = []
    for i in range(15):
        spots += [((i - 7) * (2 * a - 0.5) / 15, s * (b - 0.25)) for s in (-1, 1)]
    for i in range(9):
        spots += [(s * (a - 0.25), (i - 4) * (2 * b - 0.6) / 9) for s in (-1, 1)]
    for x, z in spots:
        p.add(flat([(x - 0.07, z), (x, z - 0.045), (x + 0.07, z), (x, z + 0.045)], 0.012), "gold:cloth")
    fringe = new()
    v, q = [], []
    k = 44
    for s in (-1, 1):
        for i in range(k):
            z = (i + 0.5) / k * d - d / 2
            j = len(v)
            v += [(s * a, 0.01, z - 0.018), (s * (a + 0.11), 0.004, z - 0.012), (s * (a + 0.11), 0.004, z + 0.02), (s * a, 0.01, z + 0.018)]
            q.append((j, j + 3, j + 2, j + 1) if s > 0 else (j, j + 1, j + 2, j + 3))
    faces(fringe, v, q)
    p.add(fringe, "#e6d9b8:plain")
    return p


def wainscot(name="wainscot", w=2.0, h=1.3):
    """2 m of wooden paneling."""
    p = Piece(name, on=["ground", "wall"], smooth=38)
    p.add(box(-w / 2, w / 2, 0, h - 0.08, 0, 0.035, 0), "darkwood:grain")
    p.add(box(-w / 2, w / 2, 0, 0.18, 0, 0.075, 0.012), OAK)
    prof = [(0.03, h - 0.16), (0.06, h - 0.12), (0.06, h - 0.07), (0.1, h - 0.04), (0.1, h), (0, h)]
    p.add(transform(prism([(z, y) for z, y in prof], -w / 2, w / 2), rot("Y", -90)), OAK)
    for i in (-1, 1):
        x = i * w / 4
        p.add(transform(prism(rounded(w / 2 - 0.12, h - 0.46, 0.01, 1), 0.03, 0.06, [rounded(w / 2 - 0.26, h - 0.6, 0.01, 1)], bevel=0.012, back=False), move(x, 0.63, 0)), OAK)
        p.add(transform(prism(rounded(w / 2 - 0.34, h - 0.68, 0.01, 1), 0.03, 0.052, bevel=0.018, back=False), move(x, 0.63, 0)), WOOD)
    return p


def plaster(name="plaster"):
    """1 m by 1 m of painted wall, stretched to fit."""
    p = Piece(name, smooth=0)
    bm = new()
    faces(bm, [(-0.5, 0, 0.015), (0.5, 0, 0.015), (0.5, 1, 0.015), (-0.5, 1, 0.015)], [(0, 1, 2, 3)])
    p.add(bm, "accent:plain")
    return p


def stair_carpet(name="stairCarpet", steps=27, run=10.6 / 27, rise=7.6 / 27, w=1.6):
    """The carpet up the grand staircase (climbing toward +x; its first step's
    edge is the origin)."""
    p = Piece(name, on=None, smooth=20)
    line = []
    for i in range(steps):
        line += [(i * run - 0.012, i * rise + 0.012), (i * run - 0.012, (i + 1) * rise + 0.012)]
    line.append((steps * run, steps * rise + 0.012))
    along = [0.0]
    for a, b in zip(line, line[1:]):
        along.append(along[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    for z0, z1, mat, up in ((-w / 2, w / 2, "accent:cloth", 0.0), (-w / 2 + 0.07, -w / 2 + 0.13, "gold:cloth", 0.004), (w / 2 - 0.13, w / 2 - 0.07, "gold:cloth", 0.004)):
        bm = new()
        v = [(x - up, y + up, z) for x, y in line for z in (z0, z1)]
        q, uv = [], []
        for i in range(len(line) - 1):
            q.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
            uv.append([(z0, along[i]), (z1, along[i]), (z1, along[i + 1]), (z0, along[i + 1])])
        faces(bm, v, q, uv)
        p.add(bm, mat)
    # Brass rods holding it down.
    p.add(transform(lathe([(0.012, -w / 2 - 0.08), (0.012, w / 2 + 0.08)], 5), rot("X", 90)), GOLD + "+fine", *[move((i + 1) * run - 0.024, (i + 1) * rise + 0.024, 0) for i in range(steps - 1)])
    return p


def observatory(name="observatory"):
    """The little observatory's stonework (its solid block is 6 m square, 3.5 m
    high; the ramp comes up from -z): courses, corner piers, battlements, and
    a ribbed brass dome open to the sky."""
    p = Piece(name, smooth=38)
    a, top = 3.0, 3.5
    ring = [(a, 0, a), (a, 0, -a), (-a, 0, -a), (-a, 0, a)]
    prof = [(0, 0), (0.24, 0), (0.24, 0.5), (0.05, 0.74), (0, 0.74)]
    p.add(sweep(prof, ring, closed=True, up=(0, 1, 0)), TRIM)
    prof = [(0, top - 0.5), (0.1, top - 0.36), (0.26, top - 0.3), (0.26, top - 0.12), (0.2, top), (0, top)]
    p.add(sweep(prof, ring, closed=True, up=(0, 1, 0)), TRIM)
    for sx in (-1, 1):
        for sz in (-1, 1):
            at = move(sx * (a - 0.1), 0, sz * (a - 0.1))
            p.add(cube(0.86, top + 0.0, 0.86, 0.04), "wall:brick", at)
            p.add(cube(0.62, 1.1, 0.62, 0.04), "wall:brick", at @ move(0, top, 0))
            p.add(cube(0.78, 0.14, 0.78, 0.03), TRIM, at @ move(0, top + 1.1, 0))
            p.add(lathe([(0.15, 0), (0.12, 0.08), (0.1, 0.16), (0.095, 1.7), (0.13, 1.76), (0.16, 1.9), (0.22, 1.96)], 10, cap=False), TRIM, at @ move(0, top + 1.24, 0))
    # Low walls on three sides, with an arcade of little arches in them.
    for deg in (90, 270, 0):
        side = rot("Y", deg)
        p.add(transform(prism(rounded(2 * a - 0.9, 0.66, 0.01, 1), -0.16, 0.16, [rounded(0.5, 0.4, 0.2, 4, x=x) for x in (-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1)]), side @ move(0, top + 0.33, a - 0.2)), "wall:rock")
        p.add(box(-a + 0.4, a - 0.4, top + 0.66, top + 0.84, a - 0.44, a + 0.04, 0.03), TRIM, side)
    # The dome: a stone ring on the columns, brass ribs, hoops of stars.
    y = top + 3.2
    R = 3.95
    p.add(lathe([(R - 0.2, y), (R + 0.16, y), (R + 0.2, y + 0.1), (R + 0.08, y + 0.26), (R - 0.2, y + 0.26), (R - 0.2, y)], 32, cap=False), TRIM)
    dome = lambda t: (R * math.cos(t) ** 0.9, y + 0.24 + 3.3 * math.sin(t))
    for i in range(12):
        pts = []
        for k in range(9):
            r, h = dome(math.pi / 2 * k / 8.6)
            pts.append((math.sin(TAU * i / 12) * r, h, math.cos(TAU * i / 12) * r))
        p.add(tube(pts, 0.05, 5, caps=False), GOLD)
    for t in (0.42, 0.86, 1.2):
        r, h = dome(t)
        p.add(tube([(math.sin(TAU * i / 32) * r, h, math.cos(TAU * i / 32) * r) for i in range(33)], 0.035, 5, caps=False), GOLD)
    star = [(0.17 * (1 if i % 2 == 0 else 0.42) * math.cos(TAU * i / 10 + math.pi / 2), 0.17 * (1 if i % 2 == 0 else 0.42) * math.sin(TAU * i / 10 + math.pi / 2)) for i in range(10)]
    for t, n in ((0.42, 6), (0.86, 6)):
        r, h = dome(t)
        for i in range(n):
            p.add(transform(prism(star, -0.02, 0.02), rot("Y", 360 * (i + 0.5) / n) @ move(0, h, r) @ rot("X", -math.degrees(t))), "#ffe9a8:plain+glow")
    r, h = dome(math.pi / 2)
    p.add(lathe([(0.3, h - 0.12), (0.34, h), (0.12, h + 0.1), (0.05, h + 0.3), (0.13, h + 0.44), (0.05, h + 0.58), (0, h + 1.1)], 12, cap=False), GOLD)
    # Stone walls beside the ramp, stepping down with it.
    run, wide = 7.0, 1.5
    for s in (-1, 1):
        shape = [(-a - run - 0.1, 0), (-a, 0), (-a, top + 0.55), (-a - 0.3, top + 0.55), (-a - run - 0.1, 0.55)]
        p.add(transform(prism([(-z, h) for z, h in shape], -0.16, 0.16), move(s * (wide + 0.16), 0, 0) @ rot("Y", 90)), "wall:brick")
        cap = [(-0.24, 0), (0.24, 0), (0.24, 0.08), (0, 0.16), (-0.24, 0.08), (-0.24, 0)]
        p.add(sweep(cap, [(s * (wide + 0.16), 0.55, -a - run - 0.14), (s * (wide + 0.16), top + 0.55, -a - 0.3), (s * (wide + 0.16), top + 0.55, -a + 0.1)], up=(0, 1, 0)), TRIM)
        p.add(cube(0.56, 1.1, 0.56, 0.04), "wall:brick", move(s * (wide + 0.16), 0, -a - run - 0.2))
        p.add(cube(0.7, 0.12, 0.7, 0.03), TRIM, move(s * (wide + 0.16), 1.1, -a - run - 0.2))
        p.add(ball(0.24, seg=12, rings=8), TRIM, move(s * (wide + 0.16), 1.43, -a - run - 0.2))
    return p


def spire_roof(name="spireRoof", r=4.0, h=6.0):
    """A tall eight-sided slate roof with a gilt ball (r: to the middle of a side)."""
    p = Piece(name, on=None, smooth=30)
    prof = [(r * 1.08, -0.12), (r * 1.08, 0.02), (r * 0.84, 0.1 * h), (r * 0.6, 0.31 * h), (r * 0.33, 0.6 * h), (0.09, 0.97 * h)]
    p.add(prismatic(prof, 8, cap=False), "accent:roof")
    p.add(prismatic([(r * 0.9, -0.12), (r * 1.08, -0.12)], 8, cap=False), "darkwood:wood")
    k = 1 / math.cos(math.pi / 8)
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        p.add(tube([(math.sin(a) * rr * k, y + 0.03, math.cos(a) * rr * k) for rr, y in prof[1:]], 0.06, 5), "iron:metal")
    p.add(lathe([(0.14, 0.94 * h), (0.16, 0.97 * h), (0.07, h), (0.05, h + 0.14), (0.24, h + 0.36), (0.05, h + 0.6), (0.03, h + 0.9), (0, h + 1.2)], 12, cap=False), GOLD)
    return p


def build():
    items = [
        (lamppost(), 0.5), (torch(), 0.4), (sconce(), 0.3), (fountain(), 0.8), (bench(), 0.5), (urn(), 0.4),
        (lectern(), 0.4), (wardrobe(), 0.4), (noticeboard(), 0.4), (telescope(), 0.4),
        (chandelier(), 0.3), (chain(), 0.1), (candle(), 0.08), (candelabra(), 0.2),
        (bookcase("bookcase1", seed=1), 0.35), (bookcase("bookcase2", seed=9), 0.35), (bookcase("bookcase3", seed=5, magic=True), 0.35),
        (chair(), 0.35), (chair("throne", high=True, mat=OAK), 0.35), (armchair(), 0.4), (armchair("sofa", 3.2), 0.4),
        (table(), 0.5), (desk(), 0.5), (bed(), 0.5), (trunk(), 0.3), (wall_fireplace(), 0.8), (logs(), 0.3),
        (armor(), 0.35), (statue(), 0.5), (cauldron(), 0.3), (globe_stand(), 0.3), (perch(), 0.3), (trophy(), 0.3), (crown(), 0.25),
        (potion_shelf(), 0.3), (great_door(), 0.3), (doorway("doorway3", 3.0, 3.4), 0.5), (doorway("doorway4", 4.0, 3.4, 0.4), 0.5), (doorway("doorway6", 6.0, 6.0, 0.6, 0.7), 0.6),
        (stair_rail(), 0.5), (grille(), 0.2), (chess(), 0.25), (basin(), 0.35), (podium(), 0.3), (shrine(), 0.35), (open_book(), 0.1), (desk_things(), 0.12),
        (phoenix(), 0.15), (observatory(), 0.8), (spire_roof(), 0.8), (rug(), 0.05), (wainscot(), 0.3), (plaster(), 0.3), (stair_carpet(), 0.25),
    ]
    return [(p, d, 24) for p, d in items]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
