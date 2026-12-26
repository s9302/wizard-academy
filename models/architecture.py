# The castle kit: gothic windows, buttresses, turrets, spires, doors, columns.
# Run by build.sh. All in meters, y up, fronts facing +z.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh
from lib import pack
from lib.shapes import *

WALL = "wall:brick"
TRIM = "trim:rock"
SMOOTH = "trim:plain"
DARK = "dark:brick"
ROOF = "roof:roof"
LEAD = "iron:metal"
GOLD = "gold:metal"
IRON = "iron:metal"
WOOD = "wood:wood"
OAK = "darkwood:grain"


def slope_uv(bm):
    """Lays the pattern flat on every side of a roof or a many-sided tower:
    u level along it, v up its slope."""
    uv = bm.loops.layers.uv["uv"]
    own = bm.faces.layers.int["own"]
    bm.normal_update()
    for f in bm.faces:
        n = f.normal
        if abs(n.y) > 0.98:
            continue
        u = Vector((0, 1, 0)).cross(n).normalized()
        v = n.cross(u)
        f[own] = 1
        base = 0.0 if abs(n.y) < 0.05 else 0.13
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co.dot(u) + 3.7, loop.vert.co.dot(v) + base)
    return bm


def mould(path2d, profile, z=0.0, closed=False):
    """A molding that follows an opening's outline (given up the left, down
    the right); profile: (outward, toward you)."""
    path = [(x, y, z) for x, y in reversed(path2d)]
    ring = list(profile)
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    return sweep(ring, path, closed=closed, up=(0, 0, 1))


JAMB = [(-0.02, 0.0), (-0.02, 0.1), (0.05, 0.2), (0.12, 0.25), (0.2, 0.22), (0.25, 0.11), (0.28, 0.0)]


def scaled(profile, k, kz=None):
    kz = k if kz is None else kz
    return [(x * k, z * kz) for x, z in profile]


def crocket(size=0.12):
    """A little curled leaf, growing outward (+z) from y = 0."""
    return fix_normals(loft([
        [(-0.3 * size, 0, 0), (0.3 * size, 0, 0), (0.3 * size, 0.5 * size, 0), (-0.3 * size, 0.5 * size, 0)],
        [(-0.42 * size, 0.35 * size, 0.7 * size), (0.42 * size, 0.35 * size, 0.7 * size), (0.42 * size, 0.85 * size, 0.62 * size), (-0.42 * size, 0.85 * size, 0.62 * size)],
        [(-0.2 * size, 0.95 * size, 1.15 * size), (0.2 * size, 0.95 * size, 1.15 * size), (0.2 * size, 1.2 * size, 0.95 * size), (-0.2 * size, 1.2 * size, 0.95 * size)],
    ]))


def finial(h=0.7, mat=TRIM):
    """The stone flower on top of a spire."""
    p = Piece("finial", on=None, smooth=50)
    p.add(lathe([(0.10 * h, 0), (0.055 * h, 0.18 * h), (0.05 * h, 0.42 * h), (0.13 * h, 0.5 * h), (0.05 * h, 0.58 * h), (0.05 * h, 0.72 * h), (0.09 * h, 0.82 * h), (0.0, 1.0 * h)], 8, cap=False), mat)
    p.add(crocket(0.24 * h), mat + "+fine", *[rot("Y", 45 + a) @ move(0, 0.42 * h, 0.04 * h) for a in (0, 90, 180, 270)])
    return p


# ---- Windows (origin: middle of the sill, on the wall's face) ----


def light(w, spring, sharp=1.0, n=6, cx=0.0, y0=0.05, cusp=0.0):
    """One pane's opening: a lancet, its head cusped like a trefoil."""
    pts = pointed(w, spring, n, sharp, y0=y0, cx=cx)
    if cusp <= 0:
        return pts
    # Press two points into the arch, either side.
    top = arch_top(w, spring, sharp)
    out = []
    for x, y in pts:
        t = (y - spring) / max(1e-6, top - spring)
        if 0 < t < 0.98:
            pinch = math.exp(-(((t - 0.42) / 0.16) ** 2)) * cusp * w
            x += -math.copysign(pinch, x - cx)
        out.append((x, y))
    return out


def window(name, w, spring, lights, sharp=1.0, hood=True, frame=1.0, n=8, glass="glass"):
    p = Piece(name, on="wall", smooth=40)
    outline = pointed(w, spring, n, sharp)
    top = arch_top(w, spring, sharp)
    p.add(mould(outline, scaled(JAMB, frame)), TRIM)
    # The sill, sloping so rain runs off.
    s = w / 2 + 0.36 * frame
    p.add(transform(prism([(0, -0.24), (0.34, -0.24), (0.38, -0.2), (0.38, -0.12), (0.12, 0.03), (0, 0.03)], -s, s, bevel=0.015), rot("Y", -90)), TRIM)
    if hood:
        # A drip molding over the arch, ending on two carved stops.
        far = 0.32 * frame
        path = [(x, y) for x, y in pointed(w, spring, n, sharp, close=False)]
        path = [(path[0][0], spring - 0.25)] + path + [(path[-1][0], spring - 0.25)]
        p.add(mould(path, [(far, 0), (far, 0.24), (far + 0.05, 0.3), (far + 0.12, 0.26), (far + 0.13, 0)]), TRIM + "+fine")
        for s in (-1, 1):
            p.add(transform(ball(0.12, 0.14, 0.13, 7, 4), move(s * (w / 2 + far + 0.06), spring - 0.32, 0.18)), TRIM + "+fine")
    # The tracery: one stone plate with every pane cut out of it.
    bar = 0.1 * frame
    holes = []
    lw = (w - bar * (lights - 1) - 0.04) / lights
    low = spring - (0.2 if lights == 2 else 0.12) * w if lights > 1 else spring
    if lights == 1:
        holes.append(light(w - 0.1, spring, sharp, n, cusp=0.09))
    for i in range(lights if lights > 1 else 0):
        cx = (i - (lights - 1) / 2) * (lw + bar)
        holes.append(light(lw - 0.02, low, 1.0, 6, cx, cusp=0.1))
    head = low + 0.866 * lw  # the panes' points
    if lights == 2:
        # A quatrefoil over the pair, and a small dagger either side of it.
        r = w * 0.235
        cy = head + r * 0.86
        holes.append(foil(0, cy, r, 4, 6, phase=math.pi / 4))
    elif lights == 3:
        # Two foils over the panes' gaps, a big one over those.
        r = w * 0.135
        for s in (-1, 1):
            holes.append(foil(s * (lw + bar) / 2, head + r * 0.62, r, 4, 4, phase=math.pi / 4))
        big = w * 0.19
        holes.append(foil(0, head + r * 1.62 + big * 0.86, big, 6, 4, phase=math.pi / 6))
        for s in (-1, 1):
            holes.append(foil(s * (lw + bar) * 1.0, head + r * 0.95, r * 0.5, 3, 3, phase=math.pi / 2))
    p.add(prism(outline, 0.03, 0.13, holes, bevel=0.022, back=False), SMOOTH)
    if lights > 1:
        for i in range(lights - 1):
            x = (i - (lights - 2) / 2) * (lw + bar)
            p.add(transform(lathe([(0.075, 0.0), (0.075, 0.09), (0.045, 0.16), (0.045, low - 0.16), (0.08, low - 0.02), (0.08, low + 0.05)], 8), move(x, 0.03, 0.12)), SMOOTH + "+fine")
    # The glass, with its uv in meters from the sill's middle (its leading is
    # drawn by the game).
    sheet = pane(pointed(w - 0.02, spring, n, sharp))
    if glass == "stained":
        tint(sheet, w / 8)  # (glowBatch.ts wants to know how wide it is)
    p.add(sheet, f"glass:{glass}+glow")
    return p


def pane(outline, z=0.045):
    """A flat sheet of glass, facing +z."""
    bm = new()
    pts = ccw(outline)
    faces(bm, [(x, y, z) for x, y in pts], [tuple(range(len(pts)))])
    return bm


def lancet(name="lancet", w=0.62, spring=1.5, frame=0.62, sharp=1.0, sill=True):
    """A small plain window: a molded frame round one pane. (For turrets and
    dormers, where nobody sees more.)"""
    p = Piece(name, on="wall", smooth=40)
    outline = pointed(w, spring, 5, sharp)
    p.add(mould(outline, scaled([(-0.04, 0.0), (-0.04, 0.12), (0.12, 0.25), (0.26, 0.12), (0.28, 0.0)], frame)), TRIM)
    if sill:
        s = w / 2 + 0.34 * frame
        p.add(transform(prism([(0, -0.16), (0.24, -0.16), (0.26, -0.06), (0, 0.04)], -s, s), rot("Y", -90)), TRIM)
    p.add(pane(outline), "glass:glass+glow")
    return p


