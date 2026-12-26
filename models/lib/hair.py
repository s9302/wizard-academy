# Hair and beards: a shell close to the skull with grooves combed into it, and
# pointed locks where it ends. Everything is around the head joint, looking
# toward -z.

import math

from mathutils import Matrix, Vector, noise

from . import head as heads
from .body import curve, grid, skin, weigh
from .clothes import away, ribbon
from .shapes import *

HAIR = "hair:hair"
MIDDLE = Vector((0, 0.02, 0))
_cast = None
_far = {}


def skull(az, el):
    """The scalp that way (degrees): az 0 is the front, growing over +x; el is
    up. Gives the point and the way out."""
    global _cast
    if _cast is None:
        _cast = heads.surface("calm")
    a, e = math.radians(az), math.radians(el)
    d = Vector((math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)))
    key = (round(az, 1) % 360, round(el, 1))
    if key not in _far:
        p, _ = _cast(MIDDLE, d)
        r = (p - MIDDLE).length if p else 0.12
        _far[key] = min(r, 0.152)
    return MIDDLE + d * _far[key], d


# How low the hair grows, all the way round (symmetric).
LINE = curve([(0, 27), (22, 26), (40, 18), (56, 11), (68, -2), (76, -11), (83, 6), (92, 15), (104, 8), (116, -20), (135, -34), (160, -40), (180, -41)])


def line(az):
    a = abs((az + 180) % 360 - 180)
    return LINE(a)


def shell(p, thick, groove=0.0035, count=26, twist=0.0, low=line, lift=None, mat=HAIR, n=56, rows=16, seed=1.0, part=None, to=None):
    """The hair on the skull. thick(az, k): how thick (k: 0 the crown, 1 where
    it ends); twist: the strands turn this many degrees on their way down; to:
    (az, el) they're all combed toward, instead of down."""

    def at(u, v):
        az = u * 360
        end = low(az)
        el = lerp(90, end, v)
        q, d = skull(az, el)
        t = thick(az, v) * (1 - smooth((v - 0.80) / 0.20)) - 0.004 * smooth((v - 0.86) / 0.14)
        if to:
            c = Vector((math.sin(math.radians(to[0])) * math.cos(math.radians(to[1])), math.sin(math.radians(to[1])), -math.cos(math.radians(to[0])) * math.cos(math.radians(to[1]))))
            side = d.cross(c)
            strand = math.atan2(side.dot(Vector((0, 1, 0))), side.dot(Vector((1, 0, 0)).cross(c) if abs(c.x) < 0.9 else Vector((0, 0, 1)))) * 57.3
        else:
            strand = az + twist * v
        s = math.radians(strand)
        ridge = math.sin(s * count + seed + 2.2 * noise.noise(Vector((math.sin(s) * 2.2, v * 1.6 + seed, math.cos(s) * 2.2))))
        g = groove * ridge * smooth(v * 3.0) * (1 - 0.6 * smooth((v - 0.85) / 0.15))
        g += groove * 0.9 * noise.noise(Vector((math.sin(s) * 5, v * 1.5, math.cos(s) * 5 + seed)))
        if part is not None:  # a parting down the top
            off = ((az - part[0] + 180) % 360 - 180) * math.cos(math.radians(el))
            if q.z < part[1]:
                g -= 0.008 * math.exp(-((off / 4.5) ** 2))
        return q + d * (t + g)

    bm = away(grid(n, rows, at, size=(0.7, 0.2)), MIDDLE)
    p.add(weigh(bm, "tail", 0), mat)
    return at


def lock(p, path, wide, thick=None, mat=HAIR, chain="tail", along=0.0, tip=1.0, root=0.55, out=None, sharp=1.8):
    """A pointed strand along points; out: the way its flat side faces;
    sharp: from 1 (a thorn) up (a blade of grass, rounder and rounder)."""
    f = curve([(i / (len(path) - 1), *q) for i, q in enumerate(path)])
    n = 7
    pts = [Vector(f(i / n)) for i in range(n + 1)]
    line_ = [(q, (out(q) if callable(out) else out) if out else (q - MIDDLE).normalized()) for q in pts]
    shape = lambda t: lerp(root, 1.0, smooth(t / 0.35)) if t < 0.35 else lerp(1.0 - tip, 1.0, max(0.0, 1 - ((t - 0.35) / 0.65) ** sharp) ** 0.8) + 0.05
    p.add(weigh(ribbon(line_, wide, thick or wide * 0.3, shape), chain, along), mat)


def combed(p, a, b, wide, lifts=(0.004, 0.016, 0.006), thick=None, bow=0.0, **kw):
    """A strand lying on the head from (az, el) to (az, el); lifts: how far off
    the scalp at its root, middle and tip; bow: it curves to that side."""
    pts = []
    for i in range(6):
        t = i / 5
        az = lerp(a[0], b[0], t) + bow * math.sin(math.pi * t)
        el = lerp(a[1], b[1], t)
        q, d = skull(az, el)
        h = lerp(lifts[0], lifts[1], smooth(t * 2)) if t < 0.5 else lerp(lifts[1], lifts[2], smooth(t * 2 - 1))
        pts.append(tuple(q + d * h))
    lock(p, pts, wide, thick, **kw)


def style(name, tri=1700):
    p = Piece(f"hair_{name}", on=None, smooth=70, tri=tri)
    p.skin = skin
    p.small = 0.05
    return p


def short():
    p = style("short")
    r = Rand(3)
    top = lambda az, k: lerp(0.020, 0.011, smooth(k * 1.2)) + 0.004 * math.cos(math.radians(az))
    shell(p, top, 0.0035, 24, 30, part=(-34, 0.05))
    # A fringe swept to one side from the parting.
    for i in range(11):
        k = i / 10
        a0 = lerp(-26, 34, k)
        combed(p, (a0, lerp(58, 50, k)), (a0 + lerp(26, 16, k), lerp(20, 13, k) + r(-3, 3)), 0.036, (0.010, 0.026 - 0.006 * k, 0.010), bow=5)
    for i in range(4):
        k = i / 3
        combed(p, (-36 - 9 * k, 52), (-44 - 12 * k, 17 - 14 * k + r(-2, 2)), 0.032, (0.010, 0.016, 0.006))
    for side in (1, -1):
        for i in range(3):
            combed(p, (side * (68 + i * 9), 40), (side * (70 + i * 4), -9 + i * 9), 0.026, (0.008, 0.012, 0.003))
    for i in range(12):
        a = lerp(106, 254, i / 11)
        combed(p, (a, 22 + r(-6, 6)), (a + r(-5, 5), line(a) - 5 + r(-3, 3)), 0.034, (0.008, 0.013, 0.006))
    for i in range(9):
        a = r(0, 360)
        combed(p, (a, 74), (a + 40, 42 + r(-5, 5)), 0.040, (0.012, 0.024, 0.017))
    return p


