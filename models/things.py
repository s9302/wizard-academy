# What lies, flies and bursts out of the ground in the arenas: the pickups,
# the bosses' rocks and ice, the flags' poles, the Ditchquid ball. Run by
# build.sh.
#
# They're made like the monsters (monsters.py), but most of them don't bend.
# Pickups float around their middle; the rest stands on y = 0, except for the
# boulder and the ball, which are 1 m in radius. "stone" and "team" are colors
# the game fills in.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import clothes, pack
from lib.body import grid
from lib.clay import *
from lib.shapes import *

GOLD = "#e0b04a:metal"
STEEL = "#aab4c4:metal"


class Thing(Beast):
    def __init__(self, name, smooth=50, big=1.0, joints=()):
        super().__init__(name, [("body", None, 0, 0, 0), *joints], smooth=smooth)
        self.small = 0.03
        if big != 1.0:
            self.extra["big"] = big

    def lay(self, bm, mat, *places, wear=None):
        return self.put_on("body", bm, mat, *places, wear=wear)

    def adopt(self, piece, place):
        """Another piece, whole."""
        self.put(piece, place)
        chain, uv, own = self.bm.verts.layers.float["chain"], self.bm.loops.layers.uv["uv"], self.bm.faces.layers.int["own"]
        for v in self.bm.verts:
            v[chain] = 0
        for f in self.bm.faces:
            if self.mats[f.material_index].split("+")[0].split(":")[1] not in self.OWN:
                f[own] = 1
                for loop in f.loops:
                    loop[uv].uv = (0.0, 0.0)


def torus(r, thick, n=28, sides=6, flat=1.0):
    """A ring lying in the plane of x and y."""
    n = fewer(n, 8)
    pts = [(math.cos(TAU * i / n) * r, math.sin(TAU * i / n) * r, 0) for i in range(n)]
    return sweep(rim(thick, thick * flat, sides), pts, closed=True)


def rim(out, high, sides=6):
    """The cross-section of a rounded molding, for sweep()."""
    return [(math.cos(TAU * k / sides) * out, math.sin(TAU * k / sides) * high) for k in range(sides + 1)]


def scaled(outline, k):
    return [(x * k, y * k) for x, y in outline]


def inset(outline, by):
    """The same outline, this much smaller all round."""
    pts = [Vector(p) for p in ccw(outline)]
    out = []
    for i, p in enumerate(pts):
        a, c = (p - pts[i - 1]).normalized(), (pts[(i + 1) % len(pts)] - p).normalized()
        na, nc = Vector((-a.y, a.x)), Vector((-c.y, c.x))
        m = na + nc
        out.append(tuple(p + m * (by / max(0.3, m.dot(na)))))
    return out


# ---- Rock and ice ----


def boulder():
    b = Thing("boulder", 58, 1.3)
    c = Clay(0.05, mirror=False)
    c.stone((0, 0, 0), (1.92, 1.86, 1.90), 21, None, 0.02, 22, 0.16, 0.0)
    c.stone((0.34, -0.40, 0.26), (1.20, 1.00, 1.20), 24, None, 0.10, 16, 0.16, 0.2)
    c.stone((-0.40, 0.22, -0.30), (1.10, 1.10, 1.15), 23, None, 0.10, 16, 0.16, 0.2)
    chips = lambda p, n: 0.055 * rough(p, 0.60, 5) + 0.012 * bumps(p, 0.10, 3) - 0.060 * step(0.60, 0.9, bumps(p, 0.34, 7))
    b.clay(c, "stone>stoneDark:rock", 1500, move=chips, blend=lambda p, n: np.clip(0.42 + 0.55 * rough(p, 0.5, 4) - 0.2 * n[:, 1], 0, 1), tone=lambda p, n: 0.12 * bumps(p, 0.2, 8))
    return b


def crystal(r, tall, seed, lean=0.0):
    """Six-sided, growing up from the origin, its tip a little off its middle."""
    rnd = Rand(seed)
    rings = []
    tip = (rnd(-0.3, 0.3) * r, rnd(-0.3, 0.3) * r)
    for y, w in ((-0.25, 0.72), (tall * 0.18, 0.96), (tall * rnd(0.55, 0.68), rnd(0.74, 0.88)), (tall * rnd(0.86, 0.92), rnd(0.30, 0.42)), (tall, 0.02)):
        k = max(0.0, y / tall) ** 2
        rings.append([(math.cos(TAU * i / 6) * r * w * (1 + 0.10 * math.sin(i * 2.4 + seed)) + tip[0] * k, y, math.sin(TAU * i / 6) * r * w + tip[1] * k) for i in range(6)])
    return fix_normals(loft(rings))


