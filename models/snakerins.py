# The dungeons and Slytherin's common room under the lake: the stone serpent
# that guards the door, pillars with snakes round them, windows into the water,
# the founder, the Hollow. And the owls that moved into their old tower. Run by
# build.sh.
#
# The sizes come from the castle's floor plan, shared/src/levels/academySnake.ts.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from architecture import GOLD, IRON, JAMB, OAK, SMOOTH, mould, plane
from furniture import CLOTH, turned
from lib import pack
from lib.shapes import *
from mathutils import noise

STONE = "#7f8f88:rock"  # what's carved down here
PALE = "#a3b2a8:rock"
DARK = "#46534e:rock"
SNAKE = "#5f7f6c:rock"  # stone, too, but greener
BELLY = "#9fb3a0:rock"
SILVER = "#c9ccd8:metal"
BONE = "#e4e0cc:plain"
EYE = "#6fffb0:plain+glow"
CLEAR = "#dfeaff:clear+glow"  # glass you can see through (client/src/graphics/clearGlass.ts)


def facing(at, way, up=(0, 1, 0)):
    """Puts something that looks along +z at a spot, looking that way."""
    z = Vector(way).normalized()
    x = Vector(up).cross(z)
    if x.length < 0.05:
        x = Vector((1, 0, 0)).cross(z) if abs(z.x) < 0.9 else Vector((0, 0, 1)).cross(z)
    x.normalize()
    y = z.cross(x)
    return Matrix.Translation(at) @ Matrix((x, y, z)).transposed().to_4x4()


def boxy(w, h, z, n=16, sharp=0.72, low=1.0, y=0.0):
    """A ring across +z: an oval with some corners to it. low: how much of its
    height it has below the middle."""
    ring = []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        ring.append((math.copysign(abs(c) ** sharp, c) * w, y + math.copysign(abs(s) ** sharp, s) * h * (low if s < 0 else 1), z))
    return ring


def small_head(mat=SNAKE, eyes=EYE):
    """A little snake's head, about 1 long, its neck at the origin. (+z)"""
    p = Piece("head", on=None, smooth=60)
    p.add(fix_normals(loft([boxy(w, h, z, 10, 0.85) for z, w, h in ((-0.15, 0.2, 0.2), (0.1, 0.25, 0.21), (0.35, 0.36, 0.23), (0.6, 0.3, 0.2), (0.85, 0.19, 0.14), (1.0, 0.07, 0.06))])), mat)
    for s in (-1, 1):
        p.add(ball(0.075, seg=7, rings=5), eyes, move(s * 0.27, 0.13, 0.55))
        p.add(tube([(s * 0.1, 0.17, 0.8), (s * 0.26, 0.23, 0.58), (s * 0.27, 0.18, 0.32)], [0.03, 0.06, 0.03], 5), mat)
    return p


def snake(p, path, r, mat=SNAKE, eyes=EYE, head=1.0, tail=0.12, n=8):
    """A snake along a path, tail first, with its head at the end."""
    count = len(path)
    girth = [r * (tail + (1 - tail) * smooth(i / (count * 0.45))) * (1 - 0.28 * smooth((i / count - 0.8) / 0.2)) for i in range(count)]
    p.add(tube(path, girth, n), mat)
    if head:
        a, b = Vector(path[-2]), Vector(path[-1])
        p.put(small_head(mat, eyes), facing(b, b - a) @ scale(r * 2.9 * head))
    return p


# ---- The serpent over the door ----

NECK = 5.2  # (NECK in client/src/levels/Serpent.ts)


def serpent_neck(name="serpentNeck"):
    """Its neck, straight along +z. The game bends it, so it has a lot of
    rings; plates across its belly, scales in rows, a hood behind the head."""
    p = Piece(name, on=None, smooth=50)
    rows = 74
    rings = []
    n = 20
    for i in range(rows + 1):
        t = i / rows
        z = NECK * t
        hood = math.exp(-((t - 0.86) / 0.085) ** 2)
        w = lerp(0.33, 0.2, t) + 0.26 * hood
        h = lerp(0.33, 0.19, t) - 0.05 * hood
        plate = 0.94 + 0.06 * (1 if i % 2 else 0)
        ring = []
        for k in range(n):
            a = TAU * k / n
            c, s = math.cos(a), math.sin(a)
            bump = plate if s < -0.45 else 1 + 0.045 * (1 if (k + i) % 2 else -1)
            ring.append((c * w * bump, s * h * bump, z))
        rings.append(ring)
    body = loft(rings)
    tint(body, lambda co: 0.25 if co.y < -0.1 else -0.12 + 0.1 * noise.noise(co * 3))
    p.add(fix_normals(body), SNAKE)
    # A ridge of spines down its back.
    for i in range(26):
        z = 0.2 + (NECK - 0.5) * i / 25
        h = lerp(0.33, 0.19, z / NECK)
        p.add(prism([(0, -0.03), (0.13, -0.03), (0.0, 0.1)], -0.018, 0.018), DARK, move(0, h - 0.01, z) @ rot("Y", 90) @ scale(1.0 - 0.3 * i / 25))
    return p


def serpent_head(name="serpentHead"):
    """All of its head but the lower jaw. The neck ends at the origin; its
    snout is 0.62 m in front (+z). Its eyes are the game's (Serpent.ts)."""
    p = Piece(name, on=None, smooth=55)
    top = [boxy(w, h, z, 18, 0.72, low, y) for z, w, h, low, y in ((-0.3, 0.19, 0.18, 1.0, 0.0), (-0.12, 0.23, 0.19, 0.8, 0.0), (0.06, 0.29, 0.19, 0.45, 0.0), (0.22, 0.285, 0.18, 0.28, 0.0), (0.38, 0.225, 0.15, 0.25, 0.0), (0.5, 0.165, 0.115, 0.3, 0.0), (0.59, 0.105, 0.08, 0.4, 0.0), (0.625, 0.04, 0.035, 0.6, 0.01))]
    skull = loft(top)
    tint(skull, lambda co: 0.12 * noise.noise(co * 9) - 0.06)
    p.add(fix_normals(skull), SNAKE)
    p.add(transform(prism(rounded(0.36, 0.5, 0.12), 0, 0.02, back=False), move(0, -0.045, 0.25) @ rot("X", 90)), "#2a1418:plain")  # the roof of its mouth
    for s in (-1, 1):
        # A heavy brow, horns swept back, nostrils, fangs, scales along its lip.
        p.add(tube([(s * 0.1, 0.12, 0.52), (s * 0.2, 0.185, 0.4), (s * 0.235, 0.19, 0.25), (s * 0.2, 0.17, 0.08)], [0.015, 0.042, 0.045, 0.02], 7), DARK)
        p.add(tube([(s * 0.17, 0.15, 0.1), (s * 0.23, 0.25, -0.1), (s * 0.25, 0.3, -0.34)], [0.05, 0.034, 0.004], 6), PALE)
        p.add(tube([(s * 0.24, 0.05, 0.02), (s * 0.33, 0.08, -0.14), (s * 0.37, 0.08, -0.32)], [0.045, 0.028, 0.004], 6), PALE)
        p.add(ball(0.016, 0.011, 0.02, 6, 4), "#101a15:plain", move(s * 0.075, 0.065, 0.585))
        p.add(tube([(s * 0.11, -0.03, 0.47), (s * 0.112, -0.12, 0.485), (s * 0.105, -0.2, 0.455)], [0.026, 0.018, 0.002], 7), BONE)
        for i in range(5):
            z = 0.4 - i * 0.075
            p.add(tube([(s * (0.19 + 0.018 * i), -0.03, z), (s * (0.19 + 0.018 * i), -0.075, z - 0.012)], [0.012, 0.001], 5), BONE)
        for i in range(6):
            z = 0.5 - i * 0.085
            p.add(ball(0.026, 0.028, 0.045, 7, 5), BELLY, move(s * (0.145 + 0.03 * i - 0.0025 * i * i), 0.005, z))
    for i in range(5):  # plates over its crown
        p.add(ball(0.075 - i * 0.004, 0.022, 0.07, 8, 5), PALE if i == 2 else DARK, move(0, 0.178 - max(0, i - 2) * 0.028, 0.02 + i * 0.105) @ rot("X", max(0, i - 1) * 9))
    return p