def rose(name="rose", r=3.2, petals=12, frame=1.0):
    """A great round window: petals round a flower, and a ring of quatrefoils."""
    p = Piece(name, on="wall", smooth=40)
    ring = circle(0, 0, r, petals * 4)
    p.add(mould(list(reversed(ring)), scaled([(-0.04, 0), (-0.04, 0.12), (0.06, 0.18), (0.1, 0.3), (0.22, 0.38), (0.36, 0.34), (0.42, 0.2), (0.52, 0.18), (0.55, 0)], frame), closed=True), TRIM)
    holes = [foil(0, 0, r * 0.2, 8, 3)]
    half = math.pi / petals
    for k in range(petals):
        a = TAU * k / petals
        c, s = math.cos(a), math.sin(a)
        r0, mid = r * 0.27, r * 0.565  # where a petal starts, and where it's widest
        thin, wide = r0 * math.tan(half) - 0.05, mid * math.tan(half) - 0.05
        shape = [(-thin, r0), (-wide, mid)] + [(-wide * math.cos(math.pi * i / 8), mid + wide * 1.15 * math.sin(math.pi * i / 8)) for i in range(1, 8)] + [(wide, mid), (thin, r0)]
        holes.append([(c * v - s * u, s * v + c * u) for u, v in shape])
        b = a + half
        holes.append(foil(math.cos(b) * r * 0.835, math.sin(b) * r * 0.835, r * 0.13, 4, 4, phase=b))
        holes.append(circle(math.cos(a) * r * 0.885, math.sin(a) * r * 0.885, r * 0.06, 8))
    p.add(prism(ring, 0.03, 0.17, holes, bevel=0.03, back=False), SMOOTH)
    p.add(transform(ball(0.05 * r, 0.05 * r, 0.1, 10, 6), move(0, 0, 0.16)), GOLD)
    p.add(pane(circle(0, 0, r - 0.01, petals * 2)), "glass:rose+glow")
    return p


def slit(name="slit"):
    """An arrow slit with a cross."""
    p = Piece(name, on="wall", smooth=40)
    cross = [(-0.07, 0), (-0.07, 0.75), (-0.28, 0.75), (-0.28, 0.93), (-0.07, 0.93), (-0.07, 1.6), (0.07, 1.6), (0.07, 0.93), (0.28, 0.93), (0.28, 0.75), (0.07, 0.75), (0.07, 0)]
    p.add(prism([(-0.42, -0.14), (0.42, -0.14), (0.42, 1.74), (-0.42, 1.74)], 0, 0.1, [cross], bevel=0.02, back=False), TRIM)
    p.add(prism(cross, 0, 0.02, back=False), "#141019:plain")
    return p


# ---- Buttresses and pinnacles ----


def pinnacle(name="pinnacle", w=0.62, shaft=1.1, spire=2.3, n=5):
    p = Piece(name, smooth=35)
    h = w / 2
    p.add(cube(w + 0.16, 0.14, w + 0.16, 0.03), TRIM)
    p.add(transform(cube(w, shaft, w, 0.04), move(0, 0.14, 0)), SMOOTH)
    # A gablet on each face, with a sunk trefoil panel.
    g0 = 0.14 + shaft * 0.62
    face = Piece("face", on=None)
    face.add(prism([(-h - 0.06, g0), (h + 0.06, g0), (0, g0 + w * 1.25)], h - 0.1, h + 0.07, [foil(0, g0 + w * 0.42, w * 0.2, 3, 3, phase=math.pi / 2)], bevel=0.018), TRIM)
    face.add(prism([(-w * 0.3, 0.3), (-w * 0.3, g0 - 0.05), (0, g0 + 0.1), (w * 0.3, g0 - 0.05), (w * 0.3, 0.3)], h, h + 0.02, back=False), "dark:plain")
    p.put(face, *[rot("Y", a) for a in (0, 90, 180, 270)])
    # The spire, with crockets up its corners.
    y0 = 0.14 + shaft
    p.add(slope_uv(lathe([(h * 1.36, y0), (0.05, y0 + spire)], 4, phase=math.pi / 4)), SMOOTH)
    spots = []
    for k in range(4):
        for i in range(n):
            t = (i + 0.7) / (n + 0.4)
            spots.append(rot("Y", 45 + 90 * k) @ move(0, y0 + spire * t - 0.05, h * 1.36 * (1 - t) + 0.05 * t - 0.02) @ scale(1.1 - 0.5 * t))
    p.add(crocket(0.17 * w / 0.62), TRIM + "+fine", *spots)
    p.put(finial(0.62 * w / 0.62), move(0, y0 + spire - 0.12, 0))
    return p


def buttress(name="buttress", h=14.0, w=1.0, deep=1.5, stages=3, top=True):
    """Steps back as it climbs, a sloping stone over each step."""
    p = Piece(name, on=["ground", "wall"], smooth=35)
    d = deep
    y = 0.0
    p.add(box(-w / 2 - 0.12, w / 2 + 0.12, 0, 0.7, 0, d + 0.12, 0.05), WALL)
    p.add(transform(prism([(0, 0.7), (d + 0.18, 0.7), (d + 0.18, 0.78), (d, 0.98), (0, 0.98)], -w / 2 - 0.18, w / 2 + 0.18, bevel=0.02), rot("Y", -90)), TRIM)
    y = 0.9
    for i in range(stages):
        y1 = h * (i + 1) / stages - (0.9 if i == stages - 1 and top else 0.35)
        last = i == stages - 1
        p.add(box(-w / 2, w / 2, y, y1, 0, d, 0.045), WALL)
        nd = 0.12 if last and not top else max(0.42, d - deep * 0.3)
        rise = (d - nd) * 1.35 + 0.08
        cap = [(0, y1), (d + 0.09, y1), (d + 0.09, y1 + 0.1), (nd, y1 + 0.1 + rise), (0, y1 + 0.1 + rise)]
        if not (last and top):
            p.add(transform(prism(cap, -w / 2 - 0.08, w / 2 + 0.08, bevel=0.025), rot("Y", -90)), TRIM)
        y = y1 + 0.1
        if not last:
            d = nd
    # A blind gothic panel on the front of the middle stage.
    if stages > 1:
        a, b = h / stages + 1.2, h * 2 / stages - 1.6
        if b - a > 0.8:
            p.add(transform(mould(pointed(w * 0.46, b - a, 5), [(0, 0), (0, 0.03), (0.05, 0.05), (0.08, 0.0)]), move(0, a, deep * 0.7)), TRIM + "+fine")
            p.add(prism([(x, y + a) for x, y in pointed(w * 0.46, b - a, 5)], deep * 0.7, deep * 0.7 + 0.012, back=False), "dark:rock+fine")
    if top:
        p.put(pinnacle(w=w * 0.7), move(0, y - 0.1, d - w * 0.36))
    return p


# ---- Towers and roofs ----


def merlon(w=0.8, h=1.0, d=0.45):
    """One tooth of a battlement, with a sloping cap. Its outer face is z = 0."""
    p = Piece("merlon", smooth=35)
    p.add(box(-w / 2, w / 2, 0, h, -d, 0, 0.03), WALL)
    c = 0.07
    p.add(transform(prism([(-d - c, h), (c, h), (c, h + 0.09), (-d / 2, h + 0.3), (-d - c, h + 0.09)], -w / 2 - c, w / 2 + c, bevel=0.015), rot("Y", -90)), TRIM)
    return p


def corbel(w=0.24, h=0.55, d=0.38):
    """A bracket holding up something wider than the wall. Top at y = 0."""
    curve = [(0, -h)] + [(d * (1 - math.cos(math.pi / 2 * i / 4)) * 0.92 + 0.02, -h + (h - 0.12) * math.sin(math.pi / 2 * i / 4)) for i in range(5)] + [(d, -0.1), (d, 0), (0, 0)]
    return transform(prism(curve, -w / 2, w / 2, bevel=0.012), rot("Y", -90))


def cone_roof(r, h, sides=8, flare=0.35, y0=0.0, mat=ROOF, curve=0.18):
    """A tall pointed roof that kicks out at the eaves. r: to the middle of a side."""
    prof = [(r + flare, y0 - 0.18), (r + flare * 0.92, y0 - 0.06), (r + flare * 0.3, y0 + flare * 1.0)]
    n = 5
    for i in range(1, n + 1):
        t = i / n
        prof.append(((r + flare * 0.3) * (1 - t) ** (1 + curve) if i < n else 0.03, y0 + flare + (h - flare) * t))
    return slope_uv(prismatic(prof, sides, cap=False))


def vane(h=1.6, flag=GOLD):
    """An iron weathervane: a rod, a ball, a swallow-tailed pennant."""
    p = Piece("vane", on=None, smooth=50)
    p.add(tube([(0, 0, 0), (0, h, 0)], 0.028, 6), IRON)
    p.add(transform(ball(0.13, seg=10, rings=6), move(0, h * 0.3, 0)), GOLD)
    p.add(transform(ball(0.06, seg=8, rings=5), move(0, h, 0)), GOLD)
    p.add(prism([(0.02, h * 0.6), (0.62, h * 0.66), (0.5, h * 0.74), (0.62, h * 0.82), (0.02, h * 0.9)], -0.012, 0.012), flag)
    return p


def ring_top(p, r, y, sides=8, wall=0.34, out=0.3, merlons=None):
    """Corbels and a battlement round a turret; r: to the middle of a side."""
    k = math.tan(math.pi / sides)
    side = 2 * (r + out) * k
    per = max(1, round(side / 0.62))
    brackets = []
    for s in range(sides):
        for i in range(per):
            x = ((i + 0.5) / per - 0.5) * 2 * r * k
            brackets.append(rot("Y", 360 * s / sides) @ move(x, y, r - 0.02))
    p.add(corbel(0.2, 0.5, out + 0.02), TRIM, *brackets)
    ro, ri = r + out, r + out - wall
    p.add(slope_uv(prismatic([(r - 0.05, y), (ro + 0.05, y), (ro + 0.05, y + 0.16), (ro, y + 0.2), (ro, y + 0.72), (ri, y + 0.72), (ri, y + 0.1), (0.02, y + 0.1)], sides, cap=False)), WALL)
    m = merlon(min(0.85, side * 0.62), 0.55, wall)
    p.put(m, *[rot("Y", 360 * s / sides) @ move(0, y + 0.72, ro) for s in range(sides)])


