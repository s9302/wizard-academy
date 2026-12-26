# The castle's bathrooms, and what one of them hides: the ring of sinks over
# the pipe, the pipes themselves, the round door with the snakes on it, and the
# great stone face in the Chamber. (The Basilisk is with the other bosses, in
# monsters.py.) Run by build.sh.
#
# The sizes come from shared/src/levels/academyBaths.ts and chamber.ts.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import pack
from lib.clay import Clay, bumps, rough
from lib.shapes import *
from snakerins import DARK, PALE, SNAKE, snake

CHINA = "#e9ebe4:plain"
SHADE = "#c3c9c2:plain"
BRASS = "#b8923a:metal"
GOLDEN = "#e8bc4a:metal"
LEAD = "#6d757a:metal"
GLASS = "#b9cbd2:metal"
WOOD = "#5b3f33:grain"
WET = "#6f807b:rock"
STONE = "#7f8f88:rock"
GRIME = "#46534e:rock"
BONE = "#d9d3b8:plain"
BLACK = "#070b0a:plain"


# ---- The ring of sinks ----
# Six of these, each a sixth of the ring, looking out along +z from its middle.
# The game slides them apart (academyBaths.ts); the pipe is underneath.


def tap(p, at, k=1.0, mat=BRASS):
    x, y, z = at
    p.add(tube([(x, y, z), (x, y + 0.15 * k, z), (x, y + 0.2 * k, z + 0.06 * k), (x, y + 0.18 * k, z + 0.15 * k), (x, y + 0.12 * k, z + 0.17 * k)], [0.026 * k, 0.024 * k, 0.024 * k, 0.022 * k, 0.026 * k], 8), mat)
    for s in (-1, 1):
        p.add(tube([(x + s * 0.02 * k, y + 0.08 * k, z), (x + s * 0.1 * k, y + 0.08 * k, z)], 0.012 * k, 6), mat)
        for a in (0, 90):
            p.add(tube([(x + s * 0.1 * k, y + 0.08 * k - 0.045 * k, z), (x + s * 0.1 * k, y + 0.08 * k + 0.045 * k, z)], 0.011 * k, 5), mat, move(x + s * 0.1 * k, y + 0.08 * k, z) @ rot("X", a) @ move(-x - s * 0.1 * k, -y - 0.08 * k, -z))


def bowl(p, at, rx=0.36, rz=0.27, deep=0.17):
    """A basin with a rolled rim, let into something at this height."""
    m = move(*at)
    p.add(lathe([(1.12, -0.02), (1.14, 0.02), (1.06, 0.045), (0.97, 0.02), (0.88, -deep * 0.6), (0.5, -deep), (0.0, -deep)], 24, sx=rx, sz=rz, cap=False), CHINA, m)
    p.add(lathe([(0.0, 0.0), (0.05, 0.004), (0.06, 0.0)], 8, cap=False), BRASS, m @ move(0, -deep + 0.003, 0))