def long():
    p = style("long", 2100)
    r = Rand(5)
    shell(p, lambda az, k: lerp(0.017, 0.019, k), 0.0035, 22, part=(0, 0.06), low=lambda az: line(az) - 4 * smooth((abs((az + 180) % 360 - 180) - 60) / 30))
    profile = curve([(0.0, 0.080, 0.095, 0.098, 100), (0.07, 0.106, 0.122, 0.066, 112), (0.18, 0.124, 0.136, -0.030, 112), (0.30, 0.130, 0.132, -0.115, 102), (0.45, 0.138, 0.138, -0.190, 86), (0.62, 0.150, 0.166, -0.265, 72), (0.82, 0.156, 0.182, -0.360, 66), (1.0, 0.142, 0.184, -0.440, 62)])

    def curtain(off, seed):
        def at(u, v):
            k = lerp(-1, 1, u)
            rx, rz, y, wide = profile(v)
            a = math.radians(k * wide)
            s, c = math.sin(a), math.cos(a)
            wave = 0.0055 * math.sin(k * 19 + seed + 2 * noise.noise(Vector((k * 3, v * 3, seed)))) + 0.006 * noise.noise(Vector((k * 5, v * 2.5, seed + 3)))
            sway = 0.010 * math.sin(v * 8 + seed + k * 2) * v
            y -= (0.035 * math.cos(k * 1.4) + 0.020 * abs(math.sin(k * 12 + seed))) * smooth((v - 0.75) / 0.25)
            return Vector((s * (rx + wave + off) + sway, y, c * (rz + wave + off) * (1.0 if c > 0 else 0.86) + 0.004))

        return at

    bend = lambda q: smooth((-0.02 - q.y) / 0.20)
    outer, inner = curtain(0.012, 1.0), curtain(-0.012, 2.0)
    for at, inside in ((outer, False), (inner, True)):
        bm = grid(38 if not inside else 20, 14 if not inside else 8, at, closed=False, size=(0.45, 0.5))
        p.add(weigh(away(bm, Vector((0, -0.2, 0.0)), inside), "tail", bend), HAIR)
    # Its edges, and points at the end.
    for u in (0.0, 1.0):
        path = [tuple((outer(u, v / 6) + inner(u, v / 6)) / 2) for v in range(7)]
        lock(p, path, 0.034, 0.014, along=bend, out=lambda q: Vector((q.x, 0, q.z)).normalized(), tip=0.8)
    for i in range(11):
        u = (i + 0.5) / 11
        q, q0 = outer(u, 0.97), outer(u, 0.66)
        end = q + Vector((r(-0.014, 0.014), -0.035 - r(0, 0.035), 0.002))
        lock(p, [tuple(q0 * 1.0 + Vector((-q0.x, 0, -q0.z)).normalized() * 0.016), tuple(q0.lerp(q, 0.45) + Vector((q.x, 0, q.z)).normalized() * 0.002), tuple(q), tuple(end)], 0.054, 0.015, along=bend, out=lambda q: Vector((q.x, 0, q.z)).normalized())
    # Strands framing the face.
    for side in (1, -1):
        for i in range(4):
            combed(p, (side * (4 + i * 5), 62 - i * 4), (side * (46 + i * 9), 8 - i * 6), 0.036, (0.010, 0.019, 0.010), bow=side * 6)
        path = [(side * 0.088, 0.075, -0.085), (side * 0.112, 0.020, -0.066), (side * 0.121, -0.050, -0.052), (side * 0.112, -0.120, -0.056), (side * 0.100, -0.170, -0.062)]
        lock(p, path, 0.056, 0.019, out=lambda q: Vector((q.x, 0, q.z * 0.6)).normalized(), chain="braid", along=lambda q: 0.7 * smooth((-0.06 - q.y) / 0.12))
    p.extra["tail"] = {"at": [0, 0.60, 0.07], "on": "chest", "rest": 0.0, "back": 0.30, "most": 0.6, "loose": 0.35}
    return p


def tied(p, back, thick=0.012, seed=2.0):
    """Combed back tight, toward a tie at `back` (az, el)."""
    return shell(p, lambda az, k: thick * (1 - 0.35 * k), 0.0028, 20, to=back, seed=seed, low=lambda az: line(az) + 1)


def wisps(p, seed=1, much=1.0):
    r = Rand(seed)
    for side in (1, -1):
        for i in range(2):
            a = side * (46 + i * 14)
            combed(p, (a, 26 - i * 8), (a + side * 5, -12 - i * 6 + r(-4, 4)), 0.013, (0.006, 0.016, 0.018 * much), bow=side * 6)


def ponytail():
    p = style("ponytail", 1700)
    tied(p, (180, 22))
    wisps(p, 4)
    r = Rand(8)
    tie = Vector((0, 0.064, 0.117))
    p.add(weigh(transform(lathe([(0.020, -0.011), (0.030, -0.006), (0.030, 0.006), (0.020, 0.011)], 12, cap=False), Matrix.Translation(tie + Vector((0, 0.004, 0.012))) @ rot("X", 68)), "tail", 0), "trim:cloth")
    spine = curve([(0.0, 0.0, 0.068, 0.128, 0.024), (0.18, 0.0, 0.066, 0.176, 0.040), (0.40, 0.0, 0.000, 0.215, 0.050), (0.65, 0.0, -0.105, 0.222, 0.045), (0.85, 0.0, -0.195, 0.205, 0.030), (1.0, 0.0, -0.262, 0.196, 0.004)])

    def tail(u, v):
        x, y, z, rad = spine(v)
        x1, y1, z1, _ = spine(min(1, v + 0.02))
        x0, y0, z0, _ = spine(max(0, v - 0.02))
        t = Vector((x1 - x0, y1 - y0, z1 - z0)).normalized()
        side = Vector((1, 0, 0))
        up = side.cross(t).normalized()
        a = u * TAU
        rad *= 1 + 0.13 * math.sin(a * 7 + v * 5) + 0.10 * noise.noise(Vector((math.cos(a) * 2, v * 3, math.sin(a) * 2)))
        return Vector((x, y, z)) + side * (math.cos(a) * rad) + up * (math.sin(a) * rad * 0.8)

    bend = lambda q: smooth((q.z - 0.125) / 0.05)
    p.add(weigh(fix_normals(grid(20, 16, tail, size=(0.3, 0.4))), "tail", bend), HAIR)
    for i in range(9):
        a = TAU * i / 9 + r(-0.2, 0.2)
        path = []
        for k in range(6):
            v = lerp(0.12, 0.86, k / 5)
            q = tail(a / TAU % 1, v)
            path.append(tuple(q + Vector((math.cos(a), 0, math.sin(a) * 0.6)) * (0.006 + 0.010 * (k / 5))))
        last = Vector(path[-1])
        path.append(tuple(last + Vector((r(-0.02, 0.02), -0.075 - r(0, 0.03), r(-0.01, 0.01)))))
        lock(p, path, 0.030, 0.012, along=bend, out=Vector((math.cos(a), 0.1, math.sin(a))).normalized())
    p.extra["tail"] = {"at": [0, 0.066, 0.135], "on": "head", "rest": 0.0, "back": 0.7, "most": 1.3, "loose": 0.7}
    return p