def turret(name="turret", r=1.75, h=24.0, roof=10.0, floors=(7.4, 14.2), lights_=((1, 9.2), (3, 9.2), (7, 9.2), (0, 16.4), (2, 16.4), (6, 16.4), (0, 3.0)), top=True, sides=8, foot=1.1):
    """An eight-sided stair turret from the ground up."""
    p = Piece(name, smooth=35)
    prof = [(r + 0.24, 0), (r + 0.24, foot)]
    p.add(slope_uv(prismatic(prof, sides, cap=False)), WALL)
    p.add(prismatic([(r + 0.3, foot), (r + 0.3, foot + 0.1), (r, foot + 0.36)], sides, cap=False), TRIM)
    p.add(slope_uv(prismatic([(r, foot + 0.3), (r, h)], sides, cap=False)), WALL)
    for y in floors:
        p.add(prismatic([(r - 0.01, y - 0.14), (r + 0.16, y), (r + 0.16, y + 0.12), (r - 0.01, y + 0.3)], sides, cap=False), TRIM)
    small = lancet()
    for s, y in lights_:
        p.put(small, rot("Y", 360 * s / sides) @ move(0, y, r))
    if top:
        ring_top(p, r, h, sides)
        p.add(cone_roof(r - 0.12, roof, sides, 0.12, h + 0.35), ROOF)
        p.put(finial(0.9, GOLD), move(0, h + roof + 0.2, 0))
    return p


def bartizan(name="bartizan", r=1.15, h=4.2, roof=5.6, sides=12):
    """A little round turret hung on a tower's corner. y = 0 is its floor;
    it hangs below that on stepped stone."""
    p = Piece(name, on=None, smooth=40)
    steps = [(0.05, -2.5), (0.22, -2.2), (0.2, -2.08), (0.46, -1.65), (0.43, -1.5), (0.72, -1.05), (0.69, -0.9), (0.98, -0.42), (0.95, -0.28), (r + 0.1, -0.02), (r + 0.1, 0.12), (r, 0.18)]
    p.add(lathe(steps, sides, cap=False, vfrom="y"), TRIM)
    p.add(lathe([(r, 0.15), (r, h)], sides, cap=False, vfrom="y"), WALL)
    p.add(lathe([(r - 0.02, h - 0.35), (r + 0.16, h - 0.1), (r + 0.16, h + 0.04), (r, h + 0.06)], sides, cap=False), TRIM)
    for a in (0, 90, 270):
        p.put(slit(), rot("Y", a) @ move(0, 1.3, r - 0.05) @ scale(0.8, 1, 1))
    p.add(slope_uv(lathe([(r + 0.42, h - 0.12), (r + 0.4, h), (r + 0.12, h + 0.42), ((r + 0.12) * 0.72, h + roof * 0.3), ((r + 0.12) * 0.4, h + roof * 0.62), (0.03, h + roof)], sides, cap=False)), ROOF)
    p.put(vane(1.1), move(0, h + roof - 0.1, 0))
    return p


def dormer(name="dormer", w=1.5, wall=1.7, deep=3.2):
    """A gabled window standing out of a roof's slope. Its face is z = 0, its
    foot y = 0; it runs back into the roof."""
    p = Piece(name, on=None, smooth=35)
    h = w / 2
    peak = wall + w * 0.85
    p.add(prism([(-h, -1.2), (h, -1.2), (h, wall), (0, peak), (-h, wall)], -0.35, 0, bevel=0.03), WALL)
    for s in (-1, 1):
        p.add(box(min(s * h, s * (h - 0.2)), max(s * h, s * (h - 0.2)), -1.2, wall, -deep, -0.3), WALL)
    run, rise = h + 0.28, (peak - wall) / h * (h + 0.28)
    for s in (-1, 1):
        bm = new()
        pts = [(0, peak + 0.12, 0.22), (s * run, peak + 0.12 - rise, 0.22), (s * run, peak + 0.12 - rise, -deep), (0, peak + 0.12, -deep)]
        low = [(x, y - 0.12, z) for x, y, z in pts]
        faces(bm, pts + low, [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2)])
        p.add(slope_uv(fix_normals(bm)), ROOF)
    p.add(tube([(0, peak + 0.14, 0.24), (0, peak + 0.14, -deep)], 0.07, 6), LEAD)
    p.put(finial(0.5, GOLD), move(0, peak + 0.12, 0.1))
    p.put(lancet(w=w * 0.52, spring=wall * 0.62, frame=0.6), move(0, 0.28, 0))
    return p


def spire(name, wx, wz, h, rise=2.6, dormers=True, flag=GOLD):
    """The great pointed roof of a square tower: steep, kicking out at the
    eaves, lead along its corners, a dormer on every side."""
    p = Piece(name, on=None, smooth=30)
    prof = [(1.1, -0.22), (1.095, -0.08), (0.94, rise * 0.42), (0.8, rise), (0.62, h * 0.33), (0.4, h * 0.56), (0.19, h * 0.79), (0.012, h)]
    rings = [[(sx * wx / 2 * k, y, sz * wz / 2 * k) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for k, y in prof]
    p.add(slope_uv(fix_normals(loft(rings))), ROOF)
    for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
        line = [(sx * wx / 2 * k, y + 0.03, sz * wz / 2 * k) for k, y in prof[1:]]
        p.add(tube(line, 0.09, 6), LEAD)
        spots = []
        for i in range(9):
            t = 0.2 + 0.72 * i / 8
            y = h * t
            k = next(lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])) for a, b in zip(prof, prof[1:]) if a[1] <= y <= b[1])
            spots.append(move(sx * wx / 2 * k, y, sz * wz / 2 * k) @ rot("Y", math.degrees(math.atan2(sx, sz))) @ scale(1.7))
        p.add(crocket(0.13), LEAD + "+fine", *spots)
    if dormers:
        d = dormer(w=1.6, wall=1.8, deep=3.0)
        y = rise * 0.95
        k = 0.8
        p.put(d, move(0, y, wz / 2 * k + 0.42), rot("Y", 180) @ move(0, y, wz / 2 * k + 0.42), rot("Y", 90) @ move(0, y, wx / 2 * k + 0.42), rot("Y", 270) @ move(0, y, wx / 2 * k + 0.42))
        s = dormer(w=0.9, wall=0.9, deep=1.6)
        y, k = h * 0.5, 0.46
        p.put(s, move(0, y, wz / 2 * k + 0.18), rot("Y", 180) @ move(0, y, wz / 2 * k + 0.18), rot("Y", 90) @ move(0, y, wx / 2 * k + 0.18), rot("Y", 270) @ move(0, y, wx / 2 * k + 0.18))
    p.put(vane(2.4, flag), move(0, h - 0.2, 0) @ scale(1.4))
    return p


def chimney(name="chimney", h=4.0, w=1.4, d=0.8, pots=3):
    p = Piece(name, on=None, smooth=35)
    p.add(box(-w / 2, w / 2, -2.5, h, -d / 2, d / 2, 0.03), "dark:brick")
    for y, o in ((h - 0.7, 0.06), (h - 0.3, 0.1), (h - 0.05, 0.16)):
        p.add(box(-w / 2 - o, w / 2 + o, y, y + 0.16, -d / 2 - o, d / 2 + o, 0.025), TRIM)
    for i in range(pots):
        x = ((i + 0.5) / pots - 0.5) * w
        p.add(transform(lathe([(0.17, 0), (0.13, 0.12), (0.12, 0.6), (0.16, 0.68), (0.15, 0.76), (0.09, 0.76), (0.09, 0.3)], 10, cap=False), move(x, h + 0.1, 0)), "#8a5a44:plain")
    return p


# ---- Columns ----


def pier(name="pier", h=7.2, r=0.36, leaves=True):
    """A column of four slim shafts round a core, on a molded base, with a
    leafy capital."""
    p = Piece(name, smooth=45)
    p.add(prismatic([(r * 1.62, 0), (r * 1.62, 0.22)], 8), TRIM)
    base = [(1.5, 0.22), (1.55, 0.3), (1.42, 0.38), (1.26, 0.42), (1.22, 0.5), (1.32, 0.56), (1.2, 0.64)]

    def section(k, extra=0.0):
        pts = []
        for i in range(32):
            a = TAU * i / 32
            d = r * 0.78
            for q in range(4):
                c = TAU * q / 4
                off = abs((a - c + math.pi) % TAU - math.pi)
                # A circle of radius .3 r standing at distance .74 r.
                s = (0.74 * r) * math.sin(off)
                if s < 0.3 * r and off < 1.2:
                    d = max(d, 0.74 * r * math.cos(off) + math.sqrt((0.3 * r) ** 2 - s * s))
            pts.append((math.sin(a) * (d * k + extra), math.cos(a) * (d * k + extra)))
        return pts

    p.add(lathe([(r * k, y) for k, y in base], 16, cap=False), TRIM)
    top = h - 0.62
    shaft = [[(x, y, z) for x, z in section(1)] for y in (0.6, top)]
    p.add(fix_normals(loft(shaft, caps=False)), "stone:rock")
    p.add(lathe([(r * 1.02, top - 0.08), (r * 1.2, top - 0.02), (r * 1.2, top + 0.05), (r * 1.02, top + 0.1)], 16, cap=False), TRIM)
    p.add(lathe([(r * 0.95, top), (r * 0.98, top + 0.2), (r * 1.25, top + 0.4), (r * 1.5, top + 0.46)], 16, cap=False), TRIM)
    if leaves:
        leaf = crocket(0.2)
        p.add(leaf, TRIM + "+fine", *[rot("Y", 45 * i) @ move(0, top + 0.12, r * 0.98) @ scale(1.1, 1.25, 0.9) for i in range(8)])
    p.add(prismatic([(r * 1.62, h - 0.17), (r * 1.7, h - 0.12), (r * 1.7, h)], 8), TRIM)
    return p


