# Hats, and what else goes on a head: glasses, an eyepatch, earrings.
# Everything is around the head joint, looking toward -z. "hat" is the hat's
# own color (the game turns it red for whoever's "It").
#
# A hat says how hair has to be pressed down under it (extra "press"): every
# strand above its rim stays inside an egg shape.

import math

from mathutils import Matrix, Vector, noise

from . import hair, head as heads
from .body import crease as crease_, curve, cut, grid, skin, weigh
from .clothes import BRASS, GOLD, LEATHER, STEEL, STRAP, away, facing, hoop, leaf, ribbon, smoothed, stud
from .hair import _face, skull
from .shapes import *

HAT, INSIDE = "hat:cloth", "#1b1622:cloth"
RX, RZ, MID = 0.121, 0.143, 0.004  # the ring of the head where a hat sits, over the hair
TILT = 9  # degrees: higher in front


def hat(name, tri=1500):
    p = Piece(f"hat_{name}", on=None, smooth=58, tri=tri)
    p.small = 0.03
    p.details = 0.012
    return p


def press(p, y, rx, ry, rz, tilt=TILT, mid=MID, y0=None):
    """y: the rim's height in the middle of the head; the egg's middle is y0."""
    p.extra["press"] = [round(v, 4) for v in (y, math.tan(math.radians(tilt)), rx, ry, rz, mid, y if y0 is None else y0)]


def tilted(y, tilt=TILT, x=0.0):
    """Puts something made flat round the y axis on the head."""
    return Matrix.Translation((x, y, MID)) @ rot("X", tilt)


def brim(p, y, wide, wave=0.0, droop=0.0, curl=0.0, thick=0.007, tilt=TILT, seed=0.0, mat=HAT, sag=None, n=48):
    """wide: how far it reaches from the head; droop: how far its edge hangs;
    curl: turned up at the sides."""

    def edge(a, t, up):
        s, c = math.sin(a), math.cos(a)
        r = lerp(1.0, 1.0 + wide / 0.13, t)
        x, z = s * RX * r, c * RZ * lerp(r, 1 + (r - 1) * 0.94, 1)
        h = -droop * t**1.6 + wave * t * (0.6 * math.sin(a * 3 + seed) + 0.4 * math.sin(a * 5 + seed * 2 + 1)) + curl * abs(s) ** 2.5 * t**1.5
        if sag:
            h += sag(a, t)
        return Vector((x, h + up, z))

    def at(u, v):  # over the top to the edge, and back underneath
        a = u * TAU
        if v <= 0.5:
            return edge(a, v * 2, thick / 2)
        return edge(a, 2 - v * 2, -thick / 2)

    bm = grid(n, 12, at)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bm.normal_update()
    top = [f for f in bm.faces if abs(f.normal.y) > 0.6 and f.calc_center_median().y > edge(math.atan2(f.calc_center_median().x / RX, f.calc_center_median().z / RZ), min(1, max(0, (math.hypot(f.calc_center_median().x / RX, f.calc_center_median().z / RZ) - 1) / (wide / 0.13))), 0).y]
    if top and sum(f.normal.y for f in top) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    p.add(transform(bm, tilted(y, tilt)), mat)
    line = [(edge(TAU * i / n, 1.0, 0), Vector((math.sin(TAU * i / n), 0, math.cos(TAU * i / n)))) for i in range(n)]
    p.add(transform(hoop(lambda k: line[int(round(k * n)) % n] if abs(k * n - round(k * n)) < 0.01 else tuple((Vector(a) + Vector(b)) / 2 for a, b in zip(line[int(k * n) % n], line[(int(k * n) + 1) % n])), n, thick * 1.7, 0.003), tilted(y, tilt)), mat)
    return edge


def crown_(p, y, path, seed=0.0, crumple=0.010, tilt=TILT, n=30, rows=26, mat=HAT, r0=1.0):
    """A pointed crown. path: (0..1, sideways, up, back, radius) points."""
    f = curve(path)

    def at(u, v):
        x, h, z, r = f(v)
        a_, b_ = Vector(f(max(0, v - 0.02))[:3]), Vector(f(min(1, v + 0.02))[:3])
        t = (b_ - a_).normalized()
        side = Vector((1, 0, 0))
        side = (side - t * side.dot(t)).normalized()
        deep = side.cross(t)
        a = u * TAU
        s, c = math.sin(a), math.cos(a)
        # Creases where it sags, deepest inside the bend.
        fold = crumple * smooth(v * 4) * (0.6 * math.sin(v * 34 + 1.3 * math.sin(a + seed) + seed) + 0.8 * noise.noise(Vector((s * 1.6, v * 7 + seed, c * 1.6))))
        k = r + fold * min(1, r / 0.05)
        oval = lerp(RZ / RX, 1.0, smooth(v * 2.5))
        return Vector((x, h, z)) + side * (s * k) - deep * (c * k * oval)

    bm = grid(n, rows, at)
    middle = [f(i / 8) for i in range(9)]
    bm.normal_update()
    score = 0
    for face in bm.faces:
        q = face.calc_center_median()
        near = min(middle, key=lambda m: (Vector(m[:3]) - q).length)
        score += face.normal.dot(q - Vector(near[:3])) * face.calc_area()
    if score < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    p.add(transform(bm, tilted(y, tilt)), mat)
    return lambda u, v: tilted(y, tilt) @ at(u, v)


