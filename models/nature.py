# Trees, bushes, hedges, flowers and rocks. Run by build.sh.
#
# Leaves are real little shapes, not pictures with holes in them: cheaper for
# the graphics card to draw, and they merge with the rest of the level.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import noise

from lib import pack
from lib.shapes import *

LEAF = "leaf:foliage"
CORE = "leaf:leaf"
BARK = "bark:bark"


def dots(n, r):
    """n directions spread evenly over a ball, jittered."""
    out = []
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n
        a = i * 2.399963 + r(-0.3, 0.3)
        k = math.sqrt(max(0, 1 - y * y))
        out.append(Vector((math.cos(a) * k, y + r(-0.08, 0.08), math.sin(a) * k)).normalized())
    return out


def leaf_shape(bm, at, face, along, size, wide, shade, fold=0.18, sway=1.0):
    """One leaf: two triangles, folded along the middle. sway: how far the wind
    moves it (its stalk a little less than its tip)."""
    along = (along - face * along.dot(face)).normalized()
    side = along.cross(face)
    layer = bm.verts.layers.float["tint"]
    pts = [at, at + along * size * 0.45 + side * size * wide - face * size * fold, at + along * size, at + along * size * 0.45 - side * size * wide - face * size * fold]
    vs = [bm.verts.new(p) for p in pts]
    for v, t in zip(vs, (shade - 0.12, shade, shade + 0.1, shade)):
        v[layer] = t
    uv, own = bm.loops.layers.uv["uv"], bm.faces.layers.int["own"]
    turn = (at.x * 12.9 + at.y * 7.3 + at.z * 31.7) % 5.0
    move_ = (0.75 * sway, sway, 1.25 * sway, sway)
    for tri in ((0, 1, 2), (0, 2, 3)):
        f = bm.faces.new([vs[i] for i in tri])
        f[own] = 1
        for loop, i in zip(f.loops, tri):
            loop[uv].uv = (move_[i], turn)


def foliage(p, clumps, r, per=30, size=0.34, wide=0.3, mat=LEAF, core=0.8, droop=0.5, bright=0.0, sway=1.0):
    """Leaves all over a few balls: clumps are (center, (rx, ry, rz)); per: how
    many leaves on a square meter. Dark cores keep the sky from showing.
    Every other leaf is "fine": Low does with half of them. From afar a few
    big ones will do."""
    if is_far():
        per, size, mat_fine = per * 0.26, size * 1.6, mat
    else:
        mat_fine = mat + "+fine"
    bm, extra = new(), new()
    clumps = [(Vector(c), Vector(k)) for c, k in clumps]
    low = min(c.y - k.y for c, k in clumps)
    high = max(c.y + k.y for c, k in clumps)

    def deep(at, skip):
        """How far inside another clump (1: its middle, 0: its skin)."""
        best = 0
        for c, k in clumps:
            if c is not skip:
                d = at - c
                best = max(best, 1 - math.sqrt((d.x / k.x) ** 2 + (d.y / k.y) ** 2 + (d.z / k.z) ** 2))
        return best

    for c, k in clumps:
        area = 4 * math.pi * ((k.x * k.y) ** 1.6 / 3 + (k.x * k.z) ** 1.6 / 3 + (k.y * k.z) ** 1.6 / 3) ** (1 / 1.6)
        for i, d in enumerate(dots(int(area * per), r)):
            bump = 1 + 0.16 * noise.noise(d * 2.2 + c)
            at = c + Vector((d.x * k.x, d.y * k.y, d.z * k.z)) * (bump * r(0.86, 1.04))
            if deep(at, c) > 0.12:
                continue
            face = (d + Vector((r(-0.55, 0.55), r(-0.3, 0.6), r(-0.55, 0.55)))).normalized()
            along = Vector((r(-1, 1), -droop - r(0, 0.6), r(-1, 1))) + d * 0.6
            t = (at.y - low) / max(0.01, high - low)
            leaf_shape(extra if i % 2 else bm, at, face, along, size * r(0.75, 1.25), wide, bright - 0.16 + 0.26 * t + r(-0.13, 0.13), sway=sway * (0.35 + 0.65 * t))
        if core:
            inner = ball(1, seg=9, rings=6)
            displace(inner, lambda co, n: 0.14 * noise.noise(co * 1.9 + c))
            transform(inner, move(*c) @ scale(k.x * core, k.y * core, k.z * core))
            tint(inner, -0.52)
            p.add(inner, CORE)
    p.add(bm, mat)
    p.add(extra, mat_fine)

    def aim(at):
        best, out = 9e9, Vector((0, 1, 0))
        for c, k in clumps:
            d = Vector(((at.x - c.x) / k.x, (at.y - c.y) / k.y, (at.z - c.z) / k.z))
            if d.length < best:
                best, out = d.length, Vector((d.x / k.x, d.y / k.y, d.z / k.z))
        return out.normalized() + Vector((0, 0.35, 0))

    p.round[mat] = p.round[mat + "+fine"] = aim
    if core:
        p.round[CORE] = aim
    return p