def serpent_jaw(name="serpentJaw"):
    """Its lower jaw, hinged at the origin."""
    p = Piece(name, on=None, smooth=55)
    p.add(fix_normals(loft([boxy(w, h, z, 14, 0.72, 1.6, -0.03) for z, w, h in ((-0.1, 0.2, 0.03), (0.06, 0.245, 0.035), (0.22, 0.215, 0.035), (0.36, 0.15, 0.03), (0.46, 0.1, 0.028), (0.53, 0.03, 0.012))])), SNAKE)
    p.add(transform(prism(rounded(0.26, 0.42, 0.1), 0, 0.012, back=False), move(0, 0.002, 0.2) @ rot("X", -90)), "#4a1c22:plain")
    for s in (-1, 1):
        for i in range(5):
            p.add(tube([(s * (0.1 + 0.027 * i), 0.0, 0.42 - i * 0.07), (s * (0.1 + 0.026 * i), 0.06 if i else 0.09, 0.415 - i * 0.07)], [0.014, 0.001], 5), BONE)
    return p


def arch_outline(w, h, n=10):
    spring = h - arch_top(w, 0, 0.62)
    return pointed(w, spring, n, 0.62)


def serpent_arch(name="serpentArch", w=2.4, h=3.2):
    """A doorway with two snakes that climb it and meet over the top. On a
    wall, front +z."""
    p = Piece(name, on="wall", smooth=40)
    spring = h - arch_top(w, 0, 0.62)
    # Stone in the corners over the opening: the hole in the wall is square.
    left = [(-w / 2, spring)] + pointed(w, spring, 10, 0.62, close=False)[:11] + [(0, h), (-w / 2, h)]
    for flip in (1, -1):
        p.add(transform(prism(left, -0.42, 0.02), scale(flip, 1, 1)), STONE)
    p.add(mould(arch_outline(w, h), JAMB), STONE)
    for s in (-1, 1):
        p.add(box(s * (w / 2 + 0.16) - 0.24, s * (w / 2 + 0.16) + 0.24, 0, 0.5, 0, 0.34, 0.03), PALE)
        path = []
        pts = [(s * (w / 2 + 0.17), 0.5 + (spring - 0.5) * i / 12) for i in range(12)] + [(s * -x, y) for x, y in [(-(abs(q[0]) + 0.17), q[1] + 0.1) for q in pointed(w, spring, 10, 0.62, close=False)[:9]]]
        for i, (x, y) in enumerate(pts):
            a = i * 0.95
            path.append((x + s * 0.09 * math.cos(a), y, 0.24 + 0.09 * math.sin(a)))
        end = Vector(path[-1])
        path += [tuple(end + Vector((-s * 0.12, 0.2, 0.12))), tuple(end + Vector((-s * 0.1, 0.22, 0.3)))]
        snake(p, path, 0.085)
    return p


def serpent_gate(name="serpentGate"):
    """What's carved round the blank wall: the hole the serpent lives in, an
    arch of scales, its coils. The wall that opens is 2.4 x 3.2. (On the hall's
    west wall; front +z.)"""
    p = Piece(name, on="wall", smooth=45)
    # A square frame, so it says: here. And nothing in it.
    for s in (-1, 1):
        p.add(box(s * 1.38 - 0.18, s * 1.38 + 0.18, 0, 3.3, 0, 0.26, 0.04), STONE)
        p.add(box(s * 1.38 - 0.26, s * 1.38 + 0.26, 0, 0.45, 0, 0.36, 0.04), PALE)
    p.add(box(-1.56, 1.56, 3.22, 3.5, 0, 0.3, 0.04), STONE)
    # Sockets for the scales that light up (they're the game's).
    for i in range(9):
        a = math.pi * (1.06 - 1.12 * i / 8)
        p.add(transform(lathe([(0.1, 0), (0.125, 0.03), (0.14, 0.0)], 10, cap=False), move(math.cos(a) * 1.72, 2.35 + math.sin(a) * 1.72, 0.09) @ rot("X", 90) @ scale(1, 1, 1.25)), PALE)
    band = [(math.cos(math.pi * (1.1 - 1.2 * i / 24)) * 1.72, 2.35 + math.sin(math.pi * (1.1 - 1.2 * i / 24)) * 1.72, 0.0) for i in range(25)]
    p.add(tube([(x, y, 0.02) for x, y, _ in band], 0.19, 6, flat=0.5), STONE)
    # The mouth of its hole: a ring of stone teeth, black inside.
    m = move(0, 4.45, 0)
    p.add(transform(lathe([(0.0, 0.02), (0.47, 0.02)], 18, cap=False), m @ rot("X", 90)), "#0b1210:plain")
    p.add(transform(lathe([(0.45, 0.0), (0.45, 0.2), (0.56, 0.3), (0.7, 0.2), (0.74, 0.0)], 18, cap=False), m @ rot("X", 90)), PALE)
    for i in range(12):
        a = TAU * i / 12
        p.add(tube([(math.cos(a) * 0.58, math.sin(a) * 0.58, 0.24), (math.cos(a) * 0.86, math.sin(a) * 0.86, 0.16), (math.cos(a) * 1.02, math.sin(a) * 1.02, 0.02)], [0.1, 0.07, 0.01], 5), STONE, m)
    # Its coils, in and out of the wall on both sides, as if there's a lot more
    # of it in there.
    for s in (-1, 1):
        coil = []
        for i in range(64):
            t = i / 63
            bow = 2.35 + 0.42 * math.sin(t * 9.5 + (0.6 if s > 0 else 0))
            coil.append((s * lerp(bow, 1.75, smooth((t - 0.8) / 0.2)), 0.1 + t * 4.1, 0.02 + 0.2 * math.sin(t * 19 + s)))
        p.add(tube(coil, [lerp(0.16, 0.25, math.sin(math.pi * i / 63)) for i in range(64)], 10), SNAKE)
    return p