def ring_sink(name="ringSink", snaky=False):
    p = Piece(name, smooth=35)
    t = math.tan(math.pi / 6)
    wedge = lambda r0, r1: [(-r0 * t, r0), (-r1 * t, r1), (r1 * t, r1), (r0 * t, r0)]
    up = lambda r0, r1, y0, y1, bevel=0.0: transform(prism([(x, -z) for x, z in wedge(r0, r1)], y0, y1, bevel=bevel), rot("X", -90))
    # Its foot, the pillar's side, and the shelf the basin sits in.
    p.add(up(0.55, 1.12, 0.0, 0.14, 0.02), STONE)
    p.add(up(0.5, 0.92, 0.14, 0.62, 0.015), CHINA)
    p.add(up(0.5, 1.42, 0.74, 0.86, 0.025), SHADE)
    p.add(tube([(0, 0.76, 1.3), (0, 0.55, 1.12), (0, 0.42, 0.9)], [0.07, 0.06, 0.05], 8), CHINA)
    bowl(p, (0, 0.85, 1.1))
    # The pillar over it, a mirror in a brass frame, a lamp.
    p.add(up(0.3, 0.66, 0.86, 2.55, 0.012), CHINA)
    p.add(up(0.3, 0.76, 2.55, 2.68, 0.02), SHADE)
    p.add(up(0.26, 0.64, 2.68, 2.86, 0.02), CHINA)
    frame = pointed(0.56, 0.72, 10, 0.75)
    p.add(prism(frame, 0.0, 0.035, bevel=0.008), BRASS, move(0, 1.3, 0.655))
    p.add(prism([(x * 0.86, 0.045 + y * 0.93) for x, y in frame], 0.03, 0.042), GLASS, move(0, 1.3, 0.655))
    for y in (0.95, 2.44):
        p.add(tube([(-0.36, y, 0.67), (0.36, y, 0.67)], 0.018, 6), BRASS)
    tap(p, (0, 0.88, 0.76))
    if snaky:
        # The tap that has never worked: a snake, no longer than a finger.
        path = [(0.055 * math.sin(i * 0.9), 0.9 + i * 0.011, 0.79 + 0.045 * math.cos(i * 0.9)) for i in range(16)] + [(0.0, 1.09, 0.84), (0.0, 1.1, 0.9)]
        snake(p, path, 0.017, "#cfd6d2:metal", "#7dffb0:plain+glow", n=6)
    return p


def ring_crown(name="ringCrown"):
    """The top of the pillar in the middle, with snakes for a cornice. (y = 0:
    2.86 m up.)"""
    p = Piece(name, on=None, smooth=35)
    p.add(prismatic([(0.74, 0.0), (0.78, 0.07), (0.66, 0.16), (0.5, 0.2), (0.42, 0.42), (0.16, 0.6), (0.1, 0.8), (0.0, 0.84)], 6), SHADE)
    p.add(lathe([(0.0, 0.82), (0.11, 0.88), (0.13, 0.98), (0.08, 1.08), (0.0, 1.1)], 12, cap=False), "#bfe8d8:plain+glow")
    path = [(math.sin(a) * (0.62 + 0.04 * math.sin(a * 9)), 0.17 + 0.03 * math.cos(a * 9), math.cos(a) * (0.62 + 0.04 * math.sin(a * 9))) for a in (TAU * i / 60 for i in range(57))]
    snake(p, path, 0.045, LEAD, "#101010:plain")
    return p


def pipe_top(name="pipeTop", r=1.02):
    """The pipe's mouth in the bathroom's floor: a rim, and black inside."""
    p = Piece(name, on=None, smooth=40)
    p.add(lathe([(r + 0.16, 0.0), (r + 0.14, 0.05), (r, 0.06), (r - 0.05, 0.0), (r - 0.05, -0.36)], 32, cap=False), LEAD)
    p.add(lathe([(r - 0.04, -0.36), (0.0, -0.37)], 32, cap=False), BLACK)
    for i in range(12):
        a = TAU * i / 12
        p.add(ball(0.03, 0.02, 0.03, 6, 4), LEAD, move(math.cos(a) * (r + 0.08), 0.055, math.sin(a) * (r + 0.08)))
    return p


# ---- Bathrooms ----


def basin(name="basin"):
    """A sink on a wall, with a mirror over it (front +z)."""
    p = Piece(name, on="wall", smooth=40)
    p.add(prism(rounded(0.86, 0.6, 0.12), 0.0, 0.1, bevel=0.02), CHINA, move(0, 0.78, 0.3) @ rot("X", -90))
    p.add(box(-0.43, 0.43, 0.88, 1.12, 0.0, 0.05, 0.015), CHINA)
    bowl(p, (0, 0.885, 0.34), 0.31, 0.2, 0.14)
    p.add(lathe([(0.17, 0.0), (0.15, 0.05), (0.09, 0.12), (0.085, 0.55), (0.14, 0.78)], 14), CHINA, move(0, 0, 0.27))
    tap(p, (0, 0.9, 0.1), 0.85)
    p.add(prism(rounded(0.72, 0.98, 0.3), 0.0, 0.035, bevel=0.01), BRASS, move(0, 1.85, 0))
    p.add(prism(rounded(0.62, 0.88, 0.26), 0.03, 0.042), GLASS, move(0, 1.85, 0))
    p.add(box(0.2, 0.31, 0.9, 0.93, 0.12, 0.2, 0.012), "#e7a8b8:plain+fine")
    return p