def limb(p, points, radii, n=7, rough=0.12, seed=0.0):
    """A bent branch, bumpy like bark."""
    path, rad = [], []
    pts = [Vector(q) for q in points]
    steps = 4
    for i in range(len(pts) - 1):
        for j in range(steps):
            t = j / steps
            a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
            path.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            rad.append(lerp(radii[i], radii[i + 1], t))
    path.append(pts[-1])
    rad.append(radii[-1])
    bm = tube(path, rad, n, caps=False)
    displace(bm, lambda co, nn: rough * noise.noise(co * 3.1 + Vector((seed, 0, 0))) * 0.35)
    p.add(turn_uv(bm), BARK)


def oak(name, seed, h=6.4, spread=2.5, clumps=8, leaf=LEAF):
    """A broad old tree: a flaring trunk, crooked limbs, a crown of leaves."""
    r = Rand(seed)
    p = Piece(name, smooth=60)
    fork = h * 0.36
    lean = Vector((r(-0.25, 0.25), 0, r(-0.25, 0.25)))
    trunk = [Vector((0, -0.1, 0)), Vector((lean.x * 0.3, fork * 0.5, lean.z * 0.3)), Vector((lean.x, fork, lean.z)), Vector((lean.x * 1.6, h * 0.62, lean.z * 1.4)), Vector((lean.x * 1.5, h * 0.8, lean.z * 1.6))]
    limb(p, trunk, [0.44, 0.27, 0.25, 0.14, 0.05], 9, 0.2, seed)
    # Roots.
    for i in range(5):
        a = TAU * (i + r(-0.2, 0.2)) / 5
        d = Vector((math.cos(a), 0, math.sin(a)))
        limb(p, [d * 0.12 + Vector((0, 0.5, 0)), d * 0.36 + Vector((0, 0.13, 0)), d * 0.78 + Vector((0, -0.06, 0))], [0.17, 0.13, 0.05], 5, 0.1, i)
    balls = [((lean.x * 1.5, h * 0.8, lean.z * 1.6), (spread * 0.62, h * 0.17, spread * 0.6))]
    for i in range(clumps - 1):
        a = TAU * i / (clumps - 1) + r(-0.25, 0.25)
        out = spread * r(0.52, 0.74)
        y = h * (0.54 + 0.17 * (i % 2) + r(-0.03, 0.03))
        c = Vector((lean.x + math.cos(a) * out, y, lean.z + math.sin(a) * out))
        k = spread * r(0.42, 0.56)
        balls.append((tuple(c), (k, k * r(0.66, 0.8), k)))
        start = Vector(trunk[2]) + Vector((0, h * (0.05 * (i % 3)) - 0.1, 0))
        mid = start.lerp(c, 0.5) + Vector((0, -0.12 * h * 0.3, 0))
        limb(p, [start, mid, c], [0.14, 0.09, 0.03], 5, 0.08, i)
    foliage(p, balls, r, per=15, size=0.46, wide=0.32, mat=leaf)
    return p


