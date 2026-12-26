# The lake below the castle and the boathouse on it (shared/src/levels/
# academyMere.ts): its roof and gables, which are the great roof's in another
# size, the arch the boats go out by, the boats, and what grows in the shallows.
# Run by build.sh.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import architecture as arch
from architecture import GOLD, IRON, OAK, TRIM, WALL
from furniture import WOOD
from nature import leaf_shape
from lib import pack
from lib.shapes import *

# Half its width, where its roof starts, and the ridge, from the quay up.
HALF, FOOT, TOP = 9.0, 7.0, 16.5
HULL, INSIDE = "#2c3b46:wood", "#6b5238:wood"
ROPE = "#b59a68:cloth"


def sized(make, *args, **kw):
    """One of the great roof's parts, made to the boathouse's measurements."""
    old = arch.NAVE, arch.NAVE_FOOT, arch.NAVE_TOP
    arch.NAVE, arch.NAVE_FOOT, arch.NAVE_TOP = HALF, FOOT, TOP
    try:
        return make(*args, **kw)
    finally:
        arch.NAVE, arch.NAVE_FOOT, arch.NAVE_TOP = old


def sheet(verts, polys, uvs=None):
    """A mesh from corners and polygons."""
    bm = new()
    faces(bm, verts, polys, uvs)
    return bm


def water_gate(name="waterGate", w=10.4, h=7.0, d=0.7):
    """The wall over the channel, with one wide arch in it. y = 0: the quay."""
    p = Piece(name, on=None, smooth=35)
    r = w / 2 - 0.4
    rise = 0.8
    a = [(r * math.cos(math.radians(t)), rise + r * 0.98 * math.sin(math.radians(t))) for t in [180 * i / fewer(28, 10) for i in range(fewer(28, 10) + 1)]]
    # (Over the arch, and what's left of the wall beside it, down to the water.)
    outline = [(w / 2, -2.4), (w / 2, h), (-w / 2, h), (-w / 2, -2.4), (-r, -2.4)] + a[::-1] + [(r, -2.4)]
    p.add(prism(ccw(outline), -d / 2, d / 2), WALL)
    path = [(-r, -2.3)] + a[::-1] + [(r, -2.3)]
    ring = [(0, 0), (0, 0.14), (0.12, 0.2), (0.24, 0.12), (0.42, 0.12), (0.5, 0)]
    for s in (1, -1):
        m = move() if s > 0 else rot("Y", 180)
        p.add(arch.mould(path, ring, z=d / 2), TRIM, m)
        p.add(prism([(-0.34, 0), (0.34, 0), (0.44, 0.95), (-0.44, 0.95)], d / 2, d / 2 + 0.3, bevel=0.03), TRIM, m @ move(0, rise + r * 0.98 - 0.06, 0))
        p.add(prism(foil(0, 0, 0.27, 4), d / 2 + 0.29, d / 2 + 0.33), GOLD + "+fine", m @ move(0, rise + r * 0.98 + 0.42, 0))
    return p


