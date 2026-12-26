# The new wing on the east lawn: the cloister's arches and vaults, the covered
# bridge, the Headmaster's tower and its gargoyle, what's in the rooms there,
# and what waits under the trapdoor. Run by build.sh.
# (Where it all goes: shared/src/levels/academyCloister.ts, academyHead.ts and
# academyUnder.ts.)

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import academy as acad
import architecture as arch
from academy import BRASS, SILVER, corbelled, rib
from architecture import GOLD, IRON, JAMB, OAK, ROOF, SMOOTH, TRIM, WALL, lancet, mould, scaled, slope_uv, vane
from furniture import LINEN, WAX, WOOD, beam, turned
import bmesh
import numpy as np
from lib import pack
from lib.clay import Beast, Clay, bumps, step
from lib.shapes import *

BAY = 2.93  # from one pier of the cloister to the next
WALK = 3.2  # how wide its walks are
HIGH = 5.0  # ...and how high

# ---- The cloister ----


def cloister_bay(name="cloisterBay", door=False):
    """One bay of the wall between the walk and the garden: three lights under
    a wheel of stone, open to the air. It spans x, and looks the same from both
    sides. door: one arch down to the ground."""
    p = Piece(name, on="ground", smooth=36)
    w = BAY
    top = HIGH + 0.02
    if door:
        holes = [pointed(1.9, 2.5, 10, 0.95, y0=0.02)]
        rim = pointed(1.9, 2.5, 10, 0.95)
    else:
        big = pointed(2.2, 2.75, 12, 0.92, y0=0.75)
        rim = big
        lw = 0.62
        holes = [pointed(lw, 2.35, 6, 1.0, y0=0.8, cx=(i - 1) * 0.73) for i in range(3)]
        holes += [foil(s * 0.385, 3.17, 0.24, 4, 4, phase=math.pi / 4) for s in (-1, 1)]
        holes.append(foil(0, 3.78, 0.4, 6, 4, phase=math.pi / 6))
    outline = [(-w / 2, 0), (w / 2, 0), (w / 2, top), (-w / 2, top)]
    p.add(prism(outline, -0.16, 0.16, holes, bevel=0.025), SMOOTH)
    for f in (0, 180):
        m = rot("Y", f)
        p.add(transform(mould(rim, scaled(JAMB, 0.7)), m @ move(0, 0, 0.15)), TRIM)
        if not door:
            for x in (-0.365, 0.365):
                p.add(lathe([(0.085, 0.75), (0.085, 0.86), (0.05, 0.95), (0.05, 2.2), (0.09, 2.32), (0.09, 2.42)], 8), SMOOTH + "+fine", m @ move(x, 0, 0.15))
            p.add(box(-w / 2, w / 2, 0.6, 0.76, 0.14, 0.32, 0.03), TRIM, m)
    # A buttress on the garden's side (+z), half of it at either end.
    for s in (-1, 1):
        p.add(box(s * w / 2 - 0.2, s * w / 2 + 0.2, 0, 3.4, 0.1, 0.72, 0.03), WALL)
        p.add(transform(prism([(0, 3.4), (0.64, 3.4), (0.1, 4.3), (0, 4.3)], -0.2, 0.2, bevel=0.02), move(s * w / 2, 0, 0.1) @ rot("Y", -90)), TRIM)
        p.add(box(s * w / 2 - 0.24, s * w / 2 + 0.24, 0, 0.5, 0.1, 0.8, 0.04), TRIM)
    return p


def fan_vault(name="fanVault"):
    """The ceiling over one bay of the walk (WALK along x, BAY along z; y = 0
    is the walk's floor): a half cone of ribs opening out of every corner."""
    p = Piece(name, on=None, smooth=44)
    hx, hz = WALK / 2, BAY / 2
    foot, top = 2.35, HIGH - 0.06
    r1 = min(hx, hz)

    def out(t):  # up the cone: how far out, how high
        return 0.1 + (r1 - 0.1) * (1 - math.cos(t * math.pi / 2)), foot + (top - foot) * math.sin(t * math.pi / 2)

    n = 9
    for sx in (-1, 1):
        for sz in (-1, 1):
            # A quarter of a trumpet, its open side toward the bay.
            a0 = math.atan2(-sx, 0) if sx * sz < 0 else math.atan2(0, -sz)
            m = move(sx * hx, 0, sz * hz)
            prof = [out(i / n) for i in range(n + 1)]
            bm = lathe(prof, 6, arc=TAU / 4, phase=a0, cap=False)
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
            tint(bm, -0.06)
            p.add(bm, SMOOTH, m)
            for k in range(7):
                a = a0 + TAU / 4 * k / 6
                p.add(tube([(math.sin(a) * (r - 0.015), y - 0.02, math.cos(a) * (r - 0.015)) for r, y in prof], 0.034 if k % 3 else 0.05, 4), TRIM + ("+fine" if k % 3 else ""), m)
            p.add(tube([(math.sin(a0 + TAU / 4 * k / 8) * (r1 - 0.03), top - 0.02, math.cos(a0 + TAU / 4 * k / 8) * (r1 - 0.03)) for k in range(9)], 0.05, 4), TRIM, m)
            r, y = out(0.55)
            p.add(tube([(math.sin(a0 + TAU / 4 * k / 8) * r, y - 0.02, math.cos(a0 + TAU / 4 * k / 8) * r) for k in range(9)], 0.034, 4), TRIM + "+fine", m)
            p.add(lathe([(0, foot - 0.34), (0.09, foot - 0.26), (0.15, foot - 0.1), (0.17, foot), (0.12, foot + 0.05)], 8, cap=False), TRIM, m)
    # The flat between them, with a boss.
    p.add(box(-hx, hx, top - 0.01, top + 0.04, -hz, hz), SMOOTH)
    p.add(tube([(math.cos(TAU * i / 16) * 0.42, top - 0.03, math.sin(TAU * i / 16) * 0.42) for i in range(17)], 0.045, 5), TRIM)
    p.add(lathe([(0, top - 0.24), (0.12, top - 0.2), (0.2, top - 0.08), (0.24, top)], 10, cap=False), GOLD)
    return p


# ---- The covered bridge ----