def pine(name, seed, h=7.5, wide=2.1, rows=12, low=0.17, trunk=0.24):
    """A fir: drooping boughs in rings, thick with needles. low: how far up
    they start (a tree in a wood is bare below)."""
    r = Rand(seed)
    p = Piece(name, smooth=60)
    limb(p, [(0, -0.1, 0), (0.03, h * 0.4, 0), (0, h * 0.95, 0)], [trunk, trunk * 0.625, 0.02], 7, 0.12, seed)
    bm, extra = new(), new()
    up = Vector((0, 1, 0))
    step, big = 0.32, 1.0
    if is_far():
        rows, step, big = round(rows * 0.75), 0.62, 1.7
    for j in range(rows):
        t = j / (rows - 1)
        y = lerp(h * low, h * 0.97, t ** 0.94)
        reach = wide * (1 - t) ** 0.9 + 0.16
        n = max(5, round(lerp(13, 5, t) * (0.62 if is_far() else 1)))
        for i in range(n):
            a = TAU * (i + 0.5 * (j % 2) + r(-0.18, 0.18)) / n
            d = Vector((math.cos(a), 0, math.sin(a)))
            side = d.cross(up)
            long = reach * r(0.85, 1.1)
            # The bough: out, down, and lifting at its tip.
            def at(s):
                return d * (long * s) + Vector((0, y - long * (0.42 * s - 0.2 * s * s * s), 0))

            k = max(2, round(long / step))
            for q in range(k + 1):
                s = (q + 0.55) / (k + 1)
                here, tip = at(s), at(min(1.12, s + 0.3))
                along = (tip - here).normalized()
                width = (0.42 + 0.6 * math.sin(min(1.0, s * 1.1) * math.pi) ** 0.7) * min(1.0, long * 0.7 + 0.12)
                shade = -0.2 + 0.3 * s + r(-0.09, 0.09)
                for sgn in (-1, 1):
                    way = (along * 0.75 + side * sgn * 0.95 + up * -0.18).normalized()
                    face = (up + d * 0.35 + side * sgn * 0.45).normalized()
                    leaf_shape(extra if (i + q) % 2 and not is_far() else bm, here, face, way, width * big * r(0.85, 1.15), 0.27, shade, 0.12)
                if q == k:
                    leaf_shape(bm, here, (up + d * 0.4).normalized(), along, 0.6 * min(1, long + 0.2), 0.24, shade + 0.05, 0.1)
    for i in range(5):  # its tip
        a = TAU * i / 5
        leaf_shape(bm, Vector((0, h * 0.9, 0)), Vector((math.cos(a), 0.3, math.sin(a))).normalized(), Vector((math.cos(a) * 0.2, 1, math.sin(a) * 0.2)), 0.75, 0.16, 0.1, 0.05)
    # Its underside, so it isn't hollow from below: a few dark skirts.
    for j in range(6):
        t = j / 6
        y = lerp(h * (low - 0.03), h * 0.84, t)
        w = wide * (1 - t) ** 1.25 * 0.56
        skirt = lathe([(w, y - w * 0.28), (0.1, y + h * 0.19)], 9, cap=False)
        tint(skirt, -0.5)
        p.add(skirt, CORE)
        under = lathe([(0.06, y - 0.02 * h), (w, y - w * 0.28)], 9, cap=False)
        tint(under, -0.55)
        p.add(under, CORE)
    p.add(bm, LEAF)
    p.add(extra, LEAF + "+fine")
    p.round[LEAF] = p.round[LEAF + "+fine"] = p.round[CORE] = lambda co: Vector((co.x, 0, co.z)).normalized() * 0.8 + Vector((0, 0.75, 0)) if co.xz.length > 0.02 else Vector((0, 1, 0))
    return p


def bush(name, seed, w=1.0):
    r = Rand(seed)
    p = Piece(name, smooth=60)
    balls = [((0, 0.42 * w, 0), (0.62 * w, 0.5 * w, 0.6 * w))]
    for i in range(4):
        a = TAU * i / 4 + r(-0.4, 0.4)
        k = r(0.34, 0.46) * w
        balls.append(((math.cos(a) * 0.52 * w, k * 0.72, math.sin(a) * 0.52 * w), (k, k * 0.86, k)))
    foliage(p, balls, r, per=100, size=0.155, wide=0.36, droop=0.1, bright=0.04, sway=0.4)
    return p