def rowboat(name="rowboat", long=4.2, wide=1.5, deep=0.62):
    """A clinker-built boat for four and a lantern, its bow toward +z, the
    water at y = 0."""
    p = Piece(name, on=None, smooth=50)
    n, q = fewer(16, 8), fewer(9, 5)

    def at(t, a, inner=0.0):
        # t: 0 stern .. 1 bow; a: -1 one gunwale .. 0 keel .. 1 the other
        full = min(1.0, 0.7 + 1.5 * t) * (1 - max(0.0, (t - 0.42) / 0.58) ** 2.3)
        half = max(0.012, wide / 2 * full - inner)
        sheer = 0.4 + 0.3 * max(0.0, t - 0.4) ** 1.6 * 1.7 + 0.07 * (1 - t) ** 3
        keel = -0.2 + 0.42 * max(0.0, t - 0.72) ** 1.5 * 2.4 + inner
        x = half * math.sin(a * math.pi / 2) ** 1 if abs(a) < 1 else half * (1 if a > 0 else -1)
        y = lerp(keel, sheer, abs(a) ** 2.2)
        return (x, y, (t - 0.5) * long)

    for inner, mat, turn in ((0.0, HULL, False), (0.035, INSIDE, True)):
        verts = [at(i / n, (k / q) * 2 - 1, inner) for i in range(n + 1) for k in range(q + 1)]
        polys = []
        for i in range(n):
            for k in range(q):
                a = i * (q + 1) + k
                f = (a, a + 1, a + q + 2, a + q + 1)
                polys.append(f if turn else f[::-1])
        uvs = [[(verts[v][2], (v % (q + 1)) * 0.19) for v in f] for f in polys]
        p.add(sheet(verts, polys, uvs), mat)
    # The stern's board, the gunwales, the keel and stem.
    stern = [at(0, (k / 12) * 2 - 1)[:2] for k in range(13)]
    p.add(prism(ccw(stern), -long / 2 - 0.03, -long / 2 + 0.03), HULL)
    for s in (-1, 1):
        p.add(tube([at(i / n, s) for i in range(n + 1)], 0.034, 6), WOOD)
    p.add(tube([(0, at(i / n, 0)[1] - 0.03, at(i / n, 0)[2]) for i in range(n + 1)] + [(0, at(1, 1)[1] + 0.16, long / 2 + 0.05)], 0.036, 6), OAK)
    # Benches and floorboards.
    for t in (0.16, 0.43, 0.68):
        x, _, z = at(t, 0.86)
        p.add(box(-abs(x), abs(x), 0.2, 0.235, z - 0.13, z + 0.13, 0.008), WOOD)
    for x in (-0.24, -0.08, 0.08, 0.24):
        p.add(box(x - 0.07, x + 0.07, -0.1, -0.075, -long * 0.36, long * 0.2), INSIDE)
    # Oars, shipped along the benches.
    for s in (-1, 1):
        p.add(tube([(s * 0.3, 0.27, -1.5), (s * 0.42, 0.3, 0.75)], 0.02, 6), OAK)
        p.add(cube(0.13, 0.018, 0.55, 0.006), OAK, move(s * 0.445, 0.3, 1.0) @ rot("Y", s * 3))
        p.add(tube([(s * wide * 0.48, 0.4, 0.1), (s * wide * 0.48, 0.52, 0.1)], 0.014, 5), IRON + "+fine")
    # A lantern on a crook at the bow, as on the night you first came.
    z = long / 2 - 0.16
    p.add(tube([(0, 0.5, z), (0, 1.35, z), (0, 1.5, z + 0.1), (0, 1.46, z + 0.24), (0, 1.38, z + 0.26)], 0.018, 6), IRON)
    p.add(lathe([(0.0, 0.0), (0.075, 0.0), (0.075, 0.02), (0.0, 0.02)], 8), IRON, move(0, 1.08, z + 0.26))
    p.add(lathe([(0.055, 0.02), (0.065, 0.1), (0.05, 0.19)], 8, cap=False), "#ffd08a:plain+glow", move(0, 1.08, z + 0.26))
    p.add(lathe([(0.08, 0.19), (0.05, 0.25), (0.012, 0.29), (0.0, 0.3)], 8), IRON, move(0, 1.08, z + 0.26))
    return p


def mooring_post(name="mooringPost"):
    """A short iron-bound post with a rope round it, 0.7 m."""
    p = Piece(name, smooth=45)
    p.add(lathe([(0.16, 0), (0.14, 0.05), (0.13, 0.5), (0.17, 0.56), (0.17, 0.64), (0.1, 0.7), (0, 0.71)], 12), "#4a3626:bark")
    p.add(lathe([(0.142, 0.08), (0.15, 0.08), (0.148, 0.14), (0.14, 0.14)], 12, cap=False), IRON)
    coil = [(math.cos(i * 0.6) * 0.155, 0.27 + i * 0.0037, math.sin(i * 0.6) * 0.155) for i in range(fewer(44, 22))]
    p.add(tube(coil, 0.021, 5), ROPE)
    p.add(tube([coil[0], (0.24, 0.12, 0.08), (0.36, 0.025, 0.02), (0.5, 0.02, 0.12)], 0.02, 5), ROPE + "+fine")
    return p