def bun():
    p = style("bun", 1600)
    tied(p, (180, 46), 0.013, 3.0)
    wisps(p, 6, 1.4)
    c = Vector((0, 0.137, 0.098))
    turn = Matrix.Translation(c) @ rot("X", 38)
    p.add(weigh(transform(lathe([(0.034, -0.032), (0.045, -0.026), (0.045, -0.014), (0.034, -0.009)], 14, cap=False), turn), "tail", 0), "trim:cloth")

    def knot(u, v):
        a, b = u * TAU, math.pi * v
        rad = 0.060 * (1 + 0.075 * math.sin(a * 4 + b * 5.5) + 0.03 * math.sin(a * 9 + b * 9))
        return Vector((math.sin(a) * math.sin(b) * rad, math.cos(b) * rad * 0.82 + 0.012, math.cos(a) * math.sin(b) * rad))

    bm = away(grid(24, 14, knot, size=(0.36, 0.2)), Vector((0, 0.012, 0)))
    p.add(weigh(transform(bm, turn), "tail", 0), HAIR)
    for i in range(2):  # stray ends
        a = 2.9 * i + 0.9
        q = c + Vector((math.sin(a) * 0.045, 0.012, math.cos(a) * 0.045))
        lock(p, [tuple(q), tuple(q + Vector((math.sin(a) * 0.022, 0.004, math.cos(a) * 0.02))), tuple(q + Vector((math.sin(a) * 0.036, -0.022, math.cos(a) * 0.032)))], 0.016, out=Vector((math.sin(a), 0.6, math.cos(a))).normalized())
    return p


def spiky():
    p = style("spiky", 2000)
    shell(p, lambda az, k: lerp(0.020, 0.012, k), 0.003, 20, 20)
    r = Rand(11)
    n = 0
    for el, count, long_ in ((80, 4, 0.115), (62, 9, 0.110), (44, 13, 0.098), (26, 13, 0.080), (6, 9, 0.062), (-14, 7, 0.050)):
        for i in range(count):
            az = 360 * (i + 0.5 * (n % 2)) / count + r(-8, 8)
            n += 1
            a = abs((az + 180) % 360 - 180)
            if el < line(az) + 9 or (a < 48 and el < 40):
                continue
            q, d = skull(az, el)
            way = (d * 0.75 + Vector((0, 0.42, 0)) + Vector((0, 0, 0.32 if a > 30 else 0.05))).normalized()
            long2 = long_ * r(0.8, 1.2)
            mid = q + d * 0.020 + way * long2 * 0.45
            tip = q + way * long2 + Vector((0, 0, 0.012))
            lock(p, [tuple(q - d * 0.004), tuple(mid), tuple(tip)], 0.044, 0.024, root=0.95, sharp=1.05, out=way.cross(Vector((0, 1, 0))).cross(way).normalized() if way.cross(Vector((0, 1, 0))).length > 0.05 else Vector((0, 0, 1)))
    # Points over the forehead.
    for i in range(7):
        k = i / 6
        a0 = lerp(-44, 44, k)
        combed(p, (a0 * 0.8, 48), (a0 + r(-6, 6), 15 + r(-3, 5) - 10 * abs(k - 0.5)), 0.040, (0.012, 0.030, 0.016), thick=0.014)
    return p


def curly():
    p = style("curly", 2300)
    shell(p, lambda az, k: 0.021 + 0.004 * math.sin(math.radians(az * 5)) , 0.007, 15, 0, seed=3, n=48, rows=12, low=lambda az: line(az) - 2)
    r = Rand(17)
    # Rings of hair, close together all over.
    spots = []
    i = 0
    while i < 620:
        i += 1
        y = r(-0.65, 1)
        az = r(0, 360)
        el = math.degrees(math.asin(y))
        if el < line(az) + 1:
            continue
        q, d = skull(az, el)
        if any((q - s).length < 0.030 for s in spots):
            continue
        spots.append(q)
        big = r(0.0098, 0.0125)
        c = q + d * r(0.015, 0.027)
        turn = Vector((0, 1, 0)).rotation_difference((d + Vector((r(-0.6, 0.6), r(-0.6, 0.6), r(-0.6, 0.6)))).normalized()).to_matrix().to_4x4()
        ring = []
        for k in range(8):  # a curl: once round and a bit, thick enough to close its middle
            a = TAU * 1.2 * k / 7
            ring.append((math.cos(a) * big, 0.011 * k / 7 - 0.005, math.sin(a) * big))
        p.add(weigh(transform(tube(ring, [0.0070, 0.0105, 0.0118, 0.0118, 0.0118, 0.0115, 0.0100, 0.0050], 6), Matrix.Translation(c) @ turn), "tail", 0), HAIR)
    return p


def braids():
    p = style("braids", 2300)
    shell(p, lambda az, k: lerp(0.013, 0.015, k), 0.003, 22, part=(0, 0.10), seed=5)
    for side in (1, -1):
        for i in range(4):
            combed(p, (side * (5 + i * 7), 60 - i * 5), (side * (64 + i * 9), 9 - i * 2), 0.036, (0.009, 0.016, 0.012), bow=side * 6)
        path = curve([(0.0, 0.112, -0.030, 0.030), (0.18, 0.126, -0.085, 0.018), (0.36, 0.134, -0.145, -0.022), (0.54, 0.128, -0.205, -0.092), (0.74, 0.112, -0.285, -0.142), (1.0, 0.100, -0.385, -0.158)])
        slide = lambda q: smooth((-0.08 - q.y) / 0.14)
        # Three strands, over and under each other.
        count = 11
        for i in range(count):
            v0, v1 = i / count * 0.90, min(0.95, (i + 1.75) / count * 0.90)
            a, b = Vector(path(v0)), Vector(path(v1))
            for q in (a, b):
                q.x *= side
            t = (b - a).normalized()
            across = t.cross(Vector((side * 0.55, 0.1, -0.85))).normalized() * (1 if i % 2 else -1)
            face_ = across.cross(t).normalized()
            if face_.dot(Vector((side * 0.55, 0, -0.85))) < 0:
                face_ = -face_
            size = 1 - 0.25 * i / count
            line_ = [tuple(a + across * 0.013 * size), tuple(a.lerp(b, 0.35) + across * 0.012 * size + face_ * 0.007), tuple(a.lerp(b, 0.7) + across * 0.001 + face_ * 0.003), tuple(b - across * 0.010 * size - face_ * 0.004)]
            lock(p, line_, 0.040 * size, 0.020 * size, chain="braid", along=slide, out=face_, root=0.75, tip=0.5)
        end = Vector(path(0.90))
        end.x *= side
        p.add(weigh(transform(lathe([(0.008, -0.010), (0.0155, -0.006), (0.0155, 0.006), (0.008, 0.010)], 10, cap=False), Matrix.Translation(end)), "braid", 1), "trim:cloth")
        for k in range(3):
            lock(p, [tuple(end), tuple(end + Vector(((k - 1) * 0.008, -0.025, -0.004))), tuple(end + Vector(((k - 1) * 0.012, -0.055, 0.0)))], 0.016, chain="braid", along=1, out=Vector((side * 0.4, 0, -1)).normalized())
    return p