def snake_ring(name="snakeRing", r=1.45):
    """Let into the floor: a snake in a ring, tail in its mouth. Stand here."""
    p = Piece(name, on="floor", smooth=30)
    p.add(lathe([(r + 0.22, 0), (r + 0.2, 0.012), (0, 0.012)], 40, cap=False), "#6d7d76:slab")
    p.add(lathe([(r + 0.16, 0.012), (r + 0.16, 0.017), (r + 0.1, 0.017), (r + 0.1, 0.012)], 40, cap=False), SILVER)
    band = []
    for i in range(49):
        a = math.radians(12 + 336 * i / 48)
        band.append((a, 0.035 + 0.1 * smooth(i / 30)))
    flat = lambda pts, y0, y1: transform(prism(pts, y0, y1, back=False), rot("X", -90))
    body = [(math.cos(a) * (r - 0.2 + g), math.sin(a) * (r - 0.2 + g)) for a, g in band] + [(math.cos(a) * (r - 0.2 - g), math.sin(a) * (r - 0.2 - g)) for a, g in reversed(band)]
    p.add(flat(body, 0.012, 0.02), "#1f6a40:plain")
    a = math.radians(352)
    head = [(-0.13, -0.2), (0.13, -0.2), (0.2, 0.0), (0.12, 0.24), (0.0, 0.32), (-0.12, 0.24), (-0.2, 0.0)]
    p.add(transform(prism(head, 0.0, 0.011, back=False), rot("X", -90) @ move(math.cos(a) * (r - 0.2), math.sin(a) * (r - 0.2), 0.0125) @ rot("Z", 352)), "#1f6a40:plain")
    p.add(transform(prism(circle(0, 0, 0.03, 8), 0, 0.014, back=False), rot("X", -90) @ move(math.cos(a) * (r - 0.12), math.sin(a) * (r - 0.12), 0.0125)), SILVER)
    for i in range(8):  # a star for your feet
        p.add(transform(prism([(-0.06, 0.12), (0.06, 0.12), (0, 0.62 if i % 2 == 0 else 0.4)], 0.0, 0.006, back=False), rot("X", -90) @ move(0, 0, 0.0125) @ rot("Z", 45 * i)), PALE if i % 2 else SILVER)
    return p


# ---- Pillars, windows, lamps ----


def snake_pier(name="snakePier", h=3.9):
    """A pillar with two snakes wound round it, up to under its capital."""
    p = Piece(name, smooth=40)
    p.add(prismatic([(0.56, 0), (0.56, 0.16), (0.46, 0.26), (0.46, 0.4), (0.36, 0.5)], 8), STONE)
    p.add(prismatic([(0.31, 0.45), (0.31, h - 0.6)], 8, cap=False), STONE)
    p.add(prismatic([(0.31, h - 0.7), (0.38, h - 0.64), (0.33, h - 0.56), (0.44, h - 0.3), (0.56, h - 0.16), (0.56, h)], 8), PALE)
    for k in range(2):
        path = []
        n = 52
        for i in range(n):
            t = i / (n - 1)
            a = k * math.pi + t * TAU * 1.9
            r = 0.4 + (0.1 * smooth((t - 0.93) / 0.07))
            path.append((math.cos(a) * r, 0.5 + t * (h - 1.35), math.sin(a) * r))
        a, b = Vector(path[-2]), Vector(path[-1])
        out = Vector((b.x, 0, b.z)).normalized()
        path += [tuple(b + (b - a) * 0.8 + out * 0.06), tuple(b + (b - a) * 1.1 + out * 0.2 + Vector((0, -0.01, 0)))]
        snake(p, path, 0.09, SNAKE if k == 0 else BELLY, n=8)
    return p


def pier_cap(name="pierCap"):
    """What carries on from a pillar up to the ceiling, 1 m of it."""
    p = Piece(name, on=None, smooth=30)
    p.add(prismatic([(0.44, 0), (0.44, 0.72), (0.52, 0.8), (0.72, 1.0)], 8), STONE)
    return p


def deep_window(name="deepWindow", w=3.8, h=4.4):
    """A window with the lake behind it: two tall lights and a round one, in a
    frame that fills the hole in the wall, with a snake for a mullion. (y = 0
    is its sill. Front +z, into the room.)"""
    p = Piece(name, on=None, smooth=40)
    lw, low = 1.52, 2.35
    holes = [pointed(lw, low, 9, 0.9, y0=0.12, cx=s * 0.84) for s in (-1, 1)]
    holes.append(circle(0, 3.78, 0.42, 22))
    p.add(prism([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], -0.16, 0.16, holes, bevel=0.03), STONE)
    for s in (-1, 1):
        p.add(transform(mould(pointed(lw, low, 9, 0.9, y0=0.12), [(-0.01, 0), (-0.01, 0.06), (0.05, 0.12), (0.11, 0.07), (0.12, 0)]), move(s * 0.84, 0, 0.16)), PALE)
        # Lead across each light, thin, and bolts: it holds back a lake.
        for y in (0.9, 1.68, 2.46):
            p.add(box(s * 0.84 - lw / 2, s * 0.84 + lw / 2, y - 0.022, y + 0.022, -0.03, 0.03), IRON)
        p.add(box(s * 0.84 - 0.02, s * 0.84 + 0.02, 0.12, low + 1.2, -0.025, 0.025), IRON)
        for y in (0.35, 1.3, 2.25, 3.2):
            p.add(ball(0.055, 0.055, 0.04, 8, 5), "#4a5a50:metal", move(s * (w / 2 - 0.13), y, 0.17))
    p.add(transform(lathe([(0.42, 0.0), (0.42, 0.07), (0.5, 0.13), (0.58, 0.05), (0.59, 0)], 26, cap=False), move(0, 3.78, 0.16) @ rot("X", 90)), PALE)
    p.add(box(-w / 2 - 0.12, w / 2 + 0.12, -0.12, 0.1, 0.05, 0.42, 0.03), PALE)
    # The snake: up between the lights, and once round the round one.
    path = [(0.07 * math.sin(i * 0.8), 0.12 + i * 0.13, 0.24 + 0.035 * math.cos(i * 0.8)) for i in range(23)]
    path += [(math.sin(a) * 0.5, 3.78 - math.cos(a) * 0.5, 0.27) for a in (math.radians(8 + 320 * i / 22) for i in range(23))]
    snake(p, path, 0.062)
    p.add(plane([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, h, 0), (-w / 2, h, 0)]), CLEAR)
    return p