SPIKES = 11


def spikes():
    """Ice bursting out of the ground: every crystal comes up by itself. In a
    circle of 2.4 m."""
    rnd = Rand(31)
    rows, where = [], []
    for i in range(SPIKES):
        a = i * 2.39996 + rnd(-0.2, 0.2)
        d = 0.0 if i == 0 else 0.55 + 1.35 * math.sqrt((i - 0.5) / (SPIKES - 1))
        where.append((math.cos(a) * d, math.sin(a) * d, a, d))
        rows.append((f"spike{i}", "body", math.cos(a) * d, 0, math.sin(a) * d))
    b = Thing("spikes", 12, 1.4, rows)
    b.small = 0.1
    for i, (x, z, a, d) in enumerate(where):
        tall = lerp(3.3, 1.5, min(1, d / 1.9)) * rnd(0.86, 1.14)
        r = lerp(0.40, 0.24, min(1, d / 1.9)) * rnd(0.9, 1.15)
        out = lerp(4, 24, min(1, d / 1.9)) * rnd(0.8, 1.2)
        # Leaning away from the middle.
        lean = rot("Y", -math.degrees(a)) @ rot("Z", -out)
        for k in range(1 if is_far() else 3):
            size = (1.0, 0.58, 0.40)[k]
            t = a + (0, 2.1, 4.0)[k] + rnd(-0.4, 0.4)
            place = move(x + math.cos(t) * r * (0, 0.95, 1.0)[k], 0, z + math.sin(t) * r * (0, 0.95, 1.0)[k]) @ lean @ rot("Z", (0, -9, 7)[k]) @ rot("Y", rnd(0, 60))
            h = tall * size
            b.put_on(f"spike{i}", crystal(r * (1, 0.62, 0.5)[k], h, i * 7 + k), "#4fb2ea>#f4fdff:ice", place, wear=lambda p, y=h: np.clip(p[:, 1] / y * 1.1 - 0.05, 0, 1))
        # Broken bits round its foot.
        if not is_far():
            for k in range(4):
                t, q = rnd(0, TAU), r * rnd(1.2, 1.9)
                s = r * rnd(0.22, 0.42)
                b.put_on(f"spike{i}", crystal(s, s * rnd(1.6, 2.6), i * 13 + k), "#8fd4f7>#f4fdff:ice", move(x + math.cos(t) * q, 0, z + math.sin(t) * q) @ rot("Y", rnd(0, 360)) @ rot("Z", rnd(35, 75)), wear=0.5)
    return b


# ---- Pickups ----


def flame_outline(k=1.0):
    pts = [(0.0, -0.115), (0.050, -0.100), (0.078, -0.055), (0.074, -0.005), (0.050, 0.030), (0.056, 0.075), (0.030, 0.052), (0.018, 0.100), (-0.012, 0.150), (-0.010, 0.085), (-0.040, 0.040), (-0.052, 0.068), (-0.076, 0.010), (-0.076, -0.050), (-0.050, -0.098)]
    return scaled(pts, k)