# ---- Long walls, in lengths that repeat ----


def parapet(name="parapet", w=2.0, corbels=True):
    """2 m of battlement on stepped brackets. y = 0 is the wall's top, z = 0
    its face; it stands out a little over it."""
    p = Piece(name, on=None, smooth=35)
    o = 0.32
    if corbels:
        p.add(corbel(0.26, 0.62, o), TRIM, move(-w / 4, -0.12, -0.02), move(w / 4, -0.12, -0.02))
        p.add(box(-w / 2, w / 2, -0.12, 0.06, -0.3, o + 0.05, 0.025), TRIM)
    p.add(box(-w / 2, w / 2, 0.06, 0.8, o - 0.42, o), WALL)
    m = merlon(w * 0.56, 0.72, 0.42)
    p.put(m, move(0, 0.8, o))
    sill = transform(prism([(o - 0.47, 0.8), (o + 0.05, 0.8), (o + 0.05, 0.86), (o - 0.21, 0.94), (o - 0.47, 0.86)], -w * 0.22 - 0.02, w * 0.22 + 0.02), rot("Y", -90))
    p.add(sill, TRIM + "+fine", move(-w / 2, 0, 0), move(w / 2, 0, 0))
    return p


def course(name, profile, w=4.0, mat=TRIM):
    """A length of molding along a wall (profile: height, out)."""
    p = Piece(name, on="wall", smooth=35)
    p.add(transform(prism([(o, y) for y, o in profile], -w / 2, w / 2), rot("Y", -90)), mat)
    return p


def plinth():
    p = course("plinth", [(0, 0), (0, 0.3), (0.95, 0.3), (0.95, 0)], mat=WALL)
    p.add(transform(prism([(0, 0.95), (0.36, 0.95), (0.36, 1.03), (0.0, 1.32)], -2, 2), rot("Y", -90)), TRIM)
    return p


def coping(name="coping", w=2.5, d=1.0):
    """The top of the garden wall: a sloping cap and one tooth."""
    p = Piece(name, on=None, smooth=35)
    p.add(transform(prism([(-d / 2 - 0.1, 0), (d / 2 + 0.1, 0), (d / 2 + 0.1, 0.1), (0, 0.24), (-d / 2 - 0.1, 0.1)], -w / 2, w / 2), rot("Y", -90)), TRIM)
    p.add(box(-0.6, 0.6, 0.0, 0.78, -d / 2, d / 2, 0.03), WALL)
    p.add(transform(prism([(-d / 2 - 0.08, 0.78), (d / 2 + 0.08, 0.78), (d / 2 + 0.08, 0.87), (0, 1.12), (-d / 2 - 0.08, 0.87)], -0.68, 0.68, bevel=0.02), rot("Y", -90)), TRIM)
    return p


# ---- The academy itself ----

NAVE = 11.6  # half the great roof's width, at its feet
NAVE_FOOT = 14.5
NAVE_TOP = 30.6


def colonnette(h, r=0.11):
    return lathe([(r * 1.7, 0), (r * 1.7, 0.1), (r * 1.3, 0.16), (r * 1.45, 0.22), (r, 0.28), (r, h - 0.42), (r * 1.25, h - 0.38), (r * 1.05, h - 0.33), (r * 1.2, h - 0.2), (r * 1.75, h - 0.1), (r * 1.75, h)], 10, cap=False)


def porch(name="porch", w=6.0, spring=3.95, sharp=0.7, floor=0.9, orders=4):
    """The great doorway: arch within arch, a crocketed gable over it."""
    p = Piece(name, smooth=40)
    top = arch_top(w, spring, sharp)
    # The wall's square opening, filled down to the pointed arch.
    arch = pointed(w, spring, 10, sharp, close=False)
    half = len(arch) // 2
    left = [(-w / 2 - 0.06, spring)] + arch[: half + 1] + [(0, top + 0.12), (-w / 2 - 0.06, top + 0.12)]
    for flip in (1, -1):
        p.add(transform(prism(left, -0.62, 0.05), scale(flip, 1, 1)), WALL)
    p.add(transform(mould(pointed(w, spring, 10, sharp, y0=floor), [(-0.02, 0), (-0.02, 0.1), (0.1, 0.16), (0.2, 0.1), (0.2, 0)]), move(0, 0, -0.62) @ rot("Y", 180)), TRIM)
    step, out = 0.36, 0.36
    for i in range(orders):
        ow = w + 2 * step * i
        z = out * i
        # Each order: a square corner with a roll molding, over a slim shaft.
        path = pointed(ow, spring + 0.28, 12, sharp + 0.004 * i, close=False)
        p.add(mould(path, [(-0.03, z), (-0.03, z + 0.12), (0.03, z + 0.2), (0.1, z + 0.22), (0.16, z + 0.16), (0.18, z + 0.24), (0.3, z + 0.34), (0.4, z + 0.36), (0.4, z)]), TRIM if i % 2 == 0 else SMOOTH)
        x = ow / 2 + 0.13
        for s in (-1, 1):
            p.add(transform(colonnette(spring + 0.28 - floor, 0.105), move(s * x, floor, z + 0.17)), SMOOTH)
            p.add(box(min(s * x, s * (x + 0.36)), max(s * x, s * (x + 0.36)), floor, spring + 0.28, z - 0.3, z + 0.2, 0.02), WALL)
    ow = w / 2 + step * orders + 0.1
    z = out * orders
    # Piers either side, each with a pinnacle.
    for s in (-1, 1):
        x = s * (ow + 0.38)
        p.add(box(x - 0.5, x + 0.5, 0, 1.0, 0, z + 0.4, 0.04), WALL)
        p.add(box(x - 0.56, x + 0.56, 1.0, 1.16, 0, z + 0.46, 0.04), TRIM)
        p.add(box(x - 0.42, x + 0.42, 1.16, 7.4, 0, z + 0.3, 0.04), WALL)
        p.add(box(x - 0.52, x + 0.52, 7.4, 7.56, 0, z + 0.4, 0.04), TRIM)
        p.add(transform(mould(pointed(0.4, 3.6, 6), [(0, 0), (0, 0.03), (0.06, 0.06), (0.1, 0)]), move(x, 1.7, z + 0.3)), TRIM + "+fine")
        p.add(prism([(x + a, 1.7 + b) for a, b in pointed(0.4, 3.6, 6)], z + 0.3, z + 0.312, back=False), "dark:rock+fine")
        p.put(pinnacle(w=0.74, shaft=1.3, spire=2.6), move(x, 7.5, z - 0.12))
    # The gable: steep, crockets up its slopes, a blind rose in its field.
    foot, peak = spring + 1.3, 12.6
    gw = ow + 0.05
    outer = pointed(2 * ow - 0.2, spring + 0.28, 12, sharp + 0.01, close=False)
    tri = [(gw, foot), (0, peak), (-gw, foot)]
    low = [(x, y) for x, y in outer if y > foot]
    p.add(prism(tri + low, z - 0.2, z + 0.02), WALL)
    ang = math.degrees(math.atan2(peak - foot, gw))
    cope = [(0.0, -0.32), (0.0, 0.12), (0.14, 0.2), (0.28, 0.12), (0.28, -0.32)]
    for s in (-1, 1):
        path = [(s * gw * 1.06, foot - 0.3, z), (0, peak + 0.02, z)]
        ring = [(o, h) for o, h in cope] + [cope[0]]
        p.add(sweep(ring if s > 0 else [(-o, h) for o, h in ring], path), TRIM)
        spots = []
        for i in range(8):
            t = (i + 0.6) / 8.4
            spots.append(move(s * gw * 1.06 * (1 - t) + s * 0.17, lerp(foot - 0.3, peak, t) + 0.2, z - 0.08) @ rot("Z", s * (ang - 90)) @ rot("X", -90) @ rot("Z", 0) @ scale(1.7))
        p.add(crocket(0.15), TRIM + "+fine", *spots)
    p.put(finial(1.5), move(0, peak + 0.25, z - 0.1))
    cy = arch_top(2 * ow - 0.2, spring + 0.28, sharp) + 1.15
    p.add(mould(list(reversed(circle(0, cy, 0.62, 20))), [(0, z), (0, z + 0.08), (0.07, z + 0.12), (0.14, z)], closed=True), TRIM)
    p.add(prism(circle(0, cy, 0.62, 20), z, z + 0.05, [foil(0, cy, 0.54, 5, 4, phase=math.pi / 2)], bevel=0.015, back=False), SMOOTH)
    p.add(prism(circle(0, cy, 0.6, 16), z, z + 0.022, back=False), "accent:plain")
    return p