def band(p, y, wide, mat, tilt=TILT, grow=1.035, thick=0.005, up=None, taper=0.0):
    up = wide / 2 + 0.004 if up is None else up

    def place(k):
        a = k * TAU
        s, c = math.sin(a), math.cos(a)
        return Vector((s * RX * grow, up, c * RZ * grow)), Vector((s / RX, taper, c / RZ)).normalized()

    p.add(transform(hoop(place, 32, wide, thick), tilted(y, tilt)), mat)


def buckle(p, y, wide, mat, tilt=TILT):
    frame = prism(rounded(wide * 1.5, wide * 1.45, 0.006), 0, 0.006, holes=[rounded(wide * 0.85, wide * 0.8, 0.004)], bevel=0.0015)
    m = tilted(y, tilt) @ move(0, wide / 2 + 0.004, -RZ * 1.035 - 0.004) @ rot("Y", 180)
    p.add(transform(frame, m), mat)
    p.add(transform(box(-0.0025, 0.0025, -wide * 0.55, wide * 0.55, 0.002, 0.006, 0.001), m), mat)


def star_(r, points=5, inner=0.42, thick=0.006):
    pts = [(math.sin(TAU * i / (2 * points)) * (r if i % 2 == 0 else r * inner), math.cos(TAU * i / (2 * points)) * (r if i % 2 == 0 else r * inner)) for i in range(2 * points)]
    return prism(pts, 0, thick, bevel=0.0015)


def on_crown(at, u, v, off=0.002):
    """A spot on a crown and how to stand there."""
    q = at(u, v)
    a, b = at(u + 0.01, v) - at(u - 0.01, v), at(u, v + 0.01) - at(u, v - 0.01)
    n = a.cross(b).normalized()
    if n.dot(Vector((math.sin(u * TAU), 0.2, math.cos(u * TAU)))) < 0:
        n = -n
    return facing(q + n * off, n)


def classic():
    p = hat("classic", 1700)
    y = 0.066
    brim(p, y, 0.205, 0.018, 0.022, 0.018, seed=1.0)
    crown_(p, y, [(0.0, 0, -0.004, 0, 0.122), (0.12, 0, 0.055, 0.002, 0.113), (0.35, 0.002, 0.185, 0.012, 0.083), (0.55, 0.008, 0.290, 0.036, 0.057), (0.70, 0.020, 0.352, 0.078, 0.042), (0.85, 0.034, 0.362, 0.142, 0.026), (1.0, 0.046, 0.332, 0.200, 0.003)], 1.0, 0.0085)
    band(p, y, 0.040, "#e8c547:cloth")
    buckle(p, y, 0.036, GOLD)
    press(p, y, 0.112, 0.105, 0.134)
    return p


def tall():
    p = hat("tall", 1900)
    y = 0.066
    brim(p, y, 0.180, 0.012, 0.010, 0.030, seed=2.0)
    crown_(p, y, [(0.0, 0, -0.004, 0, 0.123), (0.10, 0, 0.060, 0.0, 0.115), (0.26, -0.006, 0.190, 0.010, 0.094), (0.42, -0.026, 0.330, 0.030, 0.077), (0.56, -0.040, 0.440, 0.078, 0.063), (0.70, -0.026, 0.520, 0.150, 0.049), (0.84, 0.010, 0.545, 0.235, 0.032), (1.0, 0.040, 0.505, 0.320, 0.003)], 2.0, 0.0105, rows=34)
    band(p, y, 0.044, "#c0c8d8:metal")
    # A sprig tucked into the band.
    m = tilted(y) @ move(0.128, 0.018, 0.02) @ rot("Z", -24)
    p.add(transform(ribbon([(Vector((0, 0.17 * i / 7, -0.020 * math.sin(i * 0.45))), Vector((1, 0.1, 0)).normalized()) for i in range(8)], 0.034, 0.004, lambda t: 0.25 + 0.75 * math.sin(math.pi * min(1, 0.12 + 0.88 * t))), m), "#dfe6f2:cloth")
    press(p, y, 0.112, 0.11, 0.134)
    return p