def porthole(name="porthole", r=0.72, w=1.7):
    """A round window with a brass rim. (Its middle is the origin.)"""
    p = Piece(name, on=None, smooth=40)
    brass = "#b8923a:metal"
    p.add(prism([(-w / 2, -w / 2), (w / 2, -w / 2), (w / 2, w / 2), (-w / 2, w / 2)], -0.2, 0.2, [circle(0, 0, r, 26)], bevel=0.02), STONE)
    p.add(transform(lathe([(r - 0.05, -0.05), (r - 0.05, 0.05), (r, 0.1), (r + 0.09, 0.09), (r + 0.12, 0.0)], 28, cap=False), move(0, 0, 0.2) @ rot("X", 90)), brass)
    for i in range(10):
        a = TAU * (i + 0.5) / 10
        p.add(ball(0.03, seg=7, rings=4), brass, move(math.cos(a) * (r + 0.05), math.sin(a) * (r + 0.05), 0.3))
    for a in (0, 90):
        p.add(box(-r, r, -0.018, 0.018, -0.02, 0.02), brass, rot("Z", a + 45))
    p.add(transform(lathe([(0, 0), (r, 0)], 26, cap=False), rot("X", 90)), CLEAR)
    return p


def snake_lantern(name="snakeLantern"):
    """A lantern of green glass in a cage of iron snakes. It hangs from its
    ring at y = 0.72."""
    p = Piece(name, on=None, smooth=40)
    p.add(lathe([(0.0, 0.02), (0.1, 0.03), (0.17, 0.12), (0.185, 0.26), (0.15, 0.42), (0.08, 0.5), (0, 0.5)], 12, cap=False), "accent:plain+glow")
    p.add(lathe([(0.0, -0.1), (0.05, -0.06), (0.03, -0.02), (0.13, 0.0), (0.13, 0.04), (0.09, 0.05)], 10, cap=False), IRON)
    p.add(lathe([(0.1, 0.47), (0.13, 0.5), (0.06, 0.58), (0.03, 0.62), (0.0, 0.64)], 10, cap=False), IRON)
    p.add(transform(lathe([(0.035, -0.008), (0.05, 0), (0.035, 0.008)], 10, cap=False), move(0, 0.67, 0) @ rot("X", 90)), IRON)
    for k in range(4):
        path = []
        for i in range(15):
            t = i / 14
            a = TAU * k / 4 + t * 1.9
            r = 0.13 + 0.085 * math.sin(math.pi * min(1, t * 1.05))
            path.append((math.cos(a) * r, 0.03 + t * 0.47, math.sin(a) * r))
        a, b = Vector(path[-2]), Vector(path[-1])
        path.append(tuple(b + Vector((b.x, 0.02, b.z)).normalized() * 0.07))
        snake(p, path, 0.018, IRON, "#101010:plain", n=5)
    return p


def lantern_chain(name="lanternChain"):
    p = Piece(name, on=None, smooth=40)
    for i in range(13):
        p.add(transform(tube([(math.cos(TAU * k / 8) * 0.022, math.sin(TAU * k / 8) * 0.048, 0) for k in range(9)], 0.007, 4, caps=False), move(0, -0.04 - i * 0.077, 0) @ rot("Y", 90 * (i % 2))), IRON)
    p.add(lathe([(0.09, 0), (0.07, -0.03), (0.02, -0.05)], 10, cap=False), IRON)
    return p


# ---- Statues and furniture ----


def cobra(name="cobra"):
    """A cobra in stone, reared up on a plinth, 1.8 m. Front +z."""
    p = Piece(name, smooth=50)
    p.add(prismatic([(0.42, 0), (0.42, 0.14), (0.36, 0.2), (0.36, 0.42), (0.42, 0.48), (0.42, 0.56)], 8), STONE)
    coil = [(math.cos(a) * r, 0.56 + y, math.sin(a) * r) for a, r, y in ((i * 0.42, 0.3 - i * 0.0038, 0.075 + 0.0062 * i) for i in range(34))]
    p.add(tube(coil, [0.03 + 0.055 * smooth(i / 14) for i in range(34)], 8), SNAKE)
    rings = []
    for y, w, d, z in ((0.72, 0.1, 0.1, 0.1), (0.9, 0.1, 0.09, -0.04), (1.08, 0.12, 0.075, -0.1), (1.25, 0.24, 0.055, -0.08), (1.42, 0.31, 0.05, -0.03), (1.58, 0.26, 0.055, 0.0), (1.7, 0.13, 0.07, 0.02), (1.78, 0.08, 0.07, 0.04)):
        rings.append([(math.cos(a) * w, y, z + math.sin(a) * d) for a in (TAU * i / 14 for i in range(14))])
    p.add(fix_normals(loft(rings)), SNAKE)
    for i in range(8):  # the plates down its front
        t = i / 7
        p.add(ball(lerp(0.06, 0.1, math.sin(t * math.pi)), 0.035, 0.025, 8, 4), BELLY, move(0, 0.98 + t * 0.66, lerp(-0.03, 0.07, t)))
    p.put(small_head(), facing((0, 1.77, 0.03), (0, -0.16, 1)) @ scale(0.31, 0.31, 0.29))
    for s in (-1, 1):
        p.add(tube([(s * 0.03, 1.74, 0.29), (s * 0.03, 1.68, 0.3)], [0.01, 0.001], 5), BONE)
    return p


