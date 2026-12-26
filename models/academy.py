# What only the academy has: the Great Hall and its feast, the houses' great
# hourglasses, stairs that won't stay put, Ravenclaw's tower, the kitchens, and
# the Thumping Willow. Run by build.sh.
#
# The sizes come from the castle's floor plan, shared/src/levels/academyPlan.ts.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import architecture as arch
from architecture import GOLD, IRON, JAMB, LEAD, OAK, ROOF, SMOOTH, TRIM, WALL, buttress, cone_roof, crocket, finial, lancet, light, mould, pane, pinnacle, plane, scaled, slit, slope_uv, vane, window
from furniture import CLOTH, FLAME, LINEN, WAX, WOOD, beam, curl, pillow, turned
import furniture as furn
import nature
from lib import pack
from lib.shapes import *
from mathutils import noise

STONE = "stone:rock"
DARK = "dark:rock"
BRASS = "#b8923a:metal"
COPPER = "#b0623a:metal"
SILVER = "#c9ccd8:metal"
MARBLE = "#e4e2e6:plain"
CLEAR = "#dfeaff:clear+glow"  # glass you can see through (client/src/graphics/clearGlass.ts)

# ---- The Great Hall ----

HALF, FOOT, TOP = 11.4, 15.2, 33.0  # inside, from the middle to a wall; its eaves; the ridge
PITCH = (TOP - FOOT) / (HALF + 0.8)


def hall_truss(name="hallTruss"):
    """One frame of the Great Hall's timber roof (it spans x; y = 0 is the
    floor): beams jutting from the walls, posts on their ends, a great arch."""
    p = Piece(name, on=None, smooth=38)
    peak = TOP - 0.75

    def under(x):  # the roof's boards, above x
        return peak - x * PITCH

    for s in (-1, 1):
        def bar(a, b, w=0.36, d=0.42):
            p.add(beam((s * a[0], a[1], 0), (s * b[0], b[1], 0), w, d, 0.035), OAK)

        bar((HALF - 0.05, under(HALF) - 0.1), (0, peak - 0.15), 0.4, 0.46)
        bar((HALF, FOOT + 0.1), (7.2, FOOT + 0.1), 0.46, 0.5)
        bar((HALF - 0.24, FOOT - 4.2), (HALF - 0.24, FOOT + 0.1), 0.4, 0.44)
        bar((7.45, FOOT - 0.3), (7.45, under(7.45)), 0.38, 0.4)
        for x in (8.5, 9.5, 10.4):
            p.add(turned([(0.05, 0), (0.07, 0.1), (0.045, 0.2), (0.045, under(x) - FOOT - 0.6), (0.07, under(x) - FOOT - 0.4)], 6), OAK + "+fine", move(s * x, FOOT + 0.3, 0))
        # From the wall post's foot, curving up under the beam; and the arch.
        p.add(tube([(s * (HALF - 0.4 - 3.5 * (1 - math.cos(math.radians(a)))), FOOT - 4.0 + 3.8 * math.sin(math.radians(a)), 0) for a in range(0, 91, 15)], 0.17, 6), OAK)
        high = 25.4
        p.add(tube([(s * 7.45 * math.cos(math.radians(a)), FOOT + 0.9 + (high - FOOT - 1.0) * math.sin(math.radians(a)), 0) for a in range(0, 91, 11)], 0.19, 6), OAK)
        # A carved stone face under the post, a gilt pendant under the beam.
        p.add(ball(0.3, 0.38, 0.32, 10, 7), TRIM, move(s * (HALF - 0.24), FOOT - 4.35, 0))
        p.add(ball(0.09, 0.09, 0.09, 7, 5), TRIM + "+fine", move(s * (HALF - 0.52), FOOT - 4.42, 0))
        p.add(lathe([(0, -0.95), (0.08, -0.88), (0.19, -0.68), (0.09, -0.54), (0.24, -0.38), (0.27, -0.2), (0.2, 0)], 8, cap=False), OAK, move(s * 7.45, FOOT - 0.24, 0))
        p.add(ball(0.12, seg=8, rings=5), GOLD, move(s * 7.45, FOOT - 1.24, 0))
        # Shields on the beams' ends.
        p.add(transform(prism([(-0.3, 0.36), (0.3, 0.36), (0.3, 0), (0, -0.4), (-0.3, 0)], 0, 0.06, bevel=0.015, back=False), move(s * 7.18, FOOT + 0.14, 0) @ rot("Y", -90 * s)), GOLD)
    half = (peak - 25.5) / PITCH
    p.add(box(-half + 0.1, half - 0.1, 25.3, 25.76, -0.22, 0.22, 0.035), OAK)
    p.add(box(-0.19, 0.19, 25.7, peak - 0.2, -0.19, 0.19, 0.03), OAK)
    for s in (-1, 1):
        p.add(tube([(0, 28.2, 0), (s * 0.8, 29.0, 0), (s * 1.35, under(1.35) - 0.3, 0)], 0.1, 5), OAK)
    p.add(ball(0.34, 0.34, 0.34, 10, 6), GOLD, move(0, 25.3, 0))
    return p


def great_window(name="greatWindow", w=8.6, spring=6.6):
    """The Great Hall's west window: two pairs of tall lights, a wheel of
    tracery over them. (Origin: the middle of its sill, on the wall.)"""
    p = Piece(name, on="wall", smooth=40)
    sharp = 0.92
    outline = pointed(w, spring, 14, sharp)
    p.add(mould(outline, scaled(JAMB, 1.7)), TRIM)
    p.add(mould(pointed(w, spring, 14, sharp, close=False), [(0.5, 0), (0.5, 0.4), (0.6, 0.52), (0.78, 0.44), (0.8, 0)]), TRIM)
    s = w / 2 + 0.6
    p.add(transform(prism([(0, -0.4), (0.5, -0.4), (0.58, -0.3), (0.58, -0.18), (0.16, 0.05), (0, 0.05)], -s, s, bevel=0.02), rot("Y", -90)), TRIM)
    bar = 0.2
    lw = (w - 0.3 - bar * 3) / 4
    holes = []
    low = spring - 0.6
    for i in range(4):
        cx = (i - 1.5) * (lw + bar)
        holes.append([(cx - lw / 2, 0.1), (cx - lw / 2, 3.0), (cx + lw / 2, 3.0), (cx + lw / 2, 0.1)])
        holes.append(light(lw, low, 1.0, 8, cx, y0=3.26, cusp=0.1))
    head = low + 0.866 * lw
    for k in (-1, 1):
        cx = k * (lw + bar)
        holes.append(foil(cx, head + 0.62, 0.66, 4, 6, phase=math.pi / 4))
        for t in (-1, 1):
            holes.append(foil(cx + t * lw * 0.62, head + 0.16, 0.24, 3, 4, phase=math.pi / 2))
    # The wheel.
    cy = head + 2.62
    r = 1.62
    holes.append(foil(0, cy, r * 0.3, 6, 4))
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        holes.append(foil(math.cos(a) * r * 0.68, cy + math.sin(a) * r * 0.68, r * 0.27, 4, 4, phase=a))
    for t in (-1, 1):
        holes.append(foil(t * 2.45, head + 1.5, 0.42, 3, 5, phase=math.pi / 2 - t * 0.5))
        holes.append(foil(t * 0.32, cy + r + 0.42, 0.24, 3, 4, phase=math.pi / 2))
    p.add(prism(outline, 0.04, 0.22, holes, bevel=0.03, back=False), SMOOTH)
    p.add(mould(list(reversed(circle(0, cy, r + 0.08, 32))), [(0, 0.2), (0, 0.32), (0.1, 0.36), (0.16, 0.2)], closed=True), TRIM)
    for i in range(5):
        x = (i - 2) * (lw + bar)
        thick = 0.13 if i == 2 else 0.09
        p.add(transform(lathe([(thick * 1.6, 0), (thick * 1.6, 0.16), (thick, 0.28), (thick, low - 0.2), (thick * 1.7, low), (thick * 1.7, low + 0.12)], 8), move(x, 0.02, 0.2)), SMOOTH)
    # Stained glass: a string of medallions up every light, and over them glass
    # that goes round the wheel.
    seam = head - 0.1
    for i in range(4):
        cx = (i - 1.5) * (lw + bar)
        half = (lw + bar) / 2 + (0.1 if i in (0, 3) else 0)
        sheet(p, [(cx - half, 0), (cx + half, 0), (cx + half, seam), (cx - half, seam)], cx, 0, "stained", lw)
    sheet(p, [q for q in pointed(w - 0.04, spring, 14, sharp, y0=seam) if q[1] >= seam - 1e-6], 0, cy, "rose", w)
    return p


def sheet(p, outline, cx, cy, kind, wide):
    """Glass that has its own middle, (cx, cy): what's painted on it goes by
    that (client/src/graphics/glowBatch.ts)."""
    bm = new()
    pts = ccw(outline)
    faces(bm, [(x, y, 0.06) for x, y in pts], [tuple(range(len(pts)))], [[(x - cx, y - cy) for x, y in pts]])
    tint(bm, min(wide / 8, 0.98))  # (it wants to know how wide a window is)
    p.add(bm, f"glass:{kind}+glow")


def tall_window(name, w, spring, n=3, sharp=1.0, frame=1.15, stained=False, transoms=(2.7,)):
    """A tall church window of two or three lights, with stone bars across.
    stained: how it looks from inside. (Origin: the middle of its sill.)"""
    p = Piece(name, on="wall", smooth=40)
    outline = pointed(w, spring, 10, sharp)
    p.add(mould(outline, scaled(JAMB, frame)), TRIM)
    s = w / 2 + 0.4 * frame
    p.add(transform(prism([(0, -0.3), (0.38, -0.3), (0.44, -0.24), (0.44, -0.14), (0.14, 0.03), (0, 0.03)], -s, s, bevel=0.015), rot("Y", -90)), TRIM)
    if not stained:
        far = 0.34 * frame
        path = pointed(w, spring, 10, sharp, close=False)
        path = [(path[0][0], spring - 0.3)] + path + [(path[-1][0], spring - 0.3)]
        p.add(mould(path, [(far, 0), (far, 0.28), (far + 0.06, 0.36), (far + 0.16, 0.3), (far + 0.17, 0)]), TRIM)
        p.add(ball(0.16, 0.19, 0.17, 7, 5), TRIM + "+fine", *[move(k * (w / 2 + far + 0.08), spring - 0.4, 0.2) for k in (-1, 1)])
    bar = 0.13 * frame
    lw = (w - bar * (n - 1) - 0.04) / n
    low = spring - (0.2 if n == 2 else 0.14) * w
    head = low + 0.866 * lw
    holes = []
    for i in range(n):
        cx = (i - (n - 1) / 2) * (lw + bar)
        ys = [0.06, *transoms]
        for a, b in zip(ys, ys[1:]):
            holes.append([(cx - lw / 2 + 0.01, a), (cx - lw / 2 + 0.01, b - 0.12)] + [(cx + lw / 2 - 0.01, b - 0.12), (cx + lw / 2 - 0.01, a)])
        holes.append(light(lw - 0.02, low, 1.0, 7, cx, y0=ys[-1] + 0.06, cusp=0.1))
    if n == 2:
        r = w * 0.235
        holes.append(foil(0, head + r * 0.86, r, 4, 6, phase=math.pi / 4))
    else:
        r = w * 0.135
        for k in (-1, 1):
            holes.append(foil(k * (lw + bar) / 2, head + r * 0.62, r, 4, 5, phase=math.pi / 4))
            holes.append(foil(k * (lw + bar), head + r * 0.95, r * 0.5, 3, 4, phase=math.pi / 2))
        big = w * 0.19
        holes.append(foil(0, head + r * 1.62 + big * 0.86, big, 6, 5, phase=math.pi / 6))
    p.add(prism(outline, 0.03, 0.15, holes, bevel=0.022, back=False), SMOOTH)
    for i in range(n - 1):
        x = (i - (n - 2) / 2) * (lw + bar)
        p.add(transform(lathe([(0.1, 0.0), (0.1, 0.12), (0.058, 0.2), (0.058, low - 0.2), (0.1, low - 0.03), (0.1, low + 0.06)], 8), move(x, 0.03, 0.14)), SMOOTH)
    if stained:
        seam = head - 0.06
        for i in range(n):
            cx = (i - (n - 1) / 2) * (lw + bar)
            sheet(p, [(cx - (lw + bar) / 2, 0), (cx + (lw + bar) / 2, 0), (cx + (lw + bar) / 2, seam), (cx - (lw + bar) / 2, seam)], cx, 0, "stained", lw)
        sheet(p, [q for q in pointed(w - 0.02, spring, 10, sharp, y0=seam) if q[1] >= seam - 1e-6], 0, head + w * 0.13 * 1.62 + w * 0.16, "rose", w)
    else:
        p.add(pane(pointed(w - 0.02, spring, 10, sharp)), "glass:glass+glow")
    return p


def hall_gable(name="hallGable", middle=True):
    """The triangle of wall under the end of the roof, its coping, and a round
    window. (Front +z; y = 0 is the ground.)"""
    p = Piece(name, on=None, smooth=35)
    side = HALF + 1.15
    peak = TOP + 1.5
    base = FOOT - 0.4
    p.add(prism([(-side, base), (side, base), (0, peak)], -0.62, 0.0), WALL)
    ring = [(0.0, -0.72), (0.0, 0.12), (0.16, 0.22), (0.32, 0.12), (0.32, -0.74), (0.0, -0.72)]
    lean = math.degrees(math.atan2(peak - base, side))
    for s in (-1, 1):
        p.add(sweep(ring if s > 0 else [(-o, h) for o, h in ring], [(s * side, base, 0), (0, peak, 0)]), TRIM)
        spots = [move(s * side * (1 - t) + s * 0.22, lerp(base, peak, t) + 0.24, -0.3) @ rot("Z", s * (lean - 90)) @ rot("X", -90) @ scale(3.0) for t in (0.1 + 0.86 * i / 13 for i in range(13))]
        p.add(crocket(0.15), TRIM + "+fine", *spots)
        p.put(pinnacle(w=0.8, shaft=1.5, spire=3.0), move(s * (side + 0.1), base + 0.2, -0.3))
    p.put(finial(2.4), move(0, peak + 0.2, -0.3))
    p.put(window("w", 1.5, 2.4, 2, frame=0.9), move(0, 25.2, 0))
    p.put(lancet(w=0.6), move(0, 29.6, 0))
    return p


def fleche(name="fleche", h=15.0):
    """The thin spire on the Great Hall's ridge: an open lantern with a bell
    in it, a lead spike on top. (y = 0: the ridge.)"""
    p = Piece(name, on=None, smooth=35)
    p.add(slope_uv(prismatic([(1.9, -2.6), (1.15, 0.2), (1.05, 0.6)], 8, cap=False)), "iron:roof")
    p.add(prismatic([(1.2, 0.5), (1.2, 0.75), (1.0, 0.85)], 8, cap=False), LEAD)
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        p.add(beam((math.sin(a) * 1.0, 0.8, math.cos(a) * 1.0), (math.sin(a) * 0.96, 3.5, math.cos(a) * 0.96), 0.13, 0.13), OAK)
    arches = Piece("a", on=None)
    arches.add(prism([(-0.43, 2.5), (0.43, 2.5), (0.43, 3.6), (-0.43, 3.6)] , -0.05, 0.05, [[(-0.34, 2.51)] + [(x, y) for x, y in pointed(0.68, 2.6, 5, close=False)] + [(0.34, 2.51)]]), OAK)
    p.put(arches, *[rot("Y", 45 * i) @ move(0, 0, 0.93) for i in range(8)])
    p.add(lathe([(0.0, 2.7), (0.18, 2.66), (0.24, 2.3), (0.3, 1.95), (0.42, 1.8), (0.38, 1.8), (0.0, 2.2)], 14, cap=False), BRASS)
    prof = [(1.35, 3.4), (1.33, 3.55), (0.86, 4.4), (0.5, 7.0), (0.24, 10.6), (0.03, h)]
    p.add(slope_uv(prismatic(prof, 8, cap=False)), "iron:roof")
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        k = 1 / math.cos(math.pi / 8)
        p.add(tube([(math.sin(a) * r * k, y + 0.02, math.cos(a) * r * k) for r, y in prof[2:]], 0.045, 4), LEAD)
        p.put(finial(0.8, GOLD), move(math.sin(a) * 1.28, 3.5, math.cos(a) * 1.28))
        p.add(crocket(0.2), LEAD + "+fine", *[move(math.sin(a) * r * k, y, math.cos(a) * r * k) @ rot("Y", math.degrees(a)) for r, y in ((0.62, 6.1), (0.42, 7.9), (0.28, 9.8), (0.16, 11.8))])
    p.put(vane(2.0), move(0, h - 0.3, 0) @ scale(1.3))
    return p


def round_tower(name, r, h, roof, floors, lights_, sides=16, foot=1.4, lantern=False, wide=0.9):
    """A great round turret from the ground up, with a tall cone on it.
    lights_: (which side, height) of its windows."""
    p = Piece(name, smooth=30)
    p.add(slope_uv(prismatic([(r + 0.32, 0), (r + 0.32, foot)], sides, cap=False)), WALL)
    p.add(prismatic([(r + 0.4, foot), (r + 0.4, foot + 0.12), (r, foot + 0.48)], sides, cap=False), TRIM)
    p.add(slope_uv(prismatic([(r, foot + 0.4), (r, h)], sides, cap=False)), WALL)
    for y in floors:
        p.add(prismatic([(r - 0.01, y - 0.18), (r + 0.2, y), (r + 0.2, y + 0.14), (r - 0.01, y + 0.4)], sides, cap=False), TRIM)
    small = window("w", wide, wide * 1.75, 1, frame=0.7, hood=False)
    p.put(small, *[rot("Y", 360 * s / sides) @ move(0, y, r) for s, y in lights_])
    arch.ring_top(p, r, h, sides, 0.4, 0.42)
    p.add(cone_roof(r - 0.05, roof, sides, 0.2, h + 0.4), ROOF)
    p.put(vane(1.8), move(0, h + roof + 0.2, 0) @ scale(1.25))
    d = arch.dormer(w=0.9, wall=0.95, deep=1.6)
    p.put(d, *[rot("Y", 360 * (k + 0.5) / 4) @ move(0, h + roof * 0.24, r * 0.76) for k in range(4)])
    return p


def oak_panel(name="oakPanel", w=2.025, h=4.1):
    """A length of the Great Hall's paneling: two tall panels of carved
    linenfold, a shield over each, a cornice. (On a wall.)"""
    p = Piece(name, on=["wall", "ground"], smooth=40)
    p.add(box(-w / 2, w / 2, 0, h - 0.1, 0, 0.05), "darkwood:wood")
    p.add(box(-w / 2, w / 2, 0, 0.32, 0.05, 0.12, 0.012), OAK)
    for y in (0.95, h - 1.15):
        p.add(box(-w / 2, w / 2, y - 0.07, y + 0.07, 0.05, 0.1, 0.01), OAK)
    p.add(transform(prism([(0, 0), (0.06, 0), (0.09, 0.08), (0.2, 0.2), (0.24, 0.22), (0.24, 0.3), (0, 0.3)], -w / 2, w / 2), rot("Y", -90) @ move(0, h - 0.3, 0)), OAK)
    for x in (-w / 2, 0, w / 2):
        k = 0.07 if x == 0 else 0.05
        p.add(box(max(-w / 2, x - k), min(w / 2, x + k), 0.32, h - 0.3, 0.05, 0.11, 0.01), OAK)
    for x in (-w / 4, w / 4):
        # The folds: long rounded ridges.
        fold = [(-0.33, 0.0)] + [(-0.33 + 0.66 * i / 20, 0.018 + 0.03 * abs(math.sin(math.pi * 5 * i / 20))) for i in range(1, 20)] + [(0.33, 0.0)]
        bm = new()
        n = len(fold)
        y0, y1 = 1.16, h - 1.36
        faces(bm, [(a, y, b) for y in (y0, y1) for a, b in fold], [(i, i + 1, i + 1 + n, i + n) for i in range(n - 1)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))])
        p.add(transform(bm, move(x, 0, 0.05)), WOOD)
        p.add(transform(prism([(-0.26, 0.32), (0.26, 0.32), (0.26, 0.02), (0, -0.32), (-0.26, 0.02)], 0, 0.035, bevel=0.012, back=False), move(x, h - 0.72, 0.05)), WOOD)
        p.add(transform(ball(0.05, 0.05, 0.03, 7, 4), move(x, h - 0.7, 0.09)), GOLD + "+fine")
        p.add(transform(prism(rounded(0.62, 0.36, 0.03), 0, 0.03, bevel=0.012, back=False), move(x, 0.62, 0.05)), WOOD)
    return p