def starry():
    p = hat("starry", 2100)
    y = 0.064
    brim(p, y, 0.300, 0.034, 0.055, 0.0, seed=3.0, sag=lambda a, t: -0.030 * t**2 * max(0, math.cos(a)), n=56)
    at = crown_(p, y, [(0.0, 0, -0.004, 0, 0.125), (0.14, 0, 0.055, 0.0, 0.117), (0.36, 0.004, 0.160, 0.008, 0.090), (0.55, 0.016, 0.240, 0.026, 0.066), (0.72, 0.040, 0.290, 0.066, 0.047), (0.87, 0.074, 0.282, 0.112, 0.029), (1.0, 0.098, 0.240, 0.142, 0.004)], 3.0, 0.010)
    band(p, y, 0.036, "#e8d9a0:cloth")
    for k, (u, v, r) in enumerate(((0.56, 0.24, 0.020), (0.41, 0.38, 0.015), (0.70, 0.33, 0.016), (0.93, 0.27, 0.020), (0.17, 0.30, 0.018), (0.52, 0.52, 0.012), (0.05, 0.45, 0.014))):
        p.add(transform(star_(r), on_crown(at, u, v, 0.001) @ rot("Z", k * 31)), "#ffe066:metal")
    # A crescent moon hangs from the tip.
    tip = at(0, 0.995)
    moon = [(0.020 * math.sin(a), 0.020 * math.cos(a)) for a in (math.radians(lerp(20, 340, i / 14)) for i in range(15))]
    moon += [(0.007 + 0.0145 * math.sin(a), 0.0145 * math.cos(a)) for a in (math.radians(lerp(325, 35, i / 10)) for i in range(11))]
    p.add(transform(prism(moon, -0.003, 0.003), Matrix.Translation(tip + Vector((0, -0.034, 0)))), "#ffe066:metal")
    p.add(tube([tuple(tip), tuple(tip + Vector((0, -0.014, 0)))], 0.0015, 4), "#ffe066:metal")
    press(p, y, 0.114, 0.105, 0.136)
    return p


def storm():
    p = hat("storm", 1900)
    y = 0.066
    brim(p, y, 0.190, 0.030, 0.0, 0.020, seed=4.0, sag=lambda a, t: 0.012 * t * math.sin(a * 7))
    at = crown_(p, y, [(0.0, 0, -0.004, 0, 0.122), (0.12, 0, 0.056, 0.002, 0.112), (0.34, 0.0, 0.185, 0.014, 0.084), (0.50, -0.012, 0.285, 0.030, 0.062), (0.62, -0.030, 0.345, 0.070, 0.047), (0.74, -0.020, 0.350, 0.128, 0.036), (0.87, 0.018, 0.385, 0.180, 0.022), (1.0, 0.040, 0.455, 0.205, 0.004)], 4.0, 0.012, rows=32)
    band(p, y, 0.034, "#1d1838:cloth")
    glow = "#8fe3ff:plain+glow"
    bolt = [(0.020, 0.075), (-0.030, 0.002), (0.004, 0.002), (-0.020, -0.075), (0.036, 0.018), (0.002, 0.018)]
    p.add(transform(prism(bolt, -0.004, 0.009), on_crown(at, 0.5, 0.24, 0.004) @ scale(0.86)), glow)
    tip = at(0, 0.99)
    for k, (d, r) in enumerate((((0, 1, 0), 0.030), ((0.8, 0.4, 0.2), 0.015), ((-0.6, 0.5, 0.5), 0.017))):
        d = Vector(d).normalized()
        shard = loft([[tuple(Vector((math.cos(a) * w, h, math.sin(a) * w))) for a in (TAU * i / 5 for i in range(5))] for h, w in ((-0.2 * r, 0.10 * r), (0.35 * r, 0.42 * r), (1.5 * r, 0.02 * r))])
        p.add(transform(fix_normals(shard), Matrix.Translation(tip - Vector((0, 0.006, 0))) @ Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()), glow)
    press(p, y, 0.112, 0.105, 0.134)
    return p


def tophat():
    p = hat("tophat", 1300)
    y = 0.070
    brim(p, y, 0.085, 0.0, 0.004, 0.026, seed=0.0, tilt=5, mat="hat:cloth")
    prof = [(1.0, -0.004), (0.985, 0.02), (0.955, 0.09), (0.965, 0.15), (1.02, 0.205), (1.03, 0.212), (1.02, 0.218), (0.98, 0.219), (0.0, 0.217)]
    body = lathe([(r * RX, h) for r, h in prof], 34, sz=RZ / RX, cap=False)
    p.add(transform(fix_normals(body), tilted(y, 5)), "hat:cloth")
    band(p, y, 0.042, "#7a4fd0:cloth", tilt=5, grow=0.99)
    # A ticket in the band.
    p.add(transform(prism([(-0.016, -0.024), (0.016, -0.024), (0.016, 0.024), (-0.016, 0.024)], 0, 0.002), tilted(y, 5) @ move(0.088, 0.045, -0.108) @ rot("Y", 141) @ rot("Z", -12)), "#efe3c2:plain")
    press(p, y, 0.112, 0.17, 0.132, 5)
    return p


