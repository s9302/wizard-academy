# Outfits, sewn from the same few parts: a top, sleeves, a skirt or
# robe, trousers, boots, belts and trims. See body.py for how they bend.
# (More of them, made with what's here: wardrobe.py.)

import math

import bmesh
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

from . import hand
from .body import (AROUND, CHAINS, DOWN, FLAT, FOREARM, HIP, SHIN, SHOULDER, SOLE, THIGH, TRUNK, UPPER_ARM, WAIST, along_arm, along_leg, bend_spine, crease, curve, cut, grid, limb, lining, skin, trunk, weigh)
from .shapes import *

MAIN, DARK, TRIM = "main:cloth", "dark:cloth", "trim:cloth"
SKIN = "skin:plain"
PANTS, BOOTS = "pants:cloth", "boots:grain"
LEATHER, STRAP = "#6b4a30:grain", "#4a3222:grain"
SHADE = "#1d1822:cloth"  # deep inside a sleeve or under a robe
STEEL, GOLD, BRASS = "#b9bfcc:metal", "#d8a93a:metal", "#b08a4a:metal"


def outfit(name, tri):
    p = Piece(f"outfit_{name}", on=None, smooth=62, tri=tri)
    p.skin = skin
    p.small = 0.045
    p.details = 0.006
    return p


def split(bm, inside):
    """Cuts a mesh in two by its faces: (those where inside(middle), the rest)."""
    bm.verts.ensure_lookup_table()
    a, b = bm.copy(), bm
    bmesh.ops.delete(a, geom=[f for f in a.faces if not inside(f.calc_center_median())], context="FACES")
    bmesh.ops.delete(b, geom=[f for f in b.faces if inside(f.calc_center_median())], context="FACES")
    return a, b


def ribbon(points, wide, thick, taper=None, flat=False):
    """A band along points: (place, the way its flat side faces). taper(0..1):
    how wide it is there. flat: with square edges, not a lens."""
    n = len(points)
    shape = ((-1, 0), (-0.9, 1), (0, 1.12), (0.9, 1), (1, 0), (0, -0.25)) if flat else ((-1, 0), (-0.55, 0.75), (0, 1), (0.55, 0.75), (1, 0), (0, -0.25))
    rings = []
    for i, (p, up) in enumerate(points):
        a, b = points[max(0, i - 1)][0], points[min(n - 1, i + 1)][0]
        t = (b - a).normalized()
        side = t.cross(up).normalized()
        top = side.cross(t)
        k = taper(i / (n - 1)) if taper else 1
        w, h = wide * k / 2, thick * min(1, k * 1.4)
        rings.append([tuple(p + side * (w * x) + top * (h * y)) for x, y in shape])
    return fix_normals(loft(rings))