def nave_gable(name="naveGable", rose_y=20.3, r=3.2):
    """The end wall of the great roof, with the rose window. y = 0 is the
    ground; it starts on top of the wall (14 m)."""
    p = Piece(name, on=None, smooth=35)
    y0 = NAVE_FOOT - 0.5
    k = NAVE / (NAVE_TOP - NAVE_FOOT)
    over = 0.75  # how far it stands above the slates
    peak = NAVE_TOP + over * 1.7
    side = (peak - y0) * k
    p.add(prism([(-side, y0), (side, y0), (0, peak)], -0.7, 0), WALL)
    ring = [(0.0, -0.78), (0.0, 0.1), (0.14, 0.2), (0.3, 0.12), (0.3, -0.8), (0.0, -0.78)]
    for s in (-1, 1):
        path = [(s * side, y0, 0), (0, peak, 0)]
        p.add(sweep(ring if s > 0 else [(-o, h) for o, h in ring], path), TRIM)
        ang = math.degrees(math.atan2(peak - y0, side))
        spots = []
        for i in range(12):
            t = 0.2 + 0.78 * i / 12
            spots.append(move(s * side * (1 - t) + s * 0.2, lerp(y0, peak, t) + 0.22, -0.3) @ rot("Z", s * (ang - 90)) @ rot("X", -90) @ scale(2.6))
        p.add(crocket(0.15), TRIM + "+fine", *spots)
    p.put(finial(2.2), move(0, peak + 0.2, -0.3))
    w = rose(r=r)
    p.put(w, move(0, rose_y, 0), move(0, rose_y, -0.7) @ rot("Y", 180))
    # A little lancet over the rose, and a band of stone under it.
    p.put(lancet(w=0.7), move(0, rose_y + r + 1.55, 0))
    p.add(transform(prism([(0, y0 + 0.1), (0.24, y0 + 0.1), (0.24, y0 + 0.22), (0, y0 + 0.5)], -9.2, 9.2), rot("Y", -90)), TRIM)
    return p


def west_gallery(name="gallery", n=9, w=1.02, h=2.5):
    """A row of small lit arches over the doors, on slim shafts."""
    p = Piece(name, on="wall", smooth=40)
    wide = n * w
    p.add(transform(prism([(0, -0.3), (0.3, -0.3), (0.36, -0.2), (0.36, -0.08), (0.1, 0.02), (0, 0.02)], -wide / 2 - 0.2, wide / 2 + 0.2, bevel=0.015), rot("Y", -90)), TRIM)
    p.add(transform(prism([(0, h + 0.02), (0.22, h + 0.02), (0.3, h + 0.12), (0.3, h + 0.24), (0, h + 0.44)], -wide / 2 - 0.2, wide / 2 + 0.2, bevel=0.015), rot("Y", -90)), TRIM)
    holes = [light(w - 0.2, h - 1.05, 1.0, 5, (i - (n - 1) / 2) * w, cusp=0.1) for i in range(n)]
    p.add(prism([(-wide / 2, 0), (wide / 2, 0), (wide / 2, h + 0.02), (-wide / 2, h + 0.02)], 0.03, 0.2, holes, bevel=0.025, back=False), SMOOTH)
    p.add(colonnette(h - 1.0, 0.055), SMOOTH + "+fine", *[move((i - n / 2) * w, 0, 0.24) for i in range(n + 1)])
    p.add(pane([(-wide / 2, 0), (wide / 2, 0), (wide / 2, h - 0.1), (-wide / 2, h - 0.1)]), "glass:glass+glow")
    return p


def plane(pts, thick=0.0):
    """One flat side of a roof: points in order round its edge."""
    bm = new()
    n = len(pts)
    if not thick:
        faces(bm, pts, [tuple(range(n))])
        return slope_uv(bm)
    a, b, c = (Vector(p) for p in pts[:3])
    d = (b - a).cross(c - b).normalized() * thick
    low = [tuple(Vector(p) - d) for p in pts]
    faces(bm, list(pts) + low, [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)])
    return slope_uv(fix_normals(bm))


def nave_roof(name="naveRoof", length=21.6, dormers=5):
    """The great steep roof (centered, running along z; y = 0 is the ground),
    slates outside, boards inside."""
    p = Piece(name, on=None, smooth=25)
    h = length / 2
    for s in (-1, 1):
        # It kicks out over the walls at its foot.
        a = [(s * (NAVE + 0.55), NAVE_FOOT - 0.32), (s * (NAVE - 0.9), NAVE_FOOT + 1.0), (0, NAVE_TOP)]
        for (x0, y0), (x1, y1) in zip(a, a[1:]):
            pts = [(x0, y0, h), (x0, y0, -h), (x1, y1, -h), (x1, y1, h)]
            p.add(plane(pts if s > 0 else pts[::-1]), ROOF)
        # Boards inside.
        ix, iy = NAVE - 0.6, NAVE_FOOT - 0.1
        pts = [(s * ix, iy, -h), (s * ix, iy, h), (0, NAVE_TOP - 0.45, h), (0, NAVE_TOP - 0.45, -h)]
        p.add(plane(pts if s > 0 else pts[::-1]), "wood:wood")
        p.add(tube([(s * (NAVE + 0.55), NAVE_FOOT - 0.36, h), (s * (NAVE + 0.55), NAVE_FOOT - 0.36, -h)], 0.12, 6), LEAD)
        slope = (NAVE_TOP - NAVE_FOOT) / NAVE
        d = dormer(w=1.15, wall=1.1, deep=1.9)
        for i in range(dormers):
            z = ((i + 0.5) / dormers - 0.5) * length
            y = NAVE_FOOT + 7.2
            x = NAVE - (y - NAVE_FOOT) / slope
            p.put(d, move(s * (x + 0.32), y, z) @ rot("Y", 90 * s))
    p.add(tube([(0, NAVE_TOP + 0.06, h), (0, NAVE_TOP + 0.06, -h)], 0.16, 8), LEAD)
    # A crest of iron leaves along the ridge.
    n = int(length / 0.9)
    p.add(prism([(-0.05, 0), (-0.26, 0.24), (-0.05, 0.3), (0, 0.62), (0.05, 0.3), (0.26, 0.24), (0.05, 0)], -0.02, 0.02), LEAD + "+fine", *[move(0, NAVE_TOP + 0.18, ((i + 0.5) / n - 0.5) * length) @ rot("Y", 90) for i in range(n)])
    return p


WING_IN, WING_OUT = NAVE, 29.4
PITCH = 0.95


def wing_roof(name="wingRoof", half=10.1, eave=14.9, out=WING_OUT, dormers=(15.65, 21.2, 26.7), chimneys=((24.0, 1.6),)):
    """The roof over one side of the academy (the east; mirrored for the
    west), meeting the great roof. x and y are the academy's own, z is from
    its ridge."""
    p = Piece(name, on=None, smooth=25)
    top = eave + half * PITCH
    slope = (NAVE_TOP - NAVE_FOOT) / NAVE

    def nave_x(y):
        return max(0.0, NAVE - (y - NAVE_FOOT) / slope)

    for s in (1, -1):
        a = nave_x(eave) - 0.05
        pts = [(a, eave, s * half), (out, eave, s * half), (out, top, 0), (nave_x(top) - 0.05, top, 0)]
        p.add(plane(pts if s > 0 else pts[::-1]), ROOF)
        # The valley where the two roofs meet.
        p.add(tube([(a, eave + 0.05, s * half), (nave_x(top), top + 0.02, 0)], 0.13, 5), LEAD)
        p.add(tube([(a, eave, s * (half + 0.05)), (out, eave, s * (half + 0.05))], 0.12, 6), LEAD)
    p.add(tube([(nave_x(top), top + 0.05, 0), (out - 0.2, top + 0.05, 0)], 0.15, 8), LEAD)
    # The gable at its outer end.
    over = 0.55
    p.add(transform(prism([(-half - over / PITCH, eave - 0.3), (half + over / PITCH, eave - 0.3), (0, top + over)], -0.5, 0.0), move(out + 0.35, 0, 0) @ rot("Y", 90)), WALL)
    ring = [(0.0, -0.58), (0.0, 0.08), (0.1, 0.16), (0.24, 0.1), (0.24, -0.6), (0.0, -0.58)]
    for s in (-1, 1):
        path = [(s * (half + over / PITCH), eave - 0.3, 0), (0, top + over, 0)]
        p.add(transform(sweep(ring if s > 0 else [(-o, h) for o, h in ring], path), move(out + 0.35, 0, 0) @ rot("Y", 90)), TRIM)
    p.put(finial(1.3), move(out + 0.1, top + over + 0.1, 0))
    p.put(window("w", 1.3, 2.2, 2, frame=0.8), move(out + 0.35, eave + 2.4, 0) @ rot("Y", 90))
    d = dormer(w=1.7, wall=1.75, deep=3.4)
    for x in dormers:
        y = eave + 1.5
        p.put(d, move(x, y, half - (y - eave) / PITCH + 0.42))
    for x, z in chimneys:
        p.put(chimney(h=3.0), move(x, top - abs(z) * PITCH + 0.4, z))
    return p