def hall_table(name="hallTable", w=3.625, d=1.15, h=0.82):
    """A length of a house table: a thick old top on carved trestles."""
    p = Piece(name, smooth=36)
    for i in range(4):
        z = (i - 1.5) * d / 4
        p.add(box(-w / 2, w / 2, h - 0.09, h, z - d / 8 + 0.004, z + d / 8 - 0.004, 0.008), "wood:wood")
    p.add(box(-w / 2, w / 2, h - 0.2, h - 0.09, -d / 2 + 0.12, -d / 2 + 0.17), OAK)
    p.add(box(-w / 2, w / 2, h - 0.2, h - 0.09, d / 2 - 0.17, d / 2 - 0.12), OAK)
    leg = [(-0.42, 0), (-0.42, 0.1), (-0.2, 0.16), (-0.1, 0.4), (-0.2, 0.58), (-0.44, 0.64), (-0.44, h - 0.09), (0.44, h - 0.09), (0.44, 0.64), (0.2, 0.58), (0.1, 0.4), (0.2, 0.16), (0.42, 0.1), (0.42, 0)]
    for x in (-w / 4 - 0.35, w / 4 + 0.35):
        p.add(transform(prism(leg, -0.05, 0.05, bevel=0.012), move(x, 0, 0) @ rot("Y", 90)), OAK)
    p.add(box(-w / 4 - 0.45, w / 4 + 0.45, 0.24, 0.36, -0.03, 0.03, 0.01), OAK)
    return p


def hall_bench(name="hallBench", w=3.625, d=0.4, h=0.46):
    p = Piece(name, smooth=36)
    p.add(box(-w / 2, w / 2, h - 0.06, h, -d / 2, d / 2, 0.012), "wood:wood")
    foot = [(-0.17, 0), (-0.07, 0.1), (-0.07, 0.28), (-0.17, h - 0.06), (0.17, h - 0.06), (0.07, 0.28), (0.07, 0.1), (0.17, 0)]
    for x in (-w / 4 - 0.35, w / 4 + 0.35):
        p.add(transform(prism(foot, -0.035, 0.035, bevel=0.008), move(x, 0, 0) @ rot("Y", 90)), OAK)
    p.add(box(-w / 4 - 0.35, w / 4 + 0.35, 0.18, 0.26, -0.02, 0.02), OAK)
    return p


# What's for dinner. Each dish stands on y = 0.


def plate(r=0.13, mat=GOLD):
    p = Piece("plate", smooth=50)
    p.add(lathe([(r, 0.01), (r * 1.01, 0.026), (r * 0.62, 0.012), (0, 0.012)], 10, cap=False), mat)
    return p


def goblet(mat=GOLD, k=1.0):
    p = Piece("goblet", smooth=50)
    p.add(lathe([(0.045 * k, 0), (0.012, 0.028), (0.016, 0.08), (0.05 * k, 0.12), (0.054 * k, 0.19), (0, 0.165)], 7, cap=False), mat)
    return p


def dish(kind, r):
    p = Piece(kind, smooth=48)
    if kind == "roast":
        p.add(lathe([(0, 0.02), (0.2, 0.02), (0.31, 0.05), (0.3, 0.06), (0, 0.035)], 14, cap=False, sz=0.7), SILVER)
        body = ball(0.2, 0.13, 0.145, 12, 8)
        displace(body, lambda v, n: Vector((0, 0.03 * max(0, 1 - abs(v.x) * 6), 0)))
        p.add(transform(body, move(0, 0.16, 0)), "#a8622a:plain")
        for s in (-1, 1):
            p.add(transform(ball(0.1, 0.075, 0.055, 8, 6), move(0.1, 0.15, s * 0.115) @ rot("Y", s * 24)), "#96521f:plain")
            p.add(tube([(0.17, 0.15, s * 0.135), (0.27, 0.13, s * 0.15)], [0.018, 0.012], 5), "#f0e2c4:plain")
        for i in range(9):
            a = TAU * i / 9
            p.add(ball(0.036, 0.028, 0.032, 6, 4), "#c98f3c:plain", move(math.cos(a) * 0.235, 0.06, math.sin(a) * 0.15))
    elif kind == "pie":
        p.add(lathe([(0.15, 0), (0.19, 0.07), (0.205, 0.08)], 14, cap=False), "#8a5a44:plain")
        p.add(lathe([(0.2, 0.075), (0.2, 0.1), (0.17, 0.11), (0.09, 0.135), (0, 0.145)], 14, cap=False), "#c98a3e:plain")
        for i in range(5):
            p.add(box(-0.006, 0.006, 0.118, 0.13, 0.03, 0.12), "#5a1a24:plain+fine", rot("Y", 72 * i))
        for i in range(14):
            a = TAU * i / 14
            p.add(ball(0.024, 0.016, 0.02, 5, 3), "#d49a4c:plain+fine", move(math.cos(a) * 0.195, 0.1, math.sin(a) * 0.195))
    elif kind == "fruit":
        p.add(lathe([(0.07, 0), (0.06, 0.02), (0.02, 0.05), (0.03, 0.09), (0.15, 0.14), (0.2, 0.2), (0.19, 0.2), (0, 0.14)], 12, cap=False), GOLD)
        for i, (c, q) in enumerate((("#b8322c", 0.055), ("#c8862a", 0.052), ("#8aa83a", 0.055), ("#b8322c", 0.05), ("#d8a83a", 0.05), ("#7a9a34", 0.052))):
            a = TAU * i / 6
            p.add(ball(q, q * 0.95, q, 8, 6), f"{c}:plain", move(math.cos(a) * 0.105, 0.2, math.sin(a) * 0.105))
        p.add(ball(0.055, 0.052, 0.055, 8, 6), "#a83028:plain", move(0, 0.26, 0))
        for i in range(10):
            a = i * 2.4
            p.add(ball(0.021, seg=5, rings=4), "#4e2a58:plain+fine", move(0.17 + math.cos(a) * 0.03, 0.19 - i * 0.009, 0.05 + math.sin(a) * 0.03))
    elif kind == "pudding":
        p.add(lathe([(0, 0.012), (0.15, 0.012), (0.2, 0.03), (0.15, 0.022)][::-1], 12, cap=False), SILVER)
        p.add(lathe([(0.12, 0.02), (0.14, 0.08), (0.12, 0.16), (0.06, 0.2), (0, 0.21)], 12, cap=False), "#3e2218:plain")
        p.add(lathe([(0.128, 0.13), (0.125, 0.165), (0.07, 0.205), (0, 0.222)], 12, cap=False), "#efe4d0:plain")
        p.add(ball(0.018, seg=6, rings=4), "#c02a2a:plain", move(0.012, 0.23, 0), move(-0.014, 0.228, 0.012))
        for s in (-1, 1):
            p.add(transform(ball(0.045, 0.006, 0.02, 6, 3), move(s * 0.04, 0.228, 0) @ rot("Z", s * 14)), "#2f6a34:plain")
    elif kind == "bread":
        p.add(box(-0.24, 0.24, 0, 0.02, -0.13, 0.13, 0.006), WOOD)
        for z, a in ((-0.05, 8), (0.055, -6)):
            loaf = ball(0.18, 0.06, 0.06, 10, 6)
            p.add(transform(loaf, move(0, 0.065, z) @ rot("Y", a)), "#b8803e:plain")
            p.add(box(-0.006, 0.006, 0.118, 0.128, -0.035, 0.035), "#e0c08a:plain+fine", *[move(0, 0, z) @ rot("Y", a) @ move(q, 0, 0) @ rot("Y", 25) for q in (-0.08, 0, 0.08)])
    elif kind == "jug":
        p.add(lathe([(0.07, 0), (0.085, 0.05), (0.075, 0.13), (0.045, 0.2), (0.05, 0.26), (0.062, 0.29), (0.05, 0.29), (0, 0.25)], 12, cap=False), GOLD)
        p.add(tube([(0.07, 0.1, 0), (0.13, 0.15, 0), (0.12, 0.23, 0), (0.05, 0.25, 0)], 0.009, 5), GOLD)
    elif kind == "candles":
        p.add(lathe([(0.09, 0), (0.08, 0.02), (0.02, 0.05), (0.016, 0.2), (0.03, 0.22), (0.016, 0.25), (0.016, 0.3)], 9, cap=False), GOLD)
        for i in range(3):
            a = TAU * i / 3
            c, s = math.cos(a) * 0.14, math.sin(a) * 0.14
            p.add(tube([(0, 0.2, 0), (c * 0.6, 0.18, s * 0.6), (c, 0.24, s), (c, 0.3, s)], 0.009, 5), GOLD)
        for c, s in [(0, 0)] + [(math.cos(TAU * i / 3) * 0.14, math.sin(TAU * i / 3) * 0.14) for i in range(3)]:
            p.add(lathe([(0.012, 0.29), (0.03, 0.3), (0.03, 0.31)], 8, cap=False), GOLD, move(c, 0, s))
            p.add(lathe([(0.015, 0.3), (0.015, 0.46), (0, 0.462)], 6, cap=False), WAX, move(c, 0, s))
            p.add(ball(0.011, 0.03, 0.011, 5, 4), FLAME, move(c, 0.495, s))
    elif kind == "pumpkin":
        bm = ball(0.17, 0.125, 0.17, 20, 8)
        displace(bm, lambda v, n: Vector((v.x, 0, v.z)) * (0.09 * math.cos(math.atan2(v.z, v.x) * 9)))
        p.add(transform(bm, move(0, 0.12, 0)), "#d8742a:plain")
        p.add(tube([(0, 0.22, 0), (0.005, 0.27, 0), (0.03, 0.31, 0.01)], [0.026, 0.018, 0.02], 6), "#6a7a3a:grain")
    return p


def feast(name, dishes, seed):
    """What stands on one length of a house table: places for ten, and the
    dishes down the middle."""
    p = Piece(name, smooth=48)
    p.small = 0.12
    r = Rand(seed)
    w = 3.625
    for side in (-1, 1):
        for i in range(5):
            x = ((i + 0.5) / 5 - 0.5) * w + r(-0.03, 0.03)
            p.put(plate(), move(x, 0, side * 0.4))
            p.put(goblet(), move(x + 0.17, 0, side * 0.27))
            p.add(box(-0.006, 0.006, 0, 0.006, -0.09, 0.09), SILVER + "+fine", move(x - 0.17, 0, side * 0.4), move(x + 0.165, 0, side * 0.42))
    n = len(dishes)
    for i, kind in enumerate(dishes):
        x = ((i + 0.5) / n - 0.5) * w
        p.put(dish(kind, r), move(x, 0, r(-0.07, 0.07)) @ rot("Y", r(-40, 40)))
    return p


def gold_throne(name="goldThrone"):
    """The Headmaster's chair at the high table: gilt, tall, an owl with its
    wings spread on top. Front +z."""
    p = Piece(name, smooth=42)
    for x in (-0.4, 0.4):
        p.add(turned([(0.05, 0), (0.07, 0.06), (0.04, 0.14), (0.06, 0.3), (0.06, 0.48)], 9), GOLD, move(x, 0, 0.32))
        p.add(beam((x, 0, -0.34), (x, 0.5, -0.3), 0.09, 0.09, 0.012), GOLD)
        p.add(beam((x, 0.5, -0.3), (x, 1.95, -0.42), 0.09, 0.1, 0.012), GOLD)
        p.add(lathe([(0.05, 0), (0.08, 0.05), (0.03, 0.12), (0.07, 0.2), (0, 0.32)], 8, cap=False), GOLD, move(x, 1.95, -0.42))
        p.add(beam((x, 0.8, -0.32), (x, 0.8, 0.34), 0.09, 0.07, 0.015), GOLD)
        p.add(turned([(0.04, 0.5), (0.055, 0.62), (0.04, 0.78)], 8), GOLD, move(x, 0, 0.3))
        p.add(ball(0.07, 0.07, 0.07, 8, 6), GOLD, move(x, 0.83, 0.36))
    p.add(box(-0.46, 0.46, 0.4, 0.52, -0.36, 0.38, 0.02), GOLD)
    p.add(pillow(0.8, 0.14, 0.7, 0.35, 14, 6), CLOTH, move(0, 0.55, 0.0))
    back = [(-0.38, 0.62), (0.38, 0.62), (0.38, 1.7)] + [(x, y) for x, y in reversed(pointed(0.76, 1.7, 8, 0.7, close=False))][1:-1] + [(-0.38, 1.7)]
    p.add(transform(prism(back, -0.04, 0.03, bevel=0.012), move(0, 0, -0.35) @ rot("X", -4.5)), GOLD)
    p.add(transform(prism([(x * 0.8, 0.12 + y * 0.92) for x, y in back], 0.03, 0.06, bevel=0.015), move(0, 0, -0.35) @ rot("X", -4.5)), CLOTH)
    p.put(owl_figure(), move(0, 2.16, -0.44) @ scale(0.72))
    return p


def owl_figure():
    """A gilt owl, wings spread, standing on y = 0. Front +z."""
    p = Piece("owl", on=None, smooth=50)
    p.add(ball(0.17, 0.27, 0.15, 14, 9), GOLD, move(0, 0.3, 0))
    p.add(ball(0.155, 0.14, 0.14, 14, 9), GOLD, move(0, 0.62, 0.02))
    for s in (-1, 1):
        p.add(transform(lathe([(0, 0.03), (0.05, 0.02), (0.065, 0)], 12, cap=False), move(s * 0.065, 0.64, 0.12) @ rot("X", 90)), GOLD)
        p.add(ball(0.026, seg=8, rings=5), "#ffb03a:plain+glow", move(s * 0.065, 0.64, 0.155))
        p.add(fix_normals(loft([[(s * 0.05, 0.7, 0.04), (s * 0.13, 0.7, 0.02), (s * 0.1, 0.68, -0.04)], [(s * 0.13, 0.84, 0.02), (s * 0.135, 0.84, 0.018), (s * 0.132, 0.838, 0.01)]])), GOLD)
        # A wing: three fans of feathers.
        for k, (n, long, z) in enumerate(((7, 0.72, -0.05), (6, 0.52, -0.02), (5, 0.33, 0.01))):
            for i in range(n):
                a = math.radians(-24 + i * (92 / (n - 1)))
                tip = (s * (0.12 + math.cos(a) * long), 0.44 + math.sin(a) * long * 0.72, z - 0.03)
                root = (s * 0.12, 0.42, z)
                mid = tuple(lerp(u, v, 0.62) for u, v in zip(root, tip))
                p.add(tube([root, mid, tip], [0.02, 0.05, 0.012], 5, flat=0.3), GOLD)
        for i in range(3):
            p.add(tube([(s * 0.07, 0.08, 0.04), (s * (0.05 + i * 0.025), 0.02, 0.12)], [0.018, 0.008], 4), GOLD)
    p.add(fix_normals(loft([[(-0.022, 0.6, 0.15), (0.022, 0.6, 0.15), (0, 0.63, 0.15)], [(-0.003, 0.54, 0.2), (0.003, 0.54, 0.2), (0, 0.545, 0.2)]])), "#6b4a1a:plain")
    p.add(tube([(0, 0.12, -0.08), (0, 0.0, -0.16), (0, -0.12, -0.2)], [0.08, 0.07, 0.03], 6, flat=0.4), GOLD)
    return p


def owl_lectern(name="owlLectern"):
    """Where the Headmaster speaks: the owl carries the book. (You read it from
    behind, at -z; the owl looks at the hall.)"""
    p = Piece(name, smooth=45)
    p.add(prismatic([(0.42, 0), (0.42, 0.1), (0.32, 0.18), (0.26, 0.2)], 8), GOLD)
    p.add(lathe([(0.14, 0.18), (0.16, 0.26), (0.08, 0.36), (0.07, 0.5), (0.13, 0.58), (0.07, 0.66), (0.06, 0.8), (0.12, 0.86)], 12, cap=False), GOLD)
    p.put(owl_figure(), move(0, 0.84, 0) @ scale(0.8))
    slant = move(0, 1.32, -0.2) @ rot("X", 28)
    p.add(transform(box(-0.38, 0.38, -0.02, 0.01, -0.28, 0.28, 0.01), slant), GOLD)
    p.add(transform(box(-0.33, 0.33, 0.01, 0.045, -0.24, 0.22, 0.008), slant), CLOTH)
    for s in (-1, 1):
        p.add(transform(pillow(0.3, 0.05, 0.42, 0.5, 10, 5), slant @ move(s * 0.155, 0.055, -0.01) @ rot("Z", s * -4)), "#f0e6cc:plain")
    return p


# ---- The Hourglass Hall ----


def hourglass(name="hourglass"):
    """One of the houses' great hourglasses, 5.8 m tall: gems (in the house's
    color) instead of sand."""
    p = Piece(name, on=["ground", "wall"], smooth=42)
    place = move(0, 0, 1.05)
    p.add(transform(prismatic([(0.98, 0), (0.98, 0.3), (0.88, 0.42), (0.86, 0.56)], 8), place), TRIM)
    for y0, y1 in ((0.56, 0.8), (5.0, 5.24)):
        p.add(transform(prismatic([(0.72, y0), (0.86, y0 + 0.05), (0.86, y1 - 0.05), (0.72, y1)], 8), place), BRASS)
    post = [(0.05, 0.8), (0.09, 0.86), (0.05, 0.96), (0.045, 1.4), (0.085, 1.5), (0.05, 1.6), (0.045, 2.6), (0.09, 2.74), (0.1, 2.9), (0.09, 3.06), (0.045, 3.2), (0.05, 4.2), (0.085, 4.3), (0.045, 4.4), (0.05, 4.84), (0.09, 4.94), (0.05, 5.0)]
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        p.add(lathe(post, 8, cap=False), BRASS, place @ move(math.sin(a) * 0.86, 0, math.cos(a) * 0.86))
        p.add(ball(0.09, seg=8, rings=6), GOLD, place @ move(math.sin(a) * 0.8, 5.34, math.cos(a) * 0.8))
    p.add(transform(tube([(math.sin(TAU * i / 28) * 0.86, 2.9, math.cos(TAU * i / 28) * 0.86) for i in range(29)], 0.035, 6, caps=False), place), BRASS)
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        p.add(tube([(math.sin(a) * 0.84, 2.9, math.cos(a) * 0.84), (math.sin(a) * 0.14, 2.9, math.cos(a) * 0.14)], 0.02, 5), BRASS, place)
    p.add(transform(lathe([(0.16, 2.82), (0.18, 2.86), (0.18, 2.94), (0.16, 2.98)], 14, cap=False), place), BRASS)
    # A crown on top, in the house's color.
    p.add(transform(lathe([(0.5, 5.24), (0.46, 5.34), (0.3, 5.5), (0.12, 5.62), (0.07, 5.78), (0.12, 5.86), (0.0, 6.02)], 12, cap=False), place), "accent:metal")
    # Gems: a heap below, the rest waiting above.
    r = Rand(3)

    def gem(size):
        bm = lathe([(0, -size), (size * 0.8, -size * 0.1), (size * 0.62, size * 0.42), (0, size * 0.5)], 5, cap=False)
        shade = r(-0.45, 0.5)
        tint(bm, lambda v: shade)
        return bm

    def spread(n, inside, y_of):
        for i in range(n):
            a = i * 2.39996
            q = math.sqrt((i + 0.5) / n) * inside
            x, z = math.sin(a) * q, math.cos(a) * q
            p.add(gem(r(0.08, 0.115)), "accent:metal" if i % 4 else "accent:plain+glow", place @ move(x, y_of(q), z) @ rot("X", r(0, 360)) @ rot("Z", r(0, 360)))

    def bulb(y):  # the glass's inside at a height
        t = (y - 0.86) / 1.98 if y < 2.9 else (4.94 - y) / 1.98
        return max(0.05, 0.62 * math.sin(math.pi * min(1, max(0, t)) ** 0.72) ** 0.7)

    p.add(transform(lathe([(0.05, 0.88)] + [(bulb(y) - 0.1, y) for y in (0.95, 1.05, 1.2, 1.4)] + [(0.3, 1.62), (0.0, 1.76)], 14, cap=False), place), "accent:rock")
    spread(64, 0.54, lambda q: 1.8 - q * 0.78)
    for y in (0.99, 1.1, 1.22, 1.34, 1.46):
        for i in range(19):
            a = TAU * (i + (y * 7 % 1)) / 19
            q = bulb(y) - 0.07
            p.add(gem(r(0.085, 0.115)), "accent:metal", place @ move(math.sin(a) * q, y, math.cos(a) * q) @ rot("X", r(0, 360)))
    p.add(transform(lathe([(0.05, 3.0)] + [(bulb(y) - 0.1, y) for y in (3.1, 3.3, 3.5, 3.6)] + [(0.0, 3.58)], 14, cap=False), place), "accent:rock")
    spread(46, 0.54, lambda q: 3.66 + q * 0.12)
    for y in (3.12, 3.24, 3.36, 3.48, 3.6):
        n = 9 if y < 3.2 else 17
        for i in range(n):
            a = TAU * (i + (y * 5 % 1)) / n
            q = bulb(y) - 0.07
            p.add(gem(r(0.08, 0.11)), "accent:metal", place @ move(math.sin(a) * q, y, math.cos(a) * q) @ rot("X", r(0, 360)))
    for i in range(9):
        p.add(gem(0.035), "accent:plain+glow", place @ move(r(-0.02, 0.02), 1.95 + i * 0.12, r(-0.02, 0.02)))
    # The glass: two bulbs and the neck between them.
    glass = [(bulb(y) + 0.035, y) for y in (0.84, 0.92, 1.05, 1.25, 1.5, 1.8, 2.1, 2.35, 2.55, 2.7, 2.8)]
    p.add(transform(lathe(glass + [(0.09, 2.9)] + [(q, 5.8 - y) for q, y in reversed(glass)], 26, cap=False), place), CLEAR)
    return p