def covered_bridge(name="coveredBridge", long=3.2, w=3.0):
    """A length of the wooden bridge (along z; y = 0 is what you walk on):
    leaning posts, crossed braces, a steep roof of old shingles."""
    p = Piece(name, on=None, smooth=30)
    r = Rand(3)
    half, h = long / 2, w / 2
    GRAY, DARKER = "#6e5b49:grain", "#4c3c30:grain"
    n = 9
    for i in range(n):
        z0 = -half + long * i / n
        p.add(tint(box(-h, h, -0.12, -0.002 - r(0, 0.012), z0 + 0.012, z0 + long / n - 0.012, 0.008), r(-0.12, 0.12)), GRAY)
    for s in (-1, 1):
        p.add(box(s * h - 0.14, s * h + 0.14, -0.55, -0.1, -half, half, 0.02), DARKER)
        # Posts (one at each end, shared with the next length; one in the middle).
        for z, k in ((-half + 0.09, 1), (0, 0.8), (half - 0.09, 1)):
            p.add(beam((s * (h + 0.04), -0.7, z), (s * (h - 0.02), 2.75, z), 0.2 * k, 0.2 * k, 0.02), DARKER)
        for y, t in ((1.08, 0.13), (0.42, 0.09), (2.7, 0.2)):
            p.add(box(s * h - 0.07, s * h + 0.07, y - t / 2, y + t / 2, -half, half, 0.015), GRAY)
        for a, b in ((-half + 0.1, -0.06), (0.06, half - 0.1)):
            p.add(beam((s * h, 0.44, a), (s * h, 1.04, b), 0.08, 0.07), GRAY)
            p.add(beam((s * h, 0.44, b), (s * h, 1.04, a), 0.08, 0.07), GRAY)
            mid = (a + b) / 2
            p.add(tube([(s * h, 1.95, a), (s * h, 2.5, a + (mid - a) * 0.45), (s * h, 2.64, mid), (s * h, 2.5, b - (b - mid) * 0.45), (s * h, 1.95, b)], 0.05, 5), GRAY)
        # Struts under the deck.
        p.add(beam((s * h, -0.4, -half + 0.1), (s * h * 0.25, -1.5, 0), 0.14, 0.14), DARKER)
        p.add(beam((s * h, -0.4, half - 0.1), (s * h * 0.25, -1.5, 0), 0.14, 0.14), DARKER)
    p.add(box(-h * 0.35, h * 0.35, -1.62, -1.42, -half, half, 0.03), DARKER)
    # The roof, its frames, and boards inside.
    peak, eave, over = 4.5, 2.72, 0.42
    slope = (peak - eave) / h
    for s in (-1, 1):
        bm = new()
        a, b = (0, peak + 0.1), (s * (h + over), eave - slope * over + 0.1)
        rows = 6
        for j in range(rows):  # each row of shingles a little proud of the one under it
            (x0, y0), (x1, y1) = [(lerp(a[0], b[0], (j + k) / rows), lerp(a[1], b[1], (j + k) / rows)) for k in (0, 1)]
            pts = [(x0, y0, -half), (x0, y0, half), (x1, y1 + 0.05, half), (x1, y1 + 0.05, -half)]
            low = [(x, y - 0.07, z) for x, y, z in pts]
            faces(bm, pts + low, [(0, 1, 2, 3), (4, 7, 6, 5), (2, 6, 7, 3), (0, 3, 7, 4), (1, 5, 6, 2)])
        p.add(slope_uv(fix_normals(bm)), "#5b5048:roof")
        for z in (-half + 0.09, 0, half - 0.09):
            p.add(beam((0, peak - 0.08, z), (s * h, eave - 0.02, z), 0.13, 0.15), DARKER)
    for z in (-half + 0.09, half - 0.09):
        p.add(beam((-h, eave + 0.02, z), (h, eave + 0.02, z), 0.14, 0.17), DARKER)
        p.add(beam((0, eave, z), (0, peak - 0.1, z), 0.11, 0.11), DARKER)
    p.add(tube([(0, peak + 0.13, -half), (0, peak + 0.13, half)], 0.075, 6), DARKER)
    return p


def bridge_pier(name="bridgePier", h=6.2):
    """What carries it: a tapering pier of rough stone. y = 0 is the lawn."""
    p = Piece(name, smooth=30)
    p.add(slope_uv(prismatic([(1.5, 0), (1.42, 0.8), (1.1, 1.3), (0.95, h - 0.7)], 4, cap=False, sx=1.15, sz=0.8)), WALL)
    p.add(box(-1.45, 1.45, h - 0.75, h - 0.45, -0.95, 0.95, 0.04), TRIM)
    p.add(box(-1.25, 1.25, h - 0.45, h, -0.75, 0.75, 0.03), WALL)
    return p


# ---- The Headmaster's tower ----

R, SIDES = 4.8, 16
OFF, R2 = 3.2, 8.0  # the office hangs out this far to the north, and is this wide
F, OFFICE = 22.0, 8.4  # its floor, and up to its eaves


def ring(cz, r, y, sides=SIDES):
    k = r / math.cos(math.pi / sides)
    return [(math.sin(TAU * (i + 0.5) / sides) * k, y, cz + math.cos(TAU * (i + 0.5) / sides) * k) for i in range(sides)]