def hoop(place, n, wide, thick, flat=True):
    """A closed band: place(0..1) -> (point, the way it faces)."""
    shape = ((-1, 0), (-0.9, 1), (0, 1.12), (0.9, 1), (1, 0), (0, -0.2)) if flat else ((-1, 0), (-0.55, 0.75), (0, 1), (0.55, 0.75), (1, 0), (0, -0.25))
    rings = []
    for i in range(n + 1):
        k = (i % n) / n
        p, up = place(k)
        a, b = place((k - 0.5 / n) % 1)[0], place((k + 0.5 / n) % 1)[0]
        t = (b - a).normalized()
        side = t.cross(up).normalized()
        top = side.cross(t)
        rings.append([tuple(p + side * (wide / 2 * x) + top * (thick * y)) for x, y in shape])
    bm = loft(rings, caps=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    return fix_normals(bm)


class Surface:
    """What's been made so far, to lay things on: on(x, y) from the front."""

    def __init__(self, *meshes):
        self.trees = [BVHTree.FromBMesh(m) for m in meshes]

    def cast(self, a, d):
        best = None
        for t in self.trees:
            p, n, _, far = t.ray_cast(Vector(a), Vector(d).normalized())
            if p is not None and (best is None or far < best[2]):
                best = (p, n, far)
        return best

    def on(self, x, y, back=False, off=0.0):
        hit = self.cast((x, y, 1 if back else -1), (0, 0, -1 if back else 1))
        if hit is None:
            return trunk(0.5, y), Vector((0, 0, -1))
        return hit[0] + hit[1] * off, hit[1]

    def round(self, angle, y, off=0.0):
        """From the side: angle 0 is the back, growing over +x."""
        d = Vector((math.sin(angle), 0, math.cos(angle)))
        hit = self.cast(d * 0.8 + Vector((0, y, 0)), -d)
        if hit is None:
            return trunk(angle / TAU, y), d
        return hit[0] + hit[1] * off, hit[1]


# ---- Parts ----


def folds_top(u, y, seed=1.0, loose=1.0):
    """How a loose top hangs: gathered over the belt, creased under the arms."""
    a = u * TAU
    s, c = math.sin(a), math.cos(a)
    gather = math.exp(-(((y - 0.085) / 0.075) ** 2)) * smooth((y - 0.04) / 0.03)
    out = 0.006 * gather * (1 + math.sin(a * 11 + seed * 5 + 3 * noise.noise(Vector((s * 2, seed, c * 2)))))
    out += 0.013 * smooth((0.20 - y) / 0.12) * smooth((y - 0.043) / 0.035)  # the cloth bags over it
    # Pulled from the armpits toward the middle.
    out += 0.0115 * crease(s * 1.5, y * 6 - abs(s) * 3.4, c * 1.5, seed) * smooth((y - 0.05) / 0.08) * smooth((0.46 - y) / 0.08)
    out += 0.008 * crease(s * 2.2, y * 4.5 + abs(s) * 5, c * 2.2, seed + 4) * smooth((y - 0.05) / 0.08) * smooth((0.40 - y) / 0.1)
    out += 0.006 * noise.noise(Vector((s * 2.6, y * 7, c * 2.6 + seed)))
    return out * loose


def top(out=0.014, y0=-0.06, y1=0.545, seed=1.0, loose=1.0, n=44, rows=34):
    """The part over the chest, from the waist to the neck."""
    bm = grid(n, rows, lambda u, v: trunk(u, lerp(y1, y0, v), out * smooth((0.60 - lerp(y1, y0, v)) / 0.12) + folds_top(u, lerp(y1, y0, v), seed, loose)))
    return weigh(fix_out(bm), "spine", bend_spine)


def fix_out(bm, inward=False):
    """Makes an open tube face away from its own middle line."""
    bm.normal_update()
    c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    score = sum(f.normal.dot(Vector((f.calc_center_median().x - c.x, 0, f.calc_center_median().z - c.z))) * f.calc_area() for f in bm.faces)
    if (score < 0) != inward:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.normal_update()
    return bm


def round_waist(y, out):
    """A line round the body for a belt: f(0..1) -> (point, outward)."""

    def f(k):
        p = trunk(k, y, out)
        d = 0.002
        a, b = trunk((k - d) % 1, y, out), trunk((k + d) % 1, y, out)
        t = b - a
        n = Vector((-t.z, 0, t.x)).normalized()
        if n.dot(Vector((p.x, 0, p.z))) < 0:
            n = -n
        return p, n

    return f


def belt(p, mat, y=0.012, wide=0.052, thick=0.009, out=0.022, buckle=None):
    p.add(weigh(hoop(round_waist(y, out), 30, wide, thick), "spine", 0.15), mat)
    if buckle:
        z = trunk(0.5, y, out).z - thick
        frame = prism(rounded(wide * 1.25, wide * 1.3, 0.008), 0, 0.007, holes=[rounded(wide * 0.75, wide * 0.8, 0.005)], bevel=0.0015)
        p.add(weigh(transform(frame, move(0, y, z + 0.001) @ rot("Y", 180)), "spine", 0.15), buckle)
        p.add(weigh(transform(box(-0.003, 0.028, -0.0035, 0.0035, 0, 0.006, 0.001), move(0, y, z - 0.004) @ rot("Y", 180)), "spine", 0.15), buckle)


def skirt_at(top_y, length, flare, folds, seed):
    """The cloth of a skirt: f(0..1 round, 0..1 down) -> point."""

    def f(u, v):
        a = u * TAU
        s, c = math.sin(a), math.cos(a)
        h = math.hypot(s, FLAT * c)
        r = WAIST + flare * v
        x, z = s * r / h, FLAT * FLAT * c * r / h
        # Gathered in at the belt.
        k = 1 - smooth(length * v / 0.13)
        q = trunk(u, top_y, 0.013)
        x, z = lerp(x, q.x, k), lerp(z, q.z, k)
        # Folds: round outside, deep and narrow between; some start further down.
        wave = 0.0
        for n, (big, count, ph) in enumerate(((0.55, 8, 0.4), (0.42, 13, 2.1), (0.34, 5, 4.4))):
            wander = 1.7 * noise.noise(Vector((s * 1.1 + n * 3, v * 1.3 + seed, c * 1.1)))
            wave += big * math.sin(count * a + ph + seed + wander) * smooth((v + 0.25 - 0.3 * noise.noise(Vector((s * 2, seed + n, c * 2)))) / 0.6)
        round_ = 1 - (1 - max(0.0, min(1.0, 0.46 + 0.6 * wave))) ** 2.2
        out = folds * round_ * (0.16 + 0.84 * smooth(v * 1.1)) + 0.002
        out += 0.005 * math.sin(a * 21 + seed) * (1 - smooth(length * v / 0.16))  # small gathers under the belt
        return Vector((x + s * out, top_y - length * v, z + c * out))

    return f


def sorted_faces(bm, cols, kind):
    """Sorts a grid's faces by kind(column, row): one mesh for each."""
    bm.faces.index_update()
    names = [kind(f.index % cols, f.index // cols) for f in bm.faces]
    out = {}
    for name in dict.fromkeys(names):
        part = bm.copy()
        bmesh.ops.delete(part, geom=[f for f, k in zip(part.faces[:], names) if k != name], context="FACES")
        out[name] = part
    bm.free()
    return out


def skirt(p, mat, length, flare, folds=0.024, seed=0.0, hem=None, hem_wide=0.05, n=64, rows=12, inside=SHADE, panel=None, split_=False, deep=0.011):
    """From the waist down. Its cloth is moved by the game (skirt.ts). panel:
    (half its share of the way round, its edge's, its material, its edge's): a
    strip down the front. Trims are part of the cloth, not laid on it: however
    it folds, nothing can come through them. split_: no panel, but a gap there.
    deep: how far its lining keeps from the cloth."""
    top_y = HIP.y + 0.05
    p.extra["skirt"] = [0.05, length, flare]
    at = skirt_at(top_y, length, flare, folds, seed)
    us, raised = [i / n for i in range(n)], set()
    if panel:
        half, edge, panel_mat, edge_mat = panel
        marks = [0.5 + s * (half + edge * k) for s in (-1, 1) for k in (0, 0.5, 1)]
        us = sorted([u for u in us if min(abs(u - m) for m in marks) > 0.4 / n and not half < abs(u - 0.5) < half + edge] + marks)
        raised = {us.index(marks[1]), us.index(marks[4])}
    k = 1 - hem_wide / length if hem else 1.0
    vs = [k * j / rows for j in range(rows + 1)] + ([lerp(k, 1, t) for t in (0.10, 0.92, 1.0)] if hem else [])
    cols = len(us)

    def lay(u, v):
        i, j = int(round(u * cols)) % cols, int(round(v * (len(vs) - 1)))
        up = 0.0045 if hem and rows < j < len(vs) - 1 else 0.0035 if i in raised and j <= rows else 0.0
        return at(us[i], vs[j]) + Vector((math.sin(us[i] * TAU), 0, math.cos(us[i] * TAU))) * up

    def kind(i, j):
        if hem and j >= rows:
            return hem
        off = abs((us[i] + us[(i + 1) % cols] + (1 if i == cols - 1 else 0)) / 2 - 0.5)
        return mat if not panel or off > half + edge else panel_mat if off < half else edge_mat

    gap = panel[0] if split_ else 0
    for m, part in sorted_faces(fix_out(grid(cols, len(vs) - 1, lay)), cols, lambda i, j: None if gap and abs((us[i] + us[(i + 1) % cols] + (1 if i == cols - 1 else 0)) / 2 - 0.5) < gap else kind(i, j)).items():
        if m is None:
            part.free()
            continue
        p.add(weigh(part, "skirt", 0), m)
    inner = skirt_at(top_y, length, flare, 0.0, seed)

    def within(u, v):
        q = inner(u, 0.03 / length + v * (0.995 - 0.03 / length))
        return q - Vector((math.sin(u * TAU), 0, math.cos(u * TAU))) * deep

    lined = fix_out(grid(28, 6, within), inward=True)
    if gap:
        bmesh.ops.delete(lined, geom=[f for f in lined.faces if (c := f.calc_center_median()).z < 0 and abs(math.atan2(c.x, -c.z)) < gap * TAU], context="FACES")
    p.add(weigh(lined, "skirt", 0), inside)
    return at


def sleeve_folds(seed, much=1.0, elbow=0.30):
    """Creases across the elbow, on the side it bends to, and down the arm."""

    def f(a, d):
        s, c = math.sin(a), math.cos(a)
        near = math.exp(-(((d - elbow) / 0.085) ** 2))
        out = 0.0075 * near * (0.5 + 0.5 * c) * (1 + math.sin(d * 140 + 2.0 * math.sin(a * 2 + seed)))
        out += 0.008 * crease(s * 1.2 + d * 3, d * 5.5 + s * 0.8, c * 1.2, seed) * smooth(d / 0.06)
        return out * much

    return f


def sleeve(p, mat, side, profile, seed=1.0, much=1.0, oval=(1.0, 1.0), cuff=None, cuff_wide=0.04, inside=SHADE, n=22, rows=42, shift=None):
    """A sleeve with a round shoulder. cuff: the material of a band at its end."""
    r0 = profile[0][1]
    head = [(-0.052, 0.010), (-0.047, 0.030), (-0.031, 0.050), (-0.010, r0 * 0.96), (0.014, r0)]
    prof = head + profile[1:]
    f = sleeve_folds(seed + side, much)
    if shift is None:  # the shoulder slopes into the neck
        shift = lambda d: (-0.034 * (1 - smooth((d + 0.05) / 0.11)), 0.0)
    bm = limb(side, SHOULDER, prof, n, rows, f, oval, shift)
    p.add(weigh(fix_out(bm), f"arm{'R' if side > 0 else 'L'}", along_arm), mat)
    chain = f"arm{'R' if side > 0 else 'L'}"
    d1, r1 = prof[-1]
    if cuff:
        r = curve(prof)
        band = [(d1 - cuff_wide, r(d1 - cuff_wide) + 0.001), (d1 - cuff_wide + 0.003, r(d1 - cuff_wide) + 0.007), (d1 - 0.002, r1 + 0.007), (d1 + 0.002, r1 + 0.001)]
        p.add(weigh(fix_out(limb(side, SHOULDER, band, n, 4, lambda a, d: f(a, d) * 0.9, oval, shift)), chain, along_arm), cuff)
    # Into its dark inside.
    r = curve(prof)
    hole = [(d1 - 0.11, max(0.02, r(d1 - 0.11) * 0.72)), (d1 - 0.04, r(d1 - 0.04) - 0.007), (d1 + 0.001, r1 - 0.002)]
    p.add(weigh(fix_out(limb(side, SHOULDER, hole, 14, 3, lambda a, d: f(a, d) * 0.8, oval, shift), inward=True), chain, along_arm), inside)


def forearm(p, side, r=(0.043, 0.047, 0.031), start=0.24, muscle=1.0):
    """Bare skin from above the elbow to the wrist."""
    chain = f"arm{'R' if side > 0 else 'L'}"
    prof = [(start, r[0]), (0.30, r[0] * 0.98), (0.37, r[1]), (0.47, (r[1] + r[2]) / 2), (0.545, r[2]), (0.575, r[2] * 0.98)]
    p.add(weigh(fix_out(limb(side, SHOULDER, prof, 14, 14, lambda a, d: 0.004 * muscle * math.cos(a * 2) * math.exp(-(((d - 0.37) / 0.05) ** 2)), (0.94, 1.0))), chain, along_arm), SKIN)


HANG = Matrix(((0, -1, 0, 0), (0, 0, 1, 0), (-1, 0, 0, 0), (0, 0, 0, 1)))  # a hand's x (thumb) -> -z, y (palm) -> -x, z -> y
WRIST = 0.548  # down the arm


def hands(way, side):
    """A hand by itself (the game shows one or the other): "open", relaxed at
    their side, or "grip", closed round a stick that points ahead."""
    p = Piece(f"hand_{way}{'R' if side > 0 else 'L'}", on=None, smooth=80, tri=520)
    if way == "open":
        bm = hand.posed([(14, 24, 14), (20, 28, 16), (24, 30, 18), (28, 32, 18)])
        k, chain = 0.76, "arm"
    else:
        # As big as what's in it (the game draws weapons at 0.8).
        curl, (cy, cz) = hand.grip(0.0165)
        bm = hand.posed(curl, hand.over((cy, cz), 0.0165), 40)
        k, chain = 0.8, "grip"
    m = move(SHOULDER.x, SHOULDER.y - WRIST, 0.0) @ HANG @ Matrix.Scale(k, 4)
    if side < 0:
        m = Matrix.Scale(-1, 4, (1, 0, 0)) @ m
    transform(bm, m)
    # (The skin of the wrist turns with the hand little by little.)
    weigh(bm, f"{chain}{'R' if side > 0 else 'L'}", lambda q: 2 + smooth((SHOULDER.y - q.y - WRIST + 0.012) / 0.045))
    p.add(bm, SKIN)
    if way == "grip":
        # Where the middle of the stick is, from the palm (HOLD in hand.py).
        q = m @ Vector((0, cy, cz))
        p.extra["stick"] = [round(v, 4) for v in q]
    p.skin = skin
    p.small = 0.01
    return p


def leg_folds(seed, much=1.0):
    def f(a, d):
        s, c = math.sin(a), math.cos(a)
        knee = math.exp(-(((d - 0.45) / 0.07) ** 2))
        out = 0.006 * knee * (0.5 - 0.5 * c) * (1 + math.sin(d * 190 + 2 * s))
        out += 0.007 * crease(s * 1.3, d * 6 + c, c * 1.3, seed) * smooth(d / 0.1)
        return out * much

    return f


def trousers(p, mat, loose=0.0, down=0.74, seed=2.0, seat=True):
    if seat:
        bm = grid(28, 8, lambda u, v: trunk(u, lerp(0.05, -0.135, v), 0.004 - 0.05 * smooth((v - 0.72) / 0.28)))
        p.add(weigh(fix_out(bm), "spine", 0), mat)
    for side in (1, -1):
        prof = [(-0.03, 0.055), (0.03, 0.086 + loose * 0.5), (0.14, 0.088 + loose), (0.30, 0.075 + loose), (0.43, 0.064 + loose)]
        if down < 0.62:  # into tall boots
            prof += [(0.47, 0.060 + loose), (0.52, 0.050), (down, 0.046)]
        else:
            prof += [(0.55, 0.062 + loose * 1.1), (0.68, 0.055 + loose * 1.2), (down, 0.050 + loose * (0.2 if loose > 0.02 else 1))]
        bm = limb(side, HIP, prof, 18, 30, leg_folds(seed + side, 1 + loose * 20), (0.96, 1.04))
        p.add(weigh(fix_out(bm), f"leg{'R' if side > 0 else 'L'}", along_leg), mat)


def boot(p, mat, side, up=0.16, cuff=None, sole="#2b2018:grain", r=0.056, straps=0, trimmed=None):
    """up: how far over the ankle the shaft reaches."""
    chain = f"leg{'R' if side > 0 else 'L'}"
    ankle = HIP.y - THIGH - SHIN
    ground = ankle - SOLE
    x0 = side * HIP.x
    top_r = r * (1.0 + 0.6 * max(0.0, up - 0.17))  # over the calf
    # From the top of the shaft down, forward over the foot, to the toes.
    rings = []
    n = 16
    spots = [  # (height, z of the middle, half wide, half deep, how much it's tipped toward the toes)
        (ankle + up, 0.004, top_r * 1.02, top_r * 1.06, 0),
        (ankle + up * 0.62, 0.006, top_r * 1.0, top_r * 1.05, 0),
        (ankle + min(0.075, up * 0.4), 0.004, r * 0.86, r * 0.93, 0),
        (ankle + 0.022, -0.004, 0.0445, 0.054, 12),
        (ankle - 0.018, -0.020, 0.044, 0.066, 32),
        (ankle - 0.034, -0.058, 0.046, 0.050, 62),
        (ankle - 0.041, -0.098, 0.0495, 0.0385, 82),
        (ankle - 0.046, -0.138, 0.050, 0.033, 90),
        (ankle - 0.051, -0.168, 0.043, 0.028, 95),
        (ankle - 0.056, -0.190, 0.024, 0.019, 100),
    ]
    for y, z, w, d, tip in spots:
        t = math.radians(tip)
        ring = []
        for i in range(n):
            a = TAU * i / n
            s, c = math.sin(a), math.cos(a)
            # (c: back at the shaft, underneath at the foot.)
            q = Vector((x0 + s * w, y - math.sin(t) * c * d, z + math.cos(t) * c * d))
            if tip > 25:
                q.y = max(q.y, ground + 0.012)
            ring.append(tuple(q))
        rings.append(ring)
    bm = fix_normals(loft(rings, caps=True))
    p.add(weigh(bm, chain, along_leg), mat)
    # The heel under the ankle, and the sole.
    outline = []
    for z, w in ((0.062, 0.022), (0.050, 0.040), (0.015, 0.043), (-0.03, 0.039), (-0.09, 0.047), (-0.14, 0.050), (-0.175, 0.039), (-0.197, 0.017)):
        outline.append((w, z))
    ring = [(x0 + w, z) for w, z in outline] + [(x0 - w, z) for w, z in reversed(outline)]
    sole_bm = loft([[(x, ground, z) for x, z in ring], [(x0 + (x - x0) * 1.05, ground + 0.006, z * 1.02) for x, z in ring], [(x0 + (x - x0) * 1.05, ground + 0.016, z * 1.02) for x, z in ring], [(x0 + (x - x0) * 0.92, ground + 0.020, z * 0.96) for x, z in ring]])
    p.add(weigh(fix_normals(sole_bm), chain, 3), sole)
    heel = [(x0 + w * 0.98, z) for w, z in ((0.018, 0.066), (0.040, 0.050), (0.043, 0.012))]
    heel += [(2 * x0 - x, z) for x, z in reversed(heel)]
    p.add(weigh(fix_normals(loft([[(x, ground, z) for x, z in heel], [(x, ground + 0.03, z) for x, z in heel]])), chain, 3), sole)
    if cuff:  # folded over at the top
        d = THIGH + SHIN - up
        c = [(q, w * top_r / r) for q, w in ((d - 0.012, r * 1.03), (d - 0.018, r * 1.12), (d + 0.0, r * 1.2), (d + 0.045, r * 1.23), (d + 0.052, r * 1.16), (d + 0.046, r * 1.06))]
        p.add(weigh(fix_out(limb(side, HIP, c, 16, 7, lambda a, q: 0.004 * math.sin(3 * a + side), (0.98, 1.02), lambda q: (0, 0.004))), chain, along_leg), cuff)
    if trimmed:
        d = THIGH + SHIN - up
        c = [(d - 0.005, r * 1.0), (d - 0.004, r * 1.13), (d + 0.016, r * 1.13), (d + 0.017, r * 1.0)]
        p.add(weigh(fix_out(limb(side, HIP, c, 16, 4, None, (0.98, 1.02), lambda q: (0, 0.004))), chain, along_leg), trimmed)
    for k in range(straps):
        d = THIGH + SHIN - 0.03 - k * 0.07
        c = [(d - 0.009, r * 0.92), (d - 0.007, r * 1.06), (d + 0.007, r * 1.06), (d + 0.009, r * 0.92)]
        p.add(weigh(fix_out(limb(side, HIP, c, 14, 3, None, (0.98, 1.05), lambda q: (0, 0.004))), chain, along_leg), STRAP)


def bracer(p, mat, side, d0=0.40, d1=0.55, r0=0.050, r1=0.040, trim=None, laces=True):
    chain = f"arm{'R' if side > 0 else 'L'}"
    prof = [(d0 - 0.002, r0 - 0.006), (d0, r0 + 0.003), (d0 + 0.012, r0 + 0.004), (d0 + 0.016, r0), (d1 - 0.016, r1), (d1 - 0.012, r1 + 0.004), (d1, r1 + 0.003), (d1 + 0.002, r1 - 0.006)]
    p.add(weigh(fix_out(limb(side, SHOULDER, prof, 16, 12, None, (0.95, 1.02))), chain, along_arm), mat)
    if trim:
        for d, r in ((d0 + 0.004, r0 + 0.005), (d1 - 0.004, r1 + 0.005)):
            p.add(weigh(fix_out(limb(side, SHOULDER, [(d - 0.006, r - 0.004), (d - 0.005, r + 0.001), (d + 0.005, r + 0.001), (d + 0.006, r - 0.004)], 16, 3, None, (0.95, 1.02))), chain, along_arm), trim)


def hood_down(p, mat, big=1.0, seed=0.0, inside=SHADE):
    """A hood folded back: a thick roll round the neck, a bag behind it."""

    def at(u, v):
        a = u * TAU
        s, c = math.sin(a), math.cos(a)
        back = smooth((c + 0.35) / 1.2)
        # From inside the neck, up over the fold, down onto the shoulders.
        r, y = curve([(0.0, 0.074, 0.505), (0.2, 0.082, 0.548), (0.38, 0.100, 0.570), (0.55, 0.128, 0.562), (0.78, 0.158, 0.522), (1.0, 0.162, 0.478)])(v)
        y += back * (0.022 * math.sin(math.pi * min(1, v * 1.3)) - 0.085 * smooth((v - 0.55) / 0.45) * big)
        r += back * 0.060 * smooth((v - 0.3) / 0.45) * big
        r *= 1 + 0.03 * math.sin(a * 5 + seed) * smooth(v * 2)
        fold = 0.008 * crease(s * 2 + v * 2, v * 4 - s, c * 2, seed) * smooth((v - 0.2) / 0.2)
        front = smooth((-c - 0.75) / 0.25)
        y -= 0.034 * front * (1 - v * 0.4)
        return Vector((s * (r + fold) * (1.12 - 0.08 * back), y + fold * 0.6, c * (r + fold) * 0.94 + 0.006 + 0.012 * back))

    bm = grid(36, 14, at)
    bm.normal_update()
    p.add(weigh(fix_hood(bm), "spine", 1), mat)


def fix_hood(bm):
    """(It folds over, so its outside is found from its top.)"""
    bm.normal_update()
    up = max(bm.faces, key=lambda f: f.calc_center_median().y)
    if up.normal.y < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
    return bm


# ---- Trims and things sewn on ----


def on_line(surface, points, off=0.0, n=16, back=False):
    """Follows the body from the front through (x, y) points."""
    f = curve([(i / (len(points) - 1), x, y) for i, (x, y) in enumerate(points)])
    out = []
    for i in range(n + 1):
        x, y = f(i / n)
        out.append(surface.on(x, y, back, off))
    return smoothed(out)


def smoothed(line, times=2, closed=False):
    """Evens out a line laid over folds, without drawing it tighter."""
    pts = [p for p, _ in line]
    ups = [n for _, n in line]
    n = len(line)
    ends = lambda i: not closed and i in (0, n - 1)
    for _ in range(times):
        for by in (0.5, -0.52):
            pts = [p if ends(i) else p + ((pts[i - 1] + pts[(i + 1) % n]) / 2 - p) * by for i, p in enumerate(pts)]
        ups = [u if ends(i) else (ups[i - 1] + u + ups[(i + 1) % n]).normalized() for i, u in enumerate(ups)]
    return list(zip(pts, ups))


def lifted(line, by):
    return [(p + n * by, n) for p, n in line]


def tuck(bm, line, wide, by=0.005):
    """Presses cloth down under a band, so it doesn't poke through it."""
    for v in bm.verts:
        near = None
        for (a, n), (b, _) in zip(line, line[1:]):
            t = b - a
            k = max(0.0, min(1.0, (v.co - a).dot(t) / max(1e-9, t.length_squared)))
            q = v.co - (a + t * k)
            across = (q - n * q.dot(n)).length
            if abs(q.dot(n)) < 0.03 and (near is None or across < near[0]):
                near = (across, n)
        if near and near[0] < wide / 2:
            v.co -= near[1] * by
    return bm


def over_shoulder(surface, side, x0, x1, y0, off, n=26):
    """A strap: from the front at (x0, y0), over that shoulder, down the back."""
    line = []
    for i in range(n + 1):
        k = i / n
        a = lerp(-90, 270, k) if False else k
        # Front: up from the belt; back: down to it.
        if k < 0.46:
            t = k / 0.46
            line.append(surface.on(lerp(x0, x1, t), lerp(y0, 0.44, t), False, off))
        elif k > 0.54:
            t = (k - 0.54) / 0.46
            line.append(surface.on(lerp(x1, x0, t), lerp(0.44, y0, t), True, off))
        else:
            hit = surface.cast((x1, 0.9, lerp(-0.05, 0.05, (k - 0.46) / 0.08)), (0, -1, 0))
            if hit:
                line.append((hit[0] + hit[1] * off, hit[1]))
    return smoothed(line)


def crest_spot(p, surface, x=0.088, y=0.335):
    """Where the house crest is sewn on: its middle and the way it faces."""
    a, n = surface.on(x, y, False, 0.0015)
    p.extra["crest"] = [round(v, 4) for v in (*a, *n)]


def vee(deep, wide=0.075, up=0.537):
    """A neckline for cut(): above 0 inside a V, seen from the front, and over
    the collar."""

    def f(c):
        v = min(wide * 1.02 * smooth((c.y - deep) / (0.56 - deep) * 0.9 + 0.02) - abs(c.x) if c.y > deep else c.y - deep - abs(c.x) - 0.001, 0.012 - c.z)
        return max(v, c.y - (up(c) if callable(up) else up))

    return f


def neck_hole(p, y=0.545, out=0.006, deep=0.030, mat=SHADE):
    """From a collar's edge in to the neck."""
    p.add(weigh(fix_out(grid(24, 2, lambda u, v: trunk(u, y - deep * v, lerp(out, -0.012, v))), inward=True), "spine", 1), mat)


def lapels(p, surface, deep, mat, wide=0.034, thick=0.006, under=()):
    """The edges of a V neck, meeting at its point and behind the neck. under:
    the cloth it's sewn on."""
    for s in (1, -1):
        line = []
        for i in range(27):
            k = i / 26
            if k < 0.7:
                t = lerp(-0.16, 1.0, k / 0.7)
                x = s * 0.066 * (t * 0.65 + 0.35 * smooth(t * 0.95) if t > 0 else t * 0.65)
                line.append(surface.on(x, lerp(deep, 0.525, t), False, 0.002))
            else:
                a = lerp(math.pi / 2 * 1.32, 0, (k - 0.7) / 0.3) * s
                line.append(surface.round(a, lerp(0.53, 0.545, (k - 0.7) / 0.3), 0.003))
        line = smoothed(line)
        for bm in under:
            tuck(bm, line, wide * 0.92, 0.004)
        band, rest, _ = cut(ribbon(line, wide, thick, flat=True), lambda c: c.x * s + (1.0 if c.z > 0 else 0.0))
        rest.free()
        p.add(weigh(band, "spine", bend_spine), mat)


def bone_y(p):
    return bend_spine(p)


def button(p, surface, x, y, r, mat):
    a, n = surface.on(x, y, False, 0.001)
    turn = Vector((0, 0, 1)).rotation_difference(n).to_matrix().to_4x4()
    bm = stud([(0, 0.004), (r * 0.7, 0.004), (r, 0.0025), (r, 0)], 8)
    p.add(weigh(transform(bm, Matrix.Translation(a) @ turn @ rot("X", 90)), "spine", bend_spine), mat)


def leaf(long, wide, bend=0.3, curl=0.0):
    """A leaf lying along +y from its stem, facing +z, folded along its middle."""
    rows = 5
    pts, polys = [], []
    for i in range(rows + 1):
        t = i / rows
        w = wide / 2 * (math.sin(math.pi * min(1, t**0.72)) ** 0.9 if 0 < t < 1 else 0)
        z = -bend * long * t * t
        pts += [(-w, long * t, z + w * 0.35), (0, long * t, z), (w, long * t, z + w * 0.35)]
    for i in range(rows):
        for k in (0, 1):
            polys.append((i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3))
    bm = new()
    faces(bm, pts, polys)
    back = bm.copy()
    bmesh.ops.reverse_faces(back, faces=back.faces[:])
    transform(back, move(0, 0, -0.002))
    mesh = bpy.data.meshes.new("t")
    back.to_mesh(mesh)
    bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    back.free()
    dead = [f for f in bm.faces if f.calc_area() < 1e-8]
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    return bm


def stud(profile, n=12, **kw):
    """A round thing sewn on: a lathe from its middle (its top) down to its rim."""
    bm = lathe(profile, n, cap=False, **kw)
    bm.normal_update()
    if sum(f.normal.y * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return bm


def facing(point, out, up=Vector((0, 1, 0)), roll=0.0):
    """Puts something made facing +z, its top +y, on a surface."""
    z = out.normalized()
    x = up.cross(z).normalized()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    return Matrix.Translation(point) @ m @ Matrix.Rotation(roll, 4, "Z")


def sash_tails(p, mat, x, y, lengths=(0.30, 0.24), wide=0.055, z=None):
    """The hanging ends of a sash, from a knot; they swing (the bone "sash")."""
    front = trunk(0.5, y, 0.034).z if z is None else z
    knot = ball(0.030, 0.022, 0.018, 10, 6)
    p.add(weigh(transform(knot, move(x, y, front - 0.004)), "spine", 0.15), mat)
    for k, long in enumerate(lengths):
        lean = (-0.06, 0.10)[k]
        line = []
        for i in range(9):
            t = i / 8
            line.append((Vector((x + (k * 2 - 1) * 0.012 + lean * t * long, y - 0.01 - long * t, front - 0.006 - 0.004 * k - 0.014 * math.sin(t * 5 + k * 2))), Vector((0.25 * math.sin(t * 6 + k), 0.1, -1)).normalized()))
        p.add(weigh(ribbon(line, wide, 0.004, lambda t: 0.55 + 0.45 * smooth(t * 2.2), flat=True), "sash", lambda q: smooth((y - q.y) / 0.07)), mat)
    p.extra["sash"] = [x, y, front]


# ---- The outfits ----


def robe():
    p = outfit("robe", 5200)
    bm = top(0.016, seed=1.0)
    s = Surface(bm)
    chest, cloth, _ = cut(bm, vee(0.33))
    lapels(p, s, 0.33, TRIM, under=(chest, cloth))
    p.add(chest, "#e9e1cf:cloth")
    p.add(cloth, MAIN)
    neck_hole(p, mat="#cfc6b2:cloth")
    skirt(p, MAIN, 0.80, 0.14, 0.055, 0.0, hem=TRIM, hem_wide=0.055)
    belt(p, TRIM, wide=0.066, thick=0.010, out=0.026)
    sash_tails(p, TRIM, 0.05, 0.010)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.066), (0.10, 0.066), (0.24, 0.063), (0.34, 0.068), (0.44, 0.082), (0.50, 0.093)], 1.0, 1.15, (0.92, 1.1), cuff=TRIM, cuff_wide=0.042)
        forearm(p, side, start=0.40)
        boot(p, BOOTS, side, 0.14)
    trousers(p, PANTS, -0.010, down=0.80)  # (thin: nobody sees them, and they mustn't come through)
    crest_spot(p, s)
    return p


def tunic():
    p = outfit("tunic", 5000)
    bm = top(0.013, seed=2.0)
    s = Surface(bm)
    brim = lambda c: 0.533 - 0.013 * smooth((-c.z / max(1e-6, math.hypot(c.x, c.z)) - 0.2) / 0.8)
    neck, cloth, _ = cut(bm, vee(0.42, 0.05, brim))
    # A laced slit under a stitched collar.
    trims = []
    for sx in (1, -1):
        line = on_line(s, [(0.0, 0.410), (0.012 * sx, 0.445), (0.032 * sx, 0.485), (0.054 * sx, 0.520)], 0.002, 14)
        trims.append((line, 0.017, ribbon(line, 0.017, 0.005, flat=True)))
    ring = smoothed([s.round(k / 28 * TAU, brim(Vector((math.sin(k / 28 * TAU), 0, math.cos(k / 28 * TAU)))), 0.003) for k in range(28)], 1, closed=True)
    trims.append((ring + ring[:1], 0.022, hoop(lambda k: ring[int(round(k * 28)) % 28] if abs(k * 28 - round(k * 28)) < 0.01 else tuple((a + b) / 2 for a, b in zip(ring[int(k * 28) % 28], ring[(int(k * 28) + 1) % 28])), 28, 0.022, 0.007)))
    for line, wide, bm in trims:
        for c in (neck, cloth):
            tuck(c, line, wide * 0.9, 0.004)
        p.add(weigh(bm, "spine", 1), TRIM)
    p.add(neck, SKIN)
    p.add(cloth, MAIN)
    neck_hole(p, mat=SKIN)
    for i in range(3):
        y = 0.435 + i * 0.022
        for d in (1, -1):
            w = 0.010 + 0.006 * i
            line = on_line(s, [(-w * d, y - 0.008), (w * d, y + 0.008)], 0.009, 4)
            p.add(weigh(ribbon(line, 0.005, 0.003), "spine", 1), "#e8dcc0:plain")
    skirt(p, MAIN, 0.26, 0.05, 0.022, 1.0, hem=TRIM, hem_wide=0.024, rows=6)
    belt(p, LEATHER, buckle=BRASS)
    pouch(p, 0.13, 0.0)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.064), (0.08, 0.064), (0.18, 0.062), (0.235, 0.066)], 2.0, 0.9, cuff=MAIN, cuff_wide=0.034, n=20, rows=20)
        forearm(p, side, start=0.20)
        bracer(p, LEATHER, side, trim=STRAP)
        boot(p, BOOTS, side, 0.30, cuff=LEATHER, r=0.059)
    trousers(p, PANTS, 0.004, down=0.60)
    crest_spot(p, s)
    return p