# ---- The Grand Staircase ----

STEPS, START, END, HALF_WIDE, RAIL, HIGH = 27, 1.3, 0.9, 1.1, 0.2, 1.05  # (FLIGHT in shared/src/levels/movingStairs.ts)
REACH, RISE = 13.7, 7.6


def stair_flight(name="stairFlight"):
    """A flight that swings round: it turns on (0, 0) at its foot and climbs
    toward +z."""
    p = Piece(name, on=None, smooth=38)
    run = REACH - START - END
    tread, rise = run / STEPS, RISE / STEPS
    wide = HALF_WIDE + RAIL
    side = lambda bm: transform(bm, rot("Y", -90))  # (its x becomes the way up)

    def line(z):
        return RISE * max(0, min(1, (z - START) / run))

    # The steps, with a rounded lip, and a runner up the middle.
    for i in range(STEPS):
        z, y = START + i * tread, rise * (i + 1)
        p.add(box(-wide + 0.06, wide - 0.06, y - rise, y - 0.05, z + 0.02, z + tread + 0.02), STONE)
        p.add(box(-wide + 0.06, wide - 0.06, y - 0.06, y, z - 0.035, z + tread, 0.014), SMOOTH)
        p.add(box(-0.62, 0.62, y - 0.002, y + 0.014, z - 0.045, z + tread + 0.012), CLOTH)
        p.add(box(-0.62, 0.62, y - rise, y + 0.012, z - 0.05, z - 0.03), CLOTH)
        p.add(tube([(-0.7, y - rise + 0.02, z - 0.045), (0.7, y - rise + 0.02, z - 0.045)], 0.012, 5), GOLD + "+fine")
    p.add(box(-wide + 0.06, wide - 0.06, RISE - 0.06, RISE, REACH - END - 0.02, REACH, 0.014), SMOOTH)
    p.add(box(-0.62, 0.62, RISE - 0.002, RISE + 0.014, REACH - END, REACH - 0.06), CLOTH)
    # What carries it: an arch, thick at both ends.
    n = 22
    under = [(START * 0.4 + (REACH - 0.02 - START * 0.4) * i / n, 0.0) for i in range(n + 1)]
    under = [(z, line(z) - 0.42 - 0.5 * (2 * i / n - 1) ** 2 * (1 if i > n / 2 else 0.55)) for i, (z, _) in enumerate(under)]
    top = [(REACH - 0.02, RISE - 0.05), (REACH - END, RISE - 0.05), (START, -0.05), (START * 0.4, -0.05)]
    p.add(side(prism(under + top, -wide + 0.12, wide - 0.12)), WALL)
    for s in (-1, 1):
        a, b = sorted((s * (wide - 0.13), s * wide))
        rim = [(START * 0.4, 0.05), (START - 0.1, 0.05), (START - 0.1, 0.12), (REACH - END, RISE + 0.12), (REACH - 0.02, RISE + 0.12), (REACH - 0.02, RISE - 0.42), (REACH - END, RISE - 0.42), (START + 0.2, -0.3), (START * 0.4, -0.3)]
        p.add(side(prism(rim, -b, -a, bevel=0.02)), TRIM)
        # Balusters, the handrail, posts at both ends.
        x = s * (HALF_WIDE + RAIL / 2)
        post = lathe([(0.06, 0.1), (0.06, 0.16), (0.035, 0.22), (0.068, 0.36), (0.072, 0.44), (0.032, 0.62), (0.05, 0.68), (0.036, 0.74), (0.06, HIGH - 0.13)], 7, cap=False)
        k = 26
        p.add(post, SMOOTH, *[move(x, line(START + 0.2 + (run - 0.2) * (i + 0.5) / k) + 0.02, START + 0.2 + (run - 0.2) * (i + 0.5) / k) for i in range(k)])
        rail = [(-0.1, HIGH - 0.13), (0.1, HIGH - 0.13), (0.125, HIGH - 0.07), (0.08, HIGH), (-0.08, HIGH), (-0.125, HIGH - 0.07), (-0.1, HIGH - 0.13)]
        p.add(sweep(rail, [(x, 0, START - 0.1), (x, 0.05, START + 0.1), (x, RISE, REACH - END), (x, RISE, REACH - 0.15)], up=(0, 1, 0)), TRIM)
        for y, z, big in ((0, START - 0.28, 1.15), (RISE, REACH - 0.16, 0.95)):
            at = move(x, y, z)
            p.add(cube(0.3, 0.2, 0.3, 0.02), TRIM, at)
            p.add(cube(0.24, HIGH * big, 0.24, 0.02), SMOOTH, at)
            p.add(transform(cube(0.32, 0.1, 0.32, 0.025), move(0, HIGH * big, 0)), TRIM, at)
            p.add(ball(0.14, seg=10, rings=7), GOLD, at @ move(0, HIGH * big + 0.22, 0))
    # The round foot it turns on.
    p.add(lathe([(0.0, -0.5), (0.9, -0.5), (1.32, -0.2), (1.38, -0.06), (1.36, 0.02), (1.1, 0.03), (0, 0.03)], 28, cap=False), SMOOTH)
    p.add(lathe([(1.12, 0.028), (1.12, 0.036), (0.98, 0.036), (0.98, 0.028)], 28, cap=False), GOLD)
    star = [(math.sin(TAU * i / 16) * (0.86 if i % 2 == 0 else 0.34), math.cos(TAU * i / 16) * (0.86 if i % 2 == 0 else 0.34)) for i in range(16)]
    p.add(transform(prism(star, 0, 0.012, back=False), move(0, 0.028, 0) @ rot("X", -90)), GOLD)
    return p