def head_tower(name="headTower"):
    """What dresses the Headmaster's tower. (0, 0, 0) is the foot of its stair;
    its round office sits on top, leaning out over the lawn on corbels, under a
    huddle of steep roofs."""
    p = Piece(name, on=None, smooth=30)
    p.block.append(prismatic([(R, 0), (R, F)], SIDES))
    p.block.append(transform(prismatic([(R2, F), (R2, F + OFFICE)], SIDES), move(0, 0, -OFF)))
    # (Its foot flares out, but not on the side that's in the cloister: the way in.)
    foot = [(R + 0.9, 0), (R + 0.8, 0.9), (R + 0.3, 2.4), (R - 0.02, 4.0)]
    for i in range(7, 18):
        w = math.tan(math.pi / SIDES)
        p.add(slope_uv(loft([[(r * w, y, r), (-r * w, y, r)] for r, y in foot], closed=False, caps=False)), WALL, rot("Y", 360 * i / SIDES))
    for y in (7.4, 13.4):
        p.add(prismatic([(R - 0.02, y - 0.2), (R + 0.24, y), (R + 0.24, y + 0.18), (R - 0.02, y + 0.5)], SIDES, cap=False), TRIM)
    k = 1 / math.cos(math.pi / SIDES)
    for i in range(0, SIDES, 2):
        p.add(rib(0.3, 2.2, 16.6, R * k - 0.3, R * k + 0.2), WALL, rot("Y", 360 * (i + 0.5) / SIDES))
    small = lancet(w=0.62, spring=1.5, frame=0.62)
    for i, y in ((15, 9.0), (1, 12.2), (13, 4.6), (11, 9.6), (9, 5.4), (7, 11.4), (6, 14.2), (12, 13.8), (3, 15.0), (14, 14.6)):
        p.put(small, rot("Y", 360 * i / SIDES) @ move(0, y, R))
    # The corbelling: out from the shaft to the office, in steps.
    steps = 5
    for j in range(steps):
        t0, t1 = j / steps, (j + 1) / steps
        g = lambda t: 1 - math.cos(t * math.pi / 2)
        y0, y1 = 15.8 + 5.7 * t0, 15.8 + 5.7 * t1
        lo, mid, hi = g(t0), g(t0 + (t1 - t0) * 0.75), g(t1)
        at = lambda t, y: ring(-OFF * t, lerp(R - 0.05, R2 + 0.12, t), y)
        p.add(slope_uv(loft([at(lo, y0), at(mid, y1 - 0.34)], caps=False)), WALL)
        p.add(loft([at(mid, y1 - 0.34), at(min(1, hi + 0.02), y1 - 0.28), at(min(1, hi + 0.02), y1), at(hi - 0.02, y1 + 0.02)], caps=False), TRIM)
    # Round the office: a band at its floor and its eaves, ribs up its corners.
    c = move(0, 0, -OFF)
    for y in (F - 0.5, F + OFFICE - 0.7):
        p.add(prismatic([(R2 - 0.02, y - 0.16), (R2 + 0.24, y), (R2 + 0.24, y + 0.2), (R2 - 0.02, y + 0.5)], SIDES, cap=False), TRIM, c)
    for i in range(SIDES):
        p.add(rib(0.3, F - 0.3, F + OFFICE - 0.4, R2 * k - 0.28, R2 * k + 0.16), WALL, c @ rot("Y", 360 * (i + 0.5) / SIDES))
    for i in (1, 2, 3, 13, 14, 15):  # (blind: books behind these)
        p.put(small, c @ rot("Y", 360 * i / SIDES) @ move(0, F + 1.9, R2) @ scale(1.3, 1.3, 1))
    for i in range(SIDES):
        p.put(lancet(w=0.9, spring=1.0, frame=0.6), c @ rot("Y", 360 * i / SIDES) @ move(0, F + 5.4, R2))
    top = F + OFFICE
    arch.ring_top(p, R2, top - 0.3, SIDES, 0.4, 0.45)
    prof = [(R2 + 0.2, top + 0.2), (R2 - 0.1, top + 0.55), (R2 * 0.74, top + 3.4), (R2 * 0.5, top + 7.4), (R2 * 0.27, top + 12.2), (R2 * 0.1, top + 16.6), (0.05, top + 20)]
    p.add(slope_uv(prismatic(prof, SIDES, cap=False)), ROOF, c)
    d = arch.dormer(w=1.4, wall=1.6, deep=2.6)
    p.put(d, *[c @ rot("Y", a) @ move(0, top + 1.6, R2 * 0.84) for a in (45, 135, 225, 315)])
    p.put(vane(2.2), c @ move(0, top + 19.8, 0) @ scale(1.5))
    # Its smaller sisters: hanging turrets, and one with a lantern on the roof.
    t = arch.bartizan("t", r=1.5, h=6.4, roof=7.6)
    for a in (75, 195, 285):
        p.put(t, c @ rot("Y", a) @ move(0, F + 3.4, R2 + 1.1))
    m = c @ move(-3.4, top + 1.4, -2.2)
    p.add(slope_uv(prismatic([(1.5, 0), (1.5, 8.2)], 8, cap=False)), WALL, m)
    p.add(prismatic([(1.48, 7.4), (1.75, 7.6), (1.75, 7.8), (1.48, 8.0)], 8, cap=False), TRIM, m)
    for a in range(0, 360, 90):
        p.put(small, m @ rot("Y", a) @ move(0, 5.0, 1.5))
    p.add(arch.cone_roof(1.5, 7.4, 8, 0.3, 8.2), ROOF, m)
    p.put(vane(1.4), m @ move(0, 15.4, 0))
    ch = arch.chimney("c", 3.0, 1.3, 0.8, 3)
    p.put(ch, c @ move(3.6, top + 5.2, -1.6))
    return p


def old_door(name="oldDoor"):
    """A plain, heavy door: planks, iron straps, a ring and a keyhole. Both
    sides alike; 1.6 m by 2.9, its front +z."""
    plank = lambda w, h, d: box(-w / 2, w / 2, -h / 2, h / 2, -d / 2, d / 2, 0.01)
    p = Piece(name, on="ground", smooth=30)
    for i in range(5):
        p.add(plank(0.314, 2.9, 0.12), WOOD, move(-0.64 + i * 0.32, 1.45, 0))
    for s in (-1, 1):
        for y in (0.45, 1.5, 2.5):
            p.add(plank(1.5, 0.13, 0.03), IRON, move(-0.03, y, s * 0.07))
            for i in range(5):
                p.add(ball(0.03, seg=6, rings=4), IRON, move(-0.64 + i * 0.32, y, s * 0.09))
        p.add(plank(0.2, 0.34, 0.03), IRON, move(0.58, 1.18, s * 0.07))
        p.add(ball(0.05, seg=8, rings=5), BRASS, move(0.58, 1.26, s * 0.1))
    return p


def gargoyle(name="gargoyle"):
    """The Headmaster's doorkeeper: a great stone bird of prey on a drum of
    steps, wings up, as tall as the arch it blocks. Front +z."""
    p = Piece(name, smooth=46)
    p.add(prismatic([(1.0, 0), (1.0, 0.16), (0.92, 0.22), (0.86, 0.24), (0.86, 0.5), (0.95, 0.56), (0.95, 0.66)], 16), TRIM)
    for i in range(16):
        p.add(ball(0.05, seg=7, rings=5), GOLD + "+fine", rot("Y", 22.5 * i) @ move(0, 0.38, 0.88))
    bird = acad.eagle_figure("#b9a06a:metal", "#ffcf6a:plain+glow")
    p.put(bird, move(0, 0.66, -0.12) @ scale(1.85, 2.0, 1.7))
    # Claws round a ball.
    p.add(ball(0.26, 0.2, 0.26, 12, 8), "#b9a06a:metal", move(0, 0.78, 0.12))
    return p