def tome():
    """A spell book: leather over boards, with bands across its spine, gold
    corners, a clasp, and a flame burning on its cover."""
    b = Thing("tome", 32)
    LEATHER, DARK, PAGES = "#8a2a16>#56150c:hide", "#5e180e>#3a0d08:hide", "#efe2c4:grain"
    w, h, t = 0.47, 0.64, 0.150  # (the spine is at -w / 2)
    worn = lambda p: np.clip(0.4 + 0.5 * rough(p, 0.16, 3), 0, 1)
    for s in (1, -1):
        b.lay(box(-w / 2, w / 2, -h / 2, h / 2, -0.013, 0.013, 0.008), LEATHER, move(0, 0, s * t / 2), wear=worn)
    # The spine: a shell bulging out between the boards, and bands across it.
    def shell(y0, y1, grow):
        n = fewer(12, 5)
        rings = []
        for y in (y0, y0 + 0.004, y1 - 0.004, y1):
            d = grow - (0.003 if y in (y0, y1) else 0)
            out = [(-w / 2 - math.sin(math.pi * i / n) * (0.050 + d), y, -math.cos(math.pi * i / n) * (t / 2 + 0.013 + d * 0.5)) for i in range(n + 1)]
            back = [(-w / 2 + 0.03, y, z) for _, _, z in reversed(out[:: n])]
            rings.append(out + back)
        return fix_normals(loft(rings))

    b.lay(shell(-h / 2, h / 2, 0.0), LEATHER, wear=worn)
    for y in (-0.235, -0.090, 0.090, 0.235):
        b.lay(shell(y - 0.015, y + 0.015, 0.010), DARK, wear=0.3)
        for e in (-1, 1):
            b.lay(shell(y + e * 0.021 - 0.0025, y + e * 0.021 + 0.0025, 0.004), GOLD + "+fine")
    # The pages, a little smaller than the cover, hollow along the front.
    n = fewer(7, 3)
    pw, ph, pt = w / 2 - 0.022, h / 2 - 0.020, t / 2 - 0.012
    edge = [(pw - 0.022 * (1 - (2 * i / n - 1) ** 2), pt * (2 * i / n - 1)) for i in range(n + 1)]
    bm = new()
    lines = 16.0  # (uv: along the leaves, and through them: thin lines)
    verts, polys, uvs = [], [], []

    def strip(points, u0, u1):
        k = len(verts)
        for (a, c), z in points:
            verts.extend([(*a, z), (*c, z)])
        for i in range(len(points) - 1):
            z0, z1 = points[i][1], points[i + 1][1]
            polys.append((k + 2 * i, k + 2 * i + 1, k + 2 * i + 3, k + 2 * i + 2))
            uvs.append([(u0, z0 * lines), (u1, z0 * lines), (u1, z1 * lines), (u0, z1 * lines)])

    strip([(((x, -ph), (x, ph)), z) for x, z in edge], 0, 2 * ph)
    for s in (1, -1):
        pts = [(((-w / 2, s * ph), (x, s * ph)), z) for x, z in edge]
        strip(pts if s < 0 else [((c, a), z) for (a, c), z in pts], 0, w)
    faces(bm, verts, polys, uvs)
    b.lay(bm, PAGES)
    # A ribbon to find your page.
    b.lay(tube([(-0.05, -ph + 0.01, 0.01), (-0.045, -ph - 0.035, 0.012), (-0.03, -ph - 0.075, 0.02), (-0.035, -ph - 0.115, 0.012)], 0.012, 5, flat=0.2), "#e8b84a:cloth")
    for s in (1, -1):
        out = s * (t / 2 + 0.013)
        face = Matrix.Identity(4) if s > 0 else rot("Y", 180)
        at = move(0, 0, out) @ face
        # Corners.
        for x in (1, -1):
            for y in (1, -1):
                tri = [(0, 0), (-0.105, 0), (-0.070, -0.030), (-0.045, -0.045), (-0.030, -0.070), (0, -0.105)]
                q = [(x * (w / 2 + 0.003 + a), y * (h / 2 + 0.003 + c)) for a, c in tri]
                if x * s < 0:
                    continue  # (the spine's side)
                b.lay(prism(q, -0.004, 0.005, bevel=0.002), GOLD, at)
                b.lay(ball(0.011, 0.011, 0.007, 8, 5), GOLD + "+fine", at @ move(x * (w / 2 - 0.026), y * (h / 2 - 0.026), 0.005))
        # A frame pressed into the leather, a gold ring, and the flame in it.
        for x0, x1, y0, y1 in ((-0.165, 0.180, 0.232, 0.238), (-0.165, 0.180, -0.238, -0.232), (-0.165, -0.159, -0.238, 0.238), (0.174, 0.180, -0.238, 0.238)):
            b.lay(box(x0 * s, x1 * s, y0, y1, -0.001, 0.003), GOLD + "+fine", at)
        b.lay(torus(0.142, 0.009, 30, 6, 0.8), GOLD, at @ move(0.008 * s, 0, 0.002))
        b.lay(prism(flame_outline(0.92), -0.002, 0.012, bevel=0.005), "#ff8a24:plain+glow", at @ move(0.008 * s, -0.005, 0))
        b.lay(prism(flame_outline(0.50), 0.0, 0.016, bevel=0.004), "#ffe27a:plain+glow+fine", at @ move(0.010 * s, -0.030, 0))
    # Two clasps round the front.
    for y in (0.125, -0.125):
        wrap = [(w / 2 - 0.075, t / 2 + 0.019), (w / 2 + 0.006, t / 2 + 0.019), (w / 2 + 0.016, t / 2 + 0.006), (w / 2 + 0.016, -t / 2 - 0.006), (w / 2 + 0.006, -t / 2 - 0.019), (w / 2 - 0.055, -t / 2 - 0.019)]
        b.lay(sweep([(-0.004, -0.019), (0.004, -0.019), (0.004, 0.019), (-0.004, 0.019), (-0.004, -0.019)], [(x, y, z) for x, z in wrap], up=(0, 1, 0)), DARK, wear=0.2)
        b.lay(box(w / 2 - 0.095, w / 2 - 0.050, y - 0.024, y + 0.024, t / 2 + 0.012, t / 2 + 0.026, 0.004), GOLD)
    return b