def beret():
    p = hat("beret", 900)
    y = 0.066

    def at(u, v):
        a = u * TAU
        s, c = math.sin(a), math.cos(a)
        r, h = curve([(0.0, 1.0, 0.0), (0.12, 1.02, 0.020), (0.30, 1.32, 0.030), (0.46, 1.44, 0.050), (0.66, 1.20, 0.078), (0.86, 0.62, 0.090), (1.0, 0.0, 0.090)])(v)
        big = smooth((v - 0.08) / 0.3) * (1 - smooth((v - 0.75) / 0.25))
        x = s * RX * r - 0.040 * big  # pulled over to one side
        h -= big * (0.050 * smooth((-s + 0.3) / 1.2)) + 0.006 * big * noise.noise(Vector((s * 2.4, v * 3, c * 2.4)))
        return Vector((x, h, c * RZ * r * (1 - 0.06 * big) + 0.010 * big))

    bm = away(grid(34, 16, at), Vector((0, 0.03, 0)))
    p.add(transform(bm, tilted(y)), HAT)
    band(p, y, 0.018, "#2a1820:grain", grow=1.03, up=0.004)
    p.add(transform(tube([(-0.012, 0.086, 0.004), (-0.012, 0.102, 0.004), (-0.007, 0.112, 0.006)], [0.0045, 0.0035, 0.004], 6), tilted(y)), HAT)
    press(p, y, 0.112, 0.082, 0.134)
    return p


def hood():
    """Up over the head, open round the face, and down over the shoulders:
    there it goes with the chest, so it creases when the head turns."""
    p = hat("hood", 2300)
    p.skin = skin
    slices = curve([  # down from the crown: half as wide, how far to the front and back, how high
        (0.0, 0.004, 0.004, 0.004, 0.212),
        (0.06, 0.052, 0.058, 0.066, 0.206),
        (0.14, 0.094, 0.108, 0.120, 0.180),
        (0.24, 0.124, 0.136, 0.156, 0.128),
        (0.36, 0.141, 0.146, 0.172, 0.052),
        (0.50, 0.142, 0.138, 0.162, -0.040),
        (0.61, 0.126, 0.124, 0.136, -0.108),
        (0.69, 0.117, 0.116, 0.120, -0.142),
        (0.76, 0.136, 0.120, 0.124, -0.161),
        (0.86, 0.200, 0.138, 0.146, -0.172),
        (0.94, 0.256, 0.158, 0.166, -0.200),
        (1.0, 0.276, 0.170, 0.178, -0.244),
    ])

    def at(u, v, off=0.0):
        a = u * TAU
        s, c = math.sin(a), math.cos(a)  # (c: 1 at the back)
        w, front, back, y = slices(v)
        # Gathers round the neck, and slack at the back of it.
        neck = math.exp(-(((v - 0.67) / 0.11) ** 2))
        out = 0.007 * neck * math.sin(a * 9 + 2.0 * noise.noise(Vector((s * 2, v * 4, c * 2)))) * (0.6 + 0.4 * c)
        out += 0.011 * crease_(s * 1.6, v * 4.2 - c, c * 1.6, 2.0) * smooth((v - 0.25) / 0.2)
        out += 0.008 * smooth((v - 0.80) / 0.2) * math.sin(a * 7 + 0.7)
        out += 0.006 * noise.noise(Vector((s * 2.2, v * 5, c * 2.2 + 3)))
        # A soft point at the back of the crown, drooping.
        tip = math.exp(-(((v - 0.20) / 0.13) ** 2)) * max(0, c) ** 5
        q = Vector((s * (w + out + off), y, c * ((front if c < 0 else back) + out + off) + 0.004))
        q += Vector((0, -0.006, 0.052)) * tip
        # It lies on the shoulders, and points down in front and behind.
        q.y -= 0.115 * smooth((v - 0.72) / 0.28) * abs(c) ** 1.6
        return q

    def face_(c):  # above 0 where there's cloth: the hole for the face
        wide = 0.108 + 0.010 * smooth((c.y + 0.02) / 0.1)
        return (math.hypot(c.x / wide, (c.y - 0.004) / (0.152 if c.y > 0.004 else 0.158)) - 1) * 0.1 if c.z < 0.02 else 0.1

    outer, rest, edges = cut(away_from_axis(grid(52, 40, at)), face_)
    rest.free()
    inner, rest, _ = cut(away_from_axis(grid(36, 24, lambda u, v: at(u, v * 0.985, -0.011)), True), lambda c: face_(c) - 0.002)
    rest.free()
    turning = lambda q: 1 + smooth((q.y + 0.185) / 0.10)
    p.add(weigh(outer, "spine", turning), HAT)
    p.add(weigh(inner, "spine", turning), INSIDE)
    line = smoothed(edges[0], 3)
    p.add(weigh(ribbon([(q - n * 0.002, (n + Vector((0, 0, -0.5))).normalized()) for q, n in line], 0.022, 0.009), "spine", turning), HAT)
    line = [(at(i / 52, 1.0), Vector((math.sin(i / 52 * TAU), 0.3, math.cos(i / 52 * TAU))).normalized()) for i in range(53)]
    p.add(weigh(ribbon(line, 0.016, 0.005), "spine", 1), HAT)
    p.extra["press"] = [-9, 0.0, 0.122, 0.144, 0.138, 0.008, 0.030]  # (all of the hair is inside)
    return p