def toilet(name="toilet"):
    """With its cistern up on the wall, and a chain to pull (front +z)."""
    p = Piece(name, on=["wall", "ground"], smooth=40)
    at = move(0, 0, 0.42)
    p.add(lathe([(0.17, 0.0), (0.15, 0.06), (0.12, 0.16), (0.17, 0.28), (0.215, 0.385), (0.2, 0.4), (0.15, 0.36), (0.08, 0.22), (0.0, 0.2)], 20, sz=1.25, cap=False), CHINA, at)
    p.add(lathe([(0.155, 0.4), (0.15, 0.43), (0.23, 0.43), (0.235, 0.4)], 22, sz=1.25, cap=False), WOOD, at)
    p.add(prism([(math.cos(TAU * i / 20) * 0.225, math.sin(TAU * i / 20) * 0.28) for i in range(20)], 0, 0.025, bevel=0.008), WOOD, move(0, 0.7, 0.1) @ rot("X", -8))
    p.add(tube([(0, 0.25, 0.25), (0, 0.32, 0.09), (0, 0.6, 0.06), (0, 1.92, 0.06)], 0.035, 8), BRASS)
    p.add(box(-0.27, 0.27, 1.9, 2.22, 0.0, 0.24, 0.03), CHINA)
    p.add(box(-0.3, 0.3, 2.2, 2.25, 0.0, 0.26, 0.012), WOOD)
    p.add(tube([(0.22, 2.0, 0.2), (0.24, 1.98, 0.32), (0.24, 1.3, 0.32)], 0.007, 4), BRASS)
    p.add(lathe([(0, 0), (0.025, 0.02), (0.02, 0.12), (0, 0.13)], 8), CHINA, move(0.24, 1.17, 0.32))
    return p


def stall(name="stall", door=0.0, w=1.3, d=1.7, h=2.15):
    """A cubicle: the partition on its left, and its front with the door,
    open by `door` degrees. (Against a wall; front +z.)"""
    p = Piece(name, on="wall", smooth=30)
    low = 0.18
    p.add(box(-w / 2 - 0.03, -w / 2 + 0.03, low, h, 0.0, d, 0.008), WOOD)
    for s in (-1, 1):
        a, b = sorted((s * w / 2, s * 0.36))
        p.add(box(a, b, low, h, d - 0.05, d, 0.008), WOOD)
        p.add(box(s * w / 2 - 0.045, s * w / 2 + 0.045, 0.0, h + 0.1, d - 0.07, d + 0.02, 0.012), "#473027:grain")
        p.add(ball(0.055, seg=8, rings=5), BRASS, move(s * w / 2, h + 0.14, d - 0.025))
    p.add(box(-w / 2, w / 2, h - 0.02, h + 0.07, d - 0.06, d + 0.01, 0.01), "#473027:grain")
    m = move(-0.36, 0, d - 0.025) @ rot("Y", door)
    p.add(box(0.0, 0.72, low + 0.03, h - 0.06, -0.02, 0.02, 0.008), "#6d4c3b:grain", m)
    for y in (0.55, 1.45):
        p.add(box(0.1, 0.62, y - 0.26, y + 0.3, 0.018, 0.03, 0.008), WOOD, m)
    p.add(ball(0.03, seg=8, rings=5), BRASS, m @ move(0.64, 1.05, 0.05))
    return p


def tiles(name="tiles", a="#d7d9d0:plain", b="#59746e:plain"):
    """2 x 2 m of floor, a checkerboard."""
    p = Piece(name, smooth=30)
    for i in range(4):
        for j in range(4):
            x, z = -1 + i * 0.5, -1 + j * 0.5
            p.add(transform(prism([(x, -z - 0.5), (x + 0.5, -z - 0.5), (x + 0.5, -z), (x, -z)], 0.0, 0.012, back=False), rot("X", -90)), a if (i + j) % 2 else b)
    return p