def potion():
    """A round flask, stopped with a cork, and what's in it."""
    b = Thing("potion", 70)
    n = 36
    soft = lambda pts: [(max(0.0, x), y) for x, y in spline(pts, 1 if is_far() else 2)]
    inner = soft([(0.0, -0.262), (0.105, -0.254), (0.172, -0.222), (0.214, -0.150), (0.224, -0.070), (0.205, 0.010), (0.186, 0.046)])
    b.lay(lathe(inner + [(0.0, 0.046)], n, cap=False), "#ff2f6d>#ff86b2:plain+glow", wear=lambda p: np.clip((p[:, 1] + 0.26) / 0.30 + 0.35 * bumps(p, 0.07, 5), 0, 1))
    # Bubbles on top, and rising.
    rnd = Rand(9)
    for i in range(9):
        a, d, r = rnd(0, TAU), rnd(0.02, 0.15), rnd(0.012, 0.028)
        b.lay(ball(r, seg=8, rings=5), "#ffd0e0:plain+glow+fine", move(math.cos(a) * d, 0.046 + r * 0.3, math.sin(a) * d))
    glass = [(0.0, -0.285), (0.085, -0.284), (0.120, -0.276), (0.188, -0.240), (0.232, -0.158), (0.243, -0.070), (0.226, 0.020), (0.180, 0.100), (0.115, 0.152), (0.074, 0.190), (0.063, 0.232), (0.062, 0.290)]
    b.lay(lathe(soft(glass), n, cap=False), "#ffc4d8:jelly")
    b.lay(torus(0.069, 0.012, 22, 7), "#ffd9e6:plain", move(0, 0.294, 0) @ rot("X", 90))
    b.lay(lathe([(0.0, 0.225), (0.050, 0.225), (0.054, 0.290), (0.064, 0.350), (0.061, 0.366), (0.0, 0.372)], 14, cap=False), "#c39a68:grain")
    # A cord round its neck, with a golden heart.
    for y in (0.176, 0.188):
        b.lay(torus(0.086 - (y - 0.176) * 0.5, 0.007, 20, 5), "#6b3a22:cloth", move(0, y, 0) @ rot("X", 90))
    heart = [(0.0, -0.062), (0.030, -0.030), (0.053, 0.002), (0.055, 0.028), (0.040, 0.046), (0.018, 0.044), (0.0, 0.024), (-0.018, 0.044), (-0.040, 0.046), (-0.055, 0.028), (-0.053, 0.002), (-0.030, -0.030)]
    for s in (1, -1):
        b.lay(prism(scaled(heart, 1.15), -0.006, 0.006, bevel=0.004), GOLD, rot("Y", 0 if s > 0 else 180) @ move(0, 0.092, 0.216) @ rot("X", -38))
        b.lay(tube([(0, 0.182, 0.088), (0, 0.160, 0.128), (0, 0.128, 0.180)], 0.005, 5), "#6b3a22:cloth+fine", rot("Y", 0 if s > 0 else 180))
    return b