def silver_gadget(name, kind):
    """One of the whirring silver instruments, on a table with thin legs."""
    p = Piece(name, smooth=46)
    for i in range(3):
        a = TAU * i / 3
        s, c = math.sin(a), math.cos(a)
        p.add(tube([(s * 0.3, 0, c * 0.3), (s * 0.2, 0.25, c * 0.2), (s * 0.12, 0.5, c * 0.12), (s * 0.24, 0.78, c * 0.24)], 0.02, 5), OAK)
    p.add(lathe([(0.34, 0.78), (0.36, 0.8), (0.36, 0.83), (0, 0.83)], 18), OAK)
    y = 0.83
    if kind == 0:  # rings in rings, a glass moon in the middle
        p.add(lathe([(0.12, y), (0.1, y + 0.04), (0.025, y + 0.08), (0.02, y + 0.2)], 12), SILVER)
        for tilt, r in ((12, 0.25), (58, 0.21), (100, 0.17)):
            p.add(tube([(math.cos(TAU * i / 20) * r, math.sin(TAU * i / 20) * r, 0) for i in range(21)], 0.011, 5), SILVER, move(0, y + 0.44, 0) @ rot("Y", tilt) @ rot("X", tilt * 0.6))
        p.add(ball(0.075, seg=12, rings=8), "#bfe4ff:plain+glow", move(0, y + 0.44, 0))
    elif kind == 1:  # puffs of smoke, and scales
        p.add(ball(0.14, 0.12, 0.14, 14, 8), SILVER, move(0, y + 0.13, 0))
        p.add(tube([(0, y + 0.22, 0), (0.02, y + 0.36, 0), (0.09, y + 0.46, 0), (0.18, y + 0.44, 0), (0.2, y + 0.36, 0)], [0.035, 0.024, 0.02, 0.024, 0.045], 8), SILVER)
        p.add(tube([(-0.1, y + 0.2, 0), (-0.2, y + 0.34, 0), (-0.15, y + 0.46, 0)], [0.024, 0.018, 0.03], 7), SILVER)
        p.add(ball(0.05, seg=9, rings=6), "#c9ffdc:plain+glow", move(-0.15, y + 0.5, 0))
    else:  # an hourglass in a ladder of wheels
        for s in (-1, 1):
            p.add(tube([(s * 0.13, y, 0), (s * 0.13, y + 0.5, 0)], 0.012, 5), SILVER)
            p.add(lathe([(0.17, 0), (0.17, 0.025), (0, 0.025)], 16), SILVER, move(0, y + (0.0 if s < 0 else 0.5), 0))
        p.add(lathe([(0.0, y + 0.03), (0.1, y + 0.05), (0.1, y + 0.14), (0.015, y + 0.26), (0.1, y + 0.38), (0.1, y + 0.47), (0, y + 0.49)], 14), "#e8d08a:plain+glow")
        for i in range(8):
            p.add(box(-0.012, 0.012, 0.2, 0.25, -0.01, 0.01), SILVER + "+fine", move(0, y + 0.26, 0) @ rot("Z", 45 * i))
        p.add(tube([(math.cos(TAU * i / 20) * 0.21, y + 0.26 + math.sin(TAU * i / 20) * 0.21, 0) for i in range(21)], 0.012, 5), SILVER)
    return p


def sword_case(name="swordCase"):
    """A glass case on the wall with a silver sword in it, rubies in its hilt.
    Front +z, its back at z = 0; 1.9 m wide, the middle at y = 0."""
    p = Piece(name, on="wall", smooth=40)
    p.add(prism([(-0.95, -0.3), (0.95, -0.3), (0.95, 0.3), (-0.95, 0.3)], 0, 0.03), "#5a1226:cloth")
    for a, b, c, d in ((-1.0, 1.0, 0.28, 0.36), (-1.0, 1.0, -0.36, -0.28), (-1.0, -0.92, -0.36, 0.36), (0.92, 1.0, -0.36, 0.36)):
        p.add(box(a, b, c, d, 0, 0.14, 0.012), GOLD)
    m = move(0, 0, 0.08)
    p.add(prism([(-0.36, -0.035), (0.72, -0.03), (0.84, 0), (0.72, 0.03), (-0.36, 0.035)], -0.008, 0.008), SILVER, m)
    p.add(box(-0.41, -0.35, -0.17, 0.17, -0.025, 0.025, 0.01), SILVER, m)
    p.add(tube([(-0.4, 0, 0), (-0.64, 0, 0)], 0.026, 8), "#8f8a80:cloth", m)
    for x, y, r in ((-0.68, 0, 0.05), (-0.38, 0.19, 0.03), (-0.38, -0.19, 0.03), (-0.38, 0, 0.026)):
        p.add(ball(r, seg=9, rings=6), "#ff2a3c:plain+glow", m @ move(x, y, 0.012))
    return p


# ---- The Trophy Room, the caretaker's office, the Duelling Club ----


def cup(p, m, k, mat, kind):
    if kind == 0:
        p.add(lathe([(0.09, 0), (0.09, 0.03), (0.025, 0.06), (0.02, 0.12), (0.07, 0.17), (0.12, 0.27), (0.135, 0.38), (0.115, 0.38), (0.06, 0.2), (0, 0.18)], 12, cap=False), mat, m @ scale(k))
        for s in (-1, 1):
            p.add(tube([(s * 0.12, 0.35, 0), (s * 0.2, 0.34, 0), (s * 0.19, 0.24, 0), (s * 0.09, 0.2, 0)], 0.012, 5), mat, m @ scale(k))
    elif kind == 1:  # a shield on a stand
        p.add(transform(prism([(-0.15, 0.34), (0, 0.38), (0.15, 0.34), (0.14, 0.16), (0, 0.02), (-0.14, 0.16)], -0.015, 0.015, bevel=0.008), rot("X", -10)), mat, m @ scale(k))
        p.add(transform(prism(foil(0, 0.22, 0.08, 5, 3), 0.015, 0.03), rot("X", -10)), "accent:metal", m @ scale(k))
    elif kind == 2:  # a plate
        p.add(transform(lathe([(0, 0), (0.1, 0.005), (0.17, 0.03), (0.17, 0.04), (0.1, 0.016), (0, 0.012)], 18, cap=False), move(0, 0.18, 0) @ rot("X", 78)), mat, m @ scale(k))
    else:  # a golden ball with wings
        p.add(turned([(0.07, 0), (0.05, 0.03), (0.015, 0.06), (0.015, 0.16)], 10), OAK, m @ scale(k))
        p.add(ball(0.06, seg=10, rings=7), GOLD, m @ scale(k) @ move(0, 0.22, 0))
        for s in (-1, 1):
            p.add(tube([(s * 0.05, 0.24, 0), (s * 0.15, 0.33, 0), (s * 0.27, 0.3, 0)], [0.012, 0.035, 0.004], 5, flat=0.2), SILVER, m @ scale(k))