def mohawk():
    p = style("mohawk", 1300)
    shell(p, lambda az, k: 0.0042, 0.0003, 30, mat="hair:stubble", n=56, rows=14)
    r = Rand(23)
    n = 15
    for i in range(n):
        t = i / (n - 1)
        el = lerp(28, 208, t)  # from the forehead over the crown to the neck
        az, e = (0, el) if el <= 90 else (180, 180 - el)
        if e < line(az) + 2:
            continue
        q, d = skull(az, e)
        tall = 0.100 * math.sin(math.pi * lerp(0.20, 0.90, t)) * r(0.92, 1.1) + 0.022
        back = Vector((0, 0.10, 0.55 - 0.25 * t)) * tall
        for x in (-0.005, 0.005):
            base = q + Vector((x, 0, 0)) - d * 0.006
            tip = q + d * tall * (1.0 if x > 0 else 0.93) + back + Vector((r(-0.008, 0.008), 0, 0))
            mid = base.lerp(tip, 0.5) + d * 0.010 + Vector((x * 0.6, 0, 0))
            lock(p, [tuple(base), tuple(mid), tuple(tip)], 0.044, 0.016, root=0.95, sharp=1.3, out=Vector((1 if x > 0 else -1, 0, 0)))
    return p


# ---- More styles ----


def fall(p, profile, seed=1.0, wave=0.0055, sway=0.010, curl=0.0, points=11, long_=0.035, ragged=0.020, dip=0.035, wide=0.054, mat=HAIR):
    """Loose hair hanging round the back and sides: an outer and an inner layer,
    its edges, and points where it ends. profile: down it, (half as wide, how
    deep, how high, how far round it reaches). curl: big waves, in and out.
    Hangs from the joint "tail"; gives back how much each spot goes with it."""

    def curtain(off, seed):
        def at(u, v):
            k = lerp(-1, 1, u)
            rx, rz, y, far = profile(v)
            a = math.radians(k * far)
            s, c = math.sin(a), math.cos(a)
            w = wave * math.sin(k * 19 + seed + 2 * noise.noise(Vector((k * 3, v * 3, seed)))) + 0.006 * noise.noise(Vector((k * 5, v * 2.5, seed + 3)))
            w += curl * math.sin(v * 17 + 1.3 * math.sin(k * 9)) * smooth((v - 0.10) / 0.25)
            side = sway * math.sin(v * 8 + seed + k * 2) * v
            y -= (dip * math.cos(k * 1.4) + ragged * abs(math.sin(k * 12 + seed))) * smooth((v - 0.75) / 0.25)
            return Vector((s * (rx + w + off) + side, y, c * (rz + w + off) * (1.0 if c > 0 else 0.86) + 0.004))

        return at

    bend = lambda q: smooth((-0.02 - q.y) / 0.20)
    outer, inner = curtain(0.012, seed), curtain(-0.012, seed + (0.0 if curl else 1.0))
    for at, inside in ((outer, False), (inner, True)):
        bm = grid(38 if not inside else 20, (20 if curl else 14) if not inside else 10, at, closed=False, size=(0.45, 0.5))
        p.add(weigh(away(bm, Vector((0, -0.2, 0.0)), inside), "tail", bend), mat)
    flat = lambda q: Vector((q.x, 0, q.z)).normalized()
    for u in (0.0, 1.0):
        lock(p, [tuple((outer(u, v / 6) + inner(u, v / 6)) / 2) for v in range(7)], 0.034, 0.014, along=bend, out=flat, tip=0.8)
    r = Rand(int(seed * 7) + 2)
    for i in range(points):
        u = (i + 0.5) / points
        q, q0 = outer(u, 0.97), outer(u, 0.66)
        end = q + Vector((r(-0.014, 0.014), -long_ * r(1.0, 2.0), 0.002))
        lock(p, [tuple(q0 - flat(q0) * 0.016), tuple(q0.lerp(q, 0.45) + flat(q) * 0.002), tuple(q), tuple(end)], wide, 0.015, along=bend, out=flat)
    return bend


LONG_TAIL = {"at": [0, 0.60, 0.07], "on": "chest", "rest": 0.0, "back": 0.30, "most": 0.6, "loose": 0.35}


def shaved(p, thick=0.0042):
    """What's left after the clippers."""
    shell(p, lambda az, k: thick, 0.0003, 30, mat="hair:stubble", n=56, rows=14)


def buzz():
    p = style("buzz", 1000)
    shaved(p, 0.0062)
    return p


def slick():
    p = style("slick", 1700)
    r = Rand(41)
    shell(p, lambda az, k: 0.018 + 0.006 * math.cos(math.radians(az)) * (1 - k), 0.0034, 22, to=(180, 5), seed=6)
    # Combed straight back from the forehead, over the ears and down the neck.
    for i in range(13):
        a = lerp(-52, 52, i / 12)
        combed(p, (a * 0.80, 31 - 7 * abs(a) / 52), (a * 0.62, 76 - abs(a) * 0.35), 0.034, (0.004, 0.026, 0.015), thick=0.013)
    for side in (1, -1):
        for i in range(5):
            combed(p, (side * (58 + i * 4), 40 - i * 9), (side * (128 + i * 6), 20 - i * 9 + r(-3, 3)), 0.032, (0.006, 0.016, 0.008))
    for i in range(11):
        a = lerp(126, 234, i / 10)
        combed(p, (a, 10 + r(-6, 6)), (a + r(-4, 4), line(a) - 8 + r(-3, 3)), 0.034, (0.008, 0.015, 0.012))
    return p


def undercut():
    p = style("undercut", 1900)
    shaved(p)
    r = Rand(43)
    edge = lambda az: 47 - 14 * math.exp(-((((az + 180) % 360 - 180) / 40) ** 2))
    shell(p, lambda az, k: lerp(0.026, 0.018, k), 0.0035, 20, 25, low=edge, seed=4, rows=9)
    # All of it thrown over to one side.
    for i in range(12):
        k = i / 11
        a = lerp(-46, 150, k)
        combed(p, (a - 40, lerp(60, 70, k)), (a + 12 + r(-5, 5), lerp(13, 24, k) + 12 * math.exp(-(((a - 10) / 22) ** 2)) + r(-4, 4)), 0.044, (0.016, 0.034 - 0.010 * k, 0.012), thick=0.015, bow=8)
    for i in range(5):
        a = lerp(-150, -60, i / 4)
        combed(p, (a, 48), (a + 50, 76), 0.042, (0.004, 0.026, 0.024), thick=0.014)
    return p