def stair_roof(name="stairRoof", half=12.0, y0=43.0, h=21.0):
    """The top of the Grand Staircase's tower: battlements, a turret on every
    corner, a steep roof with a lantern. (y = 0 is the ground.)"""
    p = Piece(name, on=None, smooth=32)
    loop = [(half, 0, half), (half, 0, -half), (-half, 0, -half), (-half, 0, half)]
    band = [(0, 0), (0.18, 0.12), (0.18, 0.3), (0, 0.5)]
    for y, prof in ((y0 - 0.7, [(0, 0), (0.42, 0.3), (0.42, 0.55), (0, 0.6)]), (y0 - 8.6, band), (15.0, band)):
        p.add(sweep(prof + [prof[0]], [(x, y, z) for x, _, z in loop], closed=True, up=(0, 1, 0)), TRIM)
    # The Bath Wing stands against the south side, from -1 to 11.
    p.add(sweep(band + [band[0]], [(11, 7.4, half), *[(x, 7.4, z) for x, _, z in loop], (-1, 7.4, half)], up=(0, 1, 0)), TRIM)
    # Its foot: only on the side you can see (the Schoolroom Wing's against the
    # east one), and open at its door.
    foot = [(0, 0), (0.42, 0), (0.42, 1.3), (0, 1.75), (0, 0)]
    for path in ([(-half, 0, half), (-9.75, 0, half)], [(-6.25, 0, half), (-1, 0, half)], [(11, 0, half), (half, 0, half)]):
        p.add(sweep(foot, path, up=(0, 1, 0)), WALL)
    b = arch.parapet(w=2.0)
    n = 10
    w = (2 * half - 3.0) / n
    for a in (0, 90, 180, 270):
        p.put(b, *[rot("Y", a) @ move(((i + 0.5) / n - 0.5) * n * w, y0, half) @ scale(w / 2.0, 1, 1) for i in range(n)])
    t = arch.bartizan("t", r=1.75, h=9.0, roof=9.0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.put(t, move(sx * (half - 0.1), y0 - 4.2, sz * (half - 0.1)) @ rot("Y", math.degrees(math.atan2(sx, sz))))
    # The roof: two slopes, the upper one steeper, dormers in the lower.
    prof = [(half - 0.3, y0 - 0.1), (half - 1.2, y0 + 1.6), (half * 0.62, y0 + 9.0), (2.3, y0 + h)]
    rings = [[(sx * r, y, sz * r) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for r, y in prof]
    p.add(slope_uv(fix_normals(loft(rings))), ROOF)
    for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
        p.add(tube([(sx * r, y + 0.04, sz * r) for r, y in prof[1:]], 0.16, 6), LEAD)
    d = arch.dormer(w=1.8, wall=2.0, deep=3.4)
    small = arch.dormer(w=1.1, wall=1.1, deep=2.0)
    for a in (0, 90, 180, 270):
        p.put(d, *[rot("Y", a) @ move(x, y0 + 3.0, half - 1.35) for x in (-5.2, 0, 5.2)])
        p.put(small, *[rot("Y", a) @ move(x, y0 + 10.2, half * 0.62 - 0.1) for x in (-2.4, 2.4)])
    # The lantern on top, with a light in it.
    at = move(0, y0 + h, 0)
    p.add(prismatic([(2.5, -0.3), (2.6, 0), (2.6, 0.3), (2.2, 0.5)], 8, cap=False), LEAD, at)
    p.add(slope_uv(prismatic([(1.5, 0.4), (1.5, 3.6)], 8, cap=False)), WALL, at)
    p.put(lancet(w=0.62, spring=1.7, frame=0.55), *[at @ rot("Y", 45 * i) @ move(0, 0.8, 1.5) for i in range(8)])
    p.add(cone_roof(1.6, 9.0, 8, 0.4, 3.7), ROOF, at)
    p.put(vane(2.6), at @ move(0, 12.5, 0) @ scale(1.5))
    return p


def clock_face(name="clockFace", r=3.6):
    """The great clock: a lit dial in a ring of carved stone, on a wall. (Its
    hands are drawn by the game, so they tell the time.) Origin: its middle."""
    p = Piece(name, on="wall", smooth=40)
    p.add(mould(list(reversed(circle(0, 0, r, 56))), [(-0.05, 0), (-0.05, 0.16), (0.08, 0.3), (0.22, 0.42), (0.4, 0.4), (0.52, 0.24), (0.72, 0.22), (0.78, 0)], closed=True), TRIM)
    p.add(prism(circle(0, 0, r, 56), 0.02, 0.05, back=False), "#f0dca8:plain+glow")
    for a, b, z in ((r - 0.02, r - 0.12, 0.09), (r * 0.74, r * 0.71, 0.08), (r * 0.28, r * 0.25, 0.08)):
        p.add(prism(circle(0, 0, a, 56), 0.045, z, [circle(0, 0, b, 56)], back=False), IRON)
    # Hours: the four big ones with diamonds, bars for the others; minutes.
    for i in range(60):
        m = rot("Z", -6 * i)
        if i % 5 == 0:
            big = i % 15 == 0
            w, a, b = (0.15, r * 0.76, r * 0.95) if big else (0.09, r * 0.79, r * 0.94)
            p.add(prism([(-w, a), (w, a), (w * 0.7, b), (-w * 0.7, b)], 0.045, 0.09, back=False), IRON, m)
            if big:
                p.add(prism([(0, r * 0.6), (0.14, r * 0.66), (0, r * 0.72), (-0.14, r * 0.66)], 0.045, 0.09, back=False), IRON, m)
        else:
            p.add(prism([(-0.02, r * 0.9), (0.02, r * 0.9), (0.02, r * 0.95), (-0.02, r * 0.95)], 0.045, 0.08, back=False), IRON + "+fine", m)
    # Spokes of ironwork, and carved leaves round the ring.
    for i in range(12):
        p.add(tube([(0, r * 0.27, 0.07), (r * 0.06, r * 0.48, 0.07), (0, r * 0.72, 0.07)], 0.028, 5), IRON, rot("Z", 30 * i), rot("Z", 30 * i) @ scale(-1, 1, 1))
    p.add(crocket(0.3), TRIM + "+fine", *[rot("Z", 15 * i) @ move(0, r + 0.7, 0.18) @ rot("X", -90) for i in range(24)])
    # A little gable over it.
    p.add(sweep([(0.0, 0), (0.0, 0.5), (0.2, 0.62), (0.4, 0.4), (0.4, 0), (0.0, 0)], [(-r - 1.1, r * 0.55, 0), (0, r + 2.9, 0), (r + 1.1, r * 0.55, 0)][::-1]), TRIM)
    p.put(finial(1.5), move(0, r + 3.0, 0.3))
    return p


def clock_hand(name, long, wide):
    """One hand of the great clock, pointing up from the middle."""
    p = Piece(name, on=None, smooth=40)
    p.add(prism([(-wide * 0.5, -long * 0.2), (wide * 0.5, -long * 0.2), (wide * 0.34, long * 0.62), (wide * 1.2, long * 0.7), (0, long), (-wide * 1.2, long * 0.7), (-wide * 0.34, long * 0.62)], 0.0, 0.05, bevel=0.01), "#241f2c:metal")
    p.add(prism(circle(0, 0, wide * 1.3, 16), -0.01, 0.07, bevel=0.015), GOLD)
    return p


# ---- Ravenclaw Tower ----

R, SIDES, RF, RG, RT = 9.0, 16, 44.0, 48.6, 53.6  # (RAVEN in academyPlan.ts)
FACET = 2 * R * math.tan(math.pi / SIDES)
BLUE = "accent:roof"
BRONZE = "#a8763c:metal"


def eagle_figure(mat=BRONZE, eyes="#8fd0ff:plain+glow"):
    """An eagle with its wings half open, 1.1 m tall, its claws at y = 0."""
    p = Piece("eagle", on=None, smooth=50)
    p.add(fix_normals(loft([[(math.sin(a) * w, y, z + math.cos(a) * w * 0.9) for a in (TAU * i / 12 for i in range(12))] for y, w, z in ((0.1, 0.05, -0.06), (0.22, 0.14, -0.03), (0.42, 0.19, 0.02), (0.6, 0.17, 0.04), (0.74, 0.1, 0.05), (0.84, 0.085, 0.07), (0.93, 0.07, 0.09), (0.98, 0.02, 0.09))])), mat)
    # The beak, a hook.
    p.add(tube([(0, 0.9, 0.14), (0, 0.9, 0.22), (0, 0.865, 0.265), (0, 0.82, 0.265)], [0.045, 0.036, 0.022, 0.003], 7), mat)
    for s in (-1, 1):
        p.add(ball(0.016, seg=7, rings=5), eyes, move(s * 0.058, 0.915, 0.14))
        p.add(tube([(s * 0.03, 0.945, 0.16), (s * 0.075, 0.94, 0.1)], 0.012, 4), mat)
        p.add(tube([(s * 0.07, 0.24, 0.02), (s * 0.085, 0.1, 0.06), (s * 0.085, 0.03, 0.07)], [0.06, 0.03, 0.022], 6), mat)
        for t in (-1, 0, 1):
            p.add(tube([(s * 0.085, 0.03, 0.07), (s * 0.085 + t * 0.045, 0.035, 0.14), (s * 0.085 + t * 0.055, 0.0, 0.17)], [0.018, 0.015, 0.003], 4), mat)
        # Wings: a bent arm, long feathers hanging off it.
        arm = [(s * 0.14, 0.62, 0.0), (s * 0.4, 0.86, -0.1), (s * 0.66, 0.98, -0.08)]
        p.add(tube(arm, [0.07, 0.055, 0.035], 7), mat)
        for i in range(12):
            t = i / 11
            root = Vector(arm[0]).lerp(Vector(arm[1]), t * 2) if t < 0.5 else Vector(arm[1]).lerp(Vector(arm[2]), t * 2 - 1)
            long = 0.36 + 0.42 * t
            d = Vector((s * lerp(0.12, 0.62, t ** 1.4), -1, -0.18)).normalized() * long
            p.add(tube([tuple(root), tuple(root + d * 0.6), tuple(root + d)], [0.03, 0.052, 0.008], 5, flat=0.25), mat)
            if i % 2:
                p.add(tube([tuple(root + Vector((0, 0, 0.03))), tuple(root + d * 0.3 + Vector((0, 0, 0.035))), tuple(root + d * 0.52 + Vector((0, 0, 0.02)))], [0.025, 0.045, 0.008], 5, flat=0.3), mat)
    for i in range(5):
        a = (i - 2) * 0.2
        p.add(tube([(0, 0.2, -0.08), (math.sin(a) * 0.2, 0.02, -0.16), (math.sin(a) * 0.4, -0.2, -0.2)], [0.03, 0.05, 0.012], 5, flat=0.3), mat)
    return p


def rib(w, y0, y1, z0, z1):
    """An upright strip of stone on a wall. Its ends are buried in other
    stone, so it has rings of corners a little way in from them: shade is
    worked out at the corners, and the dark ends would darken all of it."""
    ys = [y0, y0 + 0.7, (y0 + y1) / 2, y1 - 1.0, y1]
    return slope_uv(fix_normals(loft([[(-w, y, z0), (w, y, z0), (w, y, z1), (-w, y, z1)] for y in ys])))


def raven_shaft(name="ravenShaft"):
    """What dresses the tower up to the common room: a flared foot, a rib up
    every corner, bands, windows, and the brackets that carry its top."""
    p = Piece(name, on=None, smooth=30)
    p.block.append(prismatic([(R, 0), (R, RF)], SIDES))
    p.add(slope_uv(prismatic([(R + 1.5, 0), (R + 1.3, 1.2), (R + 0.5, 3.6), (R - 0.02, 6.0)], SIDES, cap=False)), WALL)
    p.add(prismatic([(R + 0.5, 3.5), (R + 0.66, 3.62), (R + 0.66, 3.84), (R + 0.3, 4.2)], SIDES, cap=False), TRIM)
    for y in (13.0, 23.0, 33.0):
        p.add(prismatic([(R - 0.02, y - 0.22), (R + 0.26, y), (R + 0.26, y + 0.2), (R - 0.02, y + 0.55)], SIDES, cap=False), TRIM)
    k = 1 / math.cos(math.pi / SIDES)
    for i in range(SIDES):
        m = rot("Y", 360 * (i + 0.5) / SIDES)
        for y0, y1, o in ((3.4, 23.2, 0.3), (23.2, 40.4, 0.17)):
            p.add(rib(0.34, y0, y1, R * k - 0.3, R * k + o), WALL, m)
            p.add(transform(prism([(0, y1), (o + 0.36, y1), (o + 0.36, y1 + 0.08), (0.2, y1 + 0.6), (0, y1 + 0.6)], -0.4, 0.4), move(0, 0, R * k - 0.3) @ rot("Y", -90)), TRIM, m)
    big = tall_window("w", 1.5, 3.4, 2, frame=0.85, transoms=())
    small = lancet(w=0.8, spring=1.9, frame=0.75)
    for i, y in ((0, 14.6), (15, 24.6), (1, 24.6), (14, 34.6), (0, 34.6), (2, 34.6), (12, 16.0), (13, 27.0), (3, 16.0), (8, 20.0), (10, 30.0), (6, 30.0), (11, 36.0), (7, 11.0), (9, 11.0)):
        p.put(big if i in (0, 14, 15, 1, 2, 12) else small, rot("Y", 360 * i / SIDES) @ move(0, y, R))
    # The top: deep brackets with little arches between them.
    per = 3
    spots = [rot("Y", 360 * i / SIDES) @ move(((q + 0.5) / per - 0.5) * FACET, RF - 0.62, R - 0.04) for i in range(SIDES) for q in range(per)]
    p.add(corbelled(0.36, 1.7, 0.86), TRIM, *spots)
    p.add(prismatic([(R - 0.02, RF - 0.66), (R + 0.86, RF - 0.62), (R + 0.98, RF - 0.5), (R + 0.98, RF - 0.24), (R + 0.5, RF + 0.02), (R - 0.02, RF + 0.1)], SIDES, cap=False), TRIM)
    # The balcony's brackets and rail, to the south-west.
    m = rot("Y", 360 * 14 / SIDES)
    p.add(corbelled(0.5, 1.7, 2.2), TRIM, *[m @ move(x, RF - 0.4, R - 0.05) for x in (-1.4, 0, 1.4)])
    p.add(box(-1.95, 1.95, RF - 0.42, RF - 0.02, R, R + 2.5, 0.05), TRIM, m)
    rail = arch.balustrade(w=1.2)
    p.put(rail, *[m @ move(x, RF, R + 2.3) for x in (-1.2, 0, 1.2)], *[m @ move(s * 1.75, RF, R + 0.9 + 1.2 * j) @ rot("Y", 90) for s in (-1, 1) for j in range(2) if R + 0.9 + 1.2 * j < R + 2.4])
    p.add(cube(0.34, 1.25, 0.34, 0.03), TRIM, *[m @ move(s * 1.75, RF, R + 2.3) for s in (-1, 1)])
    p.add(ball(0.17, seg=10, rings=6), GOLD, *[m @ move(s * 1.75, RF + 1.38, R + 2.3) for s in (-1, 1)])
    return p


def corbelled(w, h, d):
    """A bracket in two steps, for something heavy. Its top is y = 0."""
    curve = [(0, -h)] + [(d * 0.5 * (1 - math.cos(math.pi / 2 * i / 4)), -h + h * 0.52 * math.sin(math.pi / 2 * i / 4)) for i in range(1, 5)] + [(d * 0.56, -h * 0.4)]
    curve += [(d * 0.56 + d * 0.44 * (1 - math.cos(math.pi / 2 * i / 4)), -h * 0.4 + h * 0.3 * math.sin(math.pi / 2 * i / 4)) for i in range(1, 5)] + [(d, 0), (0, 0)]
    return transform(prism(curve, -w / 2, w / 2, bevel=0.015), rot("Y", -90))


def raven_top(name="ravenTop"):
    """From the common room up: bands, battlements, four hanging turrets, and a
    great blue roof, the highest thing for miles."""
    p = Piece(name, on=None, smooth=30)
    p.block.append(prismatic([(R, RF), (R, RT + 1)], SIDES))
    p.add(prismatic([(R - 0.02, RG + 4.15), (R + 0.22, RG + 4.35), (R + 0.22, RG + 4.53), (R - 0.02, RG + 4.8)], SIDES, cap=False), TRIM)
    k = 1 / math.cos(math.pi / SIDES)
    # (The band at the gallery's floor stops for the doors to the dormitories, models/dorms.py.)
    half = math.tan(math.pi / SIDES)
    for i in range(SIDES):
        if i not in (0, 12):
            p.add(fix_normals(loft([[(s * r * half, y, r) for r, y in ((R - 0.02, RG - 0.3), (R + 0.22, RG - 0.1), (R + 0.22, RG + 0.08), (R - 0.02, RG + 0.35))] for s in (-1, 1)])), TRIM, rot("Y", 360 * i / SIDES))
    for i in range(SIDES):
        m = rot("Y", 360 * (i + 0.5) / SIDES)
        p.add(rib(0.3, RF, RT + 0.3, R * k - 0.25, R * k + 0.16), WALL, m)
    top = RT + 1.0
    arch.ring_top(p, R, top, SIDES, 0.5, 0.75)
    # The roof, kicking out at its foot, gold lines up it.
    prof = [(R + 0.5, top + 0.3), (R + 0.4, top + 0.5), (R - 0.9, top + 2.6), (R * 0.62, top + 9.0), (R * 0.36, top + 15.6), (R * 0.15, top + 22.0), (0.06, top + 27.5)]
    p.add(slope_uv(prismatic(prof, SIDES, cap=False)), BLUE)
    for i in range(0, SIDES, 2):
        a = TAU * (i + 0.5) / SIDES
        p.add(tube([(math.sin(a) * r * k, y + 0.03, math.cos(a) * r * k) for r, y in prof[1:-1]], 0.09, 5), BRONZE)
    d = arch.dormer(w=1.5, wall=1.8, deep=2.8)
    s = arch.dormer(w=0.95, wall=1.0, deep=1.7)
    p.put(d, *[rot("Y", a) @ move(0, top + 3.4, R * 0.86) for a in (0, 90, 180, 270)])
    p.put(s, *[rot("Y", a) @ move(0, top + 9.6, R * 0.6) for a in (45, 135, 225, 315)])
    p.add(lathe([(0.0, 0), (0.42, 0.1), (0.3, 0.4), (0.5, 0.75), (0.3, 1.1), (0.1, 1.4), (0.06, 2.4)], 12, cap=False), GOLD, move(0, top + 26.8, 0))
    p.put(vane(2.4, "accent:plain"), move(0, top + 28.6, 0) @ scale(1.7))
    # The turrets, hung on the corners.
    t = arch.bartizan("t", r=1.45, h=5.6, roof=8.2)
    for a in (45, 135, 225, 315):
        a += 360 / SIDES / 2 * (1 if a in (45, 225) else -1)
        p.put(t, rot("Y", a) @ move(0, RG + 2.4, R + 0.7))
    # The eagle over the balcony.
    m = rot("Y", 360 * 14 / SIDES)
    p.add(corbelled(0.8, 0.9, 1.0), TRIM, m @ move(0, RF + 4.6, R - 0.05))
    p.put(eagle_figure(), m @ move(0, RF + 4.6, R + 0.5) @ scale(1.9))
    return p


def raven_turret(name="ravenTurret", r=3.7, top=49.5):
    """The stair turret at its side, from the ground to its own blue cap."""
    p = Piece(name, on=None, smooth=30)
    p.block.append(prismatic([(r, 0), (r, top)], 12))
    p.add(slope_uv(prismatic([(r + 0.7, 0), (r + 0.6, 1.0), (r, 3.0)], 12, cap=False)), WALL)
    for y in (12.0, 22.3, 31.0, 40.0):
        p.add(prismatic([(r - 0.05, y - 0.18), (r + 0.2, y), (r + 0.2, y + 0.16), (r - 0.05, y + 0.42)], 12, cap=False), TRIM)
    small = lancet(w=0.6, spring=1.5, frame=0.6)
    for i, y in ((1, 25.6), (2, 28.4), (3, 32.6), (4, 35.0), (5, 37.0), (6, 26.6), (6, 33.4), (1, 34.0), (2, 38.0), (0, 36.6), (3, 42.0), (0, 43.0), (1, 45.4), (5, 44.6), (6, 41.6), (2, 15.0), (0, 10.0), (4, 9.0)):
        p.put(small, rot("Y", 30 * i) @ move(0, y, r))
    arch.ring_top(p, r, top, 12, 0.4, 0.4)
    p.add(cone_roof(r - 0.05, 13.5, 12, 0.2, top + 0.4), BLUE)
    p.put(vane(1.8, "accent:plain"), move(0, top + 13.6, 0) @ scale(1.3))
    return p


def raven_window(name="ravenWindow", w=3.62, h=3.0):
    """A window you really can look out of: two open lights in a stone frame
    that fills the gap in the wall. (y = 0 is its sill; it faces both ways.)"""
    p = Piece(name, on=None, smooth=40)
    lw = 1.36
    low = 1.62
    holes = [pointed(lw, low, 8, 1.0, y0=0.1, cx=s * 0.75) for s in (-1, 1)]
    holes.append(foil(0, 2.52, 0.24, 4, 5, phase=math.pi / 4))
    p.add(prism([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], -0.14, 0.14, holes, bevel=0.03), SMOOTH)
    for f in (0, 180):
        m = rot("Y", f)
        for s in (-1, 1):
            p.add(transform(mould(pointed(lw, low, 8, 1.0, y0=0.1), [(-0.01, 0), (-0.01, 0.05), (0.05, 0.1), (0.1, 0.06), (0.11, 0)]), m @ move(s * 0.75, 0, 0.14)), TRIM)
        p.add(transform(lathe([(0.08, 0.08), (0.08, 0.2), (0.05, 0.28), (0.05, low - 0.18), (0.085, low), (0.085, low + 0.08)], 8), m @ move(0, 0, 0.17)), SMOOTH)
        p.add(box(-w / 2, w / 2, -0.06, 0.08, 0.1, 0.36, 0.03), TRIM, m)
    p.add(plane([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, h, 0), (-w / 2, h, 0)]), CLEAR)
    return p


def raven_door(name="ravenDoor", w=1.7, h=2.9):
    """The door to Ravenclaw's common room: no handle, no keyhole, a bronze
    eagle with a ring in its beak. (Front +z.)"""
    p = Piece(name, on=None, smooth=40)
    spring = h - arch_top(w, 0, 0.8) - 0.02
    outline = pointed(w - 0.03, spring, 10, 0.8)
    p.add(prism(outline, -0.07, 0.07, bevel=0.012), "#24386a:wood")
    # Stone in the corners over it: the arch it fits.
    corner = [(-w / 2 - 0.01, spring)] + pointed(w, spring, 10, 0.8, close=False)[: 11] + [(0, h + 0.02), (-w / 2 - 0.01, h + 0.02)]
    for f in (0, 180):
        m = rot("Y", f)
        rim = pointed(w - 0.2, spring, 10, 0.8, y0=0.1)
        p.add(transform(mould(rim, [(-0.05, 0), (-0.05, 0.02), (0.03, 0.02), (0.03, 0)]), m @ move(0, 0, 0.068)), BRONZE)
        for y in (0.5, 1.95):
            for s in (-1, 1):
                p.add(tube([(s * (w / 2 - 0.08), y, 0.08), (s * 0.4, y, 0.085), (s * 0.24, y + 0.1, 0.085), (s * 0.12, y + 0.04, 0.085)], [0.035, 0.03, 0.022, 0.03], 6, flat=0.5), BRONZE, m)
                p.add(tube([(s * 0.4, y, 0.085), (s * 0.24, y - 0.1, 0.085), (s * 0.12, y - 0.04, 0.085)], [0.03, 0.022, 0.03], 6, flat=0.5), BRONZE + "+fine", m)
    star = [(math.sin(TAU * i / 10) * (0.05 if i % 2 == 0 else 0.02), math.cos(TAU * i / 10) * (0.05 if i % 2 == 0 else 0.02)) for i in range(10)]
    r = Rand(4)
    spots = []
    for i in range(26):
        x, y = r(-0.62, 0.62), r(0.2, 2.5)
        if abs(x) < 0.34 and 1.0 < y < 1.95 or y > spring and abs(x) > 0.62 - (y - spring) * 0.75:
            continue
        spots.append(move(x, y, 0.07) @ rot("Z", r(0, 72)) @ scale(r(0.6, 1.3)))
    p.add(prism(star, 0, 0.012, back=False), "gold:metal", *spots)
    # The knocker.
    p.add(lathe([(0, 0.1), (0.1, 0.09), (0.2, 0.05), (0.26, 0.04), (0.28, 0)], 20, cap=False), BRONZE, move(0, 1.5, 0.065) @ rot("X", 90))
    p.put(eagle_figure(), move(0, 1.28, 0.1) @ scale(0.44, 0.44, 0.36))
    p.add(transform(tube([(math.sin(TAU * i / 18) * 0.085, math.cos(TAU * i / 18) * 0.085, 0) for i in range(19)], 0.014, 6, caps=False), move(0, 1.57, 0.2) @ rot("X", -14)), GOLD)
    p.corner = corner
    return p


def raven_portal(name="ravenPortal", w=1.7, h=2.9, d=1.0):
    """The stone arch round that door, both sides of the wall (its middle is
    z = 0)."""
    p = Piece(name, on=None, smooth=40)
    spring = h - arch_top(w, 0, 0.8) - 0.02
    left = [(-w / 2 - 0.01, spring)] + pointed(w, spring, 10, 0.8, close=False)[:11] + [(0, h + 0.03), (-w / 2 - 0.01, h + 0.03)]
    for flip in (1, -1):
        p.add(transform(prism(left, -d / 2, d / 2), scale(flip, 1, 1)), WALL)
    for f in (0, 180):
        p.add(transform(mould(pointed(w, spring, 10, 0.8), scaled(JAMB, 0.9)), rot("Y", f) @ move(0, 0, d / 2)), TRIM)
        p.add(transform(mould(pointed(w, spring, 10, 0.8, close=False), [(0.3, 0), (0.3, 0.2), (0.38, 0.27), (0.48, 0.2), (0.5, 0)]), rot("Y", f) @ move(0, 0, d / 2)), "accent:plain")
        p.add(ball(0.13, 0.16, 0.13, 9, 6), TRIM, rot("Y", f) @ move(0, h + 0.36, d / 2 + 0.16))
    return p


def raven_dome(name="ravenDome", r=8.02, h=4.7):
    """The common room's ceiling: a dome painted midnight blue, all stars.
    (y = 0 is where it springs from the walls. Seen from below.)"""
    p = Piece(name, on=None, smooth=60)
    k = 1 / math.cos(math.pi / SIDES)
    n = 9
    prof = [(r * math.cos(math.pi / 2 * i / n), h * math.sin(math.pi / 2 * i / n)) for i in range(n + 1)]
    inside = slope_uv(prismatic([(max(q, 0.001), y) for q, y in reversed(prof)], SIDES, cap=False))
    tint(inside, lambda co: 0.35 - 0.75 * co.y / h)
    p.add(inside, "#16224e:plain+glow")

    def on(az, el, off=0.05):  # a spot on it, facing in
        q, y = math.cos(el) * (r - off), math.sin(el) * (h - off)
        q *= math.cos(math.pi / SIDES) / math.cos(((az + math.pi / SIDES) % (TAU / SIDES)) - math.pi / SIDES)  # (it's not quite round)
        at = Vector((math.sin(az) * q, y, math.cos(az) * q))
        back = Vector((-math.sin(az) * math.cos(el) / r, -math.sin(el) / h, -math.cos(az) * math.cos(el) / r)).normalized()
        return at, Matrix.Translation(at) @ back.to_track_quat("Z", "Y").to_matrix().to_4x4()

    for i in range(SIDES):
        a = TAU * (i + 0.5) / SIDES
        p.add(tube([(math.sin(a) * q * k, y - 0.02, math.cos(a) * q * k) for q, y in prof[:-1]], 0.05, 5), BRONZE)
    p.add(prismatic([(r - 0.02, -0.35), (r - 0.2, -0.3), (r - 0.24, -0.1), (r - 0.12, 0.05), (r, 0.1)], SIDES, cap=False), BRONZE)
    p.add(ball(0.5, 0.2, 0.5, 14, 6), BRONZE, move(0, h - 0.06, 0))
    rand = Rand(12)
    star = lambda q: prism([(math.sin(TAU * i / 10) * (q if i % 2 == 0 else q * 0.4), math.cos(TAU * i / 10) * (q if i % 2 == 0 else q * 0.4)) for i in range(10)], 0, 0.01, back=False)
    spots = {0.05: [], 0.085: [], 0.13: []}
    for i in range(190):
        az, el = rand(0, TAU), math.asin(rand(0.06, 0.985))
        q = 0.05 if i % 3 else 0.085 if i % 9 else 0.13
        spots[q].append(on(az, el)[1] @ rot("Z", rand(0, 72)))
    for q, places in spots.items():
        p.add(star(q), "#ffe9b0:plain+glow", *places)
    # A few constellations, joined up in gold; and the moon.
    for c in range(7):
        az, el = TAU * (c + rand(0, 0.5)) / 7, rand(0.35, 0.95)
        last = None
        for j in range(5):
            at, m = on(az, el)
            p.add(star(0.15), "#fff4d0:plain+glow", m)
            if last is not None:
                p.add(tube([tuple(last), tuple(at)], 0.012, 4, caps=False), GOLD)
            last = at
            az += rand(-0.24, 0.24) / math.cos(el)
            el = max(0.2, min(1.25, el + rand(-0.17, 0.17)))
    at, m = on(2.6, 0.8, 0.08)
    p.add(prism([(math.cos(math.radians(a)) * 0.55, math.sin(math.radians(a)) * 0.55) for a in range(60, 301, 12)] + [(0.18 + math.cos(math.radians(a)) * 0.46, math.sin(math.radians(a)) * 0.46) for a in range(290, 69, -12)], 0, 0.02, back=False), "#fff2c8:plain+glow", m)
    return p


def star_carpet(name="starCarpet", r=4.7):
    """A round carpet the color of midnight, sprinkled with stars."""
    p = Piece(name, smooth=60)
    p.add(lathe([(r, 0), (r, 0.014), (0, 0.016)], 40, cap=False), "#1a2756:cloth")
    for a, b in ((r - 0.12, r - 0.3), (r - 0.42, r - 0.48), (1.3, 1.22)):
        p.add(lathe([(a, 0.012), (a, 0.02), (b, 0.02), (b, 0.012)], 40, cap=False), "#b8863c:cloth")
    rand = Rand(8)
    big = [(math.sin(TAU * i / 32) * (1.1 if i % 4 == 0 else 0.72 if i % 2 == 0 else 0.4), math.cos(TAU * i / 32) * (1.1 if i % 4 == 0 else 0.72 if i % 2 == 0 else 0.4)) for i in range(32)]
    flat = move(0, 0.014, 0) @ rot("X", -90)
    p.add(transform(prism(big, 0, 0.008, back=False), flat), "#c9a24a:cloth")
    star = [(math.sin(TAU * i / 10) * (0.13 if i % 2 == 0 else 0.05), math.cos(TAU * i / 10) * (0.13 if i % 2 == 0 else 0.05)) for i in range(10)]
    spots = []
    for i in range(64):
        a, q = i * 2.39996, math.sqrt(lerp(0.13, 0.76, i / 63)) * r
        spots.append(move(math.sin(a) * q, 0, math.cos(a) * q) @ flat @ rot("Z", rand(0, 72)) @ scale(rand(0.5, 1.15)))
    p.add(prism(star, 0, 0.007, back=False), "#d8c08a:cloth", *spots)
    return p


def silk(name="silk", w=0.86, h=3.9):
    """A hanging of blue silk edged with bronze, falling in folds from a rail.
    (On a wall; it hangs from y = 0.)"""
    p = Piece(name, on="wall", smooth=60)
    p.add(tube([(-w / 2 - 0.1, 0.02, 0.12), (w / 2 + 0.1, 0.02, 0.12)], 0.022, 7), BRONZE)
    p.add(ball(0.05, seg=8, rings=5), BRONZE, move(-w / 2 - 0.12, 0.02, 0.12), move(w / 2 + 0.12, 0.02, 0.12))
    n, rows = 24, 6

    def cloth(x0, x1, y0, y1, off):
        bm = new()
        v = []
        for j in range(rows + 1):
            t = lerp(y0, y1, j / rows)
            pinch = 1 - 0.18 * math.sin(math.pi * min(1, t * 1.35)) ** 2
            for i in range(n + 1):
                u = lerp(x0, x1, i / n)
                v.append((u * w * pinch, -t * h, 0.12 + math.sin(u * TAU * 3.5 + 0.6) * lerp(0.03, 0.06, t) + off))
        faces(bm, v, [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(rows) for i in range(n)])
        return bm

    p.add(cloth(-0.5, 0.5, 0, 1, 0), CLOTH)
    p.add(cloth(-0.5, 0.5, 0.94, 0.985, 0.008), "#b8863c:cloth")
    p.add(cloth(-0.5, 0.5, 0.05, 0.075, 0.008), "#b8863c:cloth")
    return p


def raven_statue(name="ravenStatue"):
    """The founder of the house, in white marble, an eagle on her wrist and a
    circlet on her brow. 3.4 m with her plinth. Front +z."""
    p = Piece(name, smooth=50)
    p.add(prismatic([(0.95, 0), (0.95, 0.18), (0.82, 0.26), (0.8, 0.8), (0.92, 0.88), (0.92, 1.0)], 8), MARBLE)
    p.add(transform(prism(rounded(0.62, 0.24, 0.04), 0, 0.03, bevel=0.01, back=False), move(0, 0.54, 0.8)), BRONZE)
    y = 1.0
    rings = []
    for h, rx, rz, fold, sway in ((0.0, 0.56, 0.52, 0.075, 0.0), (0.12, 0.5, 0.47, 0.07, 0.0), (0.55, 0.37, 0.35, 0.05, 0.02), (0.95, 0.29, 0.26, 0.03, 0.035), (1.12, 0.265, 0.22, 0.014, 0.03), (1.3, 0.215, 0.165, 0.0, 0.015), (1.46, 0.25, 0.19, 0.0, 0.0), (1.62, 0.28, 0.18, 0.0, 0.0), (1.72, 0.22, 0.14, 0.0, 0.0), (1.78, 0.085, 0.08, 0.0, 0.0), (1.9, 0.07, 0.07, 0.0, 0.0)):
        ring = []
        for i in range(36):
            a = TAU * i / 36
            k = 1 + fold * 3 * math.sin(a * 8 + h * 1.2) * (0.6 + 0.4 * math.sin(a * 3 + 1))
            ring.append((math.sin(a) * rx * k + sway, y + h, math.cos(a) * rz * k))
        rings.append(ring)
    p.add(fix_normals(loft(rings)), MARBLE)
    # A cloak falling from her shoulders.
    bm = new()
    n, rows = 16, 7
    v = []
    for j in range(rows + 1):
        t = j / rows
        for i in range(n + 1):
            a = math.pi * (0.62 + 0.76 * i / n)
            q = lerp(0.29, 0.66, t ** 0.8) * (1 + 0.07 * t * math.sin(i * 2.1))
            v.append((math.sin(a) * q, y + lerp(1.72, 0.03, t), math.cos(a) * q * 0.86))
    polys = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(rows) for i in range(n)]
    faces(bm, v, polys + [q[::-1] for q in polys])
    p.add(bm, MARBLE)
    # The head, long hair, the circlet.
    p.add(ball(0.115, 0.15, 0.13, 16, 11), MARBLE, move(0, y + 2.02, 0.02))
    p.add(tube([(0, y + 2.03, 0.135), (0, y + 1.995, 0.168), (0, y + 1.98, 0.15)], [0.012, 0.022, 0.014], 6), MARBLE)
    hair = [[(math.sin(a) * w, y + h, -0.03 + math.cos(a) * d) for a in (math.pi * (0.36 + 1.28 * i / 16) for i in range(17))] for h, w, d in ((2.18, 0.05, 0.05), (2.14, 0.125, 0.14), (2.02, 0.145, 0.16), (1.88, 0.15, 0.16), (1.7, 0.19, 0.19), (1.45, 0.2, 0.22), (1.2, 0.14, 0.24), (1.02, 0.04, 0.24))]
    p.add(fix_normals(loft(hair, closed=False, caps=False)), MARBLE)
    p.add(ball(0.13, 0.08, 0.14, 14, 6), MARBLE, move(0, y + 2.12, -0.01))
    p.add(tube([(math.sin(a) * 0.135, y + 2.09 + 0.02 * math.cos(a), 0.0 + math.cos(a) * 0.145) for a in (TAU * i / 24 for i in range(25))], 0.011, 5, caps=False), SILVER)
    for i in range(-2, 3):
        a = i * 0.24
        p.add(tube([(math.sin(a) * 0.135, y + 2.1, math.cos(a) * 0.145), (math.sin(a) * 0.14, y + 2.17 - abs(i) * 0.018, math.cos(a) * 0.14)], [0.012, 0.003], 4), SILVER)
    p.add(ball(0.024, 0.03, 0.02, 8, 6), "#6fc0ff:plain+glow", move(0, y + 2.115, 0.152))
    # One arm raised for the eagle, the other round a book.
    p.add(tube([(0.25, y + 1.62, 0), (0.42, y + 1.42, 0.12), (0.56, y + 1.62, 0.3), (0.58, y + 1.7, 0.34)], [0.085, 0.07, 0.052, 0.036], 10), MARBLE)
    p.add(ball(0.05, 0.045, 0.07, 8, 6), MARBLE, move(0.585, y + 1.72, 0.36))
    p.put(eagle_figure(MARBLE), move(0.58, y + 1.74, 0.33) @ rot("Y", -24) @ scale(0.62))
    p.add(tube([(-0.25, y + 1.62, 0), (-0.36, y + 1.36, 0.08), (-0.2, y + 1.3, 0.27), (-0.06, y + 1.31, 0.3)], [0.085, 0.07, 0.056, 0.036], 10), MARBLE)
    p.add(transform(box(-0.15, 0.15, -0.19, 0.19, -0.035, 0.035, 0.012), move(-0.12, y + 1.4, 0.3) @ rot("Y", 10) @ rot("Z", 12)), MARBLE)
    return p