def trophy_case(name, seed):
    """A tall glass-fronted case full of cups (2.4 m wide, 3 m high; its back
    at z = 0, front +z)."""
    p = Piece(name, on=["ground", "wall"], smooth=40)
    r = Rand(seed)
    w, h, d = 2.4, 3.0, 0.62
    p.add(box(-w / 2, w / 2, 0, 0.7, 0, d, 0.02), OAK)
    for x in (-0.8, 0, 0.8):
        p.add(box(x - 0.34, x + 0.34, 0.12, 0.58, d - 0.005, d + 0.025, 0.02), WOOD)
    p.add(box(-w / 2, w / 2, 0.7, h - 0.2, 0, 0.04), "#3d1a24:cloth")
    for s in (-1, 1):
        p.add(box(s * w / 2 - 0.05, s * w / 2 + 0.05, 0.7, h - 0.2, 0, d, 0.012), OAK)
    p.add(box(-0.035, 0.035, 0.7, h - 0.2, d - 0.06, d, 0.01), OAK)
    p.add(sweep([(0, 0), (0.06, 0.02), (0.1, 0.12), (0.16, 0.2), (0, 0.2)], [(-w / 2, h - 0.2, 0), (-w / 2, h - 0.2, d), (w / 2, h - 0.2, d), (w / 2, h - 0.2, 0)], up=(0, 1, 0)), OAK)
    p.add(box(-w / 2, w / 2, h - 0.2, h - 0.04, 0, d), OAK)
    mats = (GOLD, SILVER, GOLD, "#b0723a:metal")
    for y in (0.72, 1.34, 1.96):
        if y > 1:
            p.add(box(-w / 2 + 0.05, w / 2 - 0.05, y - 0.035, y, 0.04, d - 0.08, 0.008), OAK)
        for i in range(6):
            x = -0.98 + i * 0.39 + r(-0.04, 0.04)
            cup(p, move(x, y, 0.28 + r(-0.06, 0.08)) @ rot("Y", r(-14, 14)), r(0.92, 1.35), mats[int(r(0, 3.99))], int(r(0, 3.6)))
    # A little light under the top.
    p.add(box(-w / 2 + 0.1, w / 2 - 0.1, h - 0.235, h - 0.215, d - 0.18, d - 0.1), "#ffe2a8:plain+glow")
    return p


def filing_cabinet(name="filingCabinet"):
    """Every crime in this school since 1973 (1 m wide, 1.9 m high)."""
    p = Piece(name, on=["ground", "wall"], smooth=36)
    r = Rand(8)
    p.add(box(-0.5, 0.5, 0, 1.9, 0, 0.6, 0.015), OAK)
    for j in range(5):
        for i in range(2):
            x, y = -0.24 + i * 0.48, 0.1 + j * 0.35
            out = 0.14 if (i, j) == (1, 3) else 0.0
            p.add(box(x - 0.215, x + 0.215, y, y + 0.31, 0.5, 0.63 + out, 0.012), WOOD)
            p.add(box(x - 0.07, x + 0.07, y + 0.17, y + 0.23, 0.625 + out, 0.64 + out), LINEN)
            p.add(tube([(x - 0.05, y + 0.1, 0.63 + out), (x, y + 0.085, 0.665 + out), (x + 0.05, y + 0.1, 0.63 + out)], 0.01, 5), IRON)
            if out:
                for q in range(9):
                    z = 0.53 + q * 0.024
                    p.add(box(x - 0.18, x + 0.18, y + 0.1, y + 0.34 + r(-0.03, 0.05), z, z + 0.008), LINEN)
    for q in range(6):
        p.add(box(-0.42, -0.08, 1.9 + q * 0.05, 1.945 + q * 0.05, 0.12, 0.5, 0.004), LINEN, move(r(-0.03, 0.03), 0, r(-0.03, 0.03)))
    return p


def duel_runner(name="duelRunner", long=2.4, w=2.2):
    """A length of the duelling stage's cloth, along x: midnight blue, the
    phases of the moon in gold down the middle."""
    p = Piece(name, smooth=40)
    p.add(box(-long / 2, long / 2, 0, 0.012, -w / 2, w / 2), "#1d2a63:cloth")
    for s in (-1, 1):
        p.add(box(-long / 2, long / 2, 0.012, 0.016, s * (w / 2 - 0.16) - 0.035, s * (w / 2 - 0.16) + 0.035), GOLD)
        for i in range(8):
            x = -long / 2 + (i + 0.5) * long / 8
            p.add(prism(foil(0, 0, 0.055, 4, 3), 0, 0.004, back=False), GOLD + "+fine", move(x, 0.013, s * (w / 2 - 0.3)) @ rot("X", -90))
    flat = rot("X", -90)
    n = 14
    for x, t in ((-0.9, 0.35), (-0.3, 0.85), (0.3, 1.0), (0.9, -0.6)):
        r = 0.24
        lit = [(math.sin(math.pi * i / n) * r, math.cos(math.pi * i / n) * r) for i in range(n + 1)]
        inner = [(math.sin(math.pi * i / n) * r * (1 - 2 * abs(t)), math.cos(math.pi * i / n) * r) for i in range(n + 1)]
        bm = prism(lit + inner[::-1][1:-1], 0, 0.004, back=False)
        p.add(bm, GOLD, move(x, 0.013, 0) @ flat @ (scale(-1, 1, 1) if t < 0 else scale(1)))
        p.add(tube([(math.cos(TAU * i / 24) * (r + 0.05), 0.014, math.sin(TAU * i / 24) * (r + 0.05)) for i in range(25)], 0.009, 4), GOLD + "+fine", move(x, 0, 0))
    return p