def knot_of(p, c, turn, big=0.060):
    """Hair wound into a bun round its tie."""
    p.add(weigh(transform(lathe([(big * 0.57, -0.032), (big * 0.75, -0.026), (big * 0.75, -0.014), (big * 0.57, -0.009)], 14, cap=False), Matrix.Translation(c) @ turn), "tail", 0), "trim:cloth")

    def knot(u, v):
        a, b = u * TAU, math.pi * v
        rad = big * (1 + 0.075 * math.sin(a * 4 + b * 5.5) + 0.03 * math.sin(a * 9 + b * 9))
        return Vector((math.sin(a) * math.sin(b) * rad, math.cos(b) * rad * 0.82 + 0.012, math.cos(a) * math.sin(b) * rad))

    bm = away(grid(22, 12, knot, size=(0.36, 0.2)), Vector((0, 0.012, 0)))
    p.add(weigh(transform(bm, Matrix.Translation(c) @ turn), "tail", 0), HAIR)


def topknot():
    p = style("topknot", 1700)
    shaved(p)
    shell(p, lambda az, k: lerp(0.016, 0.010, k), 0.003, 20, to=(180, 72), seed=2.5, low=lambda az: 34 - 6 * math.cos(math.radians(az)), rows=9)
    for i in range(16):
        a = 360 * i / 16
        combed(p, (a, 38 - 6 * math.cos(math.radians(a))), (lerp(a, 180, 0.25) if a else 0, 74), 0.032, (0.003, 0.016, 0.016))
    knot_of(p, Vector((0, 0.183, 0.045)), rot("X", 16), 0.056)
    return p


def fringe(p, low=17, seed=9, n=11, wide=46, thick=0.024):
    """Cut straight across the forehead."""
    r = Rand(seed)
    for i in range(n):
        a = lerp(-wide, wide, i / (n - 1))
        combed(p, (a * 0.55, 66), (a, low - 9 * (abs(a) / wide) ** 2 + r(-1.5, 1.5)), 0.036, (0.012, thick, 0.013), thick=0.012)


def bob():
    p = style("bob", 2100)
    shell(p, lambda az, k: lerp(0.018, 0.021, k), 0.0035, 22, seed=2, low=lambda az: line(az) - 4 * smooth((abs((az + 180) % 360 - 180) - 60) / 30))
    # To the jaw, turned in at the end.
    profile = curve([(0.0, 0.084, 0.098, 0.098, 104), (0.12, 0.112, 0.126, 0.064, 118), (0.32, 0.127, 0.138, -0.008, 119), (0.60, 0.134, 0.142, -0.070, 118), (0.85, 0.128, 0.134, -0.116, 117), (1.0, 0.110, 0.114, -0.138, 116)])
    fall(p, profile, 3.0, wave=0.004, sway=0.002, points=15, long_=0.010, ragged=0.006, dip=-0.004, wide=0.046)
    fringe(p)
    for side in (1, -1):
        for i in range(3):
            combed(p, (side * (30 + i * 12), 60), (side * (62 + i * 9), 0), 0.038, (0.012, 0.024, 0.019))
        path = [(side * 0.092, 0.075, -0.078), (side * 0.116, 0.020, -0.064), (side * 0.124, -0.045, -0.058), (side * 0.114, -0.105, -0.062), (side * 0.098, -0.140, -0.066)]
        lock(p, path, 0.054, 0.018, out=lambda q: Vector((q.x, 0, q.z * 0.6)).normalized(), along=0)
    return p


def wavy():
    p = style("wavy", 2700)
    shell(p, lambda az, k: 0.021 + 0.004 * math.sin(k * 9), 0.0045, 17, part=(-22, 0.06), seed=7, low=lambda az: line(az) - 4 * smooth((abs((az + 180) % 360 - 180) - 60) / 30))
    profile = curve([(0.0, 0.082, 0.098, 0.098, 100), (0.07, 0.112, 0.128, 0.066, 114), (0.18, 0.134, 0.146, -0.030, 114), (0.30, 0.144, 0.146, -0.115, 106), (0.45, 0.158, 0.154, -0.190, 90), (0.62, 0.168, 0.176, -0.265, 76), (0.82, 0.168, 0.190, -0.370, 68), (1.0, 0.146, 0.186, -0.455, 62)])
    fall(p, profile, 2.0, wave=0.008, sway=0.016, curl=0.012, long_=0.030)
    for side in (1, -1):
        for i in range(5):
            combed(p, (-22 + side * (4 + i * 6), 64 - i * 4), (side * (40 + i * 11), 12 - i * 6), 0.040, (0.012, 0.030, 0.014), thick=0.014, bow=side * 9)
        path = []
        for i in range(9):
            t = i / 8
            path.append((side * (0.092 + 0.036 * smooth(t * 2.4) - 0.012 * t + 0.011 * math.sin(t * 13)), lerp(0.080, -0.235, t), -0.084 + 0.030 * smooth(t * 2) - 0.012 * t + 0.010 * math.cos(t * 13)))
        lock(p, path, 0.058, 0.020, out=lambda q: Vector((q.x, 0, q.z * 0.6)).normalized(), chain="braid", along=lambda q: 0.7 * smooth((-0.06 - q.y) / 0.12))
    p.extra["tail"] = LONG_TAIL
    return p


def halfup():
    p = style("halfup", 2500)
    shell(p, lambda az, k: lerp(0.015, 0.018, k), 0.0030, 20, to=(180, 40), seed=3.5, low=lambda az: line(az) - 3 * smooth((abs((az + 180) % 360 - 180) - 60) / 30))
    profile = curve([(0.0, 0.078, 0.095, 0.090, 88), (0.07, 0.104, 0.122, 0.060, 104), (0.18, 0.122, 0.136, -0.030, 106), (0.30, 0.130, 0.132, -0.115, 96), (0.45, 0.138, 0.138, -0.190, 82), (0.62, 0.150, 0.166, -0.265, 70), (0.82, 0.154, 0.182, -0.350, 62), (1.0, 0.136, 0.184, -0.420, 58)])
    fall(p, profile, 4.0)
    for side in (1, -1):
        for i in range(4):
            combed(p, (side * (12 + i * 15), 32 - i * 5), (side * (150 - i * 6), 44 - i * 8), 0.034, (0.004, 0.020, 0.018))
    knot_of(p, Vector((0, 0.140, 0.100)), rot("X", 40), 0.046)
    wisps(p, 12, 1.2)
    p.extra["tail"] = LONG_TAIL
    return p