def hedge(name, seed, w=2.0, h=1.0, d=0.8, per=130, size=0.135):
    """A clipped hedge, w long: leaves over a soft-edged block."""
    r = Rand(seed)
    p = Piece(name, smooth=60)
    inner = box(-w / 2, w / 2, 0, h - 0.05, -d / 2 + 0.05, d / 2 - 0.05, 0.09)
    tint(inner, -0.45)
    p.add(inner, CORE)
    if is_far():
        per, size = per * 0.17, size * 2.2
    bm, extra = new(), new()
    sides = [
        (Vector((0, 0, 1)), Vector((1, 0, 0)), w, h, lambda u, v: Vector((u, v, d / 2 - 0.05))),
        (Vector((0, 0, -1)), Vector((1, 0, 0)), w, h, lambda u, v: Vector((u, v, -d / 2 + 0.05))),
        (Vector((0, 1, 0)), Vector((1, 0, 0)), w, d, lambda u, v: Vector((u, h - 0.05, v - d / 2))),
        (Vector((1, 0, 0)), Vector((0, 0, 1)), d, h, lambda u, v: Vector((w / 2 - 0.03, v, u))),
        (Vector((-1, 0, 0)), Vector((0, 0, 1)), d, h, lambda u, v: Vector((-w / 2 + 0.03, v, u))),
    ]
    for face, _, a, b, at in sides:
        n = int(a * b * per)
        for i in range(n):
            u = (i + 0.5) / n * a - a / 2
            v = ((i * 0.6180339) % 1) * b
            f = (face + Vector((r(-0.6, 0.6), r(-0.35, 0.6), r(-0.6, 0.6)))).normalized()
            along = Vector((r(-1, 1), r(-1, 0.6), r(-1, 1))) + face * 0.5
            where = at(u, v)
            shade = -0.14 + 0.24 * (where.y / h) + r(-0.13, 0.13)
            leaf_shape(extra if i % 2 and not is_far() else bm, where + face * r(-0.03, 0.04), f, along, size * r(0.8, 1.25), 0.36, shade, sway=0.25)
    p.add(bm, LEAF)
    p.add(extra, LEAF + "+fine")

    def aim(co):
        q = Vector((0, max(-1, min(1, (co.y - h / 2) / (h / 2))) if co.y > h / 2 else 0, co.z / (d / 2)))
        return Vector((0, q.y ** 5, q.z ** 5 if q.z > 0 else -(abs(q.z) ** 5))) + Vector((0, 0.12, 0))

    p.round[LEAF] = p.round[LEAF + "+fine"] = aim
    return p


def rock(name, seed, w=1.0):
    """A weathered boulder: a lump with a few flat, broken sides."""
    r = Rand(seed)
    p = Piece(name, smooth=38)
    bm = new()
    bmesh_ico(bm, 2 if is_far() else 3)
    cuts = [(d, r(0.66, 0.92)) for d in dots(11, r)]

    def push(co, n):
        d = co.normalized()
        k = 1 + 0.2 * noise.noise(d * 1.4 + Vector((seed, 0, 0))) + 0.06 * noise.noise(d * 4.3)
        for c, far in cuts:
            a = d.dot(c)
            if a > 0.01:
                k = min(k, far / a)
        return d * k - co

    displace(bm, push)
    transform(bm, move(0, 0.3 * w, 0) @ rot("Y", r(0, 360)) @ scale(0.85 * w, 0.58 * w, 0.72 * w))
    tint(bm, lambda co: -0.1 + 0.16 * noise.noise(co * 2.3))
    p.add(bm, "#8f8a96:rock")
    # Moss where the rain sits.
    return p


def bmesh_ico(bm, cuts):
    import bmesh as b

    b.ops.create_icosphere(bm, subdivisions=cuts, radius=1.0)


def flowers(name, seed, n=9, w=0.95):
    """A clump of flowers with leaves: their color is the accent."""
    r = Rand(seed)
    p = Piece(name, smooth=60)
    p.small = 0.09
    green = new()
    for i in range(0, 26, 4 if is_far() else 1):
        a, k = r(0, TAU), math.sqrt(r()) * w * 0.5
        d = Vector((math.cos(a), 0, math.sin(a)))
        at = Vector((math.cos(a + 1) * k, 0, math.sin(a + 1) * k))
        leaf_shape(green, at, (Vector((0, 0.6, 0)) + d * -0.8).normalized(), Vector((0, 1, 0)) + d * r(0.3, 0.9), r(0.18, 0.32), 0.17, r(-0.25, 0.05), 0.12, 0.2)
        leaf_shape(green, at, (Vector((0, -0.6, 0)) + d * 0.8).normalized(), Vector((0, 1, 0)) + d * r(0.3, 0.9), r(0.18, 0.32), 0.17, r(-0.3, -0.05), 0.12, 0.2)
    p.add(green, LEAF if is_far() else LEAF + "+fine")
    for i in range(n):
        a, k = i * 2.4 + r(-0.3, 0.3), math.sqrt((i + 0.5) / n) * w * 0.48
        x, z = math.cos(a) * k, math.sin(a) * k
        h = r(0.26, 0.46)
        lean = (r(-0.05, 0.05), r(-0.05, 0.05))
        if not is_far():
            p.add(tube([(x, 0, z), (x + lean[0] * 0.4, h * 0.5, z + lean[1] * 0.4), (x + lean[0], h, z + lean[1])], 0.008, 3, caps=False), LEAF)
        tilt = move(x + lean[0], h, z + lean[1]) @ rot("Y", r(0, 360)) @ rot("X", r(12, 40)) @ scale(r(0.85, 1.2))
        bloom = new()
        layer = bloom.verts.layers.float["tint"]
        for q in range(5):
            b = TAU * q / 5
            u, v = Vector((math.cos(b), 0, math.sin(b))), Vector((-math.sin(b), 0, math.cos(b)))
            pts = [Vector((0, 0, 0)), u * 0.05 + v * -0.036 + Vector((0, 0.014, 0)), u * 0.1 + Vector((0, 0.004, 0)), u * 0.05 + v * 0.036 + Vector((0, 0.014, 0))]
            vs = [bloom.verts.new(co) for co in pts]
            for vert, t in zip(vs, (-0.25, 0.0, 0.18, 0.0)):
                vert[layer] = t
            bloom.faces.new([vs[0], vs[3], vs[2], vs[1]])
        p.add(bloom, "accent:plain", tilt)
        p.add(ball(0.022, 0.016, 0.022, 6, 4), "#f2c14e:plain", tilt @ move(0, 0.012, 0))
    p.round[LEAF] = p.round[LEAF + "+fine"] = lambda co: Vector((co.x * 0.8, 0.8, co.z * 0.8))
    p.round["accent:plain"] = lambda co: Vector((co.x * 0.6, 1.0, co.z * 0.6))
    return p