def life_ring(name="lifeRing"):
    """A cork ring on a hook, against the wall (y = 0: its middle)."""
    p = Piece(name, on="wall", smooth=60)
    n = fewer(28, 12)
    for i in range(8):
        a0, a1 = TAU * i / 8, TAU * (i + 1) / 8
        k = max(2, n // 8)
        p.add(tube([(math.cos(lerp(a0, a1, j / k)) * 0.3, math.sin(lerp(a0, a1, j / k)) * 0.3, 0.09) for j in range(k + 1)], 0.075, 8, caps=False), "#e8e0cc:cloth" if i % 2 else "#a83a32:cloth")
    p.add(tube([(math.cos(TAU * i / n) * 0.4, math.sin(TAU * i / n) * 0.4, 0.1) for i in range(n + 1)], 0.012, 5), ROPE + "+fine")
    p.add(tube([(0, 0.3, 0), (0, 0.3, 0.2), (0, 0.38, 0.22)], 0.016, 5), IRON)
    return p


def oar_rack(name="oarRack"):
    """Oars standing in a rack against the wall, 1.7 m wide."""
    p = Piece(name, on=None, smooth=45)
    for y in (0.5, 1.5):
        p.add(box(-0.85, 0.85, y, y + 0.09, 0, 0.12, 0.01), OAK)
        p.add(box(-0.85, 0.85, y, y + 0.05, 0.27, 0.32, 0.01), WOOD)
    for s in (-1, 1):
        p.add(box(s * 0.85 - 0.05, s * 0.85 + 0.05, 0, 1.75, 0, 0.12, 0.01), OAK)
    r = Rand(4)
    for i in range(6):
        x, lean = -0.68 + i * 0.27, r(-2, 2)
        m = move(x, 0.02, 0.19) @ rot("Z", lean)
        long = r(2.3, 2.6)
        p.add(tube([(0, 0, 0), (0, long - 0.5, 0)], 0.022, 6), OAK, m)
        p.add(prism(rounded(0.15, 0.62, 0.05, 2, 0, long - 0.25), -0.01, 0.01), ["#2f6a5a:plain", "#a83a32:plain", "#c9a23e:plain"][i % 3], m)
    return p


def rope_coil(name="ropeCoil"):
    p = Piece(name, smooth=50)
    pts = [(math.cos(i * 0.42) * (0.3 - 0.02 * math.sin(i * 1.7)), 0.03 + (i // 15) * 0.045, math.sin(i * 0.42) * (0.3 - 0.02 * math.cos(i * 1.3))) for i in range(75)]
    p.add(tube(pts[:: 3 if is_far() else 1], 0.026, 5), ROPE)
    p.add(tube([pts[-1], (0.42, 0.1, 0.1), (0.6, 0.03, 0.02), (0.75, 0.025, 0.14)], 0.025, 5), ROPE)
    return p


def reeds(name="reeds", seed=3):
    """A stand of reeds and bulrushes, 2 m across; y = 0 is the water."""
    r = Rand(seed)
    p = Piece(name, on=None, smooth=60)
    bm = new()
    heads = []
    for i in range(18 if is_far() else 52):
        a, d = r(0, TAU), math.sqrt(r()) * 1.0
        at = Vector((math.cos(a) * d, -0.5, math.sin(a) * d))
        out = Vector((r(-0.25, 0.25), 1, r(-0.25, 0.25)))
        side = Vector((r(-1, 1), 0.1, r(-1, 1))).normalized()
        tall = r(1.2, 2.1)
        leaf_shape(bm, at, side, out, tall, 0.07 if is_far() else 0.045, r(-0.2, 0.2), 0.05, 0.5)
        if i % 6 == 0:
            heads.append((at + Vector((0, 0, 0.05)), r(1.7, 2.2)))
    p.add(bm, "#6f8a45:foliage")
    for at, tall in heads:
        m = move(at.x, at.y, at.z)
        p.add(tube([(0, 0, 0), (0.03, tall, 0.02)], 0.011, 4), "#7d8a4a:leaf", m)
        p.add(lathe([(0.0, 0), (0.034, 0.03), (0.034, 0.2), (0.0, 0.24)], 7), "#5a3a22:cloth", m @ move(0.027, tall - 0.3, 0.018))
    return p


def lily_pads(name="lilyPads", seed=8):
    """Lily pads and a few flowers, lying on the water (y = 0), 3 m across."""
    r = Rand(seed)
    p = Piece(name, on=None, smooth=60)
    spots = []
    for _ in range(200):
        a, d, size = r(0, TAU), math.sqrt(r()) * 1.5, r(0.17, 0.34)
        x, z = math.cos(a) * d, math.sin(a) * d
        if all(math.hypot(x - q[0], z - q[1]) > (size + q[2]) * 0.95 for q in spots):
            spots.append((x, z, size))
        if len(spots) >= 17:
            break
    for i, (x, z, size) in enumerate(spots):
        n = fewer(14, 7)
        cut = r(0, TAU)
        rim = [(math.cos(cut + 0.18 + (TAU - 0.36) * k / n) * size, 0.014 + 0.008 * (k % 2), math.sin(cut + 0.18 + (TAU - 0.36) * k / n) * size) for k in range(n + 1)]
        verts = [(0, 0.004, 0)] + rim
        p.add(sheet(verts, [(0, k + 2, k + 1) for k in range(n)]), ["#4f8a45:leaf", "#5f944a:leaf", "#44783f:leaf"][i % 3], move(x, 0, z))
        if i % 5 == 1:
            for ring, (count, tilt, long) in enumerate(((8, 28, 0.12), (6, 58, 0.1))):
                for k in range(count):
                    m = move(x + size * 0.4, 0.02, z) @ rot("Y", 360 * k / count + ring * 20) @ rot("X", -tilt)
                    petal = [(0, 0, 0), (0.03, 0.008, long * 0.5), (0, 0.0, long), (-0.03, 0.008, long * 0.5)]
                    p.add(sheet(petal, [(0, 1, 2, 3), (3, 2, 1, 0)][:1]), "#f3e3ee:plain", m)
            p.add(ball(0.025, 0.03, 0.025, 7, 4), "#f2c84a:plain+fine", move(x + size * 0.4, 0.045, z))
    return p


def build():
    """Everything in lake.pack: (piece, how far shade reaches, rays)."""
    return [
        (sized(arch.nave_roof, "boathouseRoof", 22.0, 0), 1.1, 28),
        (sized(arch.nave_gable, "boathouseGable", 10.3, 1.7), 1.1, 28),
        (water_gate(), 0.7, 32),
        (rowboat(), 0.35, 32),
        (mooring_post(), 0.2, 20),
        (life_ring(), 0.15, 20),
        (oar_rack(), 0.3, 20),
        (rope_coil(), 0.12, 20),
        (reeds(), 0.5, 16),
        (lily_pads(), 0.1, 12),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