def pigtails():
    p = style("pigtails", 2300)
    shell(p, lambda az, k: 0.012 * (1 - 0.3 * k), 0.0028, 20, part=(0, 0.3), seed=8, low=lambda az: line(az) + 1)
    fringe(p, 19, 14, 9, 36, 0.020)
    r = Rand(15)
    for side in (1, -1):
        for i in range(6):
            a = lerp(20, 165, i / 5)
            combed(p, (side * a, 60 if a < 120 else -8), (side * lerp(a, 96, 0.80), 42), 0.034, (0.006, 0.014, 0.012))
        tie = Vector((side * 0.116, 0.100, 0.022))
        turn = Vector((0, 1, 0)).rotation_difference(Vector((side, 0.42, 0.10)).normalized()).to_matrix().to_4x4()
        p.add(weigh(transform(lathe([(0.018, -0.011), (0.029, -0.006), (0.029, 0.006), (0.018, 0.011)], 12, cap=False), Matrix.Translation(tie + Vector((side * 0.008, 0.004, 0))) @ turn), "tail", 0), "trim:cloth")
        spine = curve([(0.0, 0.118, 0.100, 0.022, 0.022), (0.16, 0.160, 0.112, 0.026, 0.038), (0.38, 0.202, 0.058, 0.032, 0.048), (0.64, 0.212, -0.040, 0.034, 0.042), (0.85, 0.202, -0.118, 0.028, 0.026), (1.0, 0.194, -0.170, 0.022, 0.004)])

        def tail(u, v):
            x, y, z, rad = spine(v)
            x1, y1, _, _ = spine(min(1, v + 0.02))
            x0, y0, _, _ = spine(max(0, v - 0.02))
            t = Vector((x1 - x0, y1 - y0, 0)).normalized()
            a = u * TAU
            rad *= 1 + 0.13 * math.sin(a * 6 + v * 5) + 0.10 * noise.noise(Vector((math.cos(a) * 2, v * 3, math.sin(a) * 2 + side)))
            q = Vector((x, y, z)) + Vector((0, 0, 1)) * (math.cos(a) * rad) + Vector((-t.y, t.x, 0)) * (math.sin(a) * rad * 0.85)
            return Vector((q.x * side, q.y, q.z))

        bend = lambda q: smooth((abs(q.x) - 0.125) / 0.05)
        bm = fix_normals(grid(16, 13, tail, size=(0.3, 0.4)))
        p.add(weigh(bm, "tail", bend), HAIR)
        for i in range(7):
            a = i / 7 + r(-0.03, 0.03)
            path = [tuple(tail(a, lerp(0.14, 0.86, k / 5))) for k in range(6)]
            c = Vector(spine(0.86)[:3])
            c.x *= side
            out = (Vector(path[-1]) - c).normalized()
            path = [tuple(Vector(q) + out * (0.003 + 0.008 * k / 5)) for k, q in enumerate(path)]
            path.append(tuple(Vector(path[-1]) + Vector((r(-0.012, 0.012), -0.050 - r(0, 0.025), r(-0.01, 0.01)))))
            lock(p, path, 0.030, 0.012, along=bend, out=out)
    p.extra["tail"] = {"at": [0, 0.100, 0.022], "on": "head", "rest": 0.0, "back": 0.5, "most": 0.9, "loose": 0.7}
    return p


def plait(p, path, count, size, chain, along, front, seed=0):
    """Three strands, over and under each other, down path (a curve)."""
    for i in range(count):
        a, b = Vector(path(i / count * 0.90)), Vector(path(min(0.95, (i + 1.75) / count * 0.90)))
        t = (b - a).normalized()
        across = t.cross(front(a)).normalized() * (1 if i % 2 else -1)
        out = across.cross(t).normalized()
        if out.dot(front(a)) < 0:
            out = -out
        k = size * (1 - 0.25 * i / count)
        lock(p, [tuple(a + across * 0.013 * k), tuple(a.lerp(b, 0.35) + across * 0.012 * k + out * 0.007), tuple(a.lerp(b, 0.7) + across * 0.001 + out * 0.003), tuple(b - across * 0.010 * k - out * 0.004)], 0.040 * k, 0.020 * k, chain=chain, along=along, out=out, root=0.75, tip=0.5)


def sidebraid():
    p = style("sidebraid", 2200)
    shell(p, lambda az, k: lerp(0.015, 0.018, k), 0.0034, 20, part=(-30, 0.08), seed=9)
    for i in range(10):  # swept across the forehead
        k = i / 9
        combed(p, (lerp(-26, 6, k), lerp(56, 62, k)), (lerp(26, 80, k), lerp(17, 2, k)), 0.038, (0.010, 0.026, 0.013), bow=8)
    for i in range(3):
        combed(p, (-36 - i * 9, 54), (-66 - i * 8, 10 - i * 4), 0.034, (0.010, 0.018, 0.008))
    for i in range(8):  # round the back of the neck to that side
        combed(p, (lerp(236, 120, i / 7), lerp(-6, 14, i / 7)), (lerp(150, 98, i / 7), -36 + 3 * i), 0.040, (0.012, 0.022, 0.020), thick=0.014)
    path = curve([(0.0, 0.088, -0.070, 0.062), (0.14, 0.118, -0.115, 0.040), (0.32, 0.138, -0.165, -0.020), (0.50, 0.132, -0.215, -0.098), (0.72, 0.112, -0.300, -0.150), (1.0, 0.096, -0.420, -0.165)])
    slide = lambda q: smooth((-0.08 - q.y) / 0.14)
    plait(p, path, 12, 1.5, "braid", slide, lambda q: Vector((0.55, 0.1, -0.85)))
    end = Vector(path(0.90))
    p.add(weigh(transform(lathe([(0.010, -0.010), (0.021, -0.006), (0.021, 0.006), (0.010, 0.010)], 10, cap=False), Matrix.Translation(end)), "braid", 1), "trim:cloth")
    for k in range(4):
        lock(p, [tuple(end), tuple(end + Vector(((k - 1.5) * 0.008, -0.028, -0.004))), tuple(end + Vector(((k - 1.5) * 0.012, -0.064, 0.0)))], 0.020, chain="braid", along=1, out=Vector((0.4, 0, -1)).normalized())
    return p