def founder(name="snakeFounder"):
    """The founder of the house, in dark stone: hooded, both hands on a staff,
    a snake about his shoulders. 3.6 m with his plinth. Front +z."""
    p = Piece(name, smooth=50)
    p.add(prismatic([(0.95, 0), (0.95, 0.18), (0.82, 0.26), (0.8, 0.8), (0.92, 0.88), (0.92, 1.0)], 8), DARK)
    p.add(transform(prism(rounded(0.62, 0.24, 0.04), 0, 0.03, bevel=0.01, back=False), move(0, 0.54, 0.78)), SILVER)
    y = 1.0
    rings = []
    for h, rx, rz, fold in ((0.0, 0.6, 0.54, 0.08), (0.15, 0.53, 0.48, 0.07), (0.6, 0.42, 0.37, 0.05), (1.05, 0.34, 0.29, 0.035), (1.4, 0.33, 0.24, 0.02), (1.65, 0.36, 0.23, 0.01), (1.8, 0.29, 0.2, 0.0), (1.9, 0.14, 0.13, 0.0), (1.98, 0.1, 0.1, 0.0)):
        ring = []
        for i in range(40):
            a = TAU * i / 40
            k = 1 + fold * 2.6 * math.sin(a * 9 + h * 1.4) * (0.6 + 0.4 * math.sin(a * 2 + 1))
            ring.append((math.sin(a) * rx * k, y + h, math.cos(a) * rz * k))
        rings.append(ring)
    p.add(fix_normals(loft(rings)), STONE)
    # His face, long and narrow, a beard to his belt; the hood over it.
    p.add(ball(0.115, 0.17, 0.13, 14, 10), PALE, move(0, y + 2.1, 0.04))
    p.add(tube([(0, y + 2.13, 0.16), (0, y + 2.06, 0.2), (0, y + 2.05, 0.165)], [0.014, 0.026, 0.014], 6), PALE)
    for s in (-1, 1):
        p.add(tube([(s * 0.02, y + 2.165, 0.165), (s * 0.085, y + 2.19, 0.13)], [0.02, 0.012], 5), PALE)
    for i in range(7):
        x = (i - 3) * 0.032
        long = 0.72 - abs(i - 3) * 0.12
        p.add(tube([(x * 1.5, y + 2.0, 0.14), (x * 1.9, y + 1.8, 0.23), (x + 0.02 * math.sin(i * 2), y + 2.0 - long, 0.27)], [0.035, 0.042, 0.006], 6), PALE)
    hood = []
    for h, w, d, z in ((1.72, 0.3, 0.2, -0.02), (1.86, 0.235, 0.2, 0.0), (2.0, 0.2, 0.21, 0.0), (2.14, 0.2, 0.22, 0.0), (2.27, 0.155, 0.19, 0.0), (2.36, 0.07, 0.11, -0.02), (2.4, 0.01, 0.02, -0.05)):
        round_ = [math.radians(38 + 284 * i / 20) for i in range(21)]
        thin = 0.88 if w > 0.1 else 0.5
        hood.append([(math.sin(a) * w, y + h, z + math.cos(a) * d) for a in round_] + [(math.sin(a) * w * thin, y + h - 0.004, z + math.cos(a) * d * thin) for a in reversed(round_)])
    p.add(fix_normals(loft(hood)), STONE)
    p.add(tube([(math.sin(math.radians(38)) * w, y + h, z + math.cos(math.radians(38)) * d) for h, w, d, z in ((1.72, 0.3, 0.2, -0.02), (1.86, 0.235, 0.2, 0.0), (2.0, 0.2, 0.21, 0.0), (2.14, 0.2, 0.22, 0.0), (2.27, 0.155, 0.19, 0.0), (2.36, 0.07, 0.11, -0.02))], 0.028, 6), STONE)
    p.add(tube([(-math.sin(math.radians(38)) * w, y + h, z + math.cos(math.radians(38)) * d) for h, w, d, z in ((1.72, 0.3, 0.2, -0.02), (1.86, 0.235, 0.2, 0.0), (2.0, 0.2, 0.21, 0.0), (2.14, 0.2, 0.22, 0.0), (2.27, 0.155, 0.19, 0.0), (2.36, 0.07, 0.11, -0.02))], 0.028, 6), STONE)
    # Sleeves, hands, the staff with a snake's head for a knob.
    for s in (-1, 1):
        p.add(tube([(s * 0.3, y + 1.66, 0.02), (s * 0.4, y + 1.32, 0.16), (s * 0.12, y + 1.22 + s * 0.05, 0.42)], [0.11, 0.115, 0.1], 10), STONE)
        p.add(ball(0.08, 0.06, 0.075, 9, 7), PALE, move(s * 0.045, y + 1.25 + s * 0.065, 0.49))
        for i in range(4):
            p.add(tube([(s * 0.06, y + 1.29 + s * 0.065 - i * 0.03, 0.53), (0, y + 1.29 + s * 0.065 - i * 0.03, 0.56), (-s * 0.04, y + 1.285 + s * 0.065 - i * 0.03, 0.52)], 0.016, 5), PALE)
    p.add(tube([(0, y, 0.5), (0, y + 2.1, 0.5)], 0.028, 8), DARK)
    path = [(math.cos(i * 0.75) * 0.045, y + 1.45 + i * 0.042, 0.5 + math.sin(i * 0.75) * 0.045) for i in range(16)] + [(0, y + 2.2, 0.51), (0, y + 2.24, 0.6)]
    snake(p, path, 0.032, SILVER)
    # And the one about his shoulders, who has something to tell him.
    path = [(-0.36, y + 1.0, 0.16), (-0.42, y + 1.25, 0.14), (-0.41, y + 1.52, 0.1), (-0.3, y + 1.76, -0.02), (-0.12, y + 1.83, -0.2), (0.12, y + 1.84, -0.2), (0.31, y + 1.78, -0.05), (0.4, y + 1.7, 0.12), (0.44, y + 1.72, 0.27), (0.46, y + 1.82, 0.38), (0.42, y + 1.95, 0.4), (0.34, y + 2.02, 0.35)]
    smoothed = []
    for i in range(len(path) - 1):
        for k in range(4):
            t = k / 4
            q = [Vector(path[max(0, min(len(path) - 1, i + j))]) for j in (-1, 0, 1, 2)]
            smoothed.append(tuple(0.5 * ((2 * q[1]) + (q[2] - q[0]) * t + (2 * q[0] - 5 * q[1] + 4 * q[2] - q[3]) * t * t + (3 * q[1] - q[0] - 3 * q[2] + q[3]) * t ** 3)))
    snake(p, smoothed + [path[-1]], 0.062)
    return p


def frieze(name="snakeFrieze"):
    """Eight little stone snakes look out of the wall, round a stretch of it
    1.8 x 2.6. One of them has been scratched a lot. (On a wall, front +z.)"""
    p = Piece(name, on="wall", smooth=45)
    for s in (-1, 1):
        p.add(box(s * 1.2 - 0.3, s * 1.2 + 0.3, 0, 2.75, 0, 0.12, 0.03), STONE)
        for i in range(4):
            y = 0.5 + i * 0.62
            p.add(transform(lathe([(0.0, 0.01), (0.15, 0.02), (0.2, 0.07), (0.23, 0.0)], 14, cap=False), move(s * 1.2, y, 0.12) @ rot("X", 90)), PALE)
            shiny = s == 1 and i == 1
            turn = (0.5 if i % 2 else -0.4) * s
            path = [(s * 1.2, y - 0.03, 0.08), (s * 1.2, y + 0.02, 0.2), (s * 1.2 + turn * 0.1, y + 0.06, 0.3), (s * 1.2 + turn * 0.22, y + 0.05, 0.38)]
            p.add(tube(path, [0.06, 0.065, 0.055, 0.05], 8), SILVER if shiny else SNAKE)
            p.put(small_head(SILVER if shiny else SNAKE, EYE if shiny else "#0c1411:plain"), facing(path[-1], (turn, -0.12, 1)) @ scale(0.2))
    p.add(box(-1.5, 1.5, 2.62, 2.86, 0, 0.18, 0.03), PALE)
    return p