def pouch(p, x, y, back=False, mat=LEATHER, k=1.0):
    """On the belt, at the side."""
    u = 0.5 - x / 0.62 if not back else x / 0.62
    at, n = round_waist(y, 0.030)(u % 1)
    turn = facing(at, n)
    body = loft([[(w * math.cos(a), h, 0.016 + d * math.sin(a)) for a in (TAU * i / 12 for i in range(12))] for h, w, d in ((-0.085, 0.020, 0.012), (-0.078, 0.034, 0.022), (-0.045, 0.040, 0.026), (-0.012, 0.036, 0.020), (0.0, 0.030, 0.012))])
    p.add(weigh(transform(fix_normals(body), turn @ Matrix.Scale(k, 4)), "spine", 0.1), mat)
    flap = [(Vector((0, h, z)), Vector((0, ny, nz)).normalized()) for h, z, ny, nz in ((0.004, 0.004, 1, 0), (0.004, 0.030, 1, 0.6), (-0.014, 0.043, 0.3, 1), (-0.042, 0.046, 0, 1), (-0.052, 0.045, -0.2, 1))]
    p.add(weigh(transform(ribbon(flap, 0.072, 0.004, lambda t: 1 - 0.55 * smooth((t - 0.55) / 0.45), flat=True), turn @ Matrix.Scale(k, 4)), "spine", 0.1), STRAP)
    p.add(weigh(transform(ball(0.006, seg=8, rings=5), turn @ move(0, -0.042 * k, 0.050 * k)), "spine", 0.1), BRASS)