def ward():
    """A small shield round a stone that shines."""
    b = Thing("ward", 40)
    half = [(0.0, 0.300), (0.085, 0.292), (0.165, 0.303), (0.232, 0.330), (0.246, 0.235), (0.247, 0.110), (0.228, -0.010), (0.186, -0.130), (0.120, -0.240), (0.050, -0.325), (0.0, -0.370)]
    line = []
    for (x0, y0), (x1, y1) in zip(half, half[1:]):
        steps = 1 if is_far() else 2
        line += [(lerp(x0, x1, i / steps), lerp(y0, y1, i / steps)) for i in range(steps)]
    line = line + [half[-1]]
    outline = line + [(-x, y) for x, y in reversed(line[1:-1])]
    dome = lambda k: 0.078 * (1 - k * k)
    rows = (1.0, 0.90, 0.72, 0.52, 0.30, 0.02)
    for s, deep in ((1, 0.0), (-1, -0.020)):
        bm = fix_normals(loft([[(x * k, (y + 0.01) * k - 0.01, dome(k) + deep) for x, y in outline] for k in rows], caps=False))
        bm.normal_update()
        if sum(f.normal.z for f in bm.faces) * s < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        tint(bm, lambda v: 0.30 - 0.9 * math.hypot(v.x / 0.247, v.y / 0.35) ** 2 * 0.5)
        b.lay(bm, "#2f6fc4:metal" if s > 0 else "#7a5634:hide")
    pts = [Vector((x, y, -0.008)) for x, y in outline]
    b.lay(sweep(rim(0.022, 0.026, 7), pts, closed=True), GOLD)
    for x, y in ((0.205, 0.286), (-0.205, 0.286), (0.0, -0.322), (0.215, 0.05), (-0.215, 0.05)):
        b.lay(ball(0.017, 0.017, 0.012, 8, 5), GOLD + "+fine", move(x * 0.955, y * 0.955, 0.012))
    # Four bright lines from the stone to the rim.
    def on(x, y):
        k = max(math.hypot(x / 0.247, y / (0.32 if y > 0 else 0.37)), 0.0)
        return Vector((x, y, dome(min(1.0, k)) + 0.004))

    for path in ([(0.0, 0.10), (0.0, 0.27)], [(0.0, -0.10), (0.0, -0.32)], [(0.10, 0.02), (0.225, 0.02)], [(-0.10, 0.02), (-0.225, 0.02)]):
        a, c = path
        b.lay(tube([on(lerp(a[0], c[0], i / 6), lerp(a[1], c[1], i / 6)) for i in range(7)], [0.013, 0.012, 0.011, 0.010, 0.009, 0.008, 0.006], 5), "#8fe0ff:plain+glow")
    # The stone in its claws.
    stone = lathe([(0.0, -0.02), (0.102, -0.02), (0.108, 0.012), (0.076, 0.050), (0.0, 0.066)], 8, cap=False, sides=True)
    b.lay(stone, "#4fc3ff:plain+glow", move(0, 0.02, 0.070) @ rot("X", 90))
    b.lay(torus(0.112, 0.013, 26, 6), GOLD, move(0, 0.02, 0.070))
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        b.lay(tube([(math.cos(a) * r, 0.02 + math.sin(a) * r, z) for r, z in ((0.120, 0.066), (0.110, 0.104), (0.082, 0.124))], [0.012, 0.010, 0.006], 5), GOLD + "+fine")
    return b


def haste():
    """A bolt of lightning cast in gold, hot inside."""
    b = Thing("haste", 30)
    bolt = [(0.045, 0.330), (-0.170, -0.030), (-0.025, -0.022), (-0.115, -0.350), (0.195, 0.078), (0.050, 0.070), (0.205, 0.330)]
    b.lay(prism(bolt, -0.050, 0.050, bevel=0.022), "#ffcf3a:metal")
    b.lay(prism(inset(bolt, 0.036), -0.057, 0.057, bevel=0.010), "#fff0a0:plain+glow")
    b.lay(torus(0.040, 0.012, 18, 7), GOLD, move(0.125, 0.368, 0))
    b.lay(torus(0.030, 0.009, 14, 6), GOLD, move(0.125, 0.424, 0) @ rot("Y", 90))
    return b


def feather(long, wide):
    """Pointing along +x, lying in the plane of x and y."""
    rows = fewer(7, 3)
    rings = []
    for i in range(rows + 1):
        t = i / rows
        w = wide * (0.28 + 0.72 * math.sin(math.pi * min(1, 0.18 + t * 0.62))) * (1 - max(0.0, (t - 0.8) / 0.2) ** 2 * 0.92)
        y = -0.10 * long * t * t
        rings.append([(t * long, y + w * a, c) for a, c in ((0.42, 0.0), (0.05, 0.0042), (-0.58, 0.0), (0.05, -0.0042))])
    return fix_normals(loft(rings))