# ---- Under the castle: barrels, and the kitchens ----

CASK = "#8a5c36:grain"
HEAD = "#8a5c36:wood"
HOOP = "#3c3844:metal"
BLACK = "#241f29:metal"


def staves(r, long, n=18, bulge=0.16):
    """A barrel's side, standing: every stave a flat of its own."""
    return turn_uv(prismatic([(r * (1 - bulge + bulge * math.sin(math.pi * i / 6)), long * i / 6) for i in range(7)], n, cap=False))


def hoops(r, long, n=18, bulge=0.16, where=(0.06, 0.24, 0.76, 0.94)):
    out = []
    for t in where:
        q = r * (1 - bulge + bulge * math.sin(math.pi * t))
        out.append(prismatic([(q, long * t - 0.035), (q + 0.02, long * t - 0.035), (q + 0.02, long * t + 0.035), (q, long * t + 0.035)], n, cap=False))
    return out


def tap(p, m, k=1.0):
    """A brass tap, sticking out +z."""
    p.add(tube([(0, 0, 0), (0, 0, 0.16 * k), (0, -0.08 * k, 0.2 * k)], 0.026 * k, 7), BRASS, m)
    p.add(tube([(0, 0.0, 0.12 * k), (0, 0.09 * k, 0.12 * k)], 0.016 * k, 6), BRASS, m)
    p.add(box(-0.06 * k, 0.06 * k, 0.08 * k, 0.105 * k, 0.1 * k, 0.14 * k, 0.008), BRASS, m)


def lying(p, r, long, m, back=False):
    """A cask on its side along z, its middle at m."""
    lay = m @ move(0, 0, -long / 2) @ rot("X", 90)
    p.add(staves(r, long), CASK, lay)
    for h in hoops(r, long):
        p.add(h, HOOP, lay)
    q = r * 0.84
    p.add(prism(circle(0, 0, q, 18), long / 2 - 0.09, long / 2 - 0.06), HEAD, m, *([m @ rot("Y", 180)] if back else []))
    p.add(box(-q * 0.92, q * 0.92, -0.07, 0.07, long / 2 - 0.06, long / 2 - 0.035, 0.008), CASK, m)
    tap(p, m @ move(0, -q * 0.55, long / 2 - 0.06), 1.1)
    p.add(tube([(0, r - 0.02, 0), (0, r + 0.05, 0)], 0.05, 8), CASK, m)


def cask_rack(name="caskRack", w=3.5):
    """Four casks of cider in a timber rack against a wall. Front +z."""
    p = Piece(name, smooth=18)
    r, long, d = 0.7, 1.4, 0.8
    for x in (-w / 2 + 0.09, 0, w / 2 - 0.09):
        for z in (0.2, 1.3):
            p.add(box(x - 0.08, x + 0.08, 0, 3.3, z - 0.08, z + 0.08, 0.015), OAK)
    for y in (0.18, 1.73):
        for z in (0.2, 1.3):
            p.add(box(-w / 2, w / 2, y - 0.09, y + 0.09, z - 0.1, z + 0.1, 0.015), OAK)
        for x in (-w / 4, w / 4):
            for t in (-1, 1):
                p.add(transform(prism([(0, 0), (t * 0.42, 0), (t * 0.42, 0.24)][:: t], -0.62, 0.62), move(x + t * 0.14, y + 0.09, 0.75)), OAK)
            lying(p, r, long, move(x, y + 0.09 + r + 0.02, d))
    p.add(box(-w / 2 - 0.04, w / 2 + 0.04, 3.28, 3.4, 0.08, 1.42, 0.02), OAK)
    return p


def cask(name="cask", r=0.78, long=1.6):
    """One cask in its cradle. Front +z."""
    p = Piece(name, smooth=18)
    low = 0.18
    lying(p, r, long, move(0, low + r, 0), back=True)
    curve = [(x * r, low + r - math.sqrt(max(0, 1 - x * x)) * r) for x in (0.86, 0.6, 0.3, 0, -0.3, -0.6, -0.86)]
    for z in (-0.5, 0.5):
        p.add(transform(prism([(-0.86 * r, 0), (0.86 * r, 0)] + curve, -0.07, 0.07, bevel=0.01), move(0, 0, z)), OAK)
    return p


def barrel_lid(name="barrelLid"):
    """The front of the great barrel, a door in disguise."""
    p = Piece(name, on=None, smooth=30)
    c, r = 1.275, 1.25
    p.add(prism(circle(0, c, r, 32), -0.07, 0.05, bevel=0.012), HEAD)
    for z, m in ((0.05, Matrix.Identity(4)), (0.07, rot("Y", 180))):
        p.add(prism(circle(0, c, r - 0.01, 32), z, z + 0.035, [circle(0, c, r - 0.12, 32)], back=False), CASK, m)
        p.add(box(-r * 0.93, r * 0.93, c - 0.13, c + 0.13, z, z + 0.05, 0.012), CASK, m)
        p.add(ball(0.03, 0.03, 0.02, 7, 4), HOOP, *[m @ move(x, c, z + 0.05) for x in (-1.0, -0.6, -0.2, 0.2, 0.6, 1.0)])
    tap(p, move(0, 0.55, 0.05), 2.3)
    # An apple burned into the wood.
    apple = [(0, 0.2), (0.13, 0.25), (0.25, 0.16), (0.26, -0.02), (0.15, -0.22), (0, -0.18), (-0.15, -0.22), (-0.26, -0.02), (-0.25, 0.16), (-0.13, 0.25)]
    p.add(transform(prism(ccw(apple), 0, 0.012, back=False), move(0, c + 0.58, 0.05)), "#3a2414:grain")
    p.add(tube([(0, c + 0.78, 0.055), (0.05, c + 0.92, 0.055)], 0.02, 5), "#3a2414:grain")
    return p


def big_barrel(name="bigBarrel"):
    """The great barrel at the end of the cider cellar: its last meter sticks
    out of the wall (z = 0), and it's hollow all the way through."""
    p = Piece(name, on=None, smooth=18)
    c = 1.275
    n = 26
    lay = move(0, c, 0) @ rot("X", 90)
    p.add(turn_uv(prismatic([(1.27, -0.5), (1.27, 1.1), (1.4, 1.1), (1.44, 0.6), (1.46, -0.1)], n, cap=False)), CASK, lay)
    for y, q in ((1.0, 1.41), (0.55, 1.445), (0.1, 1.455)):
        p.add(prismatic([(q - 0.01, y - 0.06), (q + 0.025, y - 0.06), (q + 0.025, y + 0.06), (q - 0.01, y + 0.06)], n, cap=False), HOOP, lay)
    for t in (-1, 1):
        p.add(transform(prism([(0, 0), (t * 0.75, 0), (t * 0.75, 0.62), (t * 0.5, 0.34)][:: t], 0.2, 0.9, bevel=0.015), move(t * 0.72, 0, 0)), OAK)
    return p


def pot(r, h, lid=True):
    out = [(0, 0), (r * 0.92, 0), (r, 0.02), (r, h), (r * 1.06, h + 0.01), (r * 1.06, h + 0.025), (r * 0.96, h + 0.03)]
    out += [(r * 0.7, h + 0.06), (0.03, h + 0.09), (0.022, h + 0.12), (0.045, h + 0.14), (0, h + 0.16)] if lid else [(r * 0.94, 0.06), (0, 0.05)]
    return lathe(out, 14, cap=False)


def kitchen_range(name="kitchenRange", w=3.4, d=1.05):
    """A great black range: fire behind its bars, copper pots on top, a copper
    hood over it. On a wall; front +z; its flue reaches 5.4 m."""
    p = Piece(name, on=["ground", "wall"], smooth=40)
    p.add(box(-w / 2, w / 2, 0.13, 0.9, 0.02, d - 0.1, 0.02), BLACK)
    p.add(box(-w / 2 - 0.05, w / 2 + 0.05, 0.9, 0.98, 0, d, 0.018), BLACK)
    for x in (-w / 2 + 0.15, w / 2 - 0.15):
        for z in (0.2, d - 0.25):
            p.add(ball(0.09, 0.08, 0.09, 8, 5), BLACK, move(x, 0.07, z))
    f = d - 0.1
    for x in (-1.12, 1.12):
        p.add(box(x - 0.44, x + 0.44, 0.24, 0.8, f - 0.02, f + 0.035, 0.014), BLACK)
        p.add(prism([(x - 0.36, 0.32), (x + 0.36, 0.32), (x + 0.36, 0.72), (x - 0.36, 0.72)], f + 0.03, f + 0.05, [[(x - 0.33, 0.35), (x - 0.33, 0.69), (x + 0.33, 0.69), (x + 0.33, 0.35)]], back=False), BRASS)
        p.add(tube([(x - 0.24, 0.62, f + 0.1), (x + 0.24, 0.62, f + 0.1)], 0.016, 6), BRASS)
        p.add(lathe([(0, 0), (0.05, 0.01), (0.05, 0.02), (0, 0.03)], 10, cap=False), BRASS, move(x, 0.46, f + 0.03) @ rot("X", 90))
    p.add(box(-0.5, 0.5, 0.2, 0.82, f - 0.02, f + 0.02, 0.012), BLACK)
    p.add(plane([(-0.42, 0.26, f + 0.024), (0.42, 0.26, f + 0.024), (0.42, 0.76, f + 0.024), (-0.42, 0.76, f + 0.024)]), "#ff8a2a:plain+glow")
    p.add(ball(0.09, 0.07, 0.03, 7, 5), "#5a1c0c:rock", *[move(x, 0.31 + (i % 2) * 0.05, f + 0.03) for i, x in enumerate((-0.33, -0.2, -0.06, 0.08, 0.21, 0.34))])
    for i in range(8):
        p.add(tube([(-0.4 + i * 0.114, 0.24, f + 0.07), (-0.4 + i * 0.114, 0.78, f + 0.07)], 0.014, 5), BLACK)
    p.add(tube([(-w / 2 + 0.05, 0.9, d + 0.07), (w / 2 - 0.05, 0.9, d + 0.07)], 0.02, 7), BRASS)
    for x in (-w / 2 + 0.1, -0.55, 0.55, w / 2 - 0.1):
        p.add(tube([(x, 0.93, d - 0.02), (x, 0.9, d + 0.07)], 0.014, 5), BRASS)
    # Tiles behind it, a shelf of jars; the hood and its flue.
    p.add(box(-w / 2, w / 2, 0.98, 2.3, 0, 0.05), "#d8d2c4:slab")
    p.add(box(-w / 2 + 0.1, w / 2 - 0.1, 1.86, 1.9, 0.05, 0.27, 0.01), OAK)
    r = Rand(3)
    for i in range(15):
        x = -w / 2 + 0.28 + i * (w - 0.56) / 14
        h, q = r(0.1, 0.19), r(0.045, 0.07)
        p.add(lathe([(0, 0), (q, 0), (q, h), (q * 0.7, h + 0.02), (q * 0.75, h + 0.05), (0, h + 0.055)], 8, cap=False), ("#c9b07a:plain", "#8a3a22:plain", "#5a7a3a:plain", "#d8d2c4:plain", "#b8863c:plain")[int(r(0, 4.99))], move(x, 1.9, 0.16))
    p.add(transform(prism([(0, 2.35), (d + 0.12, 2.35), (d + 0.12, 2.55), (0.55, 3.5), (0, 3.5)], -w / 2 - 0.1, w / 2 + 0.1, bevel=0.015), rot("Y", -90)), COPPER)
    p.add(box(-w / 2 - 0.13, w / 2 + 0.13, 2.33, 2.42, 0, d + 0.15, 0.015), BRASS)
    p.add(box(-0.45, 0.45, 3.48, 5.4, 0, 0.5, 0.02), "wall:brick")
    for i, (kind, x) in enumerate((("ladle", -1.3), ("ladle", -1.12), ("pan", -0.85), ("pan", -0.5), ("ladle", 0.4), ("pan", 0.7), ("pan", 1.05), ("ladle", 1.35))):
        y, z = 2.3, d + 0.1
        long = 0.34 if kind == "ladle" else 0.24
        p.add(tube([(x, y, z), (x, y - long, z)], 0.011, 5), IRON)
        if kind == "ladle":
            p.add(ball(0.06, 0.05, 0.055, 9, 6), COPPER, move(x, y - long - 0.03, z + 0.03))
        else:
            p.add(lathe([(0, 0.0), (0.12, 0.0), (0.14, 0.05), (0.13, 0.05), (0.11, 0.012), (0, 0.012)], 14, cap=False), COPPER, move(x, y - long - 0.13, z) @ rot("X", 90))
    for x, q, h, lid, mat in ((-1.25, 0.2, 0.26, True, COPPER), (-0.72, 0.15, 0.18, True, COPPER), (-0.05, 0.26, 0.38, True, "#6a6674:metal"), (0.6, 0.16, 0.12, False, BLACK), (1.2, 0.22, 0.22, True, COPPER)):
        m = move(x, 0.98, 0.48)
        p.add(pot(q, h, lid), mat, m)
        for t in (-1, 1):
            p.add(tube([(t * q, h * 0.7, -0.05), (t * (q + 0.05), h * 0.7, 0), (t * q, h * 0.7, 0.05)], 0.012, 5), mat, m)
    return p


def pan_rack(name="panRack"):
    """Copper pans hanging from an iron frame, from the ceiling (y = 0)."""
    p = Piece(name, on="ceiling", smooth=40)
    y = -2.0
    loop = [(math.cos(a) * 1.35, y, math.sin(a) * 0.5) for a in (TAU * i / 28 for i in range(29))]
    p.add(tube(loop, 0.024, 6, caps=False), IRON)
    p.add(tube([(-1.35, y, 0), (1.35, y, 0)], 0.02, 6), IRON)
    for x in (-0.9, 0.9):
        for z in (-0.36, 0.36):
            p.add(tube([(x, y, z), (x * 0.75, 0, 0)], 0.01, 4), IRON)
    r = Rand(6)
    for i in range(15):
        a = TAU * i / 15 + 0.1
        x, z = math.cos(a) * 1.35, math.sin(a) * 0.5
        turn = math.degrees(-a) + 90 + r(-20, 20)
        m = move(x, y, z) @ rot("Y", turn)
        q = r(0.1, 0.2)
        long = r(0.16, 0.26)
        p.add(tube([(0, 0.04, 0), (0, -long, 0)], 0.011, 5), IRON, m)
        if i % 4 == 3:
            p.add(ball(q * 0.5, q * 0.42, q * 0.45, 9, 6), COPPER, m @ move(0, -long - 0.03, 0))
        else:
            deep = q * r(0.4, 0.95)
            p.add(lathe([(0, 0), (q * 0.88, 0), (q, 0.02), (q, deep), (q * 0.93, deep), (q * 0.9, 0.02), (0, 0.015)], 14, cap=False), COPPER if i % 5 else BLACK, m @ move(0, -long - q, -deep / 2) @ rot("X", 90))
    return p


def dresser(name="dresser", w=2.4, h=3.2):
    """A kitchen dresser full of plates and jugs. On a wall; front +z."""
    p = Piece(name, on=["ground", "wall"], smooth=40)
    d = 0.56
    p.add(box(-w / 2, w / 2, 0.08, 0.94, 0, d - 0.04, 0.01), OAK)
    p.add(box(-w / 2 - 0.04, w / 2 + 0.04, 0.94, 1.0, 0, d, 0.012), OAK)
    p.add(box(-w / 2 + 0.05, w / 2 - 0.05, 0, 0.09, 0, d - 0.09), OAK)
    for i in range(3):
        x = (i - 1) * w / 3
        for y0, y1 in ((0.14, 0.62), (0.68, 0.88)):
            p.add(box(x - w / 6 + 0.05, x + w / 6 - 0.05, y0, y1, d - 0.05, d - 0.015, 0.012), OAK)
            p.add(ball(0.024, seg=8, rings=5), BRASS, move(x + (w / 6 - 0.12 if y0 < 0.5 else 0), (y0 + y1) / 2, d))
    p.add(box(-w / 2, w / 2, 1.0, h - 0.1, 0, 0.03), "wood:wood")
    for x in (-w / 2, w / 2 - 0.05):
        p.add(box(x, x + 0.05, 1.0, h - 0.1, 0, 0.34, 0.01), OAK)
    p.add(box(-w / 2 - 0.08, w / 2 + 0.08, h - 0.12, h, 0, 0.42, 0.02), OAK)
    r = Rand(11)
    for j, y in enumerate((1.5, 2.05, 2.58)):
        p.add(box(-w / 2 + 0.05, w / 2 - 0.05, y - 0.035, y, 0.03, 0.32, 0.006), OAK)
        p.add(box(-w / 2 + 0.05, w / 2 - 0.05, y + 0.1, y + 0.12, 0.1, 0.12), OAK)
        n = 6
        for i in range(n):
            x = (i + 0.5) / n * (w - 0.24) - (w - 0.24) / 2
            if (i + j) % 4 == 3:
                q = r(0.075, 0.1)
                p.add(lathe([(0, 0), (q * 0.7, 0), (q, 0.08), (q * 0.9, 0.18), (q * 0.55, 0.24), (q * 0.65, 0.29), (q * 0.55, 0.29), (0, 0.2)], 12, cap=False), ("#3a5a9e:plain", "#e8e4dc:plain", COPPER)[(i + j) % 3], move(x, y, 0.2))
            else:
                q = r(0.15, 0.185)
                m = move(x, y + q * 0.98, 0.09) @ rot("X", 80)
                p.add(lathe([(0, 0.0), (q * 0.6, 0.0), (q, 0.02), (q * 0.98, 0.028), (q * 0.6, 0.012), (0, 0.012)], 18, cap=False), "#e8e4dc:plain" if (i + j) % 2 else "#cfd8e8:plain", m)
                p.add(lathe([(q * 0.86, 0.0235), (q * 0.8, 0.0195), (q * 0.79, 0.022), (q * 0.86, 0.027)], 18, cap=False), "#3a5a9e:plain+fine", m)
    for i in range(7):
        x = (i - 3) * (w - 0.4) / 6.4
        q = 0.045
        p.add(lathe([(0, 0), (q * 0.7, 0), (q, 0.03), (q, 0.085), (q * 0.9, 0.085), (0, 0.02)], 9, cap=False), "#e8e4dc:plain", move(x, 1.32, 0.24) @ rot("Z", 65))
    # On its top: bread, a jug, a stack of bowls.
    p.put(dish("bread", 0.2), move(-0.7, 1.0, 0.28))
    p.put(dish("jug", 0.1), move(0.1, 1.0, 0.3))
    for i in range(4):
        p.add(lathe([(0, 0), (0.07, 0), (0.13, 0.07), (0.12, 0.07), (0, 0.02)], 14, cap=False), "#cfd8e8:plain", move(0.75, 1.0 + i * 0.03, 0.28))
    return p