def cloak():
    p = outfit("cloak", 5200)
    shirt = "#6d6577:cloth"
    bm = top(0.012, seed=3.0)
    s = Surface(bm)
    neck, cloth, _ = cut(bm, vee(0.43, 0.05, 9))
    p.add(neck, SKIN)
    p.add(cloth, shirt)
    skirt(p, shirt, 0.24, 0.04, 0.020, 2.0, rows=6)
    belt(p, LEATHER, buckle=BRASS)
    pouch(p, -0.12, 0.0)
    for side in (1, -1):
        sleeve(p, shirt, side, [(0, 0.063), (0.10, 0.061), (0.24, 0.056), (0.40, 0.050), (0.50, 0.043), (0.54, 0.042)], 3.0, 0.9, cuff=LEATHER, cuff_wide=0.05)
        boot(p, BOOTS, side, 0.20, trimmed=STRAP)
    trousers(p, PANTS, 0.004, down=0.70)

    # The cloak itself: from the neck over the shoulders, open in front.
    def at(u, v):
        a = lerp(-1, 1, u) * math.radians(lerp(128, 104, smooth(v * 2.2)))
        sn, c = math.sin(a), math.cos(a)
        rx, rz, y, z0 = curve([(0.0, 0.094, 0.082, 0.535, 0.004), (0.07, 0.160, 0.112, 0.528, 0.004), (0.14, 0.245, 0.130, 0.500, 0.004), (0.20, 0.288, 0.144, 0.440, 0.008), (0.32, 0.300, 0.158, 0.330, 0.012), (1.0, 0.350, 0.250, -0.64, 0.030)])(v)
        n = 0.5 * math.sin(a * 7 + 0.6) + 0.34 * math.sin(a * 11 + 2 + noise.noise(Vector((sn, v * 1.5, c)))) + 0.3 * math.sin(a * 4 + 1)
        out = 0.036 * smooth((v - 0.12) / 0.6) * (1 - (1 - max(0, min(1, 0.5 + 0.55 * n))) ** 1.8)
        return Vector((sn * (rx + out), y - 0.02 * math.cos(a * 3) * smooth((v - 0.8) / 0.2), z0 + c * (rz + out)))

    bend = lambda q: smooth((0.47 - q.y) / 0.42)
    outer = grid(46, 22, at, closed=False)
    p.add(weigh(fix_cape(outer), "cape", bend), MAIN)
    inner = grid(24, 10, lambda u, v: at(lerp(0.004, 0.996, u), v * 0.998) * 1.0 + inward(at, u, v, 0.006), closed=False)
    p.add(weigh(fix_cape(inner, True), "cape", bend), DARK)
    for u in (0.0, 1.0):
        line = [(at(u, v / 14), Vector((math.copysign(0.3, u - 0.5), 0, -1)).normalized()) for v in range(15)]
        p.add(weigh(ribbon(line, 0.016, 0.004), "cape", bend), DARK)
    p.extra["cape"] = [0, 0.49, 0.06]
    hood_down(p, MAIN, 1.0, 1.0)
    # The clasp.
    for sx in (1, -1):
        p.add(weigh(transform(stud([(0, 0.008), (0.012, 0.007), (0.019, 0.003), (0.020, 0)], 12), move(sx * 0.062, 0.487, -0.121) @ rot("X", -78)), "spine", 1), GOLD)
    chain = [(Vector((lerp(-0.055, 0.055, i / 8), 0.487 - 0.016 * math.sin(math.pi * i / 8), -0.127)), Vector((0, 0, -1))) for i in range(9)]
    p.add(weigh(ribbon(chain, 0.007, 0.005), "spine", 1), GOLD)
    crest_spot(p, s, 0.075, 0.33)
    return p