def crossing(name="crossing", w=8.4, y0=14.0, wall=33.0, h=23.0):
    """The tower over the middle: tall lit windows, corner turrets, a spire."""
    p = Piece(name, on=None, smooth=30)
    q = w / 2
    p.add(box(-q, q, y0, wall, -q, q, 0.04), WALL)
    ring = [(0, 0), (0.16, 0.1), (0.16, 0.24), (0, 0.44), (0, 0)]
    loop = [(q, 0, q), (q, 0, -q), (-q, 0, -q), (-q, 0, q)]
    for y in (24.2, wall - 0.35):
        p.add(transform(sweep([(o, a) for o, a in ring], [(x, y, z) for x, _, z in loop], closed=True, up=(0, 1, 0)), move()), TRIM)
    big = window("w", 1.7, 3.9, 2, frame=0.9)
    small = lancet(w=0.9, spring=1.9, frame=0.7)
    for a in (0, 90, 180, 270):
        p.put(big, rot("Y", a) @ move(-1.65, 25.4, q), rot("Y", a) @ move(1.65, 25.4, q))
        p.put(small, rot("Y", a) @ move(-1.9, 20.6, q), rot("Y", a) @ move(1.9, 20.6, q))
    # Battlements between the corners.
    b = parapet(w=1.7)
    for a in (0, 90, 180, 270):
        p.put(b, *[rot("Y", a) @ move(x, wall, q) for x in (-1.7, 0, 1.7)])
    # Corner turrets, corbelled out.
    t = Piece("t", on=None, smooth=35)
    t.add(prismatic([(0.1, 26.5), (0.35, 27.0), (0.33, 27.1), (0.75, 27.9), (0.72, 28.05), (1.02, 28.7), (1.02, 28.85)], 8, cap=False), TRIM)
    t.add(slope_uv(prismatic([(0.95, 28.8), (0.95, 35.4)], 8, cap=False)), WALL)
    t.add(prismatic([(0.94, 35.1), (1.12, 35.35), (1.12, 35.5), (0.94, 35.55)], 8, cap=False), TRIM)
    t.add(cone_roof(0.95, 5.4, 8, 0.22, 35.5), ROOF)
    t.put(slit(), *[rot("Y", a) @ move(0, 32.2, 0.94) @ scale(0.8, 1, 1) for a in (0, 90, 180, 270)])
    t.put(finial(0.8, GOLD), move(0, 40.8, 0))
    p.put(t, *[move(sx * q, 0, sz * q) for sx in (-1, 1) for sz in (-1, 1)])
    # The spire: eight sides.
    p.add(cone_roof(q - 0.25, h, 8, 0.2, wall + 0.1, curve=0.1), ROOF)
    d = dormer(w=1.3, wall=1.5, deep=2.2)
    for a in (0, 90, 180, 270):
        p.put(d, rot("Y", a) @ move(0, wall + 2.6, q - 0.62))
    s = dormer(w=0.7, wall=0.8, deep=1.2)
    for a in (45, 135, 225, 315):
        p.put(s, rot("Y", a) @ move(0, wall + 9.5, q - 2.05))
    p.put(vane(2.6), move(0, wall + h - 0.2, 0) @ scale(1.5))
    return p


def truss(name="truss"):
    """One frame of the great hall's timber roof (y = 0 is the ground)."""
    p = Piece(name, on=None, smooth=35)
    t = 0.24
    foot, top = NAVE_FOOT - 0.1, NAVE_TOP - 0.5
    k = (NAVE - 0.6) / (top - foot)
    OAK2 = "darkwood:grain"
    for s in (-1, 1):
        def at(x, y):
            return (s * x, y, 0)

        # The rafter against the boards, the beam that juts from the wall, a
        # post on its end, and curved braces.
        def beam(a, b, w=0.34, d=0.4):
            a, b = Vector(a), Vector(b)
            v = (b - a)
            m = Matrix.Translation((a + b) / 2) @ v.to_track_quat("Y", "Z").to_matrix().to_4x4()
            p.add(transform(box(-w / 2, w / 2, -v.length / 2, v.length / 2, -d / 2, d / 2, 0.03), m), OAK2)

        beam(at((top - foot) * k - 0.12, foot), at(0, top - 0.12))
        beam(at((top - foot) * k, foot + 0.25), at(6.6, foot + 0.25), 0.4, 0.42)
        beam(at(6.7, foot - 0.35), at(6.7, foot + (NAVE - 0.6 - 6.7) / k - 0.1), 0.34, 0.36)
        beam(at(10.9, foot - 3.6), at(10.9, foot + 0.2), 0.34, 0.36)
        # From the wall post's foot, curving up under the beam.
        p.add(tube([(s * (10.8 - 3.5 * (1 - math.cos(math.radians(a)))), foot - 3.4 + 3.5 * math.sin(math.radians(a)), 0) for a in range(0, 91, 15)], 0.15, 6), OAK2)
        # The great arch, from the posts up to the collar.
        y1 = foot + 8.6
        pts = [(s * 6.7 * math.cos(math.radians(a)), foot + 0.6 + (y1 - foot - 0.6) * math.sin(math.radians(a)), 0) for a in range(0, 91, 15)]
        p.add(tube(pts, 0.17, 6), OAK2)
        # Carved pendants under the posts.
        p.add(transform(lathe([(0, -0.85), (0.07, -0.8), (0.16, -0.62), (0.08, -0.5), (0.2, -0.36), (0.22, -0.2), (0.17, 0)], 8, cap=False), move(s * 6.7, foot - 0.3, 0)), OAK2)
        p.add(transform(ball(0.1, seg=8, rings=5), move(s * 6.7, foot - 1.2, 0)), GOLD)
    y1 = foot + 8.7
    half = (top - y1) * k
    p.add(box(-half + 0.1, half - 0.1, y1, y1 + 0.42, -0.2, 0.2, 0.03), OAK2)
    p.add(box(-0.17, 0.17, y1 + 0.4, top - 0.1, -0.17, 0.17, 0.03), OAK2)
    return p


def balustrade(name="balustrade", w=1.2, h=1.0, mat="trim"):
    """1.2 m of carved stone railing (centered on z = 0)."""
    p = Piece(name, smooth=45)
    p.add(box(-w / 2, w / 2, 0, 0.14, -0.13, 0.13, 0.02), f"{mat}:rock")
    p.add(transform(prism([(-0.13, h - 0.14), (0.13, h - 0.14), (0.15, h - 0.08), (0.1, h), (-0.1, h), (-0.15, h - 0.08)], -w / 2, w / 2), rot("Y", -90)), f"{mat}:rock")
    b = lathe([(0.075, 0.14), (0.075, 0.2), (0.045, 0.25), (0.08, 0.4), (0.085, 0.47), (0.04, 0.64), (0.06, 0.7), (0.045, 0.76), (0.075, h - 0.14)], 8, cap=False)
    n = 4
    p.add(b, f"{mat}:plain", *[move(((i + 0.5) / n - 0.5) * w, 0, 0) for i in range(n)])
    return p


TOWER_W, TOWER_D = 11.0, 12.0  # a house tower, across and front to back
FLOOR1, FLOOR2, TOWER_TOP = 15.0, 20.0, 25.5