def kitten_plate(name, coat, bow, turn):
    """A plate for the wall with a kitten on it, wearing a bow. It mews. (0.5 m
    across, its middle at y = 0, front +z.)"""
    p = Piece(name, on="wall", smooth=46)
    p.add(transform(lathe([(0, 0.012), (0.17, 0.014), (0.2, 0.03), (0.25, 0.045), (0.25, 0.03), (0.19, 0.0), (0, 0.0)], 24, cap=False), rot("X", 90)), "#f4e6ea:plain")
    p.add(transform(lathe([(0.2, 0.033), (0.235, 0.044)], 24, cap=False), rot("X", 90)), bow + ":plain")
    m = move(0, -0.02, 0.012) @ rot("Z", turn)
    p.add(ball(0.095, 0.1, 0.03, 12, 7), coat, m @ move(0, -0.07, 0))
    p.add(ball(0.085, 0.075, 0.045, 12, 8), coat, m @ move(0, 0.05, 0.01))
    for s in (-1, 1):
        p.add(prism([(-0.03, 0), (0.03, 0), (0.008, 0.065)], 0, 0.02, bevel=0.004), coat, m @ move(s * 0.05, 0.09, 0.0) @ rot("Z", -s * 16))
        p.add(prism([(-0.016, 0), (0.016, 0), (0.004, 0.036)], 0.02, 0.023), "#f0a8b8:plain", m @ move(s * 0.05, 0.095, 0.0) @ rot("Z", -s * 16))
        p.add(ball(0.017, 0.021, 0.01, 9, 6), "#4f9fd8:plain+glow", m @ move(s * 0.032, 0.055, 0.05))
        p.add(ball(0.007, 0.015, 0.006, 6, 5), "#15121c:plain", m @ move(s * 0.032, 0.055, 0.058))
        p.add(prism([(0, 0), (0.05, 0.03), (0.05, -0.03)], 0, 0.014, bevel=0.004), bow + ":cloth", m @ move(0, -0.025, 0.04) @ scale(s, 1, 1))
        for k in (-1, 0, 1):
            p.add(tube([(s * 0.03, 0.03, 0.054), (s * 0.1, 0.03 + k * 0.018, 0.05)], 0.0018, 3), "#ffffff:plain+fine", m)
        p.add(ball(0.026, 0.022, 0.02, 8, 5), coat, m @ move(s * 0.045, -0.15, 0.02))
    p.add(ball(0.009, 0.007, 0.008, 7, 5), "#e88a9a:plain", m @ move(0, 0.032, 0.057))
    return p


# ---- Under the trapdoor ----

BROWN = "#6b4a33:hide"


def still(b, coat):
    """A Beast that never moves: no bones. coat(points, normals): where it's
    pale (1) and where it's dark (0)."""
    verts = list(b.bm.verts)
    at = np.array([v.co for v in verts], np.float32)
    b.bm.normal_update()
    pale = coat(at, np.array([v.normal for v in verts], np.float32))
    layer = b.bm.verts.layers.float["tint"]
    for v, k in zip(verts, pale.tolist()):
        v[layer] = -0.55 + 0.9 * k
    transform(b.bm, rot("Y", 180))
    b.face = None
    b.skin = None
    b.extra.pop("joints", None)
    return b


def dog_body(name="fluffyBody"):
    """Fluffy, but for his heads: lying down, front paws out, 2.4 m high at the
    shoulder. He looks toward +z."""
    b = Beast(name, [("body", None, 0, 0, 0)])
    c = Clay(0.055)
    # (Modeled looking toward -z like all beasts, turned round at the end.)
    c.ball((0, 1.35, -0.55), (1.15, 1.1, 1.35), "body", 0.3)
    c.ball((0, 1.15, 0.9), (0.95, 0.95, 1.4), "body", 0.3)
    c.ball((0, 1.05, 2.1), (1.0, 1.0, 0.95), "body", 0.3)
    c.ball((0, 1.9, -0.85), (0.8, 0.5, 0.8), "body", 0.3)
    c.ball((0.85, 0.85, -0.75), (0.5, 0.85, 0.6), "body", 0.25)
    c.rod([(0.98, 0.7, -0.6, 0.42), (1.0, 0.36, -1.1, 0.35), (0.98, 0.3, -2.1, 0.3), (0.96, 0.26, -2.75, 0.29)], "body", 0.15)
    c.ball((0.96, 0.24, -3.0), (0.4, 0.26, 0.42), "body", 0.1)
    for dx in (-0.25, -0.085, 0.085, 0.25):
        c.ball((0.96 + dx, 0.18, -3.34 + abs(dx) * 0.5), (0.1, 0.17, 0.18), "body", 0.05)
    c.ball((0.95, 0.75, 1.95), (0.5, 0.75, 0.85), "body", 0.2)
    c.rod([(1.15, 0.32, 1.7, 0.3), (1.22, 0.22, 1.0, 0.24)], "body", 0.12)
    c.ball((1.22, 0.2, 0.7), (0.3, 0.2, 0.36), "body", 0.1)
    c.rod([(0, 1.2, 2.9, 0.28), (0.5, 0.6, 3.5, 0.2), (1.3, 0.2, 3.5, 0.17), (1.9, 0.16, 3.0, 0.12), (2.1, 0.14, 2.5, 0.05)], "body", 0.12)
    # Where the necks come out.
    c.ball((0, 2.15, -1.35), (0.55, 0.5, 0.5), "body", 0.25)
    c.ball((0.72, 1.85, -1.4), (0.5, 0.5, 0.5), "body", 0.25)

    def coat(p, n):
        x, y, z = p.T
        return np.clip(0.2 + step(0.1, -0.6, n[:, 1]) * 0.3 + step(0.6, 0.15, y) * 0.35 + 0.26 * bumps(p, 0.8, 5) + 0.14 * bumps(p, 0.2, 9), 0, 1)

    b.clay(c, BROWN, 6500, move=lambda p, n: 0.03 * bumps(p, 0.3, 3) + 0.016 * bumps(p, 0.1, 4))
    for dx in (-0.25, -0.085, 0.085, 0.25):
        b.both("body", tube([(0, 0.17, 0), (0, 0.12, -0.13), (0, 0.02, -0.2)], [0.05, 0.036, 0.006], 6), "#17131a:bone", move(0.96 + dx, 0, -3.44 + abs(dx) * 0.5))
    return still(b, coat)