def tile_wall(name="tileWall"):
    """2 m of tiled wall, 1.6 m high, with a dark band along its top."""
    p = Piece(name, on="wall", smooth=30)
    # Rows close to the skirting and the band keep their shadows there.
    ys = (0.14, 0.24, 0.8, 1.38, 1.44)
    bm = new()
    faces(bm, [(x, y, 0.03) for y in ys for x in (-1, 1)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(ys) - 1)])
    p.add(bm, "#dfe2da:brick")
    p.add(box(-1, 1, 1.44, 1.54, 0.0, 0.036), "#2f5a52:plain")
    p.add(box(-1, 1, 1.54, 1.6, 0.0, 0.055, 0.012), CHINA)
    p.add(box(-1, 1, 0, 0.14, 0.0, 0.05, 0.012), "#2f5a52:plain")
    return p


def towels(name="towels"):
    """A brass rail with towels over it (front +z). accent: their color."""
    p = Piece(name, on="wall", smooth=45)
    for s in (-1, 1):
        p.add(tube([(s * 0.62, 1.2, 0), (s * 0.62, 1.2, 0.14)], 0.02, 6), BRASS)
    p.add(tube([(-0.68, 1.2, 0.14), (0.68, 1.2, 0.14)], 0.016, 6), BRASS)
    for x, w, l, mat in ((-0.32, 0.44, 0.7, "accent:cloth"), (0.24, 0.5, 0.56, "#eceadf:cloth")):
        rings = []
        for i in range(9):
            u = -w / 2 + w * i / 8
            z = 0.01 * math.sin(i * 1.7)
            rings.append([(x + u, 1.2 - l, 0.185 + z), (x + u, 1.17, 0.172), (x + u, 1.225, 0.14), (x + u, 1.17, 0.108), (x + u, 1.2 - l * 0.85, 0.095), (x + u, 1.2 - l * 0.85, 0.105), (x + u, 1.16, 0.12), (x + u, 1.2 - l, 0.172 + z)])
        p.add(fix_normals(loft(rings)), mat)
    return p


def bath_taps(name="bathTaps"):
    """The Prefects' taps: a hundred, they say, each with a jewel in its
    handle. 2 m of them, over the pool's edge (+z)."""
    p = Piece(name, smooth=40)
    p.add(box(-1, 1, 0.0, 0.16, -0.2, 0.14, 0.02), "#e8e2d2:slab")
    p.add(tube([(-0.98, 0.24, -0.04), (0.98, 0.24, -0.04)], 0.035, 8), GOLDEN)
    for i, c in enumerate(("#ff4f7a", "#4fc3ff", "#8bff6a", "#ffd24a", "#b77bff")):
        x = -0.8 + i * 0.4
        p.add(tube([(x, 0.14, -0.04), (x, 0.46, -0.04), (x, 0.56, 0.04), (x, 0.55, 0.18), (x, 0.46, 0.24)], [0.03, 0.03, 0.03, 0.028, 0.034], 8), GOLDEN)
        p.add(lathe([(0, 0), (0.05, 0.02), (0.035, 0.05), (0, 0.06)], 8), GOLDEN, move(x, 0.52, -0.05))
        p.add(ball(0.045, 0.05, 0.045, 6, 4), f"{c}:plain+glow", move(x, 0.62, -0.05))
    return p


def foam(name="foam"):
    """A drift of bubbles on the water."""
    p = Piece(name, on=None, smooth=60)
    r = Rand(5)
    for i in range(26):
        a, q, s = r(0, TAU), r(0, 1) ** 0.7, r(0.08, 0.2)
        p.add(ball(s, s * 0.8, s, 8, 5), ("#ffffff:plain", "#ffe3f0:plain", "#e0f2ff:plain")[i % 3], move(math.cos(a) * q * 0.75, 0.01 + (1 - q) * 0.12, math.sin(a) * q * 0.5))
    return p