def house_tower(name="houseTower", more=0.0):
    """Everything on the outside of a house tower but its plain walls (the
    level's blocks). Its door faces +z, the academy is at -x. more: another
    floor on top, this high."""
    top_y = TOWER_TOP + more
    beds = (FLOOR2, FLOOR2 + more) if more else (FLOOR2,)
    p = Piece(name, on=None, smooth=32)
    hx, hz = TOWER_W / 2, TOWER_D / 2
    p.block.append(box(-hx, hx, 0, top_y, -hz, hz))
    loop = [(hx, 0, hz), (hx, 0, -hz), (-hx, 0, -hz), (-hx, 0, hz)]

    def ring(y, profile, mat=TRIM, shift=0.0):
        pr = [(o, a) for a, o in profile]
        p.add(sweep(pr + [pr[0]], [(x + math.copysign(shift, x), y, z + math.copysign(shift, z)) for x, _, z in loop], closed=True, up=(0, 1, 0)), mat)

    def apron(y, profile, mat=TRIM):
        """A ring that stops where the academy's own walls begin (what's
        behind them is its rooms)."""
        path = [(-hx, y, 3.6), (-hx, y, hz), (hx, y, hz), (hx, y, -hz), (-hx + 0.5, y, -hz)]
        pr = [(o, a) for a, o in profile]
        p.add(sweep(pr + [pr[0]], path, up=(0, 1, 0)), mat)

    apron(0, [(0, 0), (0, 0.42), (1.5, 0.3), (1.5, 0)], WALL)
    apron(1.5, [(0, 0), (0, 0.36), (0.1, 0.36), (0.42, 0.0)])
    band = [(0, 0), (0.12, 0.17), (0.26, 0.17), (0.48, 0)]
    apron(7.8, band)
    for y in (FLOOR1 - 0.6, *[b - 0.35 for b in beds]):
        ring(y, band)
    # Broad pilasters clasping the corners, stepping in twice.
    for sx in (-1, 1):
        for sz in (-1, 1):
            for y0, y1, o in ((0, 8.0, 0.5), (8.0, 14.2, 0.32), (14.2, 18.6, 0.18)):
                if sx < 0 and sz < 0 and y0 < 14:
                    continue  # (inside the academy)
                x, z = sx * (hx + o - 0.95), sz * (hz + o - 0.95)
                if y0 < 14:
                    p.add(box(x - 0.95, x + 0.95, y0, y1, z - 0.95, z + 0.95, 0.05), WALL)
                else:  # (its ends are buried in other stone: rings between keep its middle from going dark with them)
                    p.add(slope_uv(prismatic([(0.95, y0), (0.95, y0 + 0.9), (0.95, y1 - 1.3), (0.95, y1)], 4, cap=False)), WALL, move(x, 0, z))
                p.add(transform(prismatic([(1.0, -0.02), (1.0, 0.1), (0.55, 0.75)], 4, cap=False), move(x, y1, z)), TRIM)
    # Windows: tall ones outside, a pair either side of the arch upstairs.
    tall = window("w", 1.5, 2.5, 2, frame=0.85)
    small = lancet(w=0.95, spring=1.75, frame=0.7)
    for y in (3.6, 9.2, FLOOR1 + 1.0, *[b + 0.7 for b in beds]):
        p.put(tall, rot("Y", 90) @ move(0, y, hx))
    for y in (9.2, FLOOR1 + 1.0, *[b + 0.7 for b in beds]):
        p.put(tall if y < 15 else small, rot("Y", 180) @ move(0, y, hz))
    for s in (-1, 1):
        for b in beds:
            p.put(small, move(s * 3.2, b + 0.9, hz), rot("Y", 90) @ move(s * 3.4, b + 0.9, hx), rot("Y", 180) @ move(s * 3.0, b + 0.9, hz))
        p.put(slit(), move(s * 3.0, 9.6, hz), rot("Y", 90) @ move(s * 3.4, 10, hx), rot("Y", 90) @ move(s * 3.4, 4.2, hx))
    p.put(window("w", 1.9, 2.6, 2), move(0, 8.6, hz))
    # The balcony's brackets and rails.
    p.add(corbel(0.42, 1.5, 1.9), TRIM, *[move(x, FLOOR1 - 0.3, hz) for x in (-2, 0, 2)])
    p.add(box(-2.55, 2.55, FLOOR1 - 0.32, FLOOR1 - 0.02, hz, hz + 2.75, 0.05), TRIM)
    rail = balustrade(w=1.25)
    p.put(rail, *[move(s * 2.35, FLOOR1, hz + 0.68 + 1.25 * i) @ rot("Y", 90) for s in (-1, 1) for i in range(2)])
    for s in (-1, 1):
        p.add(transform(cube(0.36, 1.2, 0.36, 0.03), move(s * 2.35, FLOOR1, hz + 2.55)), TRIM)
        p.add(transform(ball(0.17, seg=10, rings=6), move(s * 2.35, FLOOR1 + 1.33, hz + 2.55)), GOLD)
    # The top: brackets, battlements, corner turrets, the great roof.
    b = parapet(w=1.78)
    for a, half_, q in ((0, hx, hz), (180, hx, hz), (90, hz, hx), (270, hz, hx)):
        k = 5
        w = (2 * half_ - 1.7) / k
        p.put(b, *[rot("Y", a) @ move(((i + 0.5) / k - 0.5) * k * w, top_y + 0.45, q) @ scale(w / 1.78, 1, 1) for i in range(k)])
    t = bartizan(h=4.6, roof=6.0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.put(t, move(sx * (hx - 0.1), FLOOR2 + more + 2.0, sz * (hz - 0.1)) @ rot("Y", math.degrees(math.atan2(sx, sz))))
    p.put(spire("s", TOWER_W - 1.4, TOWER_D - 1.4, 17.0, flag="accent:plain"), move(0, top_y + 0.75, 0))
    # The rooms (and the solid stone under them): the walls are .5 thick.
    p.hollow((-hx + 0.5, -1, -hz + 0.5), (hx - 0.5, top_y, hz - 0.5))
    # The arch from the balcony into the common room.
    dw, dh = 3.4, 3.8
    spring = 1.75
    top = arch_top(dw, spring, 0.72)
    arch = pointed(dw, spring, 9, 0.72, close=False)
    half = len(arch) // 2
    left = [(-dw / 2 - 0.05, spring)] + arch[: half + 1] + [(0, dh + 0.05), (-dw / 2 - 0.05, dh + 0.05)]
    for flip in (1, -1):
        p.add(transform(prism(left, -0.52, 0.04), move(0, FLOOR1, hz) @ scale(flip, 1, 1)), WALL)
    p.add(transform(mould(pointed(dw, spring, 9, 0.72), scaled(JAMB, 1.15)), move(0, FLOOR1, hz)), TRIM)
    p.add(transform(mould(pointed(dw, spring, 9, 0.72, close=False), [(0.36, 0), (0.36, 0.22), (0.44, 0.3), (0.56, 0.24), (0.58, 0)]), move(0, FLOOR1, hz)), "accent:plain")
    return p


def plank_door(w, spring, sharp, thick=0.12, n=8, hinges=2):
    """A pointed door of boards with iron straps, standing at x = 0..w."""
    p = Piece("door", on=None, smooth=35)
    outline = [(x + w / 2, y) for x, y in pointed(w, spring, n, sharp)]
    p.add(prism(outline, -thick / 2, thick / 2, bevel=0.015), "wood:wood")
    top = arch_top(w, spring, sharp)
    for s in (-1, 1):
        for i in range(hinges):
            y = spring * (0.16 + 0.68 * i / max(1, hinges - 1))
            z = s * (thick / 2 + 0.012)
            p.add(box(0.02, w * 0.86, y - 0.045, y + 0.045, z - 0.014, z + 0.014, 0.01), IRON)
            for q in (0.2, 0.42, 0.64):
                p.add(transform(ball(0.03, seg=6, rings=4), move(w * q, y, z + s * 0.012)), IRON + "+fine")
            p.add(transform(ball(0.07, 0.09, 0.02, 8, 5), move(w * 0.87, y, z)), IRON)
        ring = [(0.09 * math.cos(a), 0.09 * math.sin(a), 0) for a in (TAU * i / 12 for i in range(13))]
        p.add(transform(tube(ring, 0.014, 5), move(w * 0.84, spring * 0.5, s * (thick / 2 + 0.05))), IRON)
        p.add(transform(ball(0.045, 0.045, 0.03, 8, 5), move(w * 0.84, spring * 0.5 + 0.09, s * (thick / 2 + 0.02))), IRON)
    return p


def tower_door(name="towerDoor", w=2.0, spring=1.9):
    """A closed door in a molded stone arch (on a wall)."""
    p = Piece(name, on=["ground", "wall"], smooth=35)
    p.add(mould(pointed(w, spring, 8, 0.8), scaled(JAMB, 1.2)), TRIM)
    p.add(mould(pointed(w, spring, 8, 0.8, close=False), [(0.4, 0), (0.4, 0.26), (0.48, 0.34), (0.6, 0.28), (0.62, 0)]), "accent:plain")
    # Two leaves share the arch: each is half of it.
    half = [(x, y) for x, y in pointed(w, spring, 8, 0.8) if x <= 1e-6]
    p.add(prism(half + [(0, 0)], 0.0, 0.07), "wood:wood")
    p.add(prism([(-x, y) for x, y in half] + [(0, 0)], 0.0, 0.07), "wood:wood")
    p.add(box(-0.02, 0.02, 0, arch_top(w, spring, 0.8) - 0.03, 0.07, 0.095), OAK)
    for s in (-1, 1):
        for y in (0.4, spring - 0.15):
            p.add(box(min(s * 0.12, s * w * 0.48), max(s * 0.12, s * w * 0.48), y - 0.045, y + 0.045, 0.07, 0.1, 0.01), IRON)
        ring = [(0.08 * math.cos(a), 0.08 * math.sin(a), 0) for a in (TAU * i / 12 for i in range(13))]
        p.add(transform(tube(ring, 0.014, 5), move(s * 0.16, spring * 0.52, 0.12)), IRON)
    p.add(box(-w / 2 - 0.3, w / 2 + 0.3, 0, 0.1, 0, 0.5, 0.03), TRIM)
    return p


def gate_arch(name="gateArch", w=2.8, spring=2.1, d=0.6):
    """A free-standing stone archway with a little gable."""
    p = Piece(name, smooth=38)
    side = w / 2
    peak = 5.2
    outer = [(-side - 0.62, 0), (-side - 0.62, 3.6), (0, peak), (side + 0.62, 3.6), (side + 0.62, 0), (side, 0)]
    arch = list(reversed(pointed(w, spring, 9, 0.75)))
    p.add(prism(outer + arch[1:-1] + [(-side, 0)], -d / 2, d / 2, bevel=0.03), WALL)
    for f in (0, 180):
        p.add(transform(mould(pointed(w, spring, 9, 0.75), scaled(JAMB, 0.9)), rot("Y", f) @ move(0, 0, d / 2)), TRIM)
        p.add(transform(prism(circle(0, 0, 0.3, 16), 0, 0.05, [foil(0, 0, 0.25, 4, 4)], bevel=0.012, back=False), rot("Y", f) @ move(0, 4.42, d / 2)), TRIM)
    for s in (-1, 1):
        x = s * (side + 0.42)
        p.add(box(x - 0.36, x + 0.36, 0, 0.5, -d / 2 - 0.2, d / 2 + 0.2, 0.04), WALL)
        p.add(box(x - 0.4, x + 0.4, 0.5, 0.62, -d / 2 - 0.24, d / 2 + 0.24, 0.03), TRIM)
        p.put(pinnacle(w=0.5, shaft=0.8, spire=1.5), move(s * (side + 0.42), 3.55, 0))
    ring = [(0.0, -d / 2 - 0.08), (0.0, d / 2 + 0.08), (0.1, d / 2 + 0.12), (0.2, d / 2 + 0.04), (0.2, -d / 2 - 0.04), (0.1, -d / 2 - 0.12), (0.0, -d / 2 - 0.08)]
    for s in (-1, 1):
        path = [(s * (side + 0.7), 3.55, 0), (0, peak, 0)]
        p.add(sweep(ring if s > 0 else [(-o, h) for o, h in ring], path), "accent:plain")
    p.put(finial(0.9), move(0, peak + 0.1, 0))
    return p


PORTAL_W, PORTAL_H = 3.6, 4.6


def portal_arch(name="portalArch"):
    """The stone ring round a portal: carved blocks, glowing runes, a column
    either side. y = 0 is the top of its step; the way in faces +z."""
    p = Piece(name, smooth=35)
    w, h = PORTAL_W, PORTAL_H
    r = w / 2
    spring = h - r
    d0, d1 = -0.42, 0.42
    # Blocks round the arch, every other one standing proud.
    n = 11
    for i in range(n):
        a0, a1 = 180 - 180 * i / n + 0.35, 180 - 180 * (i + 1) / n - 0.35
        proud = 0.07 if i % 2 == 0 else 0.0
        key = i == n // 2
        ro = r + (0.95 if key else 0.74 + proud)
        a0, a1 = (a0 - 0.7, a1 + 0.7)
        pts = arc(0, spring, ro, a1, a0, 3) + arc(0, spring, r, a0, a1, 3)
        p.add(prism(pts, d0 - proud - (0.06 if key else 0), d1 + proud + (0.06 if key else 0), bevel=0.035), TRIM if key else "stone:rock")
    for s in (-1, 1):
        # The legs: courses of stone.
        y = 0.0
        for i, hh in enumerate((0.7, 0.68, 0.72, spring - 2.1)):
            proud = 0.07 if i % 2 else 0.0
            p.add(box(min(s * r, s * (r + 0.74 + proud)), max(s * r, s * (r + 0.74 + proud)), y + 0.008, y + hh - 0.008, d0 - proud, d1 + proud, 0.035), "stone:rock")
            y += hh
        # A slim column in front of each, holding the hood.
        x = s * (r + 0.42)
        p.add(transform(colonnette(spring + 0.05, 0.13), move(x, 0, d1 + 0.26)), TRIM)
        p.add(box(x - 0.28, x + 0.28, spring + 0.03, spring + 0.2, d1 - 0.1, d1 + 0.54, 0.03), TRIM)
    hood = [(x, y) for x, y in arc(0, spring + 0.2, r + 0.2, 180, 0, 18)]
    p.add(mould(hood, [(0, d1), (0, d1 + 0.34), (0.08, d1 + 0.46), (0.2, d1 + 0.5), (0.34, d1 + 0.42), (0.4, d1 + 0.28), (0.44, d1)]), TRIM)
    # Runes cut into the hood's face, glowing in the portal's color.
    marks = [
        [(-0.05, -0.12), (-0.05, 0.12), (0.06, 0.03)], [(0, -0.12), (0, 0.12)], [(-0.06, -0.12), (0.06, 0.12)], [(-0.06, 0.1), (0, -0.02), (0.06, 0.1)],
        [(0.05, -0.12), (-0.05, 0.0), (0.05, 0.12)], [(-0.06, -0.1), (0.0, 0.12), (0.06, -0.1)],
    ]
    for i in range(12):
        a = 172 - 164 * i / 11
        mark = marks[i % len(marks)]
        c = (math.cos(math.radians(a)) * (r + 0.38), spring + 0.2 + math.sin(math.radians(a)) * (r + 0.38))
        p.add(tube([(x, y, 0) for x, y in mark], 0.017, 4), "glow:plain+glow", move(c[0], c[1], d1 + 0.485) @ rot("Z", a - 90))
    # A gem on the keystone, in claws.
    gem = lathe([(0, -0.3), (0.2, 0.0), (0.13, 0.17), (0, 0.24)], 6, cap=False)
    top = spring + r + 0.95
    p.add(gem, "glow:plain+glow", move(0, top + 0.3, 0) @ scale(1.15))
    p.add(crocket(0.3), GOLD, *[rot("Y", 90 * i + 45) @ move(0, top - 0.02, 0.06) for i in range(4)])
    # The dark behind it.
    def slab(q):
        return [(-r - q, 0)] + list(reversed(arc(0, spring, r + q, 0, 180, 16))) + [(r + q, 0)]

    p.add(pane(slab(0.1), d0 - 0.09), "#241c3a:rock")
    p.add(prism(slab(0.44), d0 - 0.36, d0 - 0.1, bevel=0.03), WALL)
    # Its back: a sunk arch with a ring of stone round a great star.
    f = rot("Y", 180) @ move(0, 0, 0.36 - d0)
    p.add(transform(mould(list(reversed(slab(0.02)))[1:-1], [(0, 0), (0, 0.1), (0.08, 0.16), (0.2, 0.12), (0.26, 0)]), f), TRIM)
    p.add(transform(mould(circle(0, spring - 0.05, 1.05, 28), [(0, 0), (0, 0.06), (0.08, 0.12), (0.18, 0.09), (0.22, 0)], closed=True), f), TRIM)
    star = [(math.sin(TAU * i / 16) * (0.98 if i % 4 == 0 else 0.62 if i % 2 == 0 else 0.3), spring - 0.05 + math.cos(TAU * i / 16) * (0.98 if i % 4 == 0 else 0.62 if i % 2 == 0 else 0.3)) for i in range(16)]
    p.add(transform(prism(star, 0, 0.07, bevel=0.02, back=False), f), "accent:rock")
    return p


def wall_pier(name="wallPier", h=4.0):
    """A stout buttress on the garden wall, with a stone ball on top."""
    p = Piece(name, smooth=38)
    p.add(cube(1.15, 0.5, 1.75, 0.04), WALL)
    p.add(transform(prismatic([(0.0, 0.5), (0.58, 0.5), (0.47, 0.68)], 4, cap=False), scale(1, 1, 1.5)), TRIM)
    p.add(transform(cube(0.86, h - 0.2, 1.42, 0.04), move(0, 0.55, 0)), WALL)
    p.add(transform(cube(1.06, 0.16, 1.62, 0.03), move(0, h + 0.3, 0)), TRIM)
    p.add(transform(prismatic([(0.5, 0), (0.5, 0.06), (0.16, 0.42)], 4, cap=False), move(0, h + 0.46, 0) @ scale(1, 1, 1.5)), TRIM)
    p.add(transform(lathe([(0.17, 0), (0.12, 0.08), (0.24, 0.2), (0.3, 0.36), (0.24, 0.52), (0.1, 0.62), (0.05, 0.7), (0, 0.78)], 12, cap=False), move(0, h + 0.78, 0)), TRIM)
    return p


# ---- Inside: arches between columns, under a floor ----


def bay_arch(name="bayArch", w=5.6, h=2.2, spring=0.1, d=0.7):
    """The stone between two columns: a wide pointed arch cut in a slab.
    y = 0 is the columns' tops; it runs along x."""
    p = Piece(name, on=None, smooth=38)
    clear = w - 0.72
    r = clear * 0.78
    top = arch_top(clear, spring, 0.78)
    k = min(1.0, (h - 0.22 - spring) / (top - spring))
    arch = [(x, spring + (y - spring) * k) for x, y in pointed(clear, spring, 10, 0.78)]
    arch = [(x, max(0, y)) for x, y in arch]
    outer = [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0)]
    p.add(prism(outer + list(reversed(arch)), -d / 2, d / 2), WALL)
    for f in (0, 180):
        p.add(transform(mould(arch[1:-1], [(-0.05, 0.0), (-0.05, 0.1), (0.05, 0.18), (0.18, 0.16), (0.26, 0.05), (0.28, 0)]), rot("Y", f) @ move(0, 0, d / 2)), TRIM)
    p.add(mould(arch[1:-1], [(-0.09, -0.12), (-0.09, 0.12), (0.02, 0.2), (0.02, -0.2)]), SMOOTH)
    # A roundel in each corner.
    for s in (-1, 1):
        x, y = s * (w / 2 - 0.62), h - 0.62
        for f in (0, 180):
            p.add(transform(prism(circle(0, 0, 0.42, 16), 0, 0.07, [foil(0, 0, 0.33, 4, 3, phase=math.pi / 4)], bevel=0.015, back=False), rot("Y", f) @ move(x, y, d / 2)), TRIM + "+fine")
            p.add(transform(pane(circle(0, 0, 0.38, 12), 0.012), rot("Y", f) @ move(x, y, d / 2)), "accent:plain+fine")
    return p