def away_from_axis(bm, inside=False):
    """Turns a closed-round shape's faces to look away from its middle line."""
    bm.normal_update()
    score = sum(f.normal.dot(Vector((f.calc_center_median().x, 0, f.calc_center_median().z))) * f.calc_area() for f in bm.faces)
    if (score < 0) != inside:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.normal_update()
    return bm


def feathered():
    p = hat("feathered", 1700)
    y = 0.066
    brim(p, y, 0.165, 0.010, 0.012, 0.0, seed=5.0, sag=lambda a, t: 0.115 * t**1.4 * max(0, -math.sin(a) + 0.12) ** 1.6)
    body = lathe([(1.0 * RX, -0.004), (1.0 * RX, 0.03), (0.97 * RX, 0.07), (0.84 * RX, 0.105), (0.55 * RX, 0.120), (0.0, 0.114)], 30, sz=RZ / RX, cap=False)
    displace(body, lambda q, n: -0.016 * math.exp(-((q.x / 0.030) ** 2)) * smooth((q.y - 0.08) / 0.03) + 0.004 * noise.noise(q * 14))
    p.add(transform(fix_normals(body), tilted(y)), HAT)
    band(p, y, 0.030, "#d8b46a:cloth")
    # A long plume over the turned-up side.
    spine = curve([(0.0, -0.122, 0.030, -0.030), (0.25, -0.160, 0.120, 0.010), (0.5, -0.172, 0.190, 0.090), (0.75, -0.150, 0.205, 0.190), (1.0, -0.110, 0.150, 0.275)])
    pts = [Vector(spine(i / 16)) for i in range(17)]
    plume = "#f2e6c8:cloth"
    for side in (1, -1):
        rows = []
        for i, q in enumerate(pts):
            t = (pts[min(16, i + 1)] - pts[max(0, i - 1)]).normalized()
            across = t.cross(Vector((1, 0.25, 0))).normalized() * side
            k = i / 16
            w = 0.046 * smooth(k / 0.22) * (1 - 0.75 * smooth((k - 0.7) / 0.3)) * (1 + 0.14 * math.sin(i * 2.4 + side))
            out = Vector((-1, 0.2, 0)) * 0.010
            rows.append([tuple(q), tuple(q + across * w * 0.55 + out - t * w * 0.2), tuple(q + across * w - t * w * 0.7)])
        vane = loft(rows, closed=False)
        back = lining_(vane)
        p.add(transform(vane, tilted(y)), plume)
        p.add(transform(back, tilted(y)), plume)
    p.add(transform(tube([tuple(q) for q in pts], [0.0035 * (1 - 0.7 * i / 16) for i in range(17)], 5), tilted(y)), "#c9b88a:plain")
    press(p, y, 0.112, 0.098, 0.134)
    return p


def lining_(bm, by=0.0015):
    b = bm.copy()
    b.normal_update()
    for v, n in [(v, v.normal.copy()) for v in b.verts]:
        v.co -= n * by
    bmesh.ops.reverse_faces(b, faces=b.faces[:])
    return b