def carpet(name="snakeCarpet", r=2.95):
    """A round green carpet; a silver snake runs round it and bites its tail."""
    p = Piece(name, on="floor", smooth=60)
    p.add(lathe([(r, 0), (r, 0.014), (0, 0.016)], 40, cap=False), "#123d28:cloth")
    ring = lambda a, b, mat: p.add(lathe([(a, 0.012), (a, 0.02), (b, 0.02), (b, 0.012)], 48, cap=False), mat)
    ring(r - 0.08, r - 0.2, "#a9b4ae:cloth")
    ring(r - 0.28, r - 0.32, "#a9b4ae:cloth")
    ring(1.25, 1.17, "#a9b4ae:cloth")
    flat = rot("X", -90)
    mid = 2.02
    band = [(math.radians(10 + 338 * i / 90), (0.03 + 0.2 * smooth(i / 50)) * (1 - 0.3 * smooth((i - 78) / 12)), 0.13 * math.sin(i * 0.56)) for i in range(91)]
    body = [(math.cos(a) * (mid + w + g), math.sin(a) * (mid + w + g)) for a, g, w in band] + [(math.cos(a) * (mid + w - g), math.sin(a) * (mid + w - g)) for a, g, w in reversed(band)]
    p.add(transform(prism(body, 0.014, 0.022, back=False), flat), "#b9c6bd:cloth")
    a = math.radians(352)
    head = [(-0.15, -0.1), (0.15, -0.1), (0.3, 0.14), (0.2, 0.48), (0.0, 0.62), (-0.2, 0.48), (-0.3, 0.14)]
    p.add(transform(prism(head, 0.0, 0.01, back=False), flat @ move(math.cos(a) * mid, math.sin(a) * mid, 0.014) @ rot("Z", 352)), "#c9d4cc:cloth")
    for s in (-1, 1):
        p.add(transform(prism(circle(s * 0.14, 0.24, 0.045, 8), 0, 0.013, back=False), flat @ move(math.cos(a) * mid, math.sin(a) * mid, 0.014) @ rot("Z", 352)), "#123d28:cloth")
    for i in range(24):  # scales all along it
        a, g, w = band[12 + i * 3]
        p.add(transform(prism([(-g * 0.6, 0), (0, -0.09), (g * 0.6, 0), (0, 0.09)], 0.0, 0.0105, back=False), flat @ move(math.cos(a) * (mid + w), math.sin(a) * (mid + w), 0.014) @ rot("Z", math.degrees(a))), "#1f7a3f:cloth")
    star = [(math.sin(TAU * i / 16) * (0.8 if i % 4 == 0 else 0.5 if i % 2 == 0 else 0.2), math.cos(TAU * i / 16) * (0.8 if i % 4 == 0 else 0.5 if i % 2 == 0 else 0.2)) for i in range(16)]
    p.add(transform(prism(star, 0.012, 0.02, back=False), flat), "#1f7a3f:cloth")
    return p


def vivarium(name="vivarium", w=1.8, d=0.75):
    """A glass case on a stand: sand, a branch, and somebody's pet asleep on
    it. Front +z."""
    p = Piece(name, smooth=40)
    leg = turned([(0.05, 0), (0.05, 0.08), (0.03, 0.16), (0.05, 0.3), (0.035, 0.5), (0.05, 0.66)], 8)
    p.add(leg, OAK, *[move(x * (w / 2 - 0.1), 0, z * (d / 2 - 0.1)) for x in (-1, 1) for z in (-1, 1)])
    p.add(box(-w / 2, w / 2, 0.66, 0.78, -d / 2, d / 2, 0.02), OAK)
    top = 1.6
    for x in (-1, 1):
        for z in (-1, 1):
            p.add(box(x * (w / 2 - 0.04) - 0.02, x * (w / 2 - 0.04) + 0.02, 0.78, top, z * (d / 2 - 0.04) - 0.02, z * (d / 2 - 0.04) + 0.02), "#b8923a:metal")
    for y in (0.8, top):
        for z in (-1, 1):
            p.add(box(-w / 2 + 0.02, w / 2 - 0.02, y - 0.02, y + 0.02, z * (d / 2 - 0.04) - 0.022, z * (d / 2 - 0.04) + 0.022), "#b8923a:metal")
        for x in (-1, 1):
            p.add(box(x * (w / 2 - 0.04) - 0.022, x * (w / 2 - 0.04) + 0.022, y - 0.02, y + 0.02, -d / 2 + 0.02, d / 2 - 0.02), "#b8923a:metal")
    for f in (0, 180):
        p.add(plane([(-w / 2 + 0.05, 0.8, d / 2 - 0.04), (w / 2 - 0.05, 0.8, d / 2 - 0.04), (w / 2 - 0.05, top, d / 2 - 0.04), (-w / 2 + 0.05, top, d / 2 - 0.04)]), CLEAR, rot("Y", f))
    sand = box(-w / 2 + 0.05, w / 2 - 0.05, 0.78, 0.86, -d / 2 + 0.05, d / 2 - 0.05)
    p.add(sand, "#c9a46a:sand")
    p.add(tube([(-0.7, 0.84, 0.1), (-0.3, 1.05, -0.02), (0.2, 1.18, 0.02), (0.6, 1.42, -0.1)], [0.05, 0.045, 0.035, 0.02], 7), "#6b4a30:bark")
    p.add(tube([(0.1, 1.15, 0.0), (0.3, 1.02, 0.14), (0.42, 0.98, 0.22)], [0.028, 0.02, 0.01], 6), "#6b4a30:bark")
    path = []
    for i in range(44):  # wound round the branch, its head hanging down
        t = i / 43
        a = t * TAU * 3.4
        x = lerp(-0.45, 0.42, t)
        y = lerp(1.0, 1.29, t)
        path.append((x, y + math.cos(a) * 0.075, 0.0 + math.sin(a) * 0.075))
    path += [(0.5, 1.26, 0.09), (0.54, 1.18, 0.13), (0.55, 1.1, 0.18), (0.54, 1.06, 0.24)]
    snake(p, path, 0.034, "#3fa35c:plain", "#ffcf5a:plain+glow", n=7)
    for x, z, k in ((-0.62, -0.1, 0.07), (0.66, 0.14, 0.09), (0.1, -0.2, 0.05)):
        p.add(ball(k, k * 0.7, k, 7, 5), "#7a7570:rock", move(x, 0.87, z))
    p.add(ball(0.13, 0.03, 0.1, 10, 4), "#8fb8c8:plain", move(-0.38, 0.86, 0.2))  # its water
    return p


# ---- Cells ----


def bars(name, w=3.6, h=3.0, door=None):
    """Iron bars across a cell. door: None, or how far its door stands open."""
    p = Piece(name, on=None, smooth=35)
    rust = "#4a3f3c:metal"
    n = 15
    way = 1.24  # the door's width, at the right end
    for y in (0.06, 1.05, 2.05, h - 0.08):
        p.add(box(-w / 2, w / 2 - (way if door is not None and y < h - 0.2 else 0), y - 0.045, y + 0.045, -0.025, 0.025), rust)
    for i in range(n):
        x = -w / 2 + w * (i + 0.5) / n
        if door is not None and x > w / 2 - way:
            continue
        p.add(tube([(x, 0, 0), (x, h, 0)], 0.022, 6, caps=False), rust)
    if door is not None:
        m = move(w / 2 - 0.03, 0, 0) @ rot("Y", 180 - door)
        for y in (0.08, 1.05, 2.05, h - 0.24):
            p.add(box(0, way - 0.06, y - 0.045, y + 0.045, -0.025, 0.025), rust, m)
        for i in range(6):
            x = 0.02 + (way - 0.1) * i / 5
            p.add(tube([(x, 0.05, 0), (x, h - 0.2, 0)], 0.022, 6, caps=False), rust, m)
        p.add(box(way - 0.2, way - 0.02, 0.95, 1.2, -0.05, 0.05, 0.01), IRON, m)
    else:
        p.add(box(0.1, 0.32, 0.92, 1.2, -0.055, 0.055, 0.01), IRON)
        for x in (-0.55, 0.36):
            p.add(tube([(x, 0, 0.03), (x, h, 0.03)], 0.034, 6, caps=False), rust)
    return p