def boots():
    """Soft white boots with wings at their ankles, standing on a cloud."""
    b = Thing("boots", 65)
    pair = Piece("pair", on=None)
    for s in (1, -1):
        clothes.boot(pair, "#f4f8ff>#c3d6ec:hide", s, 0.20, "#ffffff>#dce9f7:hair", "#7fa3c9:plain", trimmed=GOLD)
    k = 1.45
    b.adopt(pair, move(0, 1.115, 0.05) @ scale(k))
    for s in (1, -1):
        side = Matrix.Identity(4) if s > 0 else Matrix.Diagonal((-1, 1, 1, 1))
        at = side @ move(0.235, -0.020, 0.075)
        for row, (count, long, wide, z) in enumerate(((6, 0.30, 0.060, 0.0), (5, 0.19, 0.052, 0.012), (3, 0.11, 0.046, 0.022))):
            for i in range(count):
                t = i / (count - 1)
                # From nearly level (at the bottom) to nearly upright, sweeping back.
                turn = rot("Y", -52 + 10 * row) @ rot("Z", lerp(8, 74, t)) @ rot("X", -14)
                b.lay(feather(long * lerp(0.62, 1.0, t**0.7), wide), "#ffffff>#cfe2f6:plain", at @ move(z, 0.012 * i, 0) @ turn, wear=lambda p, l=long: np.clip(p[:, 0] / l, 0, 1))
        b.lay(ball(0.020, 0.026, 0.020, 8, 6), GOLD, at)
    # The cloud.
    c = Clay(0.020, mirror=False)
    rnd = Rand(4)
    c.ball((0, -0.300, 0.0), (0.27, 0.10, 0.25), None, 0.03)
    for i in range(11):
        a = TAU * i / 11 + rnd(-0.2, 0.2)
        r = rnd(0.075, 0.125)
        c.ball((math.cos(a) * rnd(0.20, 0.28), -0.300 + rnd(-0.03, 0.035), math.sin(a) * rnd(0.17, 0.25)), r, None, 0.018)
    b.clay(c, "#ffffff>#a9c4e4:hair", 900, blend=lambda p, n: np.clip(0.45 - 0.75 * n[:, 1], 0, 1), move=lambda p, n: 0.006 * bumps(p, 0.05, 2))
    return b


def cloak():
    """A hooded cloak with nobody in it."""
    b = Thing("cloak", 70)
    CLOTH, INSIDE = "#5a35a0>#23104a:cloth", "#0c0618:cloth"
    c = Clay(0.0125)
    c.ball((0, 0.285, 0.010), (0.130, 0.155, 0.145), None, 0.03)
    c.rod([(0, 0.375, 0.040, 0.085), (0, 0.415, 0.105, 0.052), (0, 0.405, 0.165, 0.020)], None, 0.04)
    c.rod([(0, 0.150, 0.010, 0.092), (0.105, 0.110, 0.005, 0.078), (0.165, 0.060, 0.0, 0.062)], None, 0.05)
    c.rod([(0, 0.10, 0.005, 0.150), (0, -0.12, 0.010, 0.185), (0, -0.46, 0.025, 0.245)], None, 0.05, 1.0)
    c.ball((0, 0.268, -0.115), (0.092, 0.122, 0.150), None, 0.012, dig=True)
    # A thick edge round the face.
    c.rod([(0, 0.402, -0.086, 0.018), (0.060, 0.378, -0.094, 0.018), (0.100, 0.310, -0.088, 0.017), (0.102, 0.225, -0.086, 0.017), (0.062, 0.160, -0.104, 0.018), (0, 0.135, -0.118, 0.019)], None, 0.014)
    way = lambda p: np.arctan2(p[:, 0], -p[:, 2])
    hollow = lambda p: step(1.0, 0.82, np.sqrt((p[:, 0] / 0.094) ** 2 + ((p[:, 1] - 0.268) / 0.124) ** 2)) * step(-0.105, -0.070, p[:, 2])
    low = lambda p: step(0.12, -0.30, p[:, 1])
    folds = lambda p, n: (1 - hollow(p)) * (low(p) * (0.021 * np.sin(way(p) * 9 + 2.2 * bumps(p, 0.30, 2)) + 0.010 * np.sin(way(p) * 19 + 1.0)) + 0.011 * bumps(p * np.array([1.0, 0.45, 1.0], np.float32), 0.065, 3))
    hem = lambda p: p[:, 1] + 0.415 + 0.040 * np.sin(way(p) * 5 + 0.6) + 0.018 * np.sin(way(p) * 11)
    b.clay(c, CLOTH, 2100, cut=hem, inside=INSIDE, move=folds, blend=lambda p, n: np.clip(0.30 + 0.9 * low(p) * (p[:, 1] < 0.1) * 0.6 + 0.45 * rough(p, 0.16, 1), 0, 1), tone=lambda p, n: -0.96 * hollow(p))
    # The clasp: a moon, and a stone that glimmers.
    moon = [(0.030 * math.cos(math.radians(a)), 0.030 * math.sin(math.radians(a))) for a in range(-150, 151, 25)] + [(0.010 + 0.022 * math.cos(math.radians(a)), 0.022 * math.sin(math.radians(a))) for a in range(120, -121, -30)]
    b.lay(prism(moon, -0.006, 0.006, bevel=0.002), "#cfd4e6:metal", move(0, 0.100, -0.172) @ rot("X", 14) @ rot("Z", 90))
    b.lay(ball(0.013, seg=10, rings=6), "#c79bff:plain+glow", move(0, 0.103, -0.180))
    for s in (1, -1):
        b.lay(transform(ball(0.021, 0.010, 0.008, 8, 5), rot("Z", -14 * s)), "#c79bff:plain+glow", move(s * 0.036, 0.285, -0.020))
    return b