def build():
    """Everything in castle.pack: (piece, how far shade reaches, rays)."""
    small = [
        window("window2", 2.0, 2.9, 2),
        window("window3", 2.5, 2.7, 3),
        window("stained", 1.5, 1.95, 2, frame=0.6, hood=False, glass="stained"),
        rose("roundel", 0.75, 8, 0.45),
        buttress(),
        parapet(),
        plinth(),
        course("string", [(0, 0), (0.12, 0.2), (0.26, 0.2), (0.48, 0)]),
        coping(),
        wall_pier(),
        balustrade(),
        portal_arch(),
        gate_arch(),
        tower_door(),
        pier(),
        pier("pierLow", 5.0),
        pier("pierUp", 4.2),
        bay_arch(),
        chimney(),
        west_gallery(),
    ]
    big = [
        porch(),
        nave_gable(),
        turret("gateTurret"),
        turret("cornerTower", r=1.7, h=6.4, roof=5.4, floors=(4.0,), lights_=((0, 4.6), (2, 4.6), (4, 4.6), (6, 4.6))),
        nave_roof(),
        wing_roof(),
        wing_roof("wingRoofBack", half=12.0, chimneys=((18.4, 2.0), (24.0, -1.8))),
        crossing(),
        truss(),
        house_tower(),
    ]
    return [(p, 0.7, 40) for p in small] + [(p, 1.1, 28) for p in big]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