def shackles(name="shackles"):
    """Two irons on a chain, on a wall. Nobody's in them. (y = 0: the ring.)"""
    p = Piece(name, on="wall", smooth=40)
    for s in (-1, 1):
        p.add(transform(lathe([(0.0, 0.03), (0.07, 0.025), (0.09, 0)], 8, cap=False), move(s * 0.35, 0, 0) @ rot("X", 90)), IRON)
        long = 9 if s < 0 else 7
        for i in range(long):
            p.add(transform(tube([(math.cos(TAU * k / 8) * 0.026, math.sin(TAU * k / 8) * 0.05, 0) for k in range(9)], 0.009, 4, caps=False), move(s * 0.35, -0.05 - i * 0.082, 0.05) @ rot("Y", 90 * (i % 2))), IRON)
        p.add(transform(tube([(math.cos(TAU * k / 14) * 0.075, math.sin(TAU * k / 14) * 0.075, 0) for k in range(13)], 0.016, 5, flat=2.0), move(s * 0.35, -0.12 - long * 0.082, 0.06)), IRON)
    return p


# ---- The Hollow ----


def stone_face(name="stoneFace"):
    """A serpent's head as big as a house, out of the wall, its mouth open.
    (On a wall, front +z.)"""
    p = Piece(name, on=["wall", "ground"], smooth=50)
    p.put(serpent_head(), move(0, 2.95, 0.7) @ rot("X", -13) @ scale(8.4, 9.5, 5.2))
    p.put(serpent_jaw(), move(0, 0.42, 0.7) @ rot("X", 3) @ scale(8.4, 6.5, 5.6))
    for s in (-1, 1):
        # Cheeks, down from the skull to the jaw; its eyes.
        p.add(tube([(s * 2.25, 3.2, 0.3), (s * 2.35, 1.8, 0.5), (s * 2.1, 0.3, 0.9)], [0.75, 0.55, 0.4], 10), SNAKE)
        p.add(ball(0.42, 0.52, 0.55, 14, 10), "#1c3a2b:plain", move(s * 1.72, 4.35, 2.15))
        p.add(ball(0.1, 0.42, 0.12, 8, 8), EYE, move(s * 2.06, 4.36, 2.42))
        for i in range(4):
            p.add(tube([(s * (1.9 + i * 0.35), 4.6 - i * 1.0, 0.25), (s * (2.6 + i * 0.3), 5.0 - i * 1.15, 0.12)], [0.4, 0.04], 7), DARK)
    p.add(fix_normals(loft([boxy(1.5, 1.5, 0.02, 14, 0.8, 1.0, 1.7), boxy(1.2, 1.25, 0.8, 14, 0.8, 1.0, 1.7)])), "#0b1210:plain")
    return p


def shed_skin(name="shedSkin"):
    """What she left behind: twelve meters of empty skin, thin as paper."""
    p = Piece(name, smooth=60)
    rings = []
    n, rows = 12, 90
    for i in range(rows + 1):
        t = i / rows
        x = lerp(6.0, -7.2, t)
        z = 1.35 * math.sin(t * 7.2) * (0.5 + 0.5 * smooth(t * 3))
        dx, dz = -13.2, 1.35 * 7.2 * math.cos(t * 7.2)
        k = math.hypot(dx, dz)
        side = Vector((-dz / k, 0, dx / k))
        r = 0.5 * (0.12 + 0.88 * smooth((1 - t) / 0.45)) * (0.55 + 0.45 * smooth(t / 0.08))
        slump = 0.32 + 0.24 * abs(math.sin(i * 0.23)) + 0.08 * math.sin(i * 1.7)
        ring = []
        for q in range(n):
            a = TAU * q / n
            wave = 1 + 0.05 * math.sin(i * 1.9 + q * 2.2)
            at = Vector((x, 0.02 + r * slump * (1 + math.sin(a)) * wave, z)) + side * (math.cos(a) * r * 1.15 * wave)
            ring.append(tuple(at))
        rings.append(ring)
    skin = loft(rings, caps=False)
    tint(skin, lambda co: 0.16 * math.sin(co.x * 11) + 0.05)
    p.add(fix_normals(skin), "#b9bf9c:scales")
    for i in range(3, rows - 2, 2):  # its ribs show, or what looks like them
        p.add(tube([tuple(Vector(q) + Vector((0, 0.006, 0))) for q in rings[i][0:7]], 0.012, 3, caps=False), "#d9dcc0:plain+fine")
    return p


def serpent_egg(name="serpentEgg"):
    """An egg in a nest of stones. It's warm."""
    p = Piece(name, smooth=60)
    r = Rand(5)
    for i in range(16):
        a = TAU * i / 16
        k = r(0.1, 0.17)
        p.add(ball(k, k * 0.7, k, 7, 5), "#5a6660:rock", move(math.cos(a) * 0.46, 0.45 + r(0, 0.06), math.sin(a) * 0.46))
    egg = ball(0.3, 0.44, 0.3, 18, 14)
    displace(egg, lambda co, n: 0.012 * noise.noise(co * 9))
    p.add(egg, "#2f7a52:scales", move(0, 0.86, 0))
    for i in range(7):  # cracks, with light in them
        a = i * 2.4
        path = []
        for k in range(5):
            t = -0.55 + k * 0.24 + r(-0.04, 0.04)
            path.append((math.sin(a + r(-0.16, 0.16)) * 0.305 * math.cos(t), 0.86 + 0.445 * math.sin(t), math.cos(a + r(-0.16, 0.16)) * 0.305 * math.cos(t)))
        p.add(tube(path, [0.004, 0.011, 0.013, 0.01, 0.003], 4), "#9dffc8:plain+glow")
    return p


# ---- The Owlery ----