def locs():
    p = style("locs", 3000)
    shell(p, lambda az, k: 0.013, 0.006, 16, seed=10, n=48, rows=12)
    r = Rand(47)
    profile = curve([(0.0, 0.122, 0.134, 0.030, 108), (0.25, 0.130, 0.140, -0.060, 108), (0.5, 0.138, 0.146, -0.140, 98), (0.75, 0.150, 0.162, -0.215, 82), (1.0, 0.156, 0.184, -0.310, 68)])
    bend = lambda q: smooth((-0.02 - q.y) / 0.20)
    beads = 0
    for row, (n, top_, off) in enumerate(((14, 66, 0.014), (15, 40, -0.004))):
        for i in range(n):
            k = lerp(-1, 1, (i + r(-0.15, 0.15)) / (n - 1))
            end = r(0.72, 1.0)
            pts = []
            for t in (0.0, 0.5, 1.0):  # over the scalp from the parting
                az = 180 - k * lerp(138 if row == 0 else 112, 108, t)
                q, d = skull(az, lerp(top_, 12, t))
                pts.append(tuple(q + d * (0.012 + 0.012 * t + off * 0.6)))
            for j in range(1, 7):
                v = end * j / 6
                rx, rz, y, far = profile(v)
                a = math.radians(-k * far) + 0.05 * math.sin(v * 7 + i * 2.4)
                pts.append((-math.sin(a) * (rx + off), y, math.cos(a) * (rz + off) * (1 if math.cos(a) > 0 else 0.86) + 0.004))
            rad = r(0.0125, 0.0160)
            radii = [rad * (0.7 if j == 0 else 0.55 if j == len(pts) - 1 else 1 + 0.12 * math.sin(j * 2.9 + i)) for j in range(len(pts))]
            f = curve([(j / (len(pts) - 1), *q) for j, q in enumerate(pts)])
            g = curve([(j / (len(pts) - 1), x) for j, x in enumerate(radii)])
            m = 13
            p.add(weigh(tube([tuple(f(j / m)) for j in range(m + 1)], [g(j / m) for j in range(m + 1)], 5), "tail", bend), HAIR)
            if i % 4 == row:
                at = Vector(f(0.86))
                p.add(weigh(transform(lathe([(rad * 0.8, -0.010), (rad * 1.45, -0.007), (rad * 1.45, 0.007), (rad * 0.8, 0.010)], 8, cap=False), Matrix.Translation(at)), "tail", bend), "trim:metal")
    p.extra["tail"] = LONG_TAIL
    return p


def afro():
    p = style("afro", 3000)
    r = Rand(53)
    thick = lambda az, k: 0.066 - 0.012 * math.cos(math.radians(az)) * k
    shell(p, thick, 0.006, 13, seed=11, n=52, rows=18, low=lambda az: line(az) - 1)
    # Small tight curls all over it.
    spots = []
    for _ in range(5000):
        y, az = r(-0.6, 1), r(0, 360)
        el = math.degrees(math.asin(y))
        v = (90 - el) / (90 - line(az))
        if v > 0.93:
            continue
        q, d = skull(az, el)
        q = q + d * (thick(az, v) * (1 - smooth((v - 0.80) / 0.20)))
        if any((q - s).length < 0.036 for s in spots):
            continue
        spots.append(q)
        big = r(0.026, 0.031)
        bm = ball(big, big, big, 7, 5)
        displace(bm, lambda c, n: 0.004 * noise.noise(c * 90 + q * 40))
        p.add(weigh(transform(bm, Matrix.Translation(q - d * 0.015)), "tail", 0), HAIR)
    return p


def tousled():
    """Thick, uneven and never combed: it falls every way at once."""
    p = style("tousled", 2100)
    shell(p, lambda az, k: 0.024 + 0.006 * noise.noise(Vector((az * 0.04, k * 3, 1))), 0.005, 17, 45, seed=5.5)
    r = Rand(61)
    for i in range(34):
        a = i * 137.5 % 360
        el = lerp(78, 26, (i % 17) / 16)
        turn = r(-55, 55)
        if el - 26 < line(a + turn) + 2:
            el = line(a + turn) + 30
        combed(p, (a, el), (a + turn, el - r(18, 30)), r(0.034, 0.046), (0.014, r(0.030, 0.042), r(0.018, 0.034)), thick=0.015, bow=r(-14, 14))
    for i in range(8):  # over the forehead, some long, some short
        a = lerp(-46, 46, i / 7)
        combed(p, (a * 0.5 + r(-10, 10), 60), (a + r(-9, 9), 15 + r(-6, 7) - abs(a) * 0.12), 0.040, (0.014, 0.032, 0.014), thick=0.014, bow=r(-9, 9))
    for i in range(12):
        a = lerp(80, 280, i / 11)
        combed(p, (a, 20), (a + r(-10, 10), line(a) - 6 + r(-5, 3)), 0.036, (0.010, 0.022, 0.016), bow=r(-6, 6))
    return p


def curtains():
    """Parted in the middle, falling to the cheekbones on both sides."""
    p = style("curtains", 2000)
    shell(p, lambda az, k: lerp(0.019, 0.015, k), 0.0035, 22, part=(0, 0.06), seed=6.5)
    r = Rand(63)
    for side in (1, -1):
        for i in range(7):
            k = i / 6
            combed(p, (side * (3 + 4 * k), 60 - 5 * k), (side * lerp(48, 82, k), lerp(-6, 4, k) + r(-2, 2)), 0.040, (0.010, 0.030 - 0.006 * k, 0.018), thick=0.013, bow=side * lerp(-14, 2, k))
    for i in range(14):
        a = lerp(88, 272, i / 13)
        combed(p, (a, 26 + r(-5, 5)), (a + r(-4, 4), line(a) - 9 + r(-3, 3)), 0.036, (0.010, 0.018, 0.012))
    return p


def pixie():
    """Cropped close, a long fringe swept across."""
    p = style("pixie", 1700)
    shell(p, lambda az, k: lerp(0.016, 0.008, k), 0.0030, 26, -35, part=(38, 0.04), seed=7.5)
    r = Rand(65)
    for i in range(12):
        k = i / 11
        a0 = lerp(34, -20, k)
        combed(p, (a0, lerp(60, 54, k)), (a0 - lerp(30, 42, k), lerp(19, 1, k) + r(-2, 2)), 0.036, (0.010, 0.027, 0.010), bow=-7)
    for side in (1, -1):
        for i in range(3):  # points before the ears
            combed(p, (side * (62 + i * 7), 34 - i * 6), (side * (66 + i * 3), -16 + i * 8), 0.022, (0.006, 0.011, 0.003))
    for i in range(20):
        a = lerp(70, 290, (i % 10) / 9) + r(-6, 6)
        el = 44 if i < 10 else 8
        combed(p, (a, el), (a - 8, max(line(a) - 4, el - 34) + r(-3, 3)), 0.032, (0.006, 0.013, 0.007))
    return p