def inward(at, u, v, by):
    """A step toward the inside of an open surface."""
    d = 0.01
    a = Vector(at(min(1, u + d), v)) - Vector(at(max(0, u - d), v))
    b = Vector(at(u, min(1, v + d))) - Vector(at(u, max(0, v - d)))
    n = a.cross(b).normalized()
    p = Vector(at(u, v))
    if n.dot(Vector((p.x, 0, p.z))) > 0:
        n = -n
    return n * by


def fix_cape(bm, inside=False):
    bm.normal_update()
    score = sum(f.normal.dot(Vector((f.calc_center_median().x, 0, f.calc_center_median().z))) * f.calc_area() for f in bm.faces)
    if (score < 0) != inside:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.normal_update()
    return bm


def shirt_collar(p, s0, shirt):
    """A folded collar, its points in front."""
    for sx in (1, -1):

        def fold(u, v, off=0.0):
            a = lerp(math.pi - 0.16, 0.0, u) * sx  # from the front to the back
            front = smooth((0.42 - u) / 0.42)
            high = 0.549 - 0.024 * smooth((0.35 - u) / 0.35)
            # Inside the neck, up over the fold, down onto the shirt.
            if v < 0.3:
                k = v / 0.3
                return trunk(a / TAU, lerp(high - 0.022, high, k), lerp(0.002, 0.007, k) + off)
            k = (v - 0.3) / 0.7
            low = high - 0.034 - 0.022 * front
            y = lerp(high, low, k)
            a -= sx * 0.30 * front * k  # the points spread
            q, n = s0.round(a, min(y, 0.543), 0.0)
            return Vector((q.x, y, q.z)) + Vector((math.sin(a), 0.5, math.cos(a))).normalized() * (0.006 + 0.007 * math.sin(math.pi * min(1, k * 1.1)) + off)

        bm = grid(16, 9, fold, closed=False)
        bm.normal_update()
        f = max(bm.faces, key=lambda f: f.calc_center_median().y - 9 * (f.index < 48))
        if f.normal.dot(Vector((f.calc_center_median().x, 0.03, f.calc_center_median().z))) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        p.add(weigh(bm, "spine", 1), shirt)
        edge = [(fold(0, v / 8), Vector((0, 0.2, -1)).normalized()) for v in range(3, 9)] + [(fold(u / 16, 1.0), Vector((math.sin(lerp(math.pi, 0, u / 16) * sx), 0.3, math.cos(lerp(math.pi, 0, u / 16) * sx))).normalized()) for u in range(1, 17)]
        p.add(weigh(ribbon(edge, 0.005, 0.0022), "spine", 1), shirt)


def scholar():
    p = outfit("scholar", 5800)
    shirt = "#e9e2d2:cloth"
    under = top(0.010, seed=4.0, loose=0.8)
    s0 = Surface(under)
    neck, cloth, _ = cut(under, vee(0.480, 0.042, 9))
    p.add(neck, SKIN)
    p.add(split(cloth, lambda c: c.y > 0.20)[0], shirt)
    neck_hole(p, mat="#cfc8b8:cloth")

    shirt_collar(p, s0, shirt)

    # The vest: buttoned, open at the neck, cut out round the arms.
    def body(u, v):
        y = lerp(0.545, -0.045, v)
        return trunk(u, y, 0.024 + 0.35 * folds_top(u, y, 5.0))

    whole = fix_out(grid(64, 40, body))

    def sewn(c):  # above 0 where there's cloth
        arm = math.hypot((c.z - 0.002) / 0.082, (c.y - 0.392) / 0.116) - 1
        open_ = abs(c.x) - 0.083 * min(1.0, max(0.0, (c.y - 0.232) / 0.285)) ** 0.85 if c.z < 0 and c.y > 0.232 else 0.2
        return min(arm * 0.1, open_, 0.531 - c.y)

    vest, rest, edges = cut(whole, sewn)
    rest.free()
    s = Surface(vest)
    s.trees += s0.trees
    strap = over_shoulder(s, 1, -0.135, 0.105, 0.04, 0.008)
    tuck(vest, strap, 0.034, 0.005)
    p.add(weigh(vest, "spine", bend_spine), MAIN)
    for line in edges[:3]:
        loop = (line[0][0] - line[-1][0]).length < 0.004
        p.add(weigh(ribbon(lifted(smoothed(line, 3), 0.001), 0.012, 0.005), "spine", bend_spine), DARK)
    for i in range(4):
        button(p, s, 0.0, 0.215 - i * 0.052, 0.009, BRASS)
    belt(p, LEATHER, y=-0.004, wide=0.04, out=0.030, buckle=None)
    # The strap and the satchel at the hip, a scroll in it.
    p.add(weigh(ribbon(strap, 0.034, 0.006, flat=True), "spine", bend_spine), LEATHER)
    bag = transform(prism(rounded(0.17, 0.14, 0.02), -0.032, 0.032, bevel=0.008), move(-0.205, -0.075, 0.0) @ rot("Y", -90) @ rot("X", 4))
    p.add(weigh(bag, "spine", 0), LEATHER)
    flap = transform(prism(rounded(0.176, 0.085, 0.02, y=0.030), 0.030, 0.042, bevel=0.003), move(-0.205, -0.075, 0.0) @ rot("Y", -90) @ rot("X", 4))
    p.add(weigh(flap, "spine", 0), STRAP)
    p.add(weigh(transform(ball(0.008, seg=8, rings=5), move(-0.252, -0.080, 0.0)), "spine", 0), BRASS)
    for k, z in enumerate((-0.028, 0.012)):
        roll = lathe([(0, 0), (0.013, 0), (0.013, 0.09), (0.006, 0.09), (0.005, 0.085)], 10, cap=False)
        p.add(weigh(transform(fix_normals(roll), move(-0.203 + 0.006 * k, -0.03, z) @ rot("X", 9 - 16 * k)), "spine", 0), "#efe3c2:plain")
    for side in (1, -1):
        sleeve(p, shirt, side, [(0, 0.060), (0.08, 0.064), (0.18, 0.067), (0.26, 0.066), (0.33, 0.058), (0.355, 0.052)], 4.0, 1.2, cuff=shirt, cuff_wide=0.038, n=20, rows=26)
        forearm(p, side, start=0.32)
        boot(p, BOOTS, side, 0.12)
    trousers(p, PANTS, 0.006, down=0.80)
    crest_spot(p, s, 0.098, 0.30)
    return p