def sacks(name="larderSacks"):
    """Flour, three sacks of it, one open. Against a wall."""
    p = Piece(name, smooth=60)
    for x, z, k, turn, open_ in ((-0.42, 0.05, 1.0, 10, False), (0.42, 0.0, 0.92, -25, False), (0.05, 0.5, 0.84, 40, True)):
        m = move(x, 0, z) @ rot("Y", turn) @ scale(k)
        prof = [(0.3, 0), (0.36, 0.08), (0.37, 0.4), (0.33, 0.72)] + ([(0.36, 0.84), (0.39, 0.86), (0.35, 0.84), (0.31, 0.74), (0, 0.72)] if open_ else [(0.2, 0.86), (0.09, 0.93), (0.15, 1.02), (0.2, 1.06), (0.1, 1.03), (0, 1.0)])
        bm = lathe(prof, 14, cap=False, sz=0.8)
        displace(bm, lambda co, n: 0.05 * noise.noise(co * 3.2 + Vector((x * 9, 0, z * 5))))
        p.add(bm, "#c9b48c:cloth", m)
        if open_:
            p.add(ball(0.3, 0.09, 0.24, 12, 6), "#f4efe2:plain", m @ move(0, 0.72, 0))
        else:
            p.add(lathe([(0.1, 0.9), (0.12, 0.925), (0.1, 0.95)], 10, cap=False, sz=0.8), "#7a5a34:plain", m)
    return p