def dog_head(name="fluffyHead"):
    """One of his heads, on its neck. The neck's root is (0, 0, 0); it looks
    toward +z, and out over whoever is in front of it."""
    b = Beast(name, [("body", None, 0, 0, 0)])
    c = Clay(0.035)
    c.rod([(0, -0.25, 0.2, 0.52), (0, 0.2, -0.25, 0.48), (0, 0.5, -0.65, 0.42)], "body", 0.2)
    c.ball((0, 0.62, -0.9), (0.47, 0.42, 0.48), "body", 0.15)
    c.ball((0.27, 0.45, -1.05), (0.22, 0.28, 0.3), "body", 0.1)  # jowls
    c.rod([(0, 0.6, -1.15, 0.3), (0, 0.55, -1.5, 0.25), (0, 0.55, -1.72, 0.22)], "body", 0.1)
    c.ball((0.14, 0.42, -1.6), (0.14, 0.2, 0.22), "body", 0.07)
    c.ball((0, 0.7, -1.88), (0.13, 0.1, 0.08), "body", 0.03)
    c.ball((0.2, 0.86, -1.2), (0.15, 0.08, 0.14), "body", 0.05, rot("Y", 20))  # brows
    c.ball((0.235, 0.74, -1.3), 0.085, None, 0.03, dig=True)
    # The lower jaw, open a hand's width.
    c.rod([(0, 0.22, -1.0, 0.24), (0, 0.13, -1.4, 0.18), (0, 0.14, -1.64, 0.14)], "body", 0.06)
    c.block((0, 0.3, -1.6), (0.7, 0.07, 0.62), None, 0.03, 0.02, dig=True)
    c.rod([(0.36, 0.92, -0.75, 0.13), (0.52, 0.72, -0.72, 0.13), (0.56, 0.4, -0.78, 0.09), (0.55, 0.26, -0.82, 0.04)], "body", 0.06, 0.5, (0, 0, 1))  # ears

    def coat(p, n):
        x, y, z = p.T
        muzzle = step(-1.3, -1.6, z) * 0.5
        return np.clip(0.2 + step(0.1, -0.6, n[:, 1]) * 0.3 + muzzle + 0.22 * bumps(p, 0.5, 6) + 0.12 * bumps(p, 0.15, 8), 0, 1)

    b.clay(c, BROWN, 5200, move=lambda p, n: 0.016 * bumps(p, 0.2, 3) + 0.01 * bumps(p, 0.07, 4))
    b.put_on("body", ball(0.13, 0.09, 0.06, 10, 7), "#17131a:hide", move(0, 0.72, -1.93), wear=0.2)
    b.both("body", ball(0.062, seg=10, rings=7), "#ffb03a:plain+glow", move(0.215, 0.745, -1.285))
    b.both("body", ball(0.026, seg=7, rings=5), "#0d0a10:plain", move(0.222, 0.75, -1.338))
    for i in range(6):
        z = -1.78 + i * 0.1
        k = 1.5 if i == 1 else 0.8
        b.both("body", tube([(0, 0, 0), (0, -0.07 * k, 0.0), (0.006, -0.14 * k, 0.012)], [0.028 * k, 0.02 * k, 0.003], 6), "#e9dfc6:bone", move(0.13 + min(i, 3) * 0.022, 0.36, z), wear=0.1)
        b.both("body", tube([(0, 0, 0), (0, 0.06 * k, 0), (0, 0.11 * k, 0.008)], [0.024 * k, 0.018 * k, 0.003], 6), "#e9dfc6:bone", move(0.1 + min(i, 3) * 0.018, 0.24, z + 0.08), wear=0.1)
    b.put_on("body", ball(0.09, 0.025, 0.24, 10, 6), "#a8404c:hide", move(0, 0.265, -1.5), wear=0.1)
    return still(b, coat)


def trap_lid(name="trapLid", w=1.9):
    """The trapdoor (its middle is (0, 0, 0), its top just over the floor)."""
    p = Piece(name, on=None, smooth=34)
    r = Rand(5)
    for i in range(6):
        x = -w / 2 + w * i / 6
        p.add(tint(box(x + 0.006, x + w / 6 - 0.006, -0.08, 0.03, -w / 2, w / 2, 0.01), r(-0.15, 0.1)), OAK)
    for z in (-0.6, 0.6):
        p.add(box(-w / 2, w / 2 - 0.2, 0.028, 0.048, z - 0.05, z + 0.05, 0.008), IRON)
    p.add(tube([(math.cos(TAU * i / 16) * 0.13, 0.055, math.sin(TAU * i / 16) * 0.13) for i in range(17)], 0.016, 6), IRON, move(w / 2 - 0.35, 0, 0))
    return p


def snare(name, seed, size=5.0):
    """A quarter of the Devil's Snare: a tangle of black-green creepers over
    (0..size, 0..size), about y = 0."""
    p = Piece(name, on=None, smooth=60)
    r = Rand(seed)
    for i in range(34):
        x, z, a = r(0.1, size - 0.1), r(0.1, size - 0.1), r(0, TAU)
        pts, rad = [], []
        n = 9
        k = r(0.09, 0.2)
        for j in range(n):
            pts.append((min(size + 0.2, max(-0.2, x)), r(-0.32, 0.04) + (0.12 if j % 3 == 1 else 0), min(size + 0.2, max(-0.2, z))))
            rad.append(k * (1 - 0.8 * (j / (n - 1)) ** 2) + 0.012)
            a += r(-0.75, 0.75)
            x += math.sin(a) * 0.42
            z += math.cos(a) * 0.42
        p.add(tint(tube(pts, rad, 6), r(-0.25, 0.2)), "#2c4630:bark" if i % 3 else "#3d5a34:bark")
    for i in range(16):  # and feelers, curling up out of it
        x, z, a = r(0.3, size - 0.3), r(0.3, size - 0.3), r(0, TAU)
        h = r(0.35, 0.95)
        s, c = math.sin(a), math.cos(a)
        pts = [(x, -0.2, z), (x + s * 0.06, h * 0.5, z + c * 0.06), (x + s * 0.2, h * 0.9, z + c * 0.2), (x + s * 0.38, h, z + c * 0.38), (x + s * 0.48, h * 0.84, z + c * 0.48), (x + s * 0.42, h * 0.72, z + c * 0.42)]
        p.add(tube(pts, [0.07, 0.05, 0.036, 0.026, 0.018, 0.006], 5), "#4a6b3c:bark")
    return p