def horned():
    p = hat("horned", 1900)
    metal, dark, horn = "hat:metal", "#6e6a5a:metal", "#efe6d2:grain"
    y = 0.040

    def dome(a, el, off=0.0):
        # (Fuller than a ball: the forehead is high.)
        e = math.radians(el)
        r = math.cos(e) ** 0.68
        return Vector((math.sin(a) * r * (0.131 + off), 0.012 + math.sin(e) * (0.146 + off), math.cos(a) * r * (0.154 + off) + MID))

    bm = away(grid(36, 12, lambda u, v: dome(u * TAU, lerp(90, 8, v))), Vector((0, 0.03, 0)))
    p.add(bm, metal)
    p.add(away(grid(20, 5, lambda u, v: dome(u * TAU, lerp(60, 8, v), -0.008)), Vector((0, 0.03, 0)), True), INSIDE)
    ring = lambda el, off: (lambda k: (dome(k * TAU, el, off), Vector((math.sin(k * TAU), 0, math.cos(k * TAU)))))
    p.add(hoop(ring(10, 0.0), 36, 0.034, 0.008), dark)
    for i in range(14):
        a = TAU * (i + 0.5) / 14
        p.add(transform(ball(0.0055, seg=7, rings=4), move(*dome(a, 10, 0.008))), metal)
    # Bands over the top, front to back and side to side.
    for turn in (0.0, math.pi / 2):
        line = [(dome(turn if e <= 90 else turn + math.pi, e if e <= 90 else 180 - e, 0.0), (dome(turn if e <= 90 else turn + math.pi, e if e <= 90 else 180 - e) - Vector((0, 0.01, 0))).normalized()) for e in (lerp(10, 170, i / 18) for i in range(19))]
        p.add(ribbon(line, 0.026, 0.007, flat=True), dark)
    # The nose guard, and cheek plates.
    line = [(dome(math.pi, 10, 0.004) + Vector((0, -0.018 * i, -0.004 - 0.0012 * i)), Vector((0, 0, -1))) for i in range(5)]
    p.add(ribbon(line, 0.024, 0.007, lambda t: 1 - 0.35 * t, flat=True), dark)
    for side in (1, -1):
        path = curve([(0.0, 0.128, 0.050, -0.008), (0.25, 0.186, 0.062, -0.014), (0.5, 0.228, 0.104, -0.020), (0.75, 0.236, 0.166, -0.034), (1.0, 0.214, 0.226, -0.056)])
        pts = [path(i / 14) for i in range(15)]
        rad = [0.036 * (1 - (i / 14) ** 1.25) + 0.0025 for i in range(15)]
        body = tube([(side * x, h, z) for x, h, z in pts], rad, 10)
        displace(body, lambda q, n: 0.0016 * math.sin((q.x * side * 0.6 + q.y) * 300))
        p.add(body, horn)
        base = Vector((side * 0.137, 0.052, -0.008))
        p.add(transform(lathe([(0.030, -0.006), (0.043, -0.002), (0.043, 0.008), (0.036, 0.012)], 14, cap=False), Matrix.Translation(base) @ Vector((0, 1, 0)).rotation_difference(Vector((side, 0.16, -0.05)).normalized()).to_matrix().to_4x4()), dark)
    press(p, 0.030, 0.118, 0.122, 0.138, 0, y0=0.014)
    return p


def king(name, points, tall_, metal, gem, glow, tri):
    p = hat(name, tri)
    y = 0.062
    n = points * 8

    def rim(a):  # how high the points stand
        k = (a / TAU * points) % 1
        return (1 - abs(k * 2 - 1)) ** 1.35

    def at(u, v, off=0.0):
        a = u * TAU
        t = rim(a)
        top = 0.050 + tall_ * t
        h = lerp(-0.008, top, v)
        flare = 1 + 0.30 * h
        s, c = math.sin(a), math.cos(a)
        return Vector((s * (RX * 1.04 * flare + off), h, c * (RZ * 1.03 * flare + off)))

    p.add(transform(away(grid(n, 7, lambda u, v: at(u, v)), Vector((0, 0.03, 0))), tilted(y, 6)), metal)
    p.add(transform(away(grid(n, 4, lambda u, v: at(u, v, -0.007)), Vector((0, 0.03, 0)), True), tilted(y, 6)), metal)
    # The rolled upper edge, two bands and a ball on each point.
    edge = [at(i / n, 1, -0.0035) for i in range(n + 1)]
    p.add(transform(tube([tuple(q) for q in edge], 0.0048, 5), tilted(y, 6)), metal)
    for h in (0.0, 0.042):
        p.add(transform(hoop(lambda k: (at(k, 0) + Vector((0, h + 0.004, 0)) + Vector((math.sin(k * TAU), 0, math.cos(k * TAU))) * (0.036 * h + 0.001), Vector((math.sin(k * TAU), 0, math.cos(k * TAU)))), 40, 0.011, 0.006, flat=False), tilted(y, 6)), metal)
    for i in range(points):
        u = (i + 0.5) / points
        q = at(u, 1, -0.003)
        p.add(transform(ball(0.0095 if not glow else 0.007, seg=8, rings=6), tilted(y, 6) @ move(*q)), metal)
        # Stones round the band.
        a = u * TAU
        c = at(u, 0, 0.0) + Vector((0, 0.026, 0)) + Vector((math.sin(a), 0, math.cos(a))) * 0.005
        front = abs(((u - 0.5 + 0.5) % 1) - 0.5) < 0.5 / points
        r = 0.0155 if front else 0.0095
        stone = stud([(0, r * 0.62), (r * 0.62, r * 0.45), (r, 0)], 8, sz=1.25, sides=True)
        p.add(transform(stone, tilted(y, 6) @ facing(c, Vector((math.sin(a) / RX, 0, math.cos(a) / RZ)).normalized()) @ rot("X", 90)), gem if front or glow else "#4fb0e8:plain")
        if front:
            p.add(transform(lathe([(r * 1.0, -0.002), (r * 1.28, 0.002), (r * 1.05, 0.005)], 14, sz=1.22, cap=False), tilted(y, 6) @ facing(c, Vector((math.sin(a) / RX, 0, math.cos(a) / RZ)).normalized()) @ rot("X", 90)), metal)
    p.extra["press"] = [y - 0.01, math.tan(math.radians(6)), 0.119, 0.35, 0.138, MID, y - 0.02]
    return p