def rune():
    """A slab of black stone, a word for anger burning in it."""
    b = Thing("rune", 55)
    c = Clay(0.0125, mirror=False)
    c.stone((0, 0, 0), (0.46, 0.68, 0.165), 41, None, 0.0, 18, 0.16, 0.85)
    strokes = [
        [(0.0, -0.235), (0.0, 0.215)],
        [(-0.115, 0.095), (0.0, 0.225), (0.115, 0.095)],
        [(-0.115, -0.030), (0.0, 0.100), (0.115, -0.030)],
        [(-0.060, -0.175), (0.0, -0.110), (0.060, -0.175)],
    ]
    lines = []
    for s in (1, -1):
        for line in strokes:
            pts = []
            for (x0, y0), (x1, y1) in zip(line, line[1:]):
                pts += [(lerp(x0, x1, i / 3), lerp(y0, y1, i / 3)) for i in range(3)]
            pts.append(line[-1])
            lines.append((s, [on_face(c, x * s, y, s) for x, y in pts]))
    for s, pts in lines:
        c.rod([(*p, 0.021) for p in pts], None, 0.004, dig=True)
    b.clay(c, "#5b4f5c>#2b232e:rock", 1300, move=lambda p, n: 0.0065 * rough(p, 0.10, 4) - 0.016 * step(0.60, 0.9, bumps(p, 0.075, 6)), blend=lambda p, n: np.clip(0.45 + 0.6 * rough(p, 0.14, 2), 0, 1))
    for s, pts in lines:
        b.lay(tube([p - Vector((0, 0, s * 0.012)) for p in pts], 0.0135, 5), "#ff4a2a:plain+glow")
        b.lay(tube([p - Vector((0, 0, s * 0.003)) for p in pts], 0.0065, 4), "#ffd08a:plain+glow+fine")
    return b


def on_face(clay, x, y, s):
    """Where its front (s 1: toward +z) is at (x, y)."""
    z = np.linspace(0.12, 0.0, 121, dtype=np.float32) * s
    d = clay.far_from(np.stack([np.full(121, x, np.float32), np.full(121, y, np.float32), z], axis=1))
    inside = np.nonzero(d < 0)[0]
    return Vector((x, y, float(z[inside[0]]) if len(inside) else 0.0))


# ---- Games ----