def big_chess(kind):
    """A chessman as tall as a troll, of stone in the accent color, chipped by
    old games. Looks toward +z."""
    p = Piece("chess" + kind, smooth=42)
    M, T = "accent:plain", "accent:metal"
    base = [(0.62, 0), (0.62, 0.14), (0.58, 0.18), (0.58, 0.26), (0.5, 0.34), (0.42, 0.42)]
    p.add(lathe(base + [(0, 0.42)], 20, cap=False), M)
    p.add(lathe([(0.6, 0.17), (0.635, 0.2), (0.6, 0.23)], 20, cap=False), T)
    if kind == "Pawn":
        p.add(lathe([(0.4, 0.42), (0.26, 0.6), (0.2, 1.0), (0.24, 1.15), (0.36, 1.2), (0.36, 1.27), (0.2, 1.34), (0.17, 1.4)], 18, cap=False), M)
        p.add(ball(0.32, 0.36, 0.32, 16, 10), M, move(0, 1.68, 0))
        p.add(prism([(-0.17, 0), (0.17, 0), (0.14, 0.05), (-0.14, 0.05)], 0.24, 0.35), "#0d0b12:plain", move(0, 1.7, 0))
        p.add(tube([(0, 1.98, -0.24), (0, 2.12, 0), (0, 1.95, 0.27)], 0.045, 6), T)
    elif kind == "Rook":
        p.add(lathe([(0.42, 0.42), (0.36, 0.7), (0.34, 1.6), (0.46, 1.8), (0.5, 1.9), (0.5, 2.0), (0, 2.0)], 18, cap=False), M)
        for i in range(8):
            p.add(box(-0.11, 0.11, 2.0, 2.3, 0.36, 0.5, 0.015), M, rot("Y", 45 * i))
        for i in range(4):
            p.add(box(-0.05, 0.05, 1.0, 1.45, 0.3, 0.36), "#0d0b12:plain", rot("Y", 90 * i))
    elif kind == "Knight":
        out = [(-0.42, 0), (0.34, 0), (0.3, 0.3), (0.16, 0.6), (0.16, 0.9), (0.26, 1.02), (0.44, 0.94), (0.66, 0.9), (0.78, 0.99), (0.76, 1.16), (0.56, 1.32), (0.32, 1.54), (0.18, 1.66), (0.12, 1.92), (0.0, 1.66), (-0.18, 1.5), (-0.4, 1.16), (-0.5, 0.7)]
        turn = move(0, 0.42, 0) @ rot("Y", -90)
        p.add(prism(out, -0.2, 0.2, bevel=0.07), M, turn)
        for i in range(7):  # the mane
            t = i / 6
            p.add(ball(0.12, 0.13, 0.1, 8, 6), M, turn @ move(lerp(-0.5, -0.02, t ** 1.3), lerp(0.5, 1.62, t), 0))
        for s in (-1, 1):
            p.add(ball(0.045, seg=8, rings=6), T, turn @ move(0.32, 1.36, s * 0.2))
            p.add(tube([(0.66, 1.0, s * 0.19), (0.3, 1.14, s * 0.215), (-0.05, 1.4, s * 0.21)], 0.025, 5), T, turn)
        p.add(tube([(0.5, 0.92, -0.21), (0.56, 1.32, -0.21), (0.56, 1.32, 0.21), (0.5, 0.92, 0.21)], 0.025, 5), T, turn)
    elif kind == "Bishop":
        p.add(lathe([(0.42, 0.42), (0.27, 0.7), (0.2, 1.4), (0.24, 1.52), (0.38, 1.58), (0.38, 1.66), (0.2, 1.74), (0.27, 1.92), (0.3, 2.12), (0.22, 2.4), (0.06, 2.66), (0, 2.68)], 18, cap=False), M)
        p.add(box(-0.025, 0.025, -0.24, 0.2, 0.05, 0.31), "#0d0b12:plain", move(0.09, 2.28, 0) @ rot("Z", -24) @ rot("X", -8))
        p.add(ball(0.075, seg=9, rings=6), T, move(0, 2.74, 0))
    else:
        king = kind == "King"
        k = 1.12 if king else 1.0
        p.add(lathe([(0.44, 0.42), (0.3, 0.8), (0.22, 1.5 * k), (0.27, 1.66 * k), (0.42, 1.72 * k), (0.42, 1.8 * k), (0.22, 1.9 * k), (0.28, 2.1 * k), (0.38, 2.5 * k), (0.3, 2.52 * k), (0, 2.46 * k)], 18, cap=False), M)
        for i in range(8):
            p.add(lathe([(0.055, 0), (0.05, 0.12), (0, 0.24)], 6, cap=False), T, rot("Y", 45 * i) @ move(0, 2.48 * k, 0.34))
        if king:
            p.add(box(-0.04, 0.04, 2.7, 3.24, -0.04, 0.04, 0.01), T)
            p.add(box(-0.16, 0.16, 2.98, 3.06, -0.04, 0.04, 0.01), T)
        else:
            p.add(ball(0.13, seg=10, rings=7), T, move(0, 2.62, 0))
    return p


def flask(name, kind):
    """One of the seven bottles (the brew in the accent color)."""
    p = Piece(name, smooth=50)
    brew, glass = "accent:plain+glow", "#8fa5a8:metal"
    prof = [
        [(0.1, 0), (0.15, 0.05), (0.16, 0.12), (0.1, 0.22), (0.035, 0.28), (0.03, 0.42)],
        [(0.075, 0), (0.08, 0.02), (0.08, 0.3), (0.035, 0.37), (0.03, 0.48)],
        [(0.06, 0), (0.085, 0.03), (0.045, 0.1), (0.075, 0.16), (0.04, 0.22), (0.025, 0.26), (0.025, 0.33)],
    ][kind]
    p.add(lathe(prof, 14), brew)
    top = prof[-1][1]
    p.add(lathe([(0.045, top - 0.03), (0.05, top), (0.03, top + 0.01)], 12), glass)
    p.add(lathe([(0.024, top), (0.03, top + 0.05), (0, top + 0.055)], 8), "#8a6a45:bark")
    p.add(lathe([(prof[1][0] + 0.006, 0.03), (prof[1][0] + 0.006, 0.045)], 14, cap=False), glass)
    return p


def build():
    """Everything in cloister.pack: (piece, how far shade reaches, rays)."""
    out = [
        (cloister_bay(), 0.6, 32),
        (cloister_bay("cloisterDoor", True), 0.6, 32),
        (fan_vault(), 0.5, 32),
        (covered_bridge(), 0.7, 32),
        (bridge_pier(), 1.0, 24),
        (head_tower(), 1.5, 32),
        (gargoyle(), 0.5, 32),
        (sword_case(), 0.1, 24),
        (old_door(), 0.2, 40),
        (trophy_case("trophyCase1", 2), 0.3, 32),
        (trophy_case("trophyCase2", 5), 0.3, 32),
        (filing_cabinet(), 0.2, 24),
        (duel_runner(), 0.1, 16),
        (kitten_plate("kittenPlate1", "#c9b8a8:cloth", "#e0607f", 8), 0.06, 24),
        (kitten_plate("kittenPlate2", "#5a5260:cloth", "#8a5ad0", -10), 0.06, 24),
        (kitten_plate("kittenPlate3", "#d98f4a:cloth", "#3f9fb8", 3), 0.06, 24),
        (dog_body(), 0.8, 32),
        (dog_head(), 0.4, 32),
        (trap_lid(), 0.2, 16),
        (snare("snare1", 11), 0.4, 24),
        (snare("snare2", 29), 0.4, 24),
    ]
    out += [(silver_gadget(f"gadget{k + 1}", k), 0.2, 24) for k in range(3)]
    out += [(big_chess(k), 0.5, 32) for k in ("Pawn", "Rook", "Knight", "Bishop", "Queen", "King")]
    out += [(flask(f"flask{k + 1}", k), 0.1, 24) for k in range(3)]
    return out


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