# ---- Down below ----


def pipe_run(name="pipeRun", r=1.5, long=2.0):
    """2 m of the great pipe, seen from inside. Runs along z, its middle at
    the origin."""
    p = Piece(name, on=None, smooth=50)
    n = 22
    pts = [(math.cos(TAU * i / n) * r, math.sin(TAU * i / n) * r) for i in range(n)]
    ring = lambda k, z: [(x * k, y * k, z) for x, y in pts]
    inside = loft([ring(1, -long / 2), ring(1, 0), ring(1, long / 2 - 0.16), ring(0.955, long / 2 - 0.12), ring(0.955, long / 2 - 0.03), ring(1, long / 2)], caps=False)
    fix_normals(inside)
    inside.normal_update()
    if sum(f.normal.dot(f.calc_center_median() - Vector((0, 0, f.calc_center_median().z))) for f in inside.faces) > 0:
        bmesh.ops.reverse_faces(inside, faces=inside.faces[:])
    tint(inside, lambda co: -0.12 + 0.16 * math.sin(co.x * 3 + co.z * 2.4) - (0.3 if co.y < -r * 0.75 else 0))
    p.add(inside, WET)
    # Slime along the bottom.
    for i in range(4):
        x = -0.36 + i * 0.24
        p.add(ball(0.2, 0.03, 0.5, 8, 4), "#4f7a4a:plain", move(x, -math.sqrt(r * r - x * x) + 0.015, -0.6 + (i * 0.7) % 1.4))
    return p


def pipe_mouth(name="pipeMouth", r=2.1, dark=True):
    """Where one of the great pipes comes out of a wall (front +z; its middle
    is 0.35 m less than its radius off the floor)."""
    p = Piece(name, on="wall", smooth=45)
    m = move(0, r - 0.35, 0) @ rot("X", 90)
    if dark:
        p.add(lathe([(r, 0.02), (0.0, 0.02)], 36, cap=False), BLACK, m)
    p.add(lathe([(r - 0.02, 0.0), (r - 0.02, 0.5), (r + 0.1, 0.56), (r + 0.34, 0.5), (r + 0.38, 0.2), (r + 0.5, 0.0)], 36, cap=False), WET, m)
    for i in range(14):
        a = TAU * i / 14 + 0.2
        if math.sin(a) > -0.75:
            p.add(ball(0.09, 0.09, 0.07, 8, 5), LEAD, move(math.cos(a) * (r + 0.2), r - 0.35 + math.sin(a) * (r + 0.2), 0.52))
    for i, a in enumerate((205, 238, 270, 300, 332)):  # what has been running out of it
        x, y = math.cos(math.radians(a)) * r, r - 0.35 + math.sin(math.radians(a)) * r
        if y > 0.05:
            p.add(tube([(x, y + 0.02, 0.4), (x * 1.01, y - 0.05, 0.58), (x * 1.01, max(0.02, y - 0.5 - 0.2 * (i % 2)), 0.56)], [0.09, 0.1, 0.02], 6), "#3f6a42:plain")
    return p


def pipe_end(name="pipeEnd"):
    return pipe_mouth(name, 1.5, False)