def crown():
    return king("crown", 5, 0.075, "hat:metal", "#ff4a7c:plain", False, 2100)


def tyrant():
    return king("tyrant", 7, 0.150, "hat:metal", "#8fe3ff:plain+glow", True, 2300)


HATS = [classic, tall, starry, storm, tophat, beret, hood, feathered, horned, crown, tyrant]


# ---- On the face ----


def frame(p, side, w, h, corner, wire, mat, z=-0.1395, y=None, turn=11, n=18):
    """A rim round one eye."""
    e = heads.eye(side)
    y = e.y if y is None else y
    pts = rounded(w, h, corner, 4) if corner else [(w / 2 * math.cos(TAU * i / n), h / 2 * math.sin(TAU * i / n)) for i in range(n)]
    m = Matrix.Translation((side * 0.0465, y, z)) @ rot("Y", -side * turn) @ rot("X", -4)
    pts = [m @ Vector((a, b, 0)) for a, b in pts]
    path = [tuple(q) for q in pts] + [tuple(pts[0])]
    p.add(tube(path, wire, 6, caps=False), mat)
    return m


def arms(p, mat, wire, x0, y=0.0, z=-0.128):
    """From the hinges back over the ears."""
    for side in (1, -1):
        path = [(side * x0, y, z), (side * (x0 + 0.018), y + 0.002, z + 0.018), (side * 0.106, y + 0.010, -0.050), (side * 0.112, y + 0.012, -0.012), (side * 0.112, y - 0.002, 0.012)]
        p.add(tube(path, wire, 5), mat)


def bridge(p, mat, wire, y, z=-0.1475, wide=0.020, up=0.010):
    p.add(tube([(-wide, y, z + 0.005), (-wide * 0.45, y + up, z - 0.004), (wide * 0.45, y + up, z - 0.004), (wide, y, z + 0.005)], wire, 5), mat)


def glint(p, m, w, h):
    """Light caught in the glass."""
    pts = [(-0.30 * w, 0.18 * h), (-0.14 * w, 0.36 * h), (0.02 * w, 0.36 * h), (-0.30 * w, 0.0)]
    p.add(transform(prism(pts, -0.0010, -0.0004), m @ rot("Y", 180)), "#e6f4ff:plain+glow")


def acc(name, tri=700):
    p = Piece(f"acc_{name}", on=None, smooth=60, tri=tri)
    p.small = 0.02
    return p


def spectacles():
    p = acc("spectacles")
    for side in (1, -1):
        m = frame(p, side, 0.066, 0.046, 0.010, 0.0030, "#24242a:metal")
        glint(p, m, 0.060, 0.040)
    bridge(p, "#24242a:metal", 0.0030, 0.002, wide=0.0165)
    arms(p, "#24242a:metal", 0.0026, 0.079, 0.004)
    return p


def round_():
    p = acc("round")
    for side in (1, -1):
        m = frame(p, side, 0.058, 0.058, 0, 0.0021, GOLD)
        glint(p, m, 0.052, 0.052)
    bridge(p, GOLD, 0.0021, 0.002, wide=0.019, up=0.012)
    arms(p, GOLD, 0.0018, 0.075, 0.004)
    return p


def sunglasses():
    p = acc("sunglasses")
    for side in (1, -1):
        m = frame(p, side, 0.070, 0.046, 0.012, 0.0036, "#101014:metal", turn=14)
        lens = prism(rounded(0.069, 0.045, 0.012, 4), -0.002, 0.002)
        p.add(transform(lens, m), "#1a1a26:metal")
    p.add(tube([(-0.018, 0.012, -0.1455), (0, 0.016, -0.150), (0.018, 0.012, -0.1455)], 0.0034, 5), "#101014:metal")
    arms(p, "#101014:metal", 0.0032, 0.080, 0.006)
    return p