def owl(name, back, front, face, eyes="#ffb03a", asleep=False, tall=1.0):
    """An owl at home, wings folded, about 0.62 m tall. Front +z."""
    p = Piece(name, on=None, smooth=55)
    rings = [[(math.sin(a) * w, y * tall, z + math.cos(a) * d) for a in (TAU * i / 14 for i in range(14))] for y, w, d, z in ((0.02, 0.05, 0.05, -0.02), (0.08, 0.13, 0.12, -0.01), (0.2, 0.165, 0.15, 0), (0.34, 0.16, 0.14, 0), (0.43, 0.13, 0.12, 0.01), (0.5, 0.15, 0.13, 0.02), (0.58, 0.14, 0.12, 0.02), (0.64, 0.08, 0.08, 0.01), (0.66, 0.01, 0.01, 0.0))]
    body = fix_normals(loft(rings))
    tint(body, lambda co: 0.22 * noise.noise(Vector((co.x * 16, co.y * 26, co.z * 16))))
    p.add(body, back)
    p.add(ball(0.12, 0.17, 0.05, 12, 8), front, move(0, 0.24 * tall, 0.12))
    for i in range(12):  # flecks down its front
        p.add(ball(0.013, 0.02, 0.008, 5, 4), back + "+fine", move(((i * 7) % 5 - 2) * 0.036, (0.14 + (i // 3) * 0.055) * tall, 0.168 - abs((i * 7) % 5 - 2) * 0.006))
    for s in (-1, 1):
        p.add(transform(lathe([(0, 0.02), (0.05, 0.016), (0.072, 0)], 12, cap=False), move(s * 0.058, 0.55 * tall, 0.125) @ rot("Y", s * 14) @ rot("X", 90)), face)
        if asleep:
            p.add(tube([(s * 0.03, 0.548 * tall, 0.148), (s * 0.06, 0.537 * tall, 0.15), (s * 0.09, 0.548 * tall, 0.142)], 0.006, 4), "#2a2018:plain")
        else:
            p.add(ball(0.027, seg=9, rings=6), eyes + ":plain+glow", move(s * 0.061, 0.555 * tall, 0.138))
            p.add(ball(0.014, seg=7, rings=5), "#0c0a08:plain", move(s * 0.064, 0.555 * tall, 0.16))
        p.add(tube([(s * 0.13, 0.42 * tall, 0.02), (s * 0.18, 0.28 * tall, -0.01), (s * 0.13, 0.06, -0.09)], [0.05, 0.085, 0.015], 7, flat=0.5), back)
        p.add(tube([(s * 0.05, 0.05, 0.08), (s * 0.055, 0.0, 0.11)], [0.03, 0.02], 5), front)
        if tall > 1:
            p.add(tube([(s * 0.08, 0.62 * tall, 0.03), (s * 0.115, 0.71 * tall, 0.02)], [0.03, 0.003], 5), back)
    p.add(tube([(0, 0.545 * tall, 0.15), (0, 0.515 * tall, 0.18), (0, 0.49 * tall, 0.168)], [0.012, 0.014, 0.002], 6), "#c9a24a:plain")
    p.add(tube([(0, 0.12, -0.1), (0, -0.02, -0.15), (0, -0.12, -0.17)], [0.07, 0.06, 0.04], 6, flat=0.4), back)
    return p


def tawny(name="owlTawny"):
    return owl(name, "#7a5a3a:leaf", "#cdb48a:plain", "#b8966a:plain", tall=1.06)


def snowy(name="owlSnowy"):
    return owl(name, "#e4e4e0:leaf", "#f2f0ea:plain", "#ffffff:plain")


def barn(name="owlBarn"):
    return owl(name, "#b98d52:leaf", "#f0e8d6:plain", "#fbf4e6:plain", "#1a1410")


def dozing(name="owlAsleep"):
    return owl(name, "#6a6058:leaf", "#a89c8c:plain", "#8c8074:plain", asleep=True)


def owl_stand(name="owlStand", h=1.42):
    p = Piece(name, smooth=40)
    p.add(turned([(0.24, 0), (0.24, 0.05), (0.08, 0.12), (0.035, 0.24), (0.03, h - 0.2), (0.05, h - 0.12), (0.03, h - 0.05)], 10), OAK)
    p.add(tube([(-0.34, h - 0.03, 0), (0.34, h - 0.03, 0)], 0.028, 8), OAK)
    for s in (-1, 1):
        p.add(lathe([(0.05, 0), (0.065, 0.03), (0.065, 0.06), (0.055, 0.06), (0.05, 0.02), (0, 0.02)], 9), "#b8923a:metal", move(s * 0.3, h, 0))
    return p


def owl_nest(name="owlNest", w=2.1, h=2.3, d=0.46):
    """Pigeonholes, three by three, some of them taken. (On a wall; its foot
    is y = 0.)"""
    p = Piece(name, on="wall", smooth=40)
    t = 0.05
    for i in range(4):
        x = -w / 2 + w * i / 3
        p.add(box(x - t / 2, x + t / 2, 0, h, 0, d, 0.008), "wood:grain")
        y = h * i / 3
        p.add(box(-w / 2 - t, w / 2 + t, y - t / 2, y + t / 2, 0, d + 0.03, 0.008), "wood:grain")
    p.add(plane([(-w / 2, 0, 0.02), (w / 2, 0, 0.02), (w / 2, h, 0.02), (-w / 2, h, 0.02)]), "#2a1e14:wood")
    who = {(0, 2): snowy, (1, 0): dozing, (2, 1): tawny, (1, 2): barn}
    r = Rand(9)
    for i in range(3):
        for j in range(3):
            x, y = -w / 2 + w * (i + 0.5) / 3, h * j / 3 + t / 2
            for k in range(9):
                a = r(0, TAU)
                p.add(tube([(x + r(-0.24, 0.24), y + 0.02, d - 0.14 + r(-0.08, 0.1)), (x + r(-0.28, 0.28), y + r(0.0, 0.05), d + r(-0.02, 0.12))], 0.008, 3), "#c9a95a:plain+fine")
            if (i, j) in who:
                p.put(who[(i, j)](), move(x, y + 0.03, 0.22) @ rot("Y", r(-24, 24)) @ scale(0.92))
    return p


def straw(name="straw"):
    p = Piece(name, on="floor", smooth=50)
    r = Rand(31)
    heap = lathe([(1.0, 0), (0.7, 0.05), (0.35, 0.1), (0, 0.12)], 14, cap=False)
    displace(heap, lambda co, n: 0.05 * noise.noise(co * 4))
    p.add(heap, "#b8984e:cloth")
    for i in range(70):
        a, q = r(0, TAU), r(0.1, 1.15)
        b = a + r(-1.5, 1.5)
        long = r(0.18, 0.42)
        x, z, y = math.cos(a) * q, math.sin(a) * q, max(0.012, 0.13 - q * 0.12)
        p.add(tube([(x, y, z), (x + math.cos(b) * long, y + r(-0.02, 0.06), z + math.sin(b) * long)], 0.007, 3), "#d4b566:plain+fine" if i % 2 else "#c2a050:plain")
    return p


def build():
    """Everything in snakerins.pack: (piece, how far shade reaches, rays)."""
    return [
        (serpent_neck(), 0.3, 20),
        (serpent_head(), 0.15, 24),
        (serpent_jaw(), 0.12, 16),
        (serpent_arch(), 0.4, 24),
        (serpent_gate(), 0.4, 24),
        (snake_ring(), 0.05, 8),
        (snake_pier(), 0.4, 24),
        (pier_cap(), 0.4, 12),
        (deep_window(), 0.5, 24),
        (porthole(), 0.3, 20),
        (snake_lantern(), 0.15, 16),
        (lantern_chain(), 0.05, 8),
        (cobra(), 0.35, 24),
        (founder(), 0.45, 24),
        (frieze(), 0.25, 20),
        (carpet(), 0.05, 8),
        (vivarium(), 0.3, 20),
        (bars("cellBars"), 0.2, 12),
        (bars("cellBarsOpen", door=68), 0.2, 12),
        (shackles(), 0.15, 12),
        (stone_face(), 1.0, 28),
        (shed_skin(), 0.4, 16),
        (serpent_egg(), 0.3, 20),
        (tawny(), 0.15, 16),
        (snowy(), 0.15, 16),
        (barn(), 0.15, 16),
        (dozing(), 0.15, 16),
        (owl_stand(), 0.3, 16),
        (owl_nest(), 0.35, 20),
        (straw(), 0.1, 8),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