def snake_door(name="snakeDoor", w=3.6, h=4.9):
    """Round the way into the Chamber: a round iron door, rolled aside, and
    the seven snakes that locked it. (On a wall, front +z. The opening is
    w x h.)"""
    p = Piece(name, on=["wall", "ground"], smooth=45)
    R = 3.15
    cy = 2.45
    wide, tall = w / 2, h
    ring = [(R * math.cos(TAU * i / 48), cy + R * math.sin(TAU * i / 48)) for i in range(48)]
    ring = [(x, max(0.0, y)) for x, y in ring]
    p.add(prism(ring, 0.0, 0.42, [[(-wide, 0.02), (wide, 0.02), (wide, tall), (-wide, tall)]], bevel=0.03), "#56615c:metal")
    p.add(tube([(math.cos(a) * (R - 0.12), cy + math.sin(a) * (R - 0.12), 0.42) for a in (math.radians(-50 + 280 * i / 40) for i in range(41))], 0.13, 8), LEAD)
    # Seven snakes, from the rim in to the opening's edge, heads over it.
    for i in range(7):
        a = math.radians(-26 + 232 * i / 6)
        c, s = math.cos(a), math.sin(a)
        k = min(wide / max(1e-6, abs(c)), ((tall - cy) if s > 0 else cy) / max(1e-6, abs(s)))
        path = []
        for j in range(16):
            t = j / 15
            q = lerp(R + 0.12, k + 0.02, t)
            side = 0.16 * math.sin(t * 9 + i)
            path.append((c * q - s * side, cy + s * q + c * side, 0.5 + 0.06 * math.sin(t * 12)))
        path.append((c * (k - 0.1), cy + s * (k - 0.1), 0.66))
        snake(p, path, 0.1, "#6f8f7c:metal", "#54ff9a:plain+glow", head=1.15)
    return p


def bones(name="bones"):
    """A drift of small bones: rats, mostly."""
    p = Piece(name, smooth=50)
    r = Rand(11)
    for i in range(46):
        a, q = r(0, TAU), r(0, 1) ** 0.6 * 1.1
        x, z, y = math.cos(a) * q, math.sin(a) * q * 0.7, 0.03 + max(0, 0.16 * (1 - q)) * r(0.2, 1)
        b, l = r(0, TAU), r(0.07, 0.2)
        dx, dz = math.cos(b) * l, math.sin(b) * l
        p.add(tube([(x - dx, y, z - dz), (x - dx * 0.8, y + 0.01, z - dz * 0.8), (x + dx * 0.8, y + 0.01, z + dz * 0.8), (x + dx, y + r(-0.01, 0.05), z + dz)], [0.022, 0.011, 0.011, 0.022], 5), BONE)
    for x, z, y, k in ((0.2, 0.1, 0.17, 1.0), (-0.5, 0.25, 0.08, 0.8), (0.65, -0.3, 0.06, 0.9), (-0.15, -0.35, 0.12, 0.7)):
        m = move(x, y, z) @ rot("Y", x * 200) @ scale(k)
        p.add(ball(0.07, 0.055, 0.075, 9, 6), BONE, m)
        p.add(ball(0.035, 0.03, 0.07, 7, 5), BONE, m @ move(0, -0.015, 0.08))
        for s in (-1, 1):
            p.add(ball(0.017, seg=6, rings=4), BLACK, m @ move(s * 0.035, 0.012, 0.055))
    return p