def monocle():
    p = acc("monocle", 500)
    m = frame(p, -1, 0.054, 0.054, 0, 0.0028, GOLD, z=-0.137)
    glint(p, m, 0.048, 0.048)
    q = m @ Vector((-0.026, -0.010, 0))
    chain = [tuple(q), tuple(q + Vector((-0.012, -0.030, 0.012))), (-0.084, -0.085, -0.088), (-0.076, -0.150, -0.092), (-0.060, -0.205, -0.118)]
    f = curve([(i / 4, *c) for i, c in enumerate(chain)])
    p.add(tube([tuple(f(i / 14)) for i in range(15)], 0.0016, 4), GOLD)
    return p


def eyepatch():
    p = acc("eyepatch", 600)
    e = heads.eye(1)

    def at(u, v):
        a = u * TAU
        x, y = 0.033 * math.sin(a) * v, 0.029 * math.cos(a) * v - 0.003 * v
        q, _ = _face(0.0465 + x, e.y + 0.002 + y)
        flat = -0.1235 - 0.012 * (1 - v * v)
        return Vector((0.0465 + x, e.y + 0.002 + y, min(q.z - 0.003, flat) if v < 0.95 else q.z - 0.001))

    p.add(away(grid(20, 5, at), Vector((0.04, 0, -0.05))), "#17141b:grain")
    # The strap: over the forehead one way, over the ear the other.
    def scalp(az, el):
        a, e = math.radians(az), math.radians(el)
        d = Vector((math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)))
        q, _ = hair._cast(hair.MIDDLE, d)
        return q or hair.MIDDLE + d * 0.137, d  # (through the eye)

    for pts in (((15, 1), (2, 13), (-22, 27), (-58, 33), (-95, 31), (-135, 23), (-180, 13)), ((36, -8), (50, 0), (68, 10), (90, 20), (120, 18), (150, 15), (180, 13))):
        f = curve([(i / (len(pts) - 1), a, b) for i, (a, b) in enumerate(pts)])
        line = []
        for i in range(21):
            q, d = scalp(*f(i / 20))
            line.append((q + d * 0.0014, d))
        p.add(ribbon(line, 0.010, 0.003, flat=True), "#17141b:grain")
    return p


def goggles():
    p = acc("goggles", 1100)
    for side in (1, -1):
        e = heads.eye(side)
        m = Matrix.Translation((side * 0.0455, e.y, -0.130)) @ rot("Y", -side * 13)
        ring = lathe([(0.0265, 0.012), (0.0335, 0.012), (0.0350, 0.004), (0.0345, -0.012), (0.0270, -0.014), (0.0255, -0.008)], 20, cap=False)
        ring = lathe([(0.0265, 0.013), (0.0325, 0.013), (0.0350, 0.008), (0.0345, -0.004), (0.0365, -0.014), (0.0330, -0.018), (0.0265, -0.004), (0.0265, 0.013)], 20, cap=False)
        p.add(transform(fix_normals(ring), m @ rot("X", -90)), BRASS)
        glint(p, m @ move(0, 0, -0.009), 0.052, 0.052)
        for k in range(6):
            a = TAU * (k + 0.5) / 6
            p.add(transform(ball(0.0028, seg=6, rings=4), m @ move(math.cos(a) * 0.0295, math.sin(a) * 0.0295, -0.0135)), "#8a6a2a:metal")
    p.add(tube([(-0.013, -0.004, -0.146), (0, 0.000, -0.150), (0.013, -0.004, -0.146)], 0.0050, 6), LEATHER)
    line = []
    for i in range(33):
        az = lerp(40, 320, i / 32)
        q, d = skull(az, 4 if False else curve([(0, -6), (70, 2), (92, 20), (140, 14), (180, 10)])(abs((az + 180) % 360 - 180)))
        line.append((q + d * 0.0055, d))
    p.add(ribbon(line, 0.024, 0.005, flat=True), LEATHER)
    return p


def earrings():
    p = acc("earrings", 260)
    for side in (1, -1):
        c = Vector((side * 0.124, -0.066, 0.002))
        ring = [(c.x + 0.003 * math.sin(a), c.y + 0.0135 * math.cos(a), c.z + 0.0135 * math.sin(a)) for a in (TAU * i / 14 for i in range(15))]
        p.add(tube(ring, 0.0028, 6, caps=False), "#ffd25a:metal")
    return p


ACCESSORIES = [spectacles, round_, sunglasses, monocle, eyepatch, goggles, earrings]
