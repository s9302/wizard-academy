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


STYLES = [short, long, ponytail, bun, spiky, curly, braids, mohawk]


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