def rogue():
    p = outfit("rogue", 5600)
    hide, dark, edge = "#3b3442:grain", "#241f2a:grain", "#5a4636:grain"
    bm = top(0.014, seed=5.0, loose=0.55)
    s = Surface(bm)
    # Across the chest: a strap with three throwing knives.
    strap = over_shoulder(s, 1, -0.12, 0.10, 0.07, 0.008)
    tuck(bm, strap, 0.046, 0.004)
    p.add(bm, hide)
    # Stitched panels: two seams down the front, one down the middle with studs.
    for sx in (1, -1):
        line = on_line(s, [(0.075 * sx, 0.05), (0.095 * sx, 0.22), (0.115 * sx, 0.36), (0.10 * sx, 0.47)], 0.002, 14)
        p.add(weigh(ribbon(line, 0.011, 0.004), "spine", bend_spine), dark)
    line = on_line(s, [(0.022, 0.05), (0.020, 0.25), (0.014, 0.40), (0.006, 0.485)], 0.002, 12)
    p.add(weigh(ribbon(line, 0.024, 0.006, flat=True), "spine", bend_spine), dark)
    skirt(p, hide, 0.26, 0.05, 0.014, 3.0, hem=dark, hem_wide=0.02, rows=6)
    belt(p, dark, wide=0.056, buckle=STEEL)
    belt(p, edge, y=-0.052, wide=0.034, thick=0.007, out=0.034)
    pouch(p, 0.02, -0.01, back=True, mat=edge)
    pouch(p, 0.12, -0.012, mat=edge, k=0.85)
    p.add(weigh(ribbon(strap, 0.046, 0.007, flat=True), "spine", bend_spine), dark)
    for i in range(3):
        k = 0.16 + i * 0.27
        x, y = lerp(-0.12, 0.10, k), lerp(0.07, 0.44, k)
        a, n = s.on(x, y, False, 0.021)
        way = facing(a, n, roll=math.radians(18))
        blade_ = loft([[(w, h, 0), (0, h, 0.004), (-w, h, 0), (0, h, -0.002)] for h, w in ((-0.052, 0.0005), (-0.036, 0.008), (0.0, 0.010), (0.012, 0.010))])
        p.add(weigh(transform(fix_normals(blade_), way), "spine", bend_spine), STEEL)
        p.add(weigh(transform(box(-0.006, 0.006, 0.012, 0.050, -0.003, 0.006, 0.002), way), "spine", bend_spine), edge)
        p.add(weigh(transform(lathe([(0.004, -0.0025), (0.009, 0), (0.004, 0.0025)], 8, cap=False), way @ move(0, 0.058, 0) @ rot("X", 90)), "spine", bend_spine), STEEL)
    for side in (1, -1):
        sleeve(p, hide, side, [(0, 0.062), (0.10, 0.058), (0.24, 0.053), (0.40, 0.047), (0.52, 0.040), (0.55, 0.039)], 5.0, 0.8)
        bracer(p, edge, side, 0.39, 0.55, 0.054, 0.044, trim=dark)
        boot(p, dark, side, 0.32, cuff=edge, straps=2, r=0.059)
    trousers(p, "#2e2934:cloth", 0.002, down=0.56)
    pauldron(p, 1, "#2a2430:grain", STEEL)
    hood_down(p, MAIN, 1.0, 2.0)
    crest_spot(p, s, 0.112, 0.285)
    return p


def pauldron(p, side, mat, edge, plates=3, big=0.0):
    """Shoulder plates, one over the other, down onto the arm. They follow it
    halfway."""
    chain = f"arm{'R' if side > 0 else 'L'}"
    c = Vector((side * (SHOULDER.x - 0.004), SHOULDER.y - 0.012, 0))

    def at(u, v, off=0.0, top_=False):
        turn = lerp(-1, 1, u) * math.radians(lerp(180, 100, smooth(v * 1.5)))
        k = v * plates
        lip = 1.0 if top_ else k - math.floor(k - 1e-6) if v > 0 else 0.0
        up = math.radians(lerp(90, -16, v**0.9))
        r = 0.076 + big + 0.009 * lip + 0.017 * smooth(v * 1.2) + off
        out = r * math.cos(up)
        return c + Vector((side * math.cos(turn) * out, math.sin(up) * r * (1.0 if up > 0 else 1.5), math.sin(turn) * out * 1.06))

    along = lambda q: 0.62 + 0.35 * smooth((c.y + 0.05 - q.y) / 0.09)
    rows = plates * 4
    bm = grid(22, rows, lambda u, v: at(u, v), closed=False)
    p.add(weigh(away(bm, c), chain, along), mat)
    inner = grid(14, 5, lambda u, v: at(u, 0.35 + 0.65 * v, -0.012), closed=False)
    p.add(weigh(away(inner, c, True), chain, along), SHADE)
    for i in range(1, plates + 1):
        v = i / plates
        line = []
        for j in range(23):
            q = at(j / 22, v, 0.0, True)
            line.append((q, (q - c).normalized()))
        p.add(weigh(ribbon(line, 0.010 if i < plates else 0.014, 0.004), chain, along), edge)


def away(bm, c, inside=False):
    """Turns every face to look away from c (or toward it)."""
    bm.normal_update()
    wrong = [f for f in bm.faces if (f.normal.dot(f.calc_center_median() - c) < 0) != inside]
    bmesh.ops.reverse_faces(bm, faces=wrong)
    bm.normal_update()
    return bm


def druid():
    p = outfit("druid", 6000)
    p.details = None  # (hundreds of leaves)
    bark = "#6b4a30:bark"
    green, deep, pale = "#4f9a4a:leaf", "#3a7a36:leaf", "#79b45a:leaf"
    bm = top(0.015, seed=6.0)
    s = Surface(bm)
    p.add(bm, MAIN)
    skirt(p, MAIN, 0.78, 0.16, 0.055, 4.0, hem=DARK, hem_wide=0.05)
    # A belt of vines, with an acorn.
    for ph, r in ((0.0, 0.009), (2.1, 0.007), (4.2, 0.0075)):
        path = []
        f = round_waist(0.012, 0.027)
        for i in range(41):
            a, n = f((i % 40) / 40)
            path.append(tuple(a + n * (0.007 * math.cos(i * 1.1 + ph)) + Vector((0, 0.013 * math.sin(i * 1.1 + ph), 0))))
        p.add(weigh(tube(path, r, 5, caps=False), "spine", 0.15), "#5f7a38:bark")
    r = Rand(5)
    f = round_waist(0.012, 0.036)
    for i in range(9):
        a, n = f(r())
        p.add(weigh(transform(leaf(0.05, 0.026, 0.2), facing(a, n, roll=r(0, TAU))), "spine", 0.15), pale if i % 3 else green)
    a, n = f(0.43)
    nut = move(*(a + n * 0.012 + Vector((0, -0.045, 0))))
    p.add(weigh(transform(lathe([(0, -0.030), (0.008, -0.024), (0.0165, -0.006), (0.0165, 0.006), (0.012, 0.012)], 10, cap=False), nut), "spine", 0.1), "#b07a42:grain")
    p.add(weigh(transform(lathe([(0.0175, 0.004), (0.0195, 0.010), (0.014, 0.020), (0.004, 0.024), (0.003, 0.036), (0, 0.036)], 10, cap=False), nut), "spine", 0.1), bark)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.066), (0.10, 0.065), (0.24, 0.060), (0.34, 0.063), (0.44, 0.073), (0.50, 0.080)], 6.0, 1.1, (0.94, 1.08), cuff=bark, cuff_wide=0.03)
        forearm(p, side, start=0.40)
        boot(p, "#5c4630:grain", side, 0.15)
    trousers(p, PANTS, -0.010, down=0.80)  # (thin: nobody sees them, and they mustn't come through)
    # A mantle of leaves, in rows from the shoulders up to the neck.
    shoulders = curve([(0.0, 0.284, 0.146, 0.425), (0.3, 0.272, 0.140, 0.478), (0.55, 0.226, 0.128, 0.512), (0.8, 0.160, 0.110, 0.530), (1.0, 0.112, 0.094, 0.540)])
    base = fix_out(grid(30, 6, lambda u, v: Vector((math.sin(u * TAU) * (shoulders(1 - v)[0] - 0.012), shoulders(1 - v)[2] - 0.006, math.cos(u * TAU) * (shoulders(1 - v)[1] - 0.010)))))
    p.add(weigh(base, "spine", 1), deep)
    for row, (t, n, long) in enumerate(((0.0, 26, 0.115), (0.25, 25, 0.110), (0.48, 22, 0.105), (0.70, 18, 0.10), (0.90, 14, 0.085))):
        rx, rz, y = shoulders(t)
        for i in range(n):
            a = TAU * (i + 0.5 * (row % 2) + r(-0.15, 0.15)) / n
            sn, c = math.sin(a), math.cos(a)
            at = Vector((sn * rx, y + r(-0.006, 0.006) - 0.02 * max(0, -c) * (1 - t), c * rz))
            out = Vector((sn / rx, 0, c / rz)).normalized()
            down = lerp(18, 38, t) + r(-7, 7)
            z = (out * math.cos(math.radians(down)) + Vector((0, math.sin(math.radians(down)), 0))).normalized()
            m = facing(at + z * 0.004, z, roll=math.pi + r(-0.22, 0.22))
            p.add(weigh(transform(leaf(long * r(0.9, 1.15), long * 0.52, 0.16), m), "spine", 1), (green, deep, green, pale)[int(r(0, 3.99))])
    # Leaves sewn along the hem: they lie on the cloth.
    at = skirt_at(HIP.y + 0.05, 0.78, 0.16, 0.055, 4.0)
    for i in range(22):
        u = (i + r(-0.2, 0.2)) / 22
        v = r(0.86, 0.93)
        q = at(u, v)
        out = Vector((math.sin(u * TAU), 0.1, math.cos(u * TAU))).normalized()
        p.add(weigh(transform(leaf(0.085 * r(0.85, 1.15), 0.045, 0.1), facing(q + out * 0.010, out, roll=math.pi + r(-0.5, 0.5))), "skirt", 0), (green, deep, pale)[i % 3])
    hood_down(p, "#6b4a30:cloth", 0.8, 3.0)
    crest_spot(p, s, 0.085, 0.27)
    return p