def founder_face(name="founderFace"):
    """An old man's face as high as a house, thin beard down to the floor, his
    mouth open: the serpent lives in there. (On a wall, front +z. His mouth is
    4.4 m wide and 4 m high.)"""
    p = Piece(name, on=["wall", "ground"], smooth=60)
    c = Clay(0.13)
    c.ball((0, 9.4, -0.6), (4.3, 5.0, 3.0), "a", 0.8)  # the skull
    c.ball((0, 5.4, -0.4), (4.0, 3.6, 2.5), "a", 1.0)
    c.rod([(0, 10.9, 2.2, 0.55), (0, 9.4, 2.9, 0.6), (0, 8.1, 3.6, 0.72), (0, 7.75, 3.0, 0.6)], "a", 0.5)  # nose
    c.ball((0.72, 7.8, 2.7), (0.55, 0.42, 0.6), "a", 0.3)
    c.rod([(0.35, 11.0, 2.35, 0.5), (1.7, 11.45, 2.15, 0.62), (3.2, 10.8, 1.3, 0.5)], "a", 0.45)  # brow
    c.ball((1.75, 10.1, 2.0), (1.0, 0.62, 0.7), None, 0.35, dig=True)  # sockets
    c.ball((1.75, 10.05, 1.65), (0.72, 0.55, 0.55), "a", 0.12)
    c.ball((2.7, 8.4, 1.4), (1.1, 0.9, 1.0), "a", 0.7)  # cheekbones
    c.rod([(0.9, 7.3, 2.6, 0.42), (2.3, 6.3, 2.3, 0.42), (2.75, 4.6, 2.2, 0.45), (2.7, 1.5, 2.0, 0.5), (2.6, -0.6, 1.9, 0.5)], "a", 0.35)  # folds, down round his mouth
    c.rod([(0, 5.1, 2.9, 0.62), (1.3, 4.95, 2.75, 0.6), (2.45, 4.1, 2.2, 0.5)], "a", 0.3)  # upper lip
    c.ball((4.15, 9.0, -0.4), (0.5, 1.5, 1.1), "a", 0.3)  # ears
    c.block((0, 1.6, 1.5), (4.4, 5.4, 9.0), None, 0.2, 0.9, dig=True)
    skin = c.skin(5200, move=lambda q, n: 0.08 * bumps(q, 1.3, 1) + 0.05 * rough(q, 0.7, 4), tone=lambda q, n: 0.14 * rough(q, 1.6, 2) - 0.1)
    own = skin.faces.layers.int["own"]
    for f in skin.faces:  # (the rock's pattern is laid on by pack.py, as on everything still)
        f[own] = 0
    p.add(skin, STONE)
    for f in range(9):  # his mustache and beard, in locks, both sides of the door
        for s in (-1, 1):
            x = 1.0 + 0.36 * f
            top = 6.9 - 0.22 * f
            bow = 2.35 + 0.17 * f
            p.add(tube([(s * x * 0.55, top, 3.25 - 0.06 * f), (s * (x * 0.75 + 0.7), top - 1.1, 3.2 - 0.09 * f), (s * (bow + 0.05), top - 2.8, 2.75 - 0.09 * f), (s * (bow + 0.12 * math.sin(f * 2)), 1.6, 2.5 - 0.12 * f), (s * (bow + 0.25), 0.0, 2.7 - 0.12 * f)], [0.16, 0.3, 0.33, 0.28, 0.14], 7), PALE if f % 3 == 1 else STONE)
    for f in range(8):  # hair, back from his brow
        for s in (-1, 1):
            x = 0.5 + 0.5 * f
            p.add(tube([(s * x, 13.6 - 0.09 * f * f, 1.4 - 0.12 * f), (s * (x + 0.5), 14.6 - 0.12 * f * f, 0.5), (s * (4.3 + 0.12 * f), 11.5 - f * 0.35, 0.35), (s * (4.6 + 0.1 * f), 7.5 - f * 0.4, 0.3)], [0.16, 0.36, 0.38, 0.08], 6), GRIME if f % 2 else STONE)
    for s in (-1, 1):
        p.add(ball(0.34, 0.3, 0.12, 12, 8), "#3dff94:plain+glow", move(s * 1.75, 10.02, 2.16))
    p.add(prism(rounded(4.6, 5.0, 0.6), 0.02, 0.06, back=False), BLACK, move(0, 1.9, 0))
    return p


def build():
    """Everything in chamber.pack: (piece, how far shade reaches, rays)."""
    return [
        (ring_sink(), 0.4, 24),
        (ring_sink("ringSinkSnake", True), 0.4, 24),
        (ring_crown(), 0.3, 20),
        (pipe_top(), 0.3, 16),
        (basin(), 0.3, 24),
        (toilet(), 0.3, 24),
        (stall(), 0.4, 20),
        (stall("stallOpen", 74), 0.4, 20),
        (tiles(), 0.05, 6),
        (tiles("tilesGold", "#efe9da:plain", "#c9a765:plain"), 0.05, 6),
        (tile_wall(), 0.1, 10),
        (towels(), 0.2, 16),
        (bath_taps(), 0.2, 20),
        (foam(), 0.15, 12),
        (pipe_run(), 0.6, 16),
        (pipe_mouth(), 0.6, 20),
        (pipe_end(), 0.6, 20),
        (snake_door(), 0.4, 20),
        (bones(), 0.12, 16),
        (founder_face(), 1.6, 28),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