def pole():
    """A banner's pole, 2.5 m tall."""
    b = Thing("flagpole", 45)
    n = 12
    rows = fewer(12, 3)
    b.lay(lathe([(lerp(0.036, 0.029, i / rows) + 0.0015 * math.sin(i * 2.1), 0.02 + 2.36 * i / rows) for i in range(rows + 1)], n, cap=False), "#8a6238:grain")
    b.lay(lathe([(0.0, 0.0), (0.026, 0.0), (0.044, 0.05), (0.044, 0.115), (0.038, 0.125)], n, cap=False), "#7d8492:metal")
    for y in (0.92, 1.24):
        b.lay(lathe([(0.036, y - 0.020), (0.041, y - 0.016), (0.041, y + 0.016), (0.036, y + 0.020)], n, cap=False), GOLD)
    # Leather where you hold it, a ribbon in the team's color above.
    b.lay(lathe([(0.037, 0.94), (0.041, 0.95), (0.0405, 1.08), (0.041, 1.21), (0.037, 1.22)], n, cap=False), "#4b2f20:hide")
    pts = []
    for i in range(fewer(40, 12) + 1):
        t = i / fewer(40, 12)
        a = t * TAU * 3.2
        pts.append((math.cos(a) * 0.0355, lerp(1.27, 1.58, t), math.sin(a) * 0.0355))
    b.lay(tube(pts, 0.017, 4, flat=0.25), "team:cloth")
    for y in (1.655, 2.345):
        b.lay(torus(0.043, 0.010, 14, 6), GOLD, move(0, y, 0) @ rot("X", 90))
    # A spearhead, with a crossbar under it.
    b.lay(lathe([(0.030, 2.37), (0.044, 2.385), (0.044, 2.410), (0.026, 2.430), (0.030, 2.455), (0.018, 2.475)], n, cap=False), GOLD)
    blade = [(0.0, 2.80), (0.030, 2.700), (0.055, 2.600), (0.050, 2.545), (0.020, 2.500), (0.016, 2.465), (-0.016, 2.465), (-0.020, 2.500), (-0.050, 2.545), (-0.055, 2.600), (-0.030, 2.700)]
    b.lay(prism(blade, -0.011, 0.011, bevel=0.009), GOLD)
    for s in (1, -1):
        b.lay(tube([(0, 2.398, 0), (s * 0.055, 2.398, 0), (s * 0.090, 2.415, 0), (s * 0.100, 2.445, 0)], [0.013, 0.011, 0.010, 0.006], 6), GOLD)
    b.lay(ball(0.020, seg=10, rings=6), "team:plain+glow", move(0, 2.420, 0.036))
    b.lay(ball(0.020, seg=10, rings=6), "team:plain+glow", move(0, 2.420, -0.036))
    return b


def ditchquid():
    """Leather, sewn from eight pieces, light coming through the seams."""
    b = Thing("ditchquid", 60, 1.8)
    c = Clay(0.032, mirror=False)
    c.ball((0, 0, 0), 0.985)
    for turn in (Matrix.Identity(4), rot("X", 90), rot("Y", 90)):
        c.rod([(*(turn @ Vector((math.cos(TAU * i / 40), math.sin(TAU * i / 40), 0))), 0.055) for i in range(41)], None, 0.03, dig=True)
    puffed = lambda p, n: 0.040 * step(0.06, 0.40, np.abs(p).min(axis=1)) + 0.008 * bumps(p, 0.25, 2)
    b.clay(c, "#c03a22>#7f1c12:hide", 2000, move=puffed, blend=lambda p, n: np.clip(0.35 + 0.6 * rough(p, 0.5, 3), 0, 1))
    # The seams glow; stitches cross them.
    for turn in (Matrix.Identity(4), rot("X", 90), rot("Y", 90)):
        b.lay(torus(0.957, 0.018, 60, 5), "#ff9a3a:plain+glow", turn)
        if is_far():
            continue
        for i in range(32):
            a = TAU * (i + 0.5) / 32
            if abs(math.sin(2 * a)) < 0.20:
                continue  # (a boss is in the way)
            d, z = Vector((math.cos(a), math.sin(a), 0)), Vector((0, 0, 1))
            q = [d * 0.972 - z * 0.075, d * 1.012 - z * 0.030, d * 1.012 + z * 0.030, d * 0.972 + z * 0.075]
            b.lay(tube([tuple(v) for v in q], 0.0135, 4, caps=False), "#f0d9b0:cloth+fine", turn)
    for axis in ("X", "Y"):
        for a in (0, 90, 180, 270):
            if axis == "Y" and a in (0, 180):
                continue
            b.lay(lathe([(0.120, 0.965), (0.105, 1.015), (0.060, 1.040), (0.0, 1.045)], 16, cap=False), GOLD, rot("Z" if axis == "Y" else "X", a))
    return b


def make():
    yield boulder(), 0.5, 32
    yield spikes(), 0.6, 32
    yield tome(), 0.12, 32
    yield potion(), 0.12, 32
    yield ward(), 0.12, 32
    yield haste(), 0.12, 32
    yield boots(), 0.12, 32
    yield cloak(), 0.15, 32
    yield rune(), 0.12, 32
    yield pole(), 0.12, 32
    yield ditchquid(), 0.3, 32


if __name__ == "__main__":
    pack.build(make, sys.argv[-1])