def crownbraid():
    """A thick braid laid round the head."""
    p = style("crownbraid", 2600)
    shell(p, lambda az, k: 0.013 * (1 - 0.25 * k), 0.0028, 22, part=(0, 0.25), seed=8.5, low=lambda az: line(az) + 1)
    n = 26
    at = lambda i: (360 * i / n, 47 - 21 * math.cos(math.radians(180 - 360 * i / n)) * 0.9 - 6)
    for i in range(n):
        s = 1 if i % 2 else -1
        a, b = at(i), at(i + 1.7)
        combed(p, (a[0], a[1] + 7.5 * s), (b[0], b[1] - 6.0 * s), 0.036, (0.014, 0.034, 0.016), thick=0.021, tip=0.55, root=0.8)
    r = Rand(67)
    for i in range(5):  # small flowers in it
        az, el = at(n * (0.62 + 0.07 * i))
        q, d = skull(az, el)
        c = q + d * 0.036
        turn = Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()
        for k in range(5):
            t = TAU * k / 5
            p.add(weigh(transform(ball(0.0075, 0.0035, 0.0055, 6, 4), Matrix.Translation(c) @ turn @ Matrix.Translation(Vector((math.sin(t) * 0.0085, 0, math.cos(t) * 0.0085)))), "tail", 0), "trim:cloth")
        p.add(weigh(transform(ball(0.0045, 0.0045, 0.0045, 6, 4), Matrix.Translation(c + d * 0.003)), "tail", 0), "#f3ead2:plain")
    wisps(p, 9, 1.6)
    return p


def ringlets():
    """Long corkscrew curls all round."""
    p = style("ringlets", 3600)
    shell(p, lambda az, k: 0.019 + 0.003 * math.sin(k * 9), 0.0045, 18, part=(18, 0.06), seed=9.5, low=lambda az: line(az) - 3 * smooth((abs((az + 180) % 360 - 180) - 60) / 30))
    r = Rand(69)
    slide = lambda q: smooth((-0.02 - q.y) / 0.20)
    # (Something behind them, so the neck doesn't show between.)
    profile = curve([(0.0, 0.084, 0.098, 0.090, 96), (0.2, 0.112, 0.124, 0.010, 108), (0.6, 0.118, 0.128, -0.090, 96), (1.0, 0.112, 0.130, -0.175, 78)])
    fall(p, profile, 5.0, points=9, long_=0.020, sway=0.004)
    for i in range(21):
        a = lerp(64, 296, i / 20)
        s, c = math.sin(math.radians(a)), -math.cos(math.radians(a))
        long_ = r(0.25, 0.32) - 0.06 * smooth((0.1 - c) / 0.5)
        turns, big = 3.6, r(0.015, 0.019)
        hand_, pts = (1 if i % 2 else -1), []
        for k in range(27):
            t = k / 26
            out = 0.118 + 0.026 * smooth(t * 3) - 0.004 * t
            b = TAU * turns * t * hand_ + i
            y = 0.030 - long_ * t
            z = c * (out + 0.006) + 0.030 * smooth(t * 2) * smooth((c + 0.2) / 0.6) + 0.006
            pts.append((s * out + math.cos(b) * big * smooth(t * 5), y, z + math.sin(b) * big * smooth(t * 5)))
        p.add(weigh(tube(pts, [0.0165 * min(1, 0.6 + k / 8) * (1 - 0.7 * smooth((k - 20) / 6)) for k in range(27)], 5), "tail", slide), HAIR)
    for side in (1, -1):
        for i in range(5):
            combed(p, (18 + side * (3 + i * 6), 62 - i * 4), (side * (46 + i * 11), 10 - i * 5), 0.038, (0.012, 0.028, 0.016), thick=0.014, bow=side * 8)
    p.extra["tail"] = LONG_TAIL
    return p


STYLES = [short, long, ponytail, bun, spiky, curly, braids, mohawk, buzz, slick, undercut, topknot, bob, wavy, halfup, pigtails, sidebraid, locs, afro, tousled, curtains, pixie, crownbraid, ringlets]


# ---- Beards ----


def chin(az, el):
    """The lower face, seen from inside the jaw."""
    c = Vector((0, -0.075, -0.045))
    a, e = math.radians(az), math.radians(el)
    d = Vector((math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)))
    skull(0, 0)
    q, _ = _cast(c, d)
    return (q if q and (q - c).length < 0.16 else c + d * 0.09), d


def beard():
    p = style("beard", 1100)
    r = Rand(31)
    # Its upper edge: under the lip, round the mouth, along the cheeks to the ears.
    top_ = curve([(0, -26), (12, -24), (20, -10), (27, 6), (38, 4), (55, 12), (75, 28), (92, 40)])

    def at(u, v):
        az = lerp(-92, 92, u)
        el = lerp(top_(abs(az)), -68, v)
        q, d = chin(az, el)
        full = smooth(v / 0.22) * (1 - 0.7 * smooth((v - 0.85) / 0.15)) * (1 - 0.75 * smooth((abs(az) - 55) / 37))
        t = 0.020 * full - 0.003 * (1 - smooth(v / 0.12)) - 0.003 * smooth((abs(az) - 84) / 8)
        t += 0.004 * full * math.sin(az * 0.42 + 2 * noise.noise(Vector((az * 0.06, v * 3, 0))))
        q = q + d * t
        q.y -= 0.022 * full * math.exp(-((az / 34) ** 2)) * smooth((v - 0.2) / 0.5)
        return q

    bm = away(grid(40, 12, at, closed=False, size=(0.35, 0.12)), Vector((0, -0.075, -0.03)))
    p.add(weigh(bm, "tail", 0), HAIR)
    for i in range(15):
        k = i / 14
        az = lerp(-62, 62, k)
        q0, d0 = chin(az, lerp(-26, -8, abs(k - 0.5) * 2))
        q1, d1 = chin(az * 0.9, -48)
        end = Vector((az / 62 * 0.050, -0.205 - 0.050 * math.cos(math.radians(az * 1.4)) + r(-0.01, 0.01), -0.118 + 0.040 * abs(az / 62)))
        lock(p, [tuple(q0 + d0 * 0.012), tuple(q1 + d1 * 0.020), tuple((q1 + d1 * 0.02).lerp(end, 0.55) + Vector((0, 0, -0.006))), tuple(end)], 0.034, 0.013, out=lambda q: Vector((q.x * 2, -0.05, -0.12)).normalized())
    return p


def mustache():
    p = style("mustache", 340)
    for side in (1, -1):
        for k, (y, long_, wide) in enumerate(((0.0, 1.0, 0.019), (0.0055, 0.82, 0.015))):
            pts = []
            for x, dy, off in ((0.003, -0.074, 0.004), (0.018, -0.076, 0.009), (0.036, -0.086, 0.010), (0.052, -0.098, 0.009), (0.064, -0.099, 0.012)):
                q, n = _face(side * x * long_, dy + y)
                pts.append(tuple(q + n * off))
            lock(p, pts, wide, 0.009, out=lambda q: Vector((q.x * 3, 0.1, -0.15)).normalized(), root=0.7)
    return p


def _face(x, y):
    skull(0, 0)
    q, n = _cast((x, y, -1), (0, 0, 1))
    return q, n