def crate(name="larderCrate", what="apples", seed=1):
    """A slatted box of something good."""
    p = Piece(name, smooth=45)
    w, d, h = 0.95, 0.66, 0.44
    for y in (0.03, 0.17, 0.31):
        for z in (-d / 2, d / 2 - 0.025):
            p.add(box(-w / 2, w / 2, y, y + 0.11, z, z + 0.025, 0.006), "wood:grain")
        for x in (-w / 2, w / 2 - 0.025):
            p.add(box(x, x + 0.025, y, y + 0.11, -d / 2 + 0.025, d / 2 - 0.025, 0.006), "wood:grain")
    for x in (-w / 2 + 0.05, w / 2 - 0.05):
        for z in (-d / 2 + 0.05, d / 2 - 0.05):
            p.add(box(x - 0.025, x + 0.025, 0, h, z - 0.025, z + 0.025), OAK)
    p.add(box(-w / 2 + 0.03, w / 2 - 0.03, 0.02, 0.24, -d / 2 + 0.03, d / 2 - 0.03), DARK)
    r = Rand(seed)
    if what == "apples":
        for i in range(26):
            x, z = r(-0.37, 0.37), r(-0.23, 0.23)
            q = r(0.055, 0.07)
            p.add(ball(q, q * 0.9, q, 8, 6), ("#b8281e:plain", "#c8462a:plain", "#9ab03a:plain")[i % 3], move(x, 0.28 + 0.12 * (1 - (x / 0.42) ** 2) * (1 - (z / 0.3) ** 2) + r(0, 0.03), z))
    elif what == "roots":
        for i in range(17):
            m = move(r(-0.3, 0.3), 0.34 + r(0, 0.1), r(-0.2, 0.2)) @ rot("Y", r(0, 360)) @ rot("Z", 80 + r(-14, 14))
            if i % 3:
                p.add(turned([(0, -0.2), (0.012, -0.16), (0.035, 0.0), (0.045, 0.1), (0.02, 0.13), (0, 0.13)], 7), "#e07a22:plain", m)
                p.add(tube([(0, 0.12, 0), (0.02, 0.22, 0.01), (0.05, 0.3, 0)], [0.012, 0.02, 0.006], 4), "#4f8a3a:leaf", m)
            else:
                p.add(ball(0.075, 0.07, 0.075, 8, 6), "#7a2a4e:plain", m)
    else:
        for i in range(6):
            x, z = (i % 3 - 1) * 0.28, (i // 3 - 0.5) * 0.29
            m = move(x, 0.38 + r(0, 0.05), z) @ rot("Y", r(0, 360))
            p.add(ball(0.13, 0.12, 0.13, 10, 7), "#8fb06a:leaf", m)
            for j in range(5):
                p.add(ball(0.1, 0.075, 0.03, 7, 5), "#6f9a4e:leaf", m @ rot("Y", 72 * j) @ rot("X", -20) @ move(0, 0, 0.115))
    return p


def larder_pole(name="larderPole", w=2.6):
    """Hams, strings of onions and sausages, bunches of herbs, hanging from a
    pole under the ceiling (y = 0)."""
    p = Piece(name, on=None, smooth=55)
    y = -0.75
    p.add(tube([(-w / 2, y, 0), (w / 2, y, 0)], 0.032, 7), OAK)
    for x in (-w / 2 + 0.15, w / 2 - 0.15):
        p.add(tube([(x, 0, 0), (x, y - 0.03, 0)], 0.014, 5), IRON)
    r = Rand(5)
    for i, kind in enumerate(("ham", "onions", "herbs", "sausages", "ham", "herbs", "onions", "ham", "sausages")):
        x = (i - 4) * (w - 0.5) / 8
        m = move(x, y, 0) @ rot("Y", r(0, 180))
        if kind == "ham":
            p.add(tube([(0, 0, 0), (0, -0.14, 0)], 0.007, 4), LINEN, m)
            p.add(turned([(0, -0.68), (0.09, -0.65), (0.14, -0.54), (0.13, -0.4), (0.07, -0.26), (0.03, -0.17), (0.035, -0.13), (0, -0.12)], 11), "#8a3f2a:plain", m)
            p.add(ball(0.1, 0.035, 0.1, 9, 4), "#e8cdb0:plain", m @ move(0, -0.665, 0))
        elif kind == "onions":
            p.add(tube([(0, 0, 0), (0, -0.75, 0)], 0.01, 4), "#c9b07a:plain", m)
            for j in range(9):
                a = j * 2.4
                p.add(ball(0.05, 0.047, 0.05, 8, 5), "#b8702e:plain" if j % 4 else "#f0e8d8:plain", m @ move(math.cos(a) * 0.045, -0.14 - j * 0.07, math.sin(a) * 0.045))
        elif kind == "sausages":
            for t in (-1, 1):
                for j in range(4):
                    p.add(tube([(t * 0.05, -0.02 - j * 0.17, 0), (t * 0.075, -0.09 - j * 0.17, 0), (t * 0.05, -0.17 - j * 0.17, 0)], [0.012, 0.034, 0.012], 7), "#7a2e22:plain", m)
        else:
            for j in range(16):
                a = j * 2.4
                q = r(0.02, 0.1)
                p.add(tube([(0, -0.02, 0), (math.cos(a) * q, -0.3, math.sin(a) * q), (math.cos(a) * q * 1.5, -r(0.42, 0.56), math.sin(a) * q * 1.5)], [0.006, 0.02, 0.004], 4), "#5a7a3a:leaf" if j % 3 else "#8a7aa0:leaf", m)
    return p


def prep_table(name, seed, w=3.4, d=1.35):
    """A scrubbed kitchen table with a feast halfway made on it."""
    p = Piece(name, smooth=42)
    h = 0.92
    p.add(box(-w / 2, w / 2, h - 0.12, h, -d / 2, d / 2, 0.02), "#a87a4e:grain")
    p.add(box(-w / 2 + 0.14, w / 2 - 0.14, h - 0.26, h - 0.12, -d / 2 + 0.14, d / 2 - 0.14), OAK)
    for x in (-w / 2 + 0.2, w / 2 - 0.2):
        for z in (-d / 2 + 0.2, d / 2 - 0.2):
            p.add(turned([(0.05, 0), (0.07, 0.06), (0.05, 0.14), (0.085, 0.34), (0.06, 0.5), (0.085, 0.58), (0.085, h - 0.2)], 9), OAK, move(x, 0, z))
    p.add(box(-w / 2 + 0.25, w / 2 - 0.25, 0.16, 0.2, -d / 2 + 0.25, d / 2 - 0.25, 0.008), OAK)
    r = Rand(seed)
    # On the shelf below: pots and baskets.
    for i in range(5):
        x = (i - 2) * 0.6 + r(-0.05, 0.05)
        q = r(0.15, 0.22)
        p.add(pot(q, r(0.16, 0.28), i % 2 == 0), (COPPER, BLACK, "#d8d2c4:plain")[int(r(0, 2.99))], move(x, 0.2, r(-0.12, 0.12)))
    def flour(x, z, k):
        p.add(lathe([(0.34 * k, 0), (0.2 * k, 0.012), (0, 0.016)], 14, cap=False), "#f4efe2:plain", move(x, h, z))
    if seed % 2:
        flour(-1.0, 0.1, 1.2)
        p.add(ball(0.2, 0.1, 0.17, 12, 7), "#ecd9ae:plain", move(-1.05, h + 0.07, 0.15))
        p.add(transform(turned([(0.022, -0.3), (0.03, -0.24), (0.022, -0.2), (0.05, -0.18), (0.05, 0.18), (0.022, 0.2), (0.03, 0.24), (0.022, 0.3)], 9), move(-0.65, h + 0.05, -0.2) @ rot("Y", 30) @ rot("Z", 90)), "#b98a5a:grain")
        for i in range(8):
            p.add(ball(0.055, 0.035, 0.055, 8, 5), "#ecd9ae:plain", move(-0.1 + (i % 4) * 0.14, h + 0.045, -0.3 + (i // 4) * 0.15))
        p.add(box(-0.2, 0.42, h, h + 0.015, -0.42, -0.02, 0.004), BLACK)
        p.put(dish("pie", 0.2), move(0.95, h, 0.25))
        p.put(dish("pie", 0.17), move(1.35, h, -0.2))
        p.put(dish("pumpkin", 0.2), move(0.45, h, 0.32))
        p.add(lathe([(0, 0), (0.1, 0), (0.2, 0.13), (0.21, 0.15), (0.19, 0.14), (0, 0.05)], 16, cap=False), "#e8e4dc:plain", move(0.85, h, -0.28))
    else:
        p.add(box(-1.45, -0.75, h, h + 0.03, -0.25, 0.22, 0.008), "#c99a66:grain")
        for i in range(7):
            p.add(lathe([(0, 0), (0.035, 0), (0.035, 0.012), (0, 0.012)], 9, cap=False), "#e07a22:plain", move(-1.3 + i * 0.055, h + 0.03, 0.05 + (i % 3) * 0.05))
        p.add(turned([(0, -0.16), (0.012, -0.13), (0.035, 0.0), (0.04, 0.08), (0, 0.1)], 7), "#e07a22:plain", move(-0.92, h + 0.065, 0.05) @ rot("Z", 88))
        p.add(prism([(0, 0), (0.26, 0), (0.26, 0.03), (0.2, 0.055), (0, 0.055)], 0, 0.004), "#c9ccd8:metal", move(-1.2, h + 0.035, -0.08) @ rot("X", -84))
        p.add(box(-1.32, -1.2, h + 0.03, h + 0.055, -0.13, -0.1, 0.006), "#4e3322:grain")
        p.put(dish("roast", 0.24), move(-0.25, h, 0.1))
        p.put(dish("bread", 0.22), move(0.4, h, -0.25))
        p.put(dish("bread", 0.2), move(0.55, h, 0.22))
        for i in range(6):
            p.add(lathe([(0, 0), (0.09, 0), (0.15, 0.012), (0.15, 0.018), (0, 0.012)], 16, cap=False), GOLD, move(1.1, h + i * 0.018, 0.2))
        p.put(dish("fruit", 0.2), move(1.3, h, -0.28))
        p.put(dish("jug", 0.1), move(0.95, h, -0.3))
    return p


# ---- The Thumping Willow ----

W_IN, W_OUT, W_DOOR = 2.05, 2.8, 2.9  # (WILLOW in academyCellars.ts)
GAP = math.radians(17)
WHERE = (W_IN + W_OUT) / 2  # the middle of its door


def willow_r(a, y):
    """How far out its bark is, that way (a: from +z) and that high."""
    front = math.exp(-((math.atan2(math.sin(a), math.cos(a)) / 0.42) ** 2))
    t = max(0, min(1, (y - 2.6) / 3.8))
    t = t * t * (3 - 2 * t)
    flare = 0.95 * math.exp(-max(0, y) / 0.6) * (0.55 + 0.45 * math.sin(a * 5 + 0.8)) * (1 - front)
    folds = 0.13 * math.sin(a * 7 + 0.9 * math.sin(y * 0.8)) + 0.07 * math.sin(a * 13 + y * 0.9 + 1)
    knobs = 0.75 * max(0, noise.noise(Vector((math.sin(a) * 1.5, y * 0.5, math.cos(a) * 1.5))) - 0.08) * (1 - front)
    return W_OUT - 0.06 - 1.0 * t + flare + folds * (1 - 0.4 * front) + knobs


def strand(bm, start, out, reach, long, r, size, step):
    """A long thin branch that hangs down, narrow leaves all along it."""
    start, out = Vector(start), Vector(out)
    n = max(3, int((reach + long) / step))
    path = [start + out * reach * (1 - (1 - t) ** 2) + Vector((0, -long * t ** 1.7, 0)) for t in (i / n for i in range(n + 1))]
    side = Vector((-out.z, 0, out.x)).normalized()
    face = Vector((out.x, 0.25, out.z)).normalized()
    for i in range(1, n + 1):
        t = i / n
        d = (path[i] - path[i - 1]).normalized()
        for s in (-1, 1):
            nature.leaf_shape(bm, path[i - 1].lerp(path[i], r(0, 1)), (face + side * s * 0.6 + Vector((r(-0.3, 0.3), r(-0.2, 0.2), r(-0.3, 0.3)))).normalized(), d + side * s * r(0.25, 0.6), size * r(0.8, 1.25), 0.17, -0.12 + 0.2 * (1 - t) + r(-0.1, 0.1), sway=0.3 + 1.5 * t)
        # The twig itself, from leaf to leaf.
        nature.leaf_shape(bm, path[i - 1], face, path[i] - path[i - 1], (path[i] - path[i - 1]).length * 1.05, 0.035, -0.45, fold=0, sway=0.3 + 1.5 * t)


def willow(name="willow"):
    """A huge old willow with a temper, fat as a tower and hollow: its door
    faces +z. (0, 0, 0): the middle of its trunk."""
    p = Piece(name, smooth=65)
    r = Rand(17)
    cols = [GAP + (TAU - 2 * GAP) * i / 44 for i in range(45)] + [TAU - GAP + 2 * GAP * k / 4 for k in (1, 2, 3)]
    m = len(cols)
    arch_y = {0: 2.3, 44: 2.3, 45: 2.72, 46: W_DOOR, 47: 2.72, 1: 2.7, 43: 2.7}
    ys = [-0.2, 0.15, 0.55, 1.0, 1.5, 2.0, None, 3.5, 4.1, 4.8, 5.5, 6.2, 6.8]
    k_arch = ys.index(None)
    outer, inner = [], []
    for y in ys:
        for i, a in enumerate(cols):
            h = arch_y.get(i, W_DOOR) if y is None else y
            q = willow_r(a, h) * (1 if h < 6.5 else 0.8)
            outer.append((math.sin(a) * q, h, math.cos(a) * q))
    n_in = 6
    ins = ys[:k_arch + 1] + [3.4, 3.85, 4.1]
    for y, q in zip(ins, [W_IN] * (k_arch + 1) + [1.85, 1.1, 0.3]):
        for i, a in enumerate(cols):
            h = arch_y.get(i, W_DOOR) if y is None else y
            w = q + 0.05 * noise.noise(Vector((math.sin(a) * 2, h, math.cos(a) * 2)))
            inner.append((math.sin(a) * w, h, math.cos(a) * w))
    ring = lambda j, i: j * m + i % m
    faces_out, faces_in = [], []
    for j in range(len(ys) - 1):
        for i in range(m if j >= k_arch else 44):
            faces_out.append((ring(j, i), ring(j, i + 1), ring(j + 1, i + 1), ring(j + 1, i)))
    top = len(outer)
    outer.append((0, 7.4, 0))
    faces_out += [(ring(len(ys) - 1, i), ring(len(ys) - 1, i + 1), top) for i in range(m)]
    for j in range(len(ins) - 1):
        for i in range(m if j >= k_arch else 44):
            faces_in.append((ring(j, i + 1), ring(j, i), ring(j + 1, i), ring(j + 1, i + 1)))
    bm = new()
    faces(bm, outer, faces_out)
    p.add(bm, nature.BARK)
    bm = new()
    faces(bm, inner, faces_in)
    p.add(bm, "#8a6640:bark")
    # Round the door: the thickness of the wood.
    bm = new()
    edge = [(j, 0) for j in range(k_arch)] + [(k_arch, i) for i in (0, 47, 46, 45, 44)] + [(j, 44) for j in reversed(range(k_arch))]
    v = [outer[ring(j, i)] for j, i in edge] + [inner[ring(j, i)] for j, i in edge]
    e = len(edge)
    faces(bm, v, [(i, i + 1, e + i + 1, e + i) for i in range(e - 1)])
    p.add(bm, "#7a5636:bark")
    # Mushrooms that light the inside, and the knot that opens it outside.
    for a, y, k in ((1.2, 1.1, 1), (1.35, 1.35, 0.7), (2.4, 1.7, 1.1), (3.5, 0.9, 0.9), (3.7, 1.15, 0.6), (4.6, 1.6, 1.0), (4.8, 1.95, 0.7), (5.3, 0.8, 0.8)):
        p.add(lathe([(0, 0.05), (0.09, 0.035), (0.14, 0.0), (0.1, -0.012), (0, -0.01)], 10, cap=False), "#9af0b0:plain+glow", move(math.sin(a) * 1.98, y, math.cos(a) * 1.98) @ scale(k * 1.3))
    at = Matrix.Translation((math.sin(0.42) * willow_r(0.42, 1.3), 1.3, math.cos(0.42) * willow_r(0.42, 1.3))) @ rot("Y", 24)
    p.add(transform(lathe([(0.2, -0.05), (0.19, 0.05), (0.12, 0.08), (0.09, 0.03), (0.05, 0.05), (0, 0.055)], 12, cap=False), at @ rot("X", 90)), "#9a7448:bark")
    # Roots, writhing out of the ground.
    for i in range(9):
        a = 0.62 + i * (TAU - 1.24) / 8 + r(-0.12, 0.12)
        d = Vector((math.sin(a), 0, math.cos(a)))
        t = Vector((d.z, 0, -d.x)) * r(-0.7, 0.7)
        nature.limb(p, [d * 2.5 + Vector((0, 0.6, 0)), d * 3.4 + t * 0.3 + Vector((0, 0.24, 0)), d * r(4.2, 4.9) + t + Vector((0, 0.05, 0)), d * r(5.3, 6.2) + t * 1.8 + Vector((0, -0.2, 0))], [0.4, 0.3, 0.19, 0.06], 7, 0.3, i)
    # Its limbs: thick, crooked, every one ending in a knotted fist.
    leaves, extra = new(), new()
    far = is_far()
    fists = []
    for i in range(10):
        a = TAU * i / 8 + r(-0.16, 0.16) if i < 8 else TAU * (i - 8) / 2 + 0.9
        up = i >= 8
        d = Vector((math.sin(a), 0, math.cos(a)))
        side = Vector((d.z, 0, -d.x)) * r(-0.9, 0.9)
        y = r(9.0, 10.6) + (2.4 if up else 0)
        o = r(3.6, 4.7) * (0.36 if up else 1)
        end = d * o + side + Vector((0, y, 0))
        nature.limb(p, [d * 0.9 + Vector((0, 5.6, 0)), d * (1.0 if up else 2.3) + side * -0.4 + Vector((0, 7.2 + (0.7 if up else r(-0.3, 0.3)), 0)), d * o * 0.78 + side * 0.9 + Vector((0, y - 1.5, 0)), end], [0.85, 0.52, 0.36, 0.3], 9, 0.42, i * 3.1)
        fist = ball(0.55, 0.62, 0.55, 10, 7)
        displace(fist, lambda co, n: 0.42 * noise.noise(co * 2.6 + end))
        p.add(fist, nature.BARK, Matrix.Translation(end))
        fists.append((end, up))
    for end, up in fists:
        out = Vector((end.x, 0, end.z)).normalized()
        n = 8 if far else 18
        for j in range(n):
            a = TAU * j / n + r(-0.2, 0.2)
            d = Vector((math.sin(a), 0, math.cos(a)))
            d = (d + out * 0.55 + Vector((0, r(0.5, 1.5), 0))).normalized()
            reach = r(1.1, 2.5)
            low = r(2.9, 5.2)
            long = max(1.5, end.y + d.y * reach - low) * (r(0.45, 1.0) if j % 3 else r(0.25, 0.55))
            strand(extra if j % 2 else leaves, end, d, reach, long, r, 0.62 if far else 0.5, 0.95 if far else 0.47)
            if not far and j % 4 == 0:
                p.add(tube([tuple(end), tuple(end + d * 0.7), tuple(end + d * 1.25 + Vector((0, -0.12, 0)))], [0.12, 0.06, 0.02], 5, caps=False), nature.BARK)
    p.add(leaves, nature.LEAF)
    p.add(extra, nature.LEAF if far else nature.LEAF + "+fine")
    aim = lambda at: Vector((at.x, 0, at.z)).normalized() * 0.9 + Vector((0, 0.35 + max(0, at.y - 8) * 0.18, 0))
    p.round[nature.LEAF] = p.round[nature.LEAF + "+fine"] = aim
    return p


def willow_door(name="willowDoor"):
    """The piece of bark that swings open: the same shape as the trunk there."""
    p = Piece(name, on=None, smooth=65)
    g = GAP * 0.95
    cols = [-g + 2 * g * i / 8 for i in range(9)]
    top = lambda a: W_DOOR - 0.05 - 0.62 * abs(a / g) ** 1.7
    rows = 8
    out = [[(math.sin(a) * willow_r(a, y), y, math.cos(a) * willow_r(a, y) - WHERE) for a in cols for y in [top(a) * j / rows]] for j in range(rows + 1)]
    back = [[(math.sin(a) * (W_IN + 0.1), y, math.cos(a) * (W_IN + 0.1) - WHERE) for a in cols for y in [top(a) * j / rows]] for j in range(rows + 1)]
    n = len(cols)
    v = [q for row in out for q in row] + [q for row in back for q in row]
    b = (rows + 1) * n
    f = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(rows) for i in range(n - 1)]
    f += [(b + q[1], b + q[0], b + q[3], b + q[2]) for q in f[:]]
    rim = [i for i in range(n)] + [j * n + n - 1 for j in range(1, rows + 1)] + [rows * n + i for i in reversed(range(n - 1))] + [j * n for j in reversed(range(1, rows))]
    f += [(rim[(i + 1) % len(rim)], rim[i], b + rim[i], b + rim[(i + 1) % len(rim)]) for i in range(len(rim))]
    bm = new()
    faces(bm, v, f)
    p.add(bm, nature.BARK)
    return p


def willow_whip(name="willowWhip", long=9.4):
    """One of the willow's branches that thumps: it lies along +z, from inside
    the trunk (0, 0, 0) to the fist at its end. The game bends it (WHIP in
    shared/src/levels/willow.ts has its length), so it has a lot of rings."""
    p = Piece(name, on=None, smooth=65)
    r = Rand(23)
    end = Vector((0, 0, long))
    n = 9
    bends = [Vector((0, 0, -0.35))] + [Vector((0.2 * math.sin(i * 2.1), 0.16 * math.cos(i * 1.7), long * i / n)) for i in range(1, n)] + [end]
    nature.limb(p, bends, [0.62, 0.55, 0.47, 0.4, 0.35, 0.31, 0.28, 0.26, 0.27, 0.36], 9, 0.5, 5)
    # The fist: a knotted lump, knuckles in front, a thumb across.
    fist = ball(0.66, 0.6, 0.62, 12, 9)
    displace(fist, lambda co, nn: 0.42 * noise.noise(co * 2.4 + Vector((3, 0, 0))))
    p.add(fist, nature.BARK, Matrix.Translation(end + Vector((0, 0, 0.12))))
    for i in range(5):
        a = TAU * i / 5 + 0.3
        k = 0.3 + 0.05 * math.sin(i * 2.3)
        knuckle = ball(k, k * 0.95, k * 1.1, 8, 6)
        displace(knuckle, lambda co, nn: 0.2 * noise.noise(co * 4 + Vector((i * 3.0, 0, 0))))
        p.add(knuckle, nature.BARK, Matrix.Translation(end + Vector((math.cos(a) * 0.42, math.sin(a) * 0.38, 0.5))))
    for i in range(7):
        a = i * TAU / 7 + 0.5
        out = Vector((math.cos(a), math.sin(a), 0))
        at = end + Vector((0, 0, -0.5 - 0.35 * (i % 3)))
        p.add(tube([tuple(at + out * 0.2), tuple(at + out * 0.62 + Vector((0, 0, 0.12))), tuple(at + out * 0.85 + Vector((0, 0, 0.5)))], [0.1, 0.055, 0.012], 5, caps=False), nature.BARK)
    # Its leaves hang down whichever way the branch goes (the game sees to that).
    leaves, extra = new(), new()
    far = is_far()
    count = 14 if far else 42
    for i in range(count):
        t = 0.2 + 0.74 * (i / (count - 1)) ** 0.85
        a = i * 2.4
        d = Vector((math.cos(a), 0.3, 0.5 * math.sin(a))).normalized()
        strand(extra if i % 2 else leaves, Vector((0, -0.1, long * t)), d, r(0.45, 1.05), r(1.2, 2.7) * (1.1 - 0.35 * t), r, 0.62 if far else 0.54, 0.8 if far else 0.42)
    p.add(leaves, nature.LEAF)
    p.add(extra, nature.LEAF if far else nature.LEAF + "+fine")
    p.round[nature.LEAF] = p.round[nature.LEAF + "+fine"] = lambda at: Vector((at.x * 1.2, 0.9, 0.15))
    return p


# ---- The East Range ----

EBONY = "#1d1820:grain"


def cabinet(name="cabinet"):
    """A Vanishing Cabinet: tall, black, silver stars on its doors, which stand
    ajar; and it's further to its back wall than it ought to be. Front +z."""
    p = Piece(name, smooth=35)
    w, d, h = 1.94, 1.24, 2.6
    p.add(box(-w / 2 - 0.07, w / 2 + 0.07, 0, 0.1, -d / 2 - 0.03, d / 2 + 0.07, 0.02), EBONY)
    for x in (-w / 2, w / 2 - 0.09):
        p.add(box(x, x + 0.09, 0.06, h, -d / 2, d / 2, 0.012), EBONY)
    p.add(box(-w / 2, w / 2, 0.06, h, -d / 2, -d / 2 + 0.05), EBONY)
    p.add(box(-w / 2, w / 2, h - 0.12, h, -d / 2, d / 2, 0.012), EBONY)
    # The top steps in, to a silver moon.
    for i, (k, y0, y1) in enumerate(((1.08, h, h + 0.1), (0.86, h + 0.1, h + 0.26), (0.56, h + 0.26, h + 0.44), (0.24, h + 0.44, h + 0.6))):
        p.add(box(-w / 2 * k, w / 2 * k, y0, y1, -d / 2 * min(1.02, k + 0.1), d / 2 * k, 0.02), EBONY)
    p.add(prism([(math.cos(math.radians(a)) * 0.17, math.sin(math.radians(a)) * 0.17) for a in range(50, 311, 20)] + [(0.05 + math.cos(math.radians(a)) * 0.13, math.sin(math.radians(a)) * 0.13) for a in range(290, 69, -20)], -0.02, 0.02, bevel=0.006), SILVER, move(0, h + 0.78, 0))
    # Inside: a haze with stars in it.
    p.add(plane([(-w / 2 + 0.09, 0.1, -d / 2 + 0.055), (w / 2 - 0.09, 0.1, -d / 2 + 0.055), (w / 2 - 0.09, h - 0.12, -d / 2 + 0.055), (-w / 2 + 0.09, h - 0.12, -d / 2 + 0.055)]), "#1c0f3c:plain+glow")
    r = Rand(9)
    star = lambda q: prism([(math.sin(TAU * i / 8) * (q if i % 2 == 0 else q * 0.3), math.cos(TAU * i / 8) * (q if i % 2 == 0 else q * 0.3)) for i in range(8)], 0, 0.004, back=False)
    p.add(star(0.035), "#b8a8ff:plain+glow", *[move(r(-0.8, 0.8), r(0.25, 2.4), -d / 2 + 0.06) @ rot("Z", r(0, 90)) @ scale(r(0.4, 1.3)) for _ in range(34)])
    p.add(box(-w / 2 + 0.09, w / 2 - 0.09, 0.06, 0.1, -d / 2, d / 2), "#120c1c:grain")
    # The doors.
    dw = w / 2 - 0.05
    for s in (-1, 1):
        m = move(s * (w / 2 - 0.05), 0.12, d / 2) @ rot("Y", s * (62 if s < 0 else 78)) @ scale(-s, 1, 1)
        p.add(box(0, dw, 0, h - 0.18, 0, 0.055, 0.01), EBONY, m)
        for y0, y1 in ((0.1, 0.86), (0.96, h - 0.28)):
            p.add(prism([(0.08, y0), (dw - 0.08, y0), (dw - 0.08, y1), (0.08, y1)], 0.05, 0.072, [[(0.13, y0 + 0.05), (0.13, y1 - 0.05), (dw - 0.13, y1 - 0.05), (dw - 0.13, y0 + 0.05)]], bevel=0.006, back=False), SILVER, m)
        p.add(star(0.17), SILVER, m @ move(dw / 2, 1.66, 0.056))
        p.add(star(0.06), SILVER, *[m @ move(dw / 2 + math.cos(a) * 0.24, 1.66 + math.sin(a) * 0.4, 0.056) for a in (0.8, 2.3, 3.9, 5.5)])
        p.add(star(0.12), SILVER, m @ move(dw / 2, 0.48, 0.056))
        p.add(tube([(dw - 0.06, 1.0, 0.055), (dw - 0.06, 1.05, 0.11), (dw - 0.06, 1.2, 0.11), (dw - 0.06, 1.25, 0.055)], 0.013, 5), SILVER, m)
    return p


def cot(name="cot"):
    """A bed in the infirmary: iron, white linen. Its head at -x."""
    p = Piece(name, smooth=50)
    L, W = 2.0, 0.92
    pipe = "#d8dbe2:metal"
    for x, h in ((-L / 2, 1.15), (L / 2, 0.85)):
        p.add(tube([(x, 0, -W / 2), (x, h - 0.12, -W / 2), (x, h, -W / 2 + 0.14), (x, h, W / 2 - 0.14), (x, h - 0.12, W / 2), (x, 0, W / 2)], 0.021, 7), pipe)
        for i in range(1, 6):
            z = -W / 2 + W * i / 6
            p.add(tube([(x, 0.34, z), (x, h, z)], 0.011, 5), pipe)
        p.add(tube([(x, 0.34, -W / 2), (x, 0.34, W / 2)], 0.014, 5), pipe)
    for z in (-W / 2 + 0.02, W / 2 - 0.02):
        p.add(box(-L / 2, L / 2, 0.3, 0.35, z - 0.015, z + 0.015), pipe)
    p.add(pillow(L - 0.06, 0.2, W - 0.04, 0.2, 14, 6), LINEN, move(0, 0.44, 0))
    p.add(pillow(L * 0.66, 0.1, W + 0.03, 0.2, 14, 6), CLOTH, move(L * 0.15, 0.51, 0))
    p.add(box(-L * 0.25, -L * 0.12, 0.545, 0.57, -W / 2 - 0.005, W / 2 + 0.005, 0.01), LINEN)
    p.add(pillow(0.38, 0.14, 0.66, 0.42, 12, 6), LINEN, move(-L / 2 + 0.28, 0.6, 0) @ rot("Z", 14))
    return p


def screen(name="screen", w=2.1, h=1.9):
    """A folding screen of white cloth, for some peace and quiet."""
    p = Piece(name, smooth=50)
    n = 3
    q = w / n
    for i in range(n):
        a = 24 if i % 2 else -24
        m = move((i - 1) * q * 0.93, 0, 0) @ rot("Y", a)
        for x in (-q / 2, q / 2):
            p.add(tube([(x, 0.02, 0), (x, h, 0)], 0.017, 6), "#d8dbe2:metal", m)
        for y in (0.22, h - 0.04):
            p.add(tube([(-q / 2, y, 0), (q / 2, y, 0)], 0.012, 5), "#d8dbe2:metal", m)
        bm = new()
        cols = 14
        v = [(lerp(-q / 2, q / 2, c / cols), y, 0.022 * math.sin(c * 1.9)) for y in (0.24, h * 0.5, h - 0.06) for c in range(cols + 1)]
        k = cols + 1
        f = [(j * k + c, j * k + c + 1, (j + 1) * k + c + 1, (j + 1) * k + c) for j in range(2) for c in range(cols)]
        faces(bm, v, f + [t[::-1] for t in f])
        p.add(bm, LINEN, m)
    return p


def bell_jar(name="bellJar"):
    """What's kept in the Charms classroom: a feather that floats in a glass
    bell. Stands on a table; 0.5 m high."""
    p = Piece(name, smooth=60)
    p.add(lathe([(0.17, 0), (0.17, 0.02), (0.14, 0.04), (0, 0.04)], 20, cap=False), OAK)
    p.add(lathe([(0.13, 0.04), (0.13, 0.3), (0.115, 0.38), (0.07, 0.435), (0.0, 0.45)], 20, cap=False), CLEAR)
    p.add(ball(0.018, seg=8, rings=5), CLEAR, move(0, 0.465, 0))
    p.add(tube([(-0.05, 0.16, 0), (0.0, 0.22, 0.01), (0.03, 0.3, 0)], [0.004, 0.028, 0.004], 6, flat=0.2), "#f4f0ff:plain")
    return p


def junk(name, seed):
    """A heap of things nobody could find: chairs, trunks, cages, a crown."""
    p = Piece(name, smooth=42)
    r = Rand(seed)
    parts = {"chair": furn.chair(), "trunk": furn.trunk(), "table": furn.table(), "wardrobe": furn.wardrobe(), "cauldron": furn.cauldron()}
    # Big things below, small ones on top: (what, x, y, z, turned, tipped over).
    heaps = (
        [("wardrobe", -0.75, 0, -0.1, 4, 0), ("trunk", -0.75, 2.62, -0.05, -12, 0), ("trunk", 0.8, 0, 0.0, -14, 0), ("trunk", 0.72, 0.6, 0.02, 22, 0), ("chair", 0.75, 1.2, 0.0, -30, 0), ("chair", 0.2, 0.34, 0.85, 70, 84), ("cauldron", 1.55, 0, 0.6, 0, 0)],
        [("table", -0.6, 0, 0.0, 6, 0), ("table", -0.55, 1.71, 0.0, -9, 180), ("trunk", -0.6, 0.86, 0.45, 30, 0), ("chair", -0.9, 1.76, 0.05, 60, 0), ("wardrobe", 1.0, 0, -0.1, -5, 0), ("cauldron", 1.0, 2.62, 0.0, 0, 0), ("chair", 0.5, 0.34, 0.95, -100, 84)],
        [("trunk", -1.0, 0, 0.0, 12, 0), ("trunk", -0.95, 0.6, 0.0, -20, 0), ("trunk", -1.0, 1.2, 0.0, 8, 0), ("table", 0.65, 0, 0.0, -4, 0), ("chair", 0.35, 0.86, 0.0, 25, 0), ("chair", 1.15, 0.86, 0.05, -160, 0), ("cauldron", -0.1, 0, 0.75, 0, 0), ("chair", 1.35, 0.34, 0.9, 40, 84)],
    )
    for kind, x, y, z, turn, tip in heaps[seed % 3]:
        p.put(parts[kind], move(x, y, z) @ rot("Y", turn + r(-6, 6)) @ rot("X", tip))
    # Books on the floor, in piles nobody has touched for years.
    piles = [[r(-1.6, 1.7), r(0.75, 1.15), 0.0] for _ in range(6)]
    for i in range(16):
        pile = piles[i % 6]
        t = r(0.035, 0.07)
        m = move(pile[0] + r(-0.03, 0.03), pile[2], pile[1] + r(-0.03, 0.03)) @ rot("Y", r(0, 360))
        pile[2] += t
        p.add(box(-0.13, 0.13, 0, t, -0.1, 0.1, 0.006), ("#8c2a3c:plain", "#2f4d8c:plain", "#3b6b45:plain", "#7a5236:plain")[i % 4], m)
        p.add(box(-0.12, 0.125, 0.008, t - 0.008, -0.085, 0.105), "#e8dcc0:plain", m)
    # A bird cage, a broken broom, a gilt frame.
    m = move(-1.45, 0, 0.62)
    p.add(lathe([(0, 0), (0.2, 0), (0.2, 0.03), (0, 0.03)], 14, cap=False), BRASS, m)
    for i in range(12):
        a = TAU * i / 12
        p.add(tube([(math.cos(a) * 0.19, 0.02, math.sin(a) * 0.19), (math.cos(a) * 0.19, 0.36, math.sin(a) * 0.19), (math.cos(a) * 0.11, 0.5, math.sin(a) * 0.11), (0, 0.56, 0)], 0.007, 4), BRASS, m)
    p.add(tube([(1.55, 0.02, 0.2), (1.25, 1.9, -0.25)], 0.02, 6), "wood:grain")
    p.add(ball(0.09, 0.26, 0.09, 8, 6), "#c9a85a:grain", move(1.22, 2.1, -0.29) @ rot("X", -10))
    frame = [(-0.5, 0), (0.5, 0), (0.5, 1.3), (-0.5, 1.3)]
    p.add(prism(frame, 0, 0.05, [[(-0.4, 0.1), (-0.4, 1.2), (0.4, 1.2), (0.4, 0.1)]], bevel=0.015), GOLD, move(0.1, 0, 0.98) @ rot("X", -16))
    p.add(plane([(-0.41, 0.09, 0.02), (0.41, 0.09, 0.02), (0.41, 1.21, 0.02), (-0.41, 1.21, 0.02)]), "#8fa0b8:metal", move(0.1, 0, 0.98) @ rot("X", -16))
    return p


# ---- The grounds ----


def hut(name="hut", r=3.3):
    """The groundskeeper's hut: round, of rough stone, under a thatch that
    comes down too far. Its door faces +z."""
    p = Piece(name, smooth=50)
    n = 24
    wall = turn_uv(lathe([(r + 0.12, 0), (r + 0.02, 0.5), (r - 0.02, 1.6), (r - 0.1, 2.7)], n, cap=False))
    displace(wall, lambda co, nn: 0.07 * noise.noise(co * 1.7))
    p.add(slope_uv(wall), "#8a8078:rock")
    thatch = lathe([(r + 0.62, 2.12), (r + 0.72, 2.3), (r + 0.5, 2.62), (r * 0.72, 4.3), (r * 0.36, 5.9), (0.26, 7.0), (0, 7.1)], n, cap=False)
    displace(thatch, lambda co, nn: 0.12 * noise.noise(co * 2.2) + 0.1 * noise.noise(Vector((co.x * 5, co.y * 0.6, co.z * 5))))
    p.add(turn_uv(thatch), "#a8884e:grain")
    p.add(lathe([(r + 0.6, 2.14), (r - 0.1, 2.42)], n, cap=False), "#6a5230:grain")
    p.add(lathe([(0.32, 6.86), (0.36, 6.96), (0.3, 7.08), (0.36, 7.2), (0.2, 7.34), (0, 7.36)], 10, cap=False), "#8a6a34:grain")
    for i in range(3):  # ropes that hold it down
        q = (r * 0.99, r * 0.62, r * 0.31)[i]
        y = (3.16, 4.86, 6.18)[i]
        p.add(tube([(math.cos(TAU * j / 28) * q, y + 0.05 * math.sin(j * 2.0), math.sin(TAU * j / 28) * q) for j in range(29)], 0.045, 5, caps=False), "#7a5c34:plain")
    # The door, tall enough for its owner, and round windows with a light on.
    # (Set forward: the wall leans out at its foot.)
    p.put(arch.plank_door(1.3, 1.7, 0.62, 0.08, 6), move(-0.65, 0.1, r + 0.18))
    frame = pointed(1.34, 1.7, 8, 0.62)
    p.add(mould(frame, [(-0.02, 0), (-0.02, 0.16), (0.06, 0.24), (0.2, 0.24), (0.26, 0.14), (0.26, -0.35)]), OAK, move(0, 0.1, r + 0.14))
    p.add(tube([(0.36, 1.05, r + 0.25), (0.42, 1.1, r + 0.32), (0.36, 1.22, r + 0.25)], 0.022, 6), IRON)
    p.add(box(-0.95, 0.95, 0, 0.1, r - 0.1, r + 1.15, 0.03), "#8a8078:rock")
    for a in (52, -52, 128, -150):
        m = rot("Y", a) @ move(0, 1.45, r - 0.05)
        p.add(prism(circle(0, 0, 0.42, 16), 0.02, 0.05, back=False), "#ffc46a:plain+glow", m)
        p.add(mould(list(reversed(circle(0, 0, 0.42, 16))), [(-0.02, 0), (-0.02, 0.12), (0.12, 0.14), (0.14, 0)], closed=True), OAK, m)
        for b in (0, 90):
            p.add(box(-0.42, 0.42, -0.02, 0.02, 0.05, 0.09), OAK, m @ rot("Z", b))
    # A crooked chimney.
    for i, (x, y, turn) in enumerate(((2.3, 3.2, 4), (2.34, 4.1, -5), (2.28, 5.0, 6), (2.36, 5.8, -3))):
        p.add(box(-0.42, 0.42, 0, 0.95, -0.42, 0.42, 0.04), "#7a7068:rock", move(x, y - 0.3, -1.0) @ rot("Z", turn) @ scale(1 - i * 0.06, 1, 1 - i * 0.06))
    p.add(lathe([(0.2, 0), (0.23, 0.4), (0.17, 0.42), (0.15, 0.1)], 10, cap=False), "#8a4a34:plain", move(2.36, 6.4, -1.0))
    # Firewood, a barrel for the rain, enormous boots.
    rr = Rand(2)
    for j in range(4):
        for i in range(6 - j):
            m = rot("Y", 86) @ move((i + j * 0.5) * 0.25 - 0.65, 0.13 + j * 0.21, r + 0.42)
            p.add(turned([(0, -0.38), (0.12, -0.38), (0.12, 0.38), (0, 0.38)], 8), "bark:bark" if rr(0, 1) > 0.4 else "wood:grain", m @ rot("X", 90))
    p.add(staves(0.42, 1.0), CASK, move(-2.6, 0, 2.7))
    for h in hoops(0.42, 1.0):
        p.add(h, HOOP, move(-2.6, 0, 2.7))
    p.add(lathe([(0.35, 0.9), (0, 0.9)], 18, cap=False), "#2a4a6a:plain", move(-2.6, 0, 2.7))
    for s, turn in ((-1, 12), (1, -6)):
        m = move(1.3 + s * 0.17, 0.0, r + 0.55) @ rot("Y", turn) @ scale(1.5)
        p.add(tube([(0, 0.5, -0.05), (0, 0.2, -0.05), (0, 0.09, 0.0), (0, 0.075, 0.2)], [0.095, 0.085, 0.095, 0.075], 9), "#4a3222:hide", m)
    return p


def pumpkin(name="bigPumpkin", r=0.8, seed=3):
    """A pumpkin somebody has been talking to."""
    p = Piece(name, smooth=60)
    bm = ball(r, r * 0.74, r, 40, 14)
    displace(bm, lambda co, n: -0.1 * r * (1 - abs(math.cos(math.atan2(co.x, co.z) * 5.5))) - 0.16 * r * math.exp(-((Vector((co.x, co.z)).length / (0.3 * r)) ** 2)) * (1 if co.y > 0 else 0.4))
    p.add(bm, "#e0761e:plain", move(0, r * 0.68, 0))
    p.add(tube([(0, r * 1.16, 0), (0.02, r * 1.42, 0.03), (0.13, r * 1.6, 0.04)], [0.12 * r, 0.075 * r, 0.085 * r], 7), "#6a7a3a:bark")
    for i in range(4):
        a = i * 1.7 + 0.4
        d = Vector((math.sin(a), 0, math.cos(a)))
        p.add(tube([(0, r * 1.2, 0), tuple(d * r * 0.8 + Vector((0, r * 1.05, 0))), tuple(d * r * 1.4 + Vector((0, 0.08, 0))), tuple(d * r * 2.2 + Vector((0.2, 0.04, 0)))], 0.022, 5), "#5a7a34:plain")
        for t in (1.3, 1.8, 2.2):
            q = d * r * t
            leaf = prism([(0, 0), (0.2, 0.05), (0.27, 0.22), (0.16, 0.4), (0, 0.46), (-0.16, 0.4), (-0.27, 0.22), (-0.2, 0.05)], 0, 0.01)
            p.add(leaf, "#4f8a3a:leaf", move(q.x, 0.16 + 0.1 * (t % 0.5), q.z) @ rot("Y", math.degrees(a) + t * 90) @ rot("X", -72))
    return p


def monolith(name, seed, h=3.6, w=1.2, d=0.62):
    """A standing stone, older than the castle."""
    p = Piece(name, smooth=50)
    rings = []
    for i in range(8):
        t = i / 7
        k = (1 - 0.22 * t ** 2) * (1 if i < 7 else 0.6)
        ring = []
        for j in range(14):
            a = TAU * j / 14
            q = 1 / (abs(math.cos(a)) ** 3.4 + abs(math.sin(a)) ** 3.4) ** (1 / 3.4)
            ring.append((math.cos(a) * w / 2 * q * k, h * t + (0.25 * math.cos(a) if i == 7 else 0), -math.sin(a) * d / 2 * q * k))
        rings.append(ring)
    bm = fix_normals(loft(rings))
    displace(bm, lambda co, n: 0.12 * noise.noise(co * 1.3 + Vector((seed, 0, 0))) + 0.05 * noise.noise(co * 4))
    p.add(bm, "#8a8794:rock")
    # A rune, still faintly alight.
    lines = [[(0, -0.36), (0, 0.36)], [(0, 0.3), (0.2, 0.12)], [(0, 0.05), (0.2, 0.23)]] if seed % 3 == 0 else [[(0, -0.36), (0, 0.36)], [(-0.18, 0.18), (0, 0.36)], [(0.18, 0.18), (0, 0.36)]] if seed % 3 == 1 else [[(-0.16, -0.3), (-0.16, 0.3)], [(0.16, -0.3), (0.16, 0.3)], [(-0.16, 0.16), (0.16, -0.06)]]
    for a, b in lines:
        p.add(tube([(a[0], h * 0.6 + a[1], d / 2 + 0.03), (b[0], h * 0.6 + b[1], d / 2 + 0.03)], 0.026, 5), "#8fe0c0:plain+glow")
    return p


def greenhouse(name="greenhouse", w=11.0, d=5.6):
    """A long glass house on a low brick wall, white iron ribs. Open at both
    ends (x)."""
    p = Piece(name, smooth=40)
    low, eave, top = 0.7, 2.5, 4.3
    white = "#e8ecf0:metal"
    for z in (-d / 2, d / 2 - 0.2):
        p.add(box(-w / 2, w / 2, 0, low, z, z + 0.2, 0.02), "wall:brick")
        p.add(box(-w / 2 - 0.04, w / 2 + 0.04, low, low + 0.08, z - 0.04, z + 0.24, 0.015), TRIM)
    hoop = [(-d / 2 + 0.1, low), (-d / 2 + 0.1, eave)] + [(-(d / 2 - 0.1) * math.cos(math.radians(a)), eave + (top - eave) * math.sin(math.radians(a))) for a in range(12, 169, 12)] + [(d / 2 - 0.1, eave), (d / 2 - 0.1, low)]
    n = 8
    for i in range(n + 1):
        x = -w / 2 + 0.06 + (w - 0.12) * i / n
        p.add(tube([(x, y, z) for z, y in hoop], 0.045 if i % n == 0 else 0.03, 5), white)
    for z, y in hoop[1:-1:2] + [(-d / 2 + 0.1, 1.6), (d / 2 - 0.1, 1.6)]:
        p.add(tube([(-w / 2 + 0.06, y, z), (w / 2 - 0.06, y, z)], 0.026, 5), white)
    p.add(tube([(-w / 2, top + 0.04, 0), (w / 2, top + 0.04, 0)], 0.05, 6), white)
    for i in range(n * 2 + 1):
        x = -w / 2 + w * i / (n * 2)
        p.add(tube([(x, top + 0.05, 0), (x, top + 0.24, 0)], [0.02, 0.004], 4), white + "+fine")
    for x in (-w / 2, w / 2):
        p.put(finial(0.9, white), move(x, top + 0.05, 0))
    # The glass: one sheet over it all, and in the ends round the doorways.
    bm = new()
    v = [(x, y, z) for x in (-w / 2 + 0.06, w / 2 - 0.06) for z, y in hoop]
    k = len(hoop)
    faces(bm, v, [(i, k + i, k + i + 1, i + 1) for i in range(k - 1)])
    p.add(bm, CLEAR)
    for s in (-1, 1):
        side = [(z, y) for z, y in hoop if z * s > 0.72] if s > 0 else [(z, y) for z, y in hoop if z < -0.72]
        end = side + ([(0.75, low), (0.75, eave + 1.5)] if s > 0 else [(-0.75, eave + 1.5), (-0.75, low)])
        for x in (-w / 2 + 0.06, w / 2 - 0.06):
            bm = new()
            faces(bm, [(x, y, z) for z, y in end], [tuple(range(len(end)))])
            p.add(bm, CLEAR)
            p.add(tube([(x, 0, s * 0.75), (x, eave, s * 0.75)], 0.045, 5), white)
            p.add(box(x - 0.1, x + 0.1, 0, low, min(s * 0.75, s * (d / 2 - 0.2)), max(s * 0.75, s * (d / 2 - 0.2)), 0.02), "wall:brick")
    for x in (-w / 2 + 0.06, w / 2 - 0.06):
        p.add(tube([(x, eave, -0.75), (x, eave + 0.42, -0.5), (x, eave + 0.6, 0), (x, eave + 0.42, 0.5), (x, eave, 0.75)], 0.04, 5), white)
    # Benches down both sides, full of pots.
    r = Rand(31)
    for z in (-1, 1):
        y = 0.82
        p.add(box(-w / 2 + 0.4, w / 2 - 0.4, y - 0.05, y, min(z * 1.25, z * 2.35), max(z * 1.25, z * 2.35), 0.01), "wood:wood")
        for i in range(6):
            p.add(box(-w / 2 + 0.5 + i * (w - 1.1) / 5, -w / 2 + 0.6 + i * (w - 1.1) / 5, 0, y - 0.05, z * 1.8 - 0.45, z * 1.8 + 0.45), OAK)
        for i in range(15):
            x = -w / 2 + 0.85 + i * (w - 1.7) / 14 + r(-0.1, 0.1)
            q = r(0.12, 0.2)
            m = move(x, y, z * r(1.5, 2.1))
            p.add(lathe([(0, 0), (q * 0.72, 0), (q, q * 1.5), (q * 1.12, q * 1.5), (q * 1.12, q * 1.8), (q * 0.94, q * 1.8), (0, q * 1.55)], 11, cap=False), "#a8583a:plain", m)
            kind = i % 4
            if kind == 0:
                for j in range(9):
                    a = j * 2.4
                    p.add(tube([(0, q * 1.6, 0), (math.cos(a) * 0.12, q * 1.6 + r(0.2, 0.4), math.sin(a) * 0.12), (math.cos(a) * 0.3, q * 1.6 + r(0.1, 0.4), math.sin(a) * 0.3)], [0.012, 0.035, 0.004], 4, flat=0.3), "#4f8a3a:leaf", m)
            elif kind == 1:
                p.add(ball(0.19, 0.24, 0.19, 9, 7), "#3f7a3a:leaf", m @ move(0, q * 1.6 + 0.2, 0))
                p.add(ball(0.035, seg=6, rings=4), ("#ff8fb8:plain", "#ffd25a:plain", "#c58fff:plain")[i % 3], *[m @ move(math.cos(j * 2.4) * 0.16, q * 1.6 + 0.2 + 0.2 * math.sin(j * 1.3), math.sin(j * 2.4) * 0.16) for j in range(11)])
            elif kind == 2:
                p.add(ball(0.13, 0.16, 0.13, 8, 6), "#c9a27a:plain", m @ move(0, q * 1.7, 0))  # (a face you'd rather not pull up)
                for j in range(6):
                    a = j * TAU / 6
                    p.add(tube([(0, q * 1.7 + 0.12, 0), (math.cos(a) * 0.1, q * 1.7 + 0.32, math.sin(a) * 0.1), (math.cos(a) * 0.24, q * 1.7 + 0.36, math.sin(a) * 0.24)], [0.012, 0.045, 0.006], 4, flat=0.3), "#5f9a4a:leaf", m)
            else:
                p.add(tube([(0, q * 1.5, 0), (0.05, 0.6, 0.03), (-0.04, 0.95, 0.0)], [0.03, 0.022, 0.03], 6), "#5a7a3a:plain", m)
                p.add(ball(0.12, 0.09, 0.12, 9, 6), "#9a4aa8:plain", m @ move(-0.04, 0.98, 0))
                p.add(ball(0.028, seg=6, rings=4), "#ffe08a:plain+glow", *[m @ move(-0.04 + math.cos(j * 1.6) * 0.1, 1.02, math.sin(j * 1.6) * 0.1) for j in range(4)])
    return p


STAIR = (76.0, 11.25)  # (academyRaven.ts: from here to there, up along the wall,
WELL = 6.4  # and how far out the opening over it starts)


def ring_floor(p, mat, r0, r1, y, sides=range(SIDES), n=SIDES):
    """A flat ring round the middle, a piece for each side of the tower, so
    its boards or slabs run along the walls."""
    t = math.tan(math.pi / n)
    for i in sides:
        w0, w1 = r0 * t, r1 * t
        flat = prism([(-w1, -r1), (w1, -r1), (w0, -r0), (-w0, -r0)], 0, y, back=False)
        p.add(transform(flat, rot("Y", 360 * i / n) @ rot("X", -90)), mat)


def raven_floor(name="ravenFloor"):
    """The common room's floor: pale stone, with a great compass star let into
    it that shows round the carpet."""
    p = Piece(name, on="floor", smooth=20)
    r = 7.98
    ring_floor(p, "#aab4cc:slab", 0.4, 3.0, 0.008)
    ring_floor(p, "#aab4cc:slab", 3.0, 5.5, 0.008)
    ring_floor(p, "#9aa6c4:slab", 5.5, r, 0.008)
    for a, b in ((5.05, 4.9), (7.75, 7.6)):
        p.add(lathe([(a, 0.009), (a, 0.014), (b, 0.014), (b, 0.009)], 48, cap=False), "#b8863c:metal")
    for i in range(16):
        long = 2.35 if i % 4 == 0 else 1.9 if i % 2 == 0 else 1.2
        w = 0.42 if i % 2 == 0 else 0.26
        for s, col in ((-1, "#7f90bc:plain"), (1, "#c6cfe4:plain")):
            half = [(0, -5.15), (s * w, -5.15 - long * 0.3), (0, -5.15 - long)]
            p.add(transform(prism(half if s < 0 else half[::-1], 0.008, 0.013, back=False), rot("Y", 360 * i / 16) @ rot("X", -90)), col)
    return p


def raven_gallery(name="ravenGallery"):
    """The gallery round Ravenclaw's common room, with the stair up to it
    along the wall. (y = 0 is the common room's floor.)"""
    p = Piece(name, on=None, smooth=35)
    k = 1 / math.cos(math.pi / SIDES)
    up = RG - RF
    inner = 5.0
    # Its edge: a carved beam, brackets, posts.
    p.add(prismatic([(inner - 0.02, up - 0.62), (inner - 0.14, up - 0.56), (inner - 0.14, up - 0.36), (inner - 0.05, up - 0.3), (inner - 0.05, up + 0.02), (inner + 0.1, up + 0.02), (inner + 0.3, up - 0.4), (inner + 0.3, up - 0.62)], SIDES, cap=False), OAK)
    p.add(prismatic([(inner - 0.146, up - 0.5), (inner - 0.15, up - 0.48), (inner - 0.15, up - 0.44), (inner - 0.146, up - 0.42)], SIDES, cap=False), BRONZE)
    width = 2 * inner * math.tan(math.pi / SIDES)
    rail = arch.balustrade(w=1.2)
    for i in range(SIDES):
        m = rot("Y", 360 * i / SIDES)
        p.put(rail, m @ move(0, up, inner + 0.13) @ scale(width / 1.2, 1, 1))
        c = rot("Y", 360 * (i + 0.5) / SIDES) @ move(0, 0, (inner + 0.1) * k)
        if i % 2:
            p.add(turned([(0.14, 0), (0.14, 0.1), (0.1, 0.18), (0.075, 0.3), (0.07, up - 1.5), (0.1, up - 1.4), (0.08, up - 1.3), (0.14, up - 1.15), (0.14, up - 1.05)], 10), OAK, c)
            p.add(ball(0.05, seg=8, rings=5), BRONZE, c @ move(0, up - 1.35, 0.0))
            for s in (-1, 1):
                p.add(tube([(0, up - 1.3, 0), (s * 0.32, up - 1.05, 0), (s * 0.62, up - 0.68, -0.05)], [0.05, 0.055, 0.075], 6), OAK, c @ rot("Y", s * -11))
        p.add(cube(0.17, 1.1, 0.17, 0.015), TRIM, rot("Y", 360 * (i + 0.5) / SIDES) @ move(0, up, (inner + 0.13) * k))
    # Its floorboards.
    m = move(0, up, 0)
    q = Piece("boards", on=None)
    ring_floor(q, "#7a5236:wood", inner + 0.02, WELL, 0.012)
    ring_floor(q, "#7a5236:wood", WELL, 7.98, 0.012, [i for i in range(SIDES) if i not in (1, 2)])
    p.put(q, m)
    # Beams under its floor (not where the stair comes up).
    for i in range(SIDES * 2):
        a = 360 * i / SIDES / 2
        p.add(box(-0.07, 0.07, up - 0.56, up - 0.4, inner + 0.2, WELL - 0.05 if 11 < a < 57 else 7.95), OAK, rot("Y", a))
    # The stair along the wall: a beam up its open side, banisters.
    a0, a1 = STAIR
    n = 26
    on = lambda t, r, y=0.0: (math.sin(math.radians(lerp(a0, a1, t))) * r, up * t + y, math.cos(math.radians(lerp(a0, a1, t))) * r)
    path = [on(i / n, WELL + 0.06) for i in range(n + 1)]
    p.add(sweep([(-0.06, -0.42), (0.06, -0.42), (0.06, 0.12), (-0.06, 0.12), (-0.06, -0.42)], path, up=(0, 1, 0)), OAK)
    p.add(sweep([(-0.055, 0.93), (0.055, 0.93), (0.07, 0.98), (0.045, 1.03), (-0.045, 1.03), (-0.07, 0.98), (-0.055, 0.93)], path, up=(0, 1, 0)), OAK)
    post = turned([(0.035, 0), (0.035, 0.1), (0.02, 0.16), (0.04, 0.32), (0.022, 0.5), (0.03, 0.66), (0.02, 0.78), (0.03, 0.86)], 7)
    p.add(post, OAK, *[Matrix.Translation(on((i + 0.5) / 34, WELL + 0.06, 0.1)) for i in range(34)])
    for t in (0, 1):
        m = Matrix.Translation(on(t, WELL + 0.06)) @ rot("Y", lerp(a0, a1, t))
        p.add(cube(0.16, 1.18, 0.16, 0.02), OAK, m)
        p.add(ball(0.1, seg=10, rings=6), BRONZE, m @ move(0, 1.27, 0))
    return p


def build():
    """Everything in academy.pack: (piece, how far shade reaches, rays)."""
    return [
        (hall_truss(), 0.9, 24),
        (great_window(), 0.7, 32),
        (tall_window("hallWindow", 3.4, 6.0), 0.7, 32),
        (tall_window("hallWindowIn", 3.4, 6.0, stained=True), 0.7, 32),
        (hall_gable(), 1.0, 28),
        (fleche(), 0.8, 28),
        (buttress("hallButtress", 14.6, 1.35, 2.5, 4), 0.9, 32),
        (round_tower("hallTurret", 3.95, 23.0, 14.0, (7.6, 15.2), ((4, 4), (12, 4), (8, 4), (6, 11), (10, 11), (3, 17.6), (6, 17.6), (10, 17.6), (13, 17.6), (0, 17.6))), 1.1, 28),
        (oak_panel(), 0.3, 24),
        (hall_table(), 0.4, 24),
        (hall_bench(), 0.3, 24),
        (feast("feast1", ["bread", "roast", "candles", "fruit", "jug"], 1), 0.15, 24),
        (feast("feast2", ["pie", "jug", "candles", "pumpkin", "pudding"], 2), 0.15, 24),
        (feast("feast3", ["fruit", "pie", "candles", "bread", "roast"], 3), 0.15, 24),
        (gold_throne(), 0.35, 24),
        (owl_lectern(), 0.35, 24),
        (hourglass(), 0.35, 24),
        (stair_flight(), 0.5, 28),
        (stair_roof(), 1.1, 28),
        (clock_face(), 0.4, 24),
        (clock_hand("hourHand", 2.0, 0.2), 0.1, 12),
        (clock_hand("minuteHand", 3.1, 0.14), 0.1, 12),
        (raven_shaft(), 1.1, 28),
        (raven_top(), 1.1, 28),
        (raven_turret(), 1.0, 28),
        (raven_window(), 0.5, 24),
        (raven_door(), 0.2, 24),
        (raven_portal(), 0.4, 24),
        (raven_dome(), 0.4, 20),
        (raven_floor(), 0.05, 8),
        (star_carpet(), 0.05, 12),
        (nature.pine("tallPine1", 43, 13.5, 2.9, 11, 0.36, 0.4), 1.2, 14),
        (nature.pine("tallPine2", 58, 11.6, 2.6, 10, 0.4, 0.34), 1.2, 14),
        (silk(), 0.25, 20),
        (raven_statue(), 0.45, 24),
        (raven_gallery(), 0.5, 24),
        (cask_rack(), 0.4, 24),
        (cask(), 0.4, 24),
        (barrel_lid(), 0.2, 20),
        (big_barrel(), 0.5, 24),
        (kitchen_range(), 0.4, 24),
        (pan_rack(), 0.2, 16),
        (dresser(), 0.35, 24),
        (sacks(), 0.35, 24),
        (crate("larderCrate1", "apples", 1), 0.25, 20),
        (crate("larderCrate2", "roots", 2), 0.25, 20),
        (crate("larderCrate3", "cabbages", 3), 0.25, 20),
        (larder_pole(), 0.2, 16),
        (prep_table("prepTable1", 1), 0.35, 24),
        (prep_table("prepTable2", 2), 0.35, 24),
        (willow(), 1.4, 16),
        (willow_door(), 0.4, 20),
        (willow_whip(), 0.8, 24),
        (cabinet(), 0.5, 28),
        (cot(), 0.35, 24),
        (screen(), 0.3, 20),
        (bell_jar(), 0.1, 16),
        (junk("junk1", 3), 0.5, 20),
        (junk("junk2", 4), 0.5, 20),
        (junk("junk3", 5), 0.5, 20),
        (hut(), 0.8, 24),
        (pumpkin(), 0.4, 24),
        (monolith("monolith1", 1), 0.8, 24),
        (monolith("monolith2", 2, 3.0, 1.4, 0.7), 0.8, 24),
        (monolith("monolith3", 3, 4.2, 1.15, 0.7), 0.8, 24),
        (greenhouse(), 0.7, 20),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