def fern(name, seed, n=9):
    r = Rand(seed)
    p = Piece(name, smooth=60)
    bm = new()
    for i in range(n):
        a = TAU * i / n + r(-0.2, 0.2)
        d = Vector((math.cos(a), 0, math.sin(a)))
        side = d.cross(Vector((0, 1, 0)))
        long, high = r(0.5, 0.75), r(0.35, 0.55)
        for q in range(0, 7, 3 if is_far() else 1):
            s = (q + 1) / 8
            at = d * long * s + Vector((0, high * math.sin(s * 2.3), 0))
            for sgn in (-1, 1):
                leaf_shape(bm, at, (Vector((0, 1, 0)) + d * -0.4).normalized(), side * sgn + d * 0.5, 0.24 * (1 - s * 0.72), 0.2, -0.15 + 0.3 * s, 0.08, 0.3)
        leaf_shape(bm, d * 0.05, Vector((0, 1, 0)), d + Vector((0, 0.9, 0)), long * 0.6, 0.05, -0.2, 0.05, 0.2)
    p.add(bm, LEAF)
    p.round[LEAF] = lambda co: Vector((co.x, 0.7, co.z))
    return p


def toadstool(name, seed):
    r = Rand(seed)
    p = Piece(name, smooth=50)
    for x, z, k in ((0, 0, 1.0), (0.2, 0.1, 0.62), (-0.13, 0.19, 0.45)):
        at = move(x, 0, z) @ rot("X", r(-7, 7)) @ rot("Z", r(-7, 7)) @ scale(k)
        p.add(lathe([(0.065, 0), (0.045, 0.1), (0.04, 0.2), (0.05, 0.27)], 9, cap=False), "#efe4cf:plain", at)
        p.add(lathe([(0.03, 0.25), (0.17, 0.235), (0.185, 0.26), (0.16, 0.32), (0.09, 0.37), (0, 0.385)], 14, cap=False), "accent:plain", at)
        dotty = []
        for i in range(8):
            a, t = i * 2.4, 0.3 + 0.62 * ((i * 0.618) % 1)
            rr = 0.17 * t
            dotty.append(at @ move(math.cos(a) * rr, 0.384 - 0.1 * t * t, math.sin(a) * rr))
        p.add(ball(0.019, 0.009, 0.019, 6, 3), "#fff4e6:plain+fine", *dotty)
    return p