def muscles(u, y):
    """What a fighter's chest looks like: how far it stands out."""
    a = u * TAU
    sn, c = math.sin(a), math.cos(a)
    w, front, back = TRUNK(y)
    x = sn * w
    out = 0.0
    if c < 0:  # in front
        k = -c
        pec = math.exp(-(((abs(x) - 0.072) / 0.062) ** 4)) * smooth((y - 0.292) / 0.030) * smooth((0.455 - y) / 0.085)
        out += 0.024 * pec * smooth(k * 1.8)
        out -= 0.010 * math.exp(-((x / 0.010) ** 2)) * smooth((y - 0.29) / 0.03) * smooth((0.44 - y) / 0.03)
        # Three rows of two.
        for row in (0.255, 0.195, 0.135):
            out += 0.0095 * math.exp(-(((abs(x) - 0.030) / 0.024) ** 4)) * math.exp(-(((y - row) / 0.025) ** 4))
        out += 0.006 * math.exp(-(((abs(x) - 0.112) / 0.028) ** 2)) * smooth((y - 0.06) / 0.05) * smooth((0.27 - y) / 0.06) * (1 + 0.6 * math.sin(y * 130 + abs(x) * 60))
        out += 0.006 * math.exp(-(((y - 0.468) / 0.012) ** 2)) * smooth((abs(x) - 0.02) / 0.03) * smooth((0.15 - abs(x)) / 0.03)  # collarbones
    else:
        out += 0.014 * math.exp(-(((abs(x) - 0.095) / 0.05) ** 2)) * smooth((y - 0.2) / 0.08) * smooth((0.46 - y) / 0.06)
        out -= 0.009 * math.exp(-((x / 0.016) ** 2)) * smooth((y - 0.03) / 0.06) * smooth((0.44 - y) / 0.05)
    # Under the arms.
    out += 0.016 * smooth((abs(sn) - 0.75) / 0.25) * smooth((y - 0.18) / 0.12) * smooth((0.42 - y) / 0.06)
    return out


def monk():
    p = outfit("monk", 6000)
    bm = grid(60, 56, lambda u, v: trunk(u, lerp(0.555, -0.03, v), 0.004 + muscles(u, lerp(0.555, -0.03, v))))
    s = Surface(bm)
    p.add(weigh(fix_out(bm), "spine", bend_spine), SKIN)
    for side in (1, -1):
        # Shoulder, biceps and triceps, forearm.
        def bulk(a, d):
            c = math.cos(a)
            out = 0.012 * math.exp(-(((d - 0.155) / 0.055) ** 2)) * max(0, c) ** 1.5
            out += 0.010 * math.exp(-(((d - 0.135) / 0.06) ** 2)) * max(0, -c) ** 1.5
            out += 0.008 * math.exp(-(((d - 0.37) / 0.045) ** 2)) * (0.5 + 0.5 * math.cos(2 * a - 0.8))
            return out

        prof = [(-0.058, 0.012), (-0.052, 0.033), (-0.034, 0.056), (-0.006, 0.071), (0.05, 0.071), (0.10, 0.057), (0.16, 0.054), (0.23, 0.050), (0.29, 0.046), (0.34, 0.050), (0.38, 0.051), (0.46, 0.043), (0.545, 0.033), (0.575, 0.032)]
        chain = f"arm{'R' if side > 0 else 'L'}"
        slope = lambda d: (-0.040 * (1 - smooth((d + 0.055) / 0.13)), 0.0)
        p.add(weigh(fix_out(limb(side, SHOULDER, prof, 20, 40, bulk, (0.95, 1.02), slope)), chain, along_arm), SKIN)
        # Wrapped wrists and palms.
        for i in range(5):
            d = 0.455 + i * 0.022
            r0 = lerp(0.046, 0.036, i / 4)
            band = [(d - 0.013, r0 - 0.003), (d - 0.010, r0 + 0.003), (d + 0.010, r0 + 0.002), (d + 0.013, r0 - 0.004)]
            p.add(weigh(fix_out(limb(side, SHOULDER, band, 14, 3, lambda a, q, i=i: 0.0015 * math.sin(a + i * 2.1), (0.95, 1.02), lambda q, i=i: (0, 0.0))), chain, along_arm), "#e8e0cc:cloth")
        sandal(p, side)
    belt(p, MAIN, y=0.018, wide=0.105, thick=0.012, out=0.018)
    belt(p, DARK, y=0.018, wide=0.030, thick=0.018, out=0.016)
    sash_tails(p, MAIN, -0.085, 0.020, (0.34, 0.27), 0.065)
    trousers(p, PANTS, 0.034, down=0.765)
    a, n = round_waist(0.018, 0.032)(0.485)
    p.extra["crest"] = [round(v, 4) for v in (*a, *n)]
    p.extra["crestOn"] = "hips"
    # Beads round the neck.
    for i in range(26):
        a = TAU * i / 26
        c = -math.cos(a)
        y = 0.505 - 0.075 * smooth((c + 0.3) / 1.3)
        hit = s.round(math.pi - a, y, 0.008)[0] if c > -0.4 else trunk(0.5 - i / 26, 0.515, 0.020)
        p.add(weigh(transform(ball(0.0125, seg=8, rings=5), move(*hit)), "spine", 1), "#7a3f24:grain")
    return p


def sandal(p, side):
    """A bare foot in a sandal, its ankle wrapped."""
    chain = f"leg{'R' if side > 0 else 'L'}"
    boot(p, SKIN, side, 0.10, sole="#7a5a3a:grain", r=0.044)
    for i in range(4):
        d = THIGH + SHIN - 0.085 + i * 0.022
        r = lerp(0.047, 0.045, i / 3)
        p.add(weigh(fix_out(limb(side, HIP, [(d - 0.013, r - 0.004), (d - 0.010, r + 0.003), (d + 0.010, r + 0.002), (d + 0.013, r - 0.004)], 14, 3, None, (0.98, 1.06), lambda q: (0, 0.004))), chain, along_leg), "#e8e0cc:cloth")
    ground = HIP.y - THIGH - SHIN - SOLE
    x0 = side * HIP.x
    for z, h, w in ((-0.125, 0.052, 0.054), (-0.055, 0.074, 0.050)):
        line = []
        for i in range(9):
            a = math.radians(lerp(0, 180, i / 8))
            line.append((Vector((x0 + math.cos(a) * w, ground + 0.016 + math.sin(a) * h, z + 0.010 * math.sin(a))), Vector((math.cos(a), math.sin(a), 0))))
        p.add(weigh(ribbon(line, 0.026, 0.004, flat=True), chain, 3), LEATHER)


def battlemage():
    p = outfit("battlemage", 6200)
    bm = top(0.010, seed=7.0, loose=0.25)
    s0 = Surface(bm)
    p.add(bm, MAIN)
    skirt(p, MAIN, 0.34, 0.08, 0.028, 5.0, hem=TRIM, hem_wide=0.028, rows=7)

    # The breastplate: a ridge down the middle, a waist, rolled edges.
    def plate(u, v):
        y = lerp(0.500, 0.045, v)
        a = lerp(-1, 1, u) * math.radians(lerp(66, 78, smooth(v * 3)) if v < 0.7 else 78)
        q = trunk(0.5 + a / TAU, y, 0.028 + 0.014 * math.exp(-(((y - 0.30) / 0.10) ** 2)))
        ridge = math.exp(-abs(a) * 5)
        q.z -= 0.016 * ridge * smooth((y - 0.05) / 0.1) + 0.0
        if y > 0.44:
            q.z += 0.10 * ((y - 0.44) / 0.06) ** 2 * 0.1
        return q

    front = grid(26, 20, plate, closed=False)
    s = Surface(front)
    p.add(weigh(fix_cape(front), "spine", bend_spine), STEEL)
    back = grid(22, 14, lambda u, v: trunk(lerp(-0.21, 0.21, u) % 1, lerp(0.49, 0.05, v), 0.024), closed=False)
    p.add(weigh(fix_cape(back), "spine", bend_spine), STEEL)
    # Edges and engraving in the trim's color.
    for line in (
        [plate(u / 24, 0.0) for u in range(25)],
        [plate(0.0, v / 14) for v in range(15)],
        [plate(1.0, v / 14) for v in range(15)],
        [plate(u / 24, 1.0) for u in range(25)],
    ):
        p.add(weigh(ribbon([(q, Vector((q.x, 0, q.z)).normalized()) for q in line], 0.017, 0.007), "spine", bend_spine), "trim:metal")
    for sx in (1, -1):
        line = [plate(0.5 + sx * 0.5 * x, v) for x, v in ((0.05, 0.72), (0.20, 0.60), (0.40, 0.44), (0.52, 0.30), (0.50, 0.16))]
        f = curve([(i / 4, *q) for i, q in enumerate(line)])
        pts = [Vector(f(i / 12)) for i in range(13)]
        p.add(weigh(ribbon([(q + Vector((0, 0, -0.002)), Vector((q.x, 0, q.z)).normalized()) for q in pts], 0.010, 0.005, lambda t: 0.35 + 0.65 * math.sin(math.pi * min(1, t + 0.12))), "spine", bend_spine), "trim:metal")
        # Side straps.
        strap = [(trunk(0.5 - sx * lerp(0.20, 0.33, i / 5), 0.17, 0.030), Vector((-sx if False else math.copysign(1, trunk(0.5 - sx * 0.25, 0.17).x), 0, 0))) for i in range(6)]
        p.add(weigh(ribbon(strap, 0.028, 0.005, flat=True), "spine", bend_spine), LEATHER)
    gem_, n = s.on(0, 0.345, False, 0.002)
    p.add(weigh(transform(stud([(0, 0.013), (0.012, 0.009), (0.019, 0.0)], 8, sides=True), facing(gem_, n) @ rot("X", 90)), "spine", 1), "#6fc4ff:plain+glow")
    p.add(weigh(transform(lathe([(0.018, 0.0), (0.019, 0.006), (0.024, 0.006), (0.026, 0.0)], 12, cap=False), facing(gem_, n) @ rot("X", 90)), "spine", 1), "trim:metal")
    # The collar.
    ring = [(0.0, 0.094, 0.082, 0.500), (0.25, 0.088, 0.080, 0.525), (0.6, 0.090, 0.083, 0.552), (0.85, 0.097, 0.090, 0.566), (1.0, 0.094, 0.087, 0.566)]
    f = curve(ring)
    collar = grid(26, 8, lambda u, v: Vector((math.sin(u * TAU) * f(1 - v)[0], f(1 - v)[2] - 0.016 * smooth(-math.cos(u * TAU)), math.cos(u * TAU) * f(1 - v)[1] + 0.004)))
    p.add(weigh(fix_out(collar), "spine", 1), STEEL)
    belt(p, LEATHER, wide=0.058, buckle="trim:metal", out=0.030)
    # Plates over the hips.
    for sx in (1, -1):
        for k, (ang, tall) in enumerate(((0.36, 0.135), (0.72, 0.12))):
            a = math.pi - sx * ang * 1.25
            rows = []
            for i in range(7):
                t = i / 6
                r = 0.186 + 0.052 * t
                w = 0.052 * (1 - 0.35 * smooth((t - 0.55) / 0.45))
                rows.append([tuple(Vector((math.sin(a + q * w / 0.17), 0, math.cos(a + q * w / 0.17) * 0.86)) * (r + 0.008 * math.cos(q * 1.4)) + Vector((0, -0.008 - tall * t, 0))) for q in (-1, -0.6, -0.2, 0.2, 0.6, 1)])
            tasset = loft(rows, closed=False)
            p.add(weigh(fix_cape(tasset), "spine", 0), STEEL)
            edge = [Vector(rows[i][0]) for i in range(7)] + [Vector(q) for q in rows[-1][1:-1]] + [Vector(rows[i][5]) for i in range(6, -1, -1)]
            p.add(weigh(ribbon([(q, Vector((q.x, 0, q.z)).normalized()) for q in edge], 0.010, 0.005), "spine", 0), "trim:metal")
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.062), (0.10, 0.060), (0.22, 0.055), (0.30, 0.046), (0.40, 0.042), (0.52, 0.035), (0.55, 0.034)], 7.0, 0.7)
        pauldron(p, side, STEEL, "trim:metal", 3, 0.004)
        bracer(p, STEEL, side, 0.385, 0.55, 0.058, 0.046, trim="trim:metal")
        elbow = limb(side, SHOULDER, [(0.262, 0.045), (0.275, 0.060), (0.30, 0.067), (0.325, 0.060), (0.338, 0.045)], 16, 8, lambda a, d: 0.014 * max(0, -math.cos(a)) ** 3, (0.96, 1.02))
        p.add(weigh(fix_out(elbow), f"arm{'R' if side > 0 else 'L'}", 1.5), STEEL)
        boot(p, "#8d93a1:metal", side, 0.31, sole="#3a3a44:metal", r=0.060, trimmed="trim:metal")
        knee = limb(side, HIP, [(0.365, 0.060), (0.38, 0.080), (0.43, 0.086), (0.47, 0.080), (0.50, 0.060)], 16, 9, lambda a, d: 0.016 * max(0, math.cos(a)) ** 3 * math.exp(-(((d - 0.43) / 0.03) ** 2)), (0.98, 1.02))
        p.add(weigh(fix_out(knee), f"leg{'R' if side > 0 else 'L'}", 1.5), STEEL)
    trousers(p, PANTS, 0.0, down=0.56)
    crest_spot(p, s, 0.082, 0.395)
    return p