def ivy(name, seed, w=2.2, h=2.8, stems=7):
    """Ivy up a wall (z = 0): stems that fork as they climb, leaves lying
    flat over each other, thinning toward the edges."""
    r = Rand(seed)
    p = Piece(name, on="wall", smooth=60)
    bm, extra = new(), new()
    out = Vector((0, 0, 1))
    size = 0.13 * (1.9 if is_far() else 1)

    def climb(x, y, a, long, thick):
        path, rad = [Vector((x, y, 0.012))], [thick]
        n = max(3, round(long / 0.16))
        for i in range(n):
            t = i / n
            a += r(-0.42, 0.42) - (a - math.pi / 2) * 0.12
            x += math.cos(a) * long / n
            y += math.sin(a) * long / n
            path.append(Vector((x, y, 0.012 + 0.01 * math.sin(i * 1.7))))
            rad.append(thick * (1 - 0.8 * (i + 1) / n))
            lush = (1 - 0.55 * t) * (1 - 0.35 * min(1, abs(x) / (w / 2)))
            for q in range(round((2 if is_far() else 7) * lush + r(0, 0.6))):
                at = Vector((x + r(-0.17, 0.17), y + r(-0.14, 0.14), r(0.025, 0.085)))
                if at.y < 0.03:
                    continue
                face = (out + Vector((r(-0.5, 0.5), r(-0.1, 0.6), 0))).normalized()
                way = Vector((r(-0.8, 0.8), -1 + r(-0.2, 0.6), r(-0.1, 0.2)))
                leaf_shape(extra if q % 2 and not is_far() else bm, at, face, way, size * r(0.75, 1.3), 0.42, -0.2 + 1.6 * (at.z - 0.03) + 0.06 * at.y / h + r(-0.12, 0.12), sway=0.12)
            if i > 1 and r() < 0.16 and long > 0.7:
                climb(x, y, a + r(0.5, 0.95) * (1 if r() < 0.5 else -1), long * (1 - t) * 0.7, thick * 0.7)
        if not is_far():
            p.add(turn_uv(tube(path, rad, 4, caps=False)), BARK + "+fine")

    for i in range(stems):
        x = ((i + 0.5) / stems - 0.5) * w * 0.8 + r(-0.12, 0.12)
        climb(x, 0, math.pi / 2 + r(-0.3, 0.3), h * r(0.5, 1.0) * (1 - 0.3 * abs(x) / (w / 2)), 0.02)
    p.add(bm, LEAF)
    p.add(extra, LEAF + "+fine")
    p.round[LEAF] = p.round[LEAF + "+fine"] = lambda co: Vector((0, 0.25, 1))
    return p


def rubble(name, seed, n=9, w=1.5):
    """Bits fallen off a wall (z = 0), at its foot."""
    r = Rand(seed)
    p = Piece(name, on=["ground", "wall"], smooth=30)
    p.small = 0.12
    for i in range(n):
        k = 0.05 + 0.13 * r() ** 2
        x, z = r(-w / 2, w / 2) * (1 - k), k * 0.8 + r(0, 0.3) * (1 - 3 * k)
        bm = new()
        bmesh_ico(bm, 1)
        displace(bm, lambda co, nn: 0.5 * noise.noise(co * 1.3 + Vector((i * 3.1 + seed, 0, 0))))
        transform(bm, move(x, k * 0.42, z) @ rot("Y", r(0, 360)) @ rot("X", r(-20, 20)) @ scale(k * r(0.9, 1.5), k * r(0.6, 0.95), k))
        p.add(tint(bm, r(-0.16, 0.1)), "accent:rock")
    return p


def build():
    out = []
    for i, (h, spread, clumps) in enumerate(((6.4, 2.5, 8), (7.4, 2.7, 9), (5.6, 2.35, 7))):
        out.append((oak(f"tree{i + 1}", 11 + i * 7, h, spread, clumps), 1.3, 14))
    for i, (h, wide) in enumerate(((7.6, 2.0), (6.3, 1.8))):
        out.append((pine(f"pine{i + 1}", 31 + i * 5, h, wide), 1.0, 14))
    out += [(bush(f"bush{i + 1}", 51 + i * 3), 0.6, 16) for i in range(2)]
    out += [(hedge("hedge", 61), 0.5, 14), (hedge("hedgeTall", 67, 2.0, 2.6, 0.8, 80, 0.165), 0.6, 12)]
    # (The Triwizard Maze: a lot of it, so fewer and bigger leaves.)
    out += [(hedge("mazeHedge", 73, 2.5, 4.4, 0.7, 44, 0.23), 0.8, 12)]
    out += [(rock(f"rock{i + 1}", 71 + i * 9), 0.7, 24) for i in range(3)]
    out += [(flowers(f"flowers{i + 1}", 91 + i * 5), 0.3, 14) for i in range(2)]
    out += [(fern("fern", 101), 0.3, 14), (toadstool("toadstool", 107), 0.25, 24)]
    out += [(ivy("ivy1", 131), 0.25, 14), (ivy("ivy2", 139, 1.5, 3.6, 5), 0.25, 14)]
    out += [(rubble("rubble1", 151), 0.25, 20), (rubble("rubble2", 157, 6, 1.1), 0.25, 20)]
    return out


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