def archmage():
    p = outfit("archmage", 6400)
    bm = top(0.017, seed=8.0)
    p.add(bm, MAIN)
    # A long embroidered panel down the front, with stars.
    at = skirt(p, MAIN, 0.86, 0.20, 0.060, 6.0, hem=TRIM, hem_wide=0.075, n=70, rows=14, panel=(0.052, 0.013, DARK, TRIM))
    for i in range(5):
        v = 0.17 + i * 0.145
        wide = TAU * (WAIST + 0.20 * v)

        def on(x, y, up):
            u = 0.5 + x / wide
            return at(u, v - y / 0.86) + Vector((math.sin(u * TAU), 0, math.cos(u * TAU))) * up

        rays = [(math.sin(TAU * k / 8) * (0.021 if k % 2 == 0 else 0.0065), math.cos(TAU * k / 8) * (0.031 if k % 2 == 0 else 0.0075)) for k in range(8)]
        bm = new()
        faces(bm, [on(0, 0, 0.007)] + [on(x, y, 0.0035) for x, y in rays], [(0, 1 + k, 1 + (k + 1) % 8) for k in range(8)])
        p.add(weigh(fix_cape(bm), "skirt", 0), TRIM)
    belt(p, TRIM, wide=0.074, thick=0.012, out=0.027)
    belt(p, GOLD, wide=0.012, thick=0.016, out=0.027, y=0.034)
    belt(p, GOLD, wide=0.012, thick=0.016, out=0.027, y=-0.010)
    c, n = round_waist(0.012, 0.040)(0.5)
    p.add(weigh(transform(stud([(0, 0.014), (0.016, 0.011), (0.026, 0.004), (0.027, 0.0)], 14), facing(c, n) @ rot("X", 90)), "spine", 0.15), GOLD)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.069), (0.10, 0.069), (0.22, 0.067), (0.32, 0.076), (0.42, 0.098), (0.49, 0.118)], 8.0, 1.2, (0.86, 1.14), cuff=TRIM, cuff_wide=0.055, n=26, rows=36)
        # A tight sleeve inside the wide one.
        chain = f"arm{'R' if side > 0 else 'L'}"
        p.add(weigh(fix_out(limb(side, SHOULDER, [(0.38, 0.040), (0.46, 0.043), (0.535, 0.036), (0.55, 0.036)], 14, 6)), chain, along_arm), DARK)
        boot(p, BOOTS, side, 0.15, trimmed=TRIM)
    trousers(p, PANTS, -0.010, down=0.80)  # (thin: nobody sees them, and they mustn't come through)

    # A mantle: over the shoulders, with a point in front and behind.
    def mantle(u, v):
        a = u * TAU
        sn, co = math.sin(a), math.cos(a)
        rx, rz, y = curve([(0.0, 0.088, 0.082, 0.540), (0.18, 0.130, 0.100, 0.527), (0.42, 0.220, 0.128, 0.500), (0.62, 0.278, 0.150, 0.458), (0.8, 0.298, 0.164, 0.405), (1.0, 0.304, 0.174, 0.345)])(v)
        point = max(0.0, abs(co) - 0.55) / 0.45
        y -= 0.085 * point * smooth((v - 0.55) / 0.45)
        out = 0.007 * smooth((v - 0.4) / 0.4) * math.sin(a * 13 + 1)
        return Vector((sn * (rx + out), y, co * (rz + out + 0.012 * point * v)))

    over = fix_out(grid(48, 14, lambda u, v: mantle(u, v * 0.9)))
    s = Surface(over)
    p.add(weigh(over, "spine", 1), MAIN)
    p.add(weigh(fix_out(grid(48, 3, lambda u, v: mantle(u, lerp(0.9, 1.0, v)) + Vector((math.sin(u * TAU), 0, math.cos(u * TAU))) * 0.004)), "spine", 1), TRIM)
    p.add(weigh(fix_out(grid(28, 5, lambda u, v: mantle(u, lerp(0.55, 0.995, v)) - Vector((math.sin(u * TAU), 0, math.cos(u * TAU))) * 0.006), inward=True), "spine", 1), SHADE)

    # The cape under it.
    def cape(u, v):
        a = lerp(-1, 1, u) * math.radians(76)
        sn, co = math.sin(a), math.cos(a)
        rx, rz, y = lerp(0.265, 0.43, v), lerp(0.150, 0.395, v), lerp(0.43, -0.74, v)
        w = 0.5 * math.sin(a * 9 + 0.6) + 0.4 * math.sin(a * 14 + 2)
        out = 0.036 * smooth(v / 0.5) * (1 - (1 - max(0, min(1, 0.5 + 0.55 * w))) ** 1.8)
        return Vector((sn * (rx + out), y, co * (rz + out) + 0.012))

    bend = lambda q: smooth((0.47 - q.y) / 0.42)
    p.add(weigh(fix_cape(grid(40, 14, lambda u, v: cape(u, v * 0.93), closed=False)), "cape", bend), DARK)
    p.add(weigh(fix_cape(grid(40, 2, lambda u, v: cape(u, lerp(0.93, 1, v)) * 1.004, closed=False)), "cape", bend), TRIM)
    p.add(weigh(fix_cape(grid(18, 7, lambda u, v: cape(u, v * 0.99) + inward(cape, u, v, 0.007), closed=False), True), "cape", bend), MAIN)
    p.extra["cape"] = [0, 0.49, 0.06]

    # A tall collar, open in front, with a gold edge.
    def collar(u, v):
        a = lerp(-1, 1, u) * math.radians(142)
        tall = 0.135 * (0.55 + 0.45 * math.cos(a * 0.62))
        r = lerp(0.082, 0.150, v**1.2)
        return Vector((math.sin(a) * r * 1.04, 0.520 + tall * v, math.cos(a) * r * 0.98 + 0.006 + 0.012 * v))

    p.add(weigh(fix_cape(grid(26, 7, collar, closed=False)), "spine", 1), MAIN)
    p.add(weigh(fix_cape(grid(26, 7, lambda u, v: collar(u, v) + inward(collar, u, v, 0.007), closed=False), True), "spine", 1), TRIM)
    edge = [collar(0, v / 5) for v in range(6)] + [collar(u / 20, 1) for u in range(1, 20)] + [collar(1, v / 5) for v in range(5, -1, -1)]
    p.add(weigh(tube([tuple(q) for q in edge], 0.006, 6), "spine", 1), GOLD)
    # The brooch.
    c, n = s.on(0, 0.335, False, 0.001)
    face_ = facing(c, n)
    p.add(weigh(transform(stud([(0, 0.006), (0.030, 0.006), (0.038, 0.002), (0.038, -0.004)], 16), face_ @ rot("X", 90)), "spine", 1), GOLD)
    p.add(weigh(transform(stud([(0, 0.024), (0.013, 0.019), (0.022, 0.006)], 8, sides=True), face_ @ rot("X", 90)), "spine", 1), "#8fe3ff:plain+glow")
    crest_spot(p, s, 0.112, 0.405)
    return p


OUTFITS = [robe, tunic, cloak, scholar, rogue, druid, monk, battlemage, archmage]
