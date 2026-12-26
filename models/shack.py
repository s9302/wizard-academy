# The Shrieking Shack, on its hill beyond the castle's cliffs (shared/src/
# levels/academyShack.ts): its crooked outside, its roof, its fence, and what
# somebody with claws has left of the furniture. Run by build.sh.
#
# The outside is one piece: x, z from the middle of the house, y = 0 is the
# floor downstairs, and the front, toward the castle, faces -z.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import pillow, turned
from lib import pack
from lib.shapes import *

A, B = 7.0, 6.25  # half its width and depth
EAVE, RIDGE = 7.0, 15.4
OLD = ["#8d8275:grain", "#7c7267:grain", "#998d7e:grain", "#6e655c:grain"]  # boards nobody has painted for fifty years
FRESH = ["#8a7a62:grain", "#7d6d58:grain"]  # ...and those nailed over the windows later
BEAM = "#463c34:grain"
TILES = "#4b4854:roof"
SOOT = "#5a4a46:brick"
NAIL = "#2a2830:metal+fine"
DARK = "#2c2622:grain"
EBONY = "#2a201c:grain"
IVORY = "#cfc4a4:plain"
RAG = "accent:cloth"
LINEN = "#a79d86:cloth"

# The openings: from the middle of the wall (x, or z), sill, width, height, and
# what's become of it. (The same as in academyShack.ts.)
NORTH = [(-4.5, 0, 1.2, 2.3, "door"), (1.5, 0.9, 1.5, 1.5, "shut"), (5.0, 0.9, 1.3, 1.5, "shut"), (-4.5, 4.5, 1.1, 1.5, "shut"), (1.2, 4.4, 1.9, 1.8, "open"), (5.0, 4.5, 1.1, 1.5, "shut")]
SOUTH = [(-4.5, 0, 1.4, 2.4, "way"), (2.0, 0.9, 1.6, 1.5, "shut"), (-3.4, 4.5, 1.1, 1.5, "shut"), (3.6, 4.5, 1.3, 1.5, "shut")]
EAST = [(-3.4, 4.5, 1.2, 1.5, "shut"), (3.4, 4.5, 1.2, 1.5, "shut")]
WEST = [(-4.2, 0.9, 1.2, 1.5, "shut"), (3.2, 4.5, 1.2, 1.5, "shut")]


def lean(y):
    """How far the top of the house has gone over to one side."""
    return 0.085 * max(0.0, y - EAVE)


def siding(p, place, half, openings, r):
    """One wall: overlapping boards round its openings, and what's nailed over those."""
    def out(u, y):
        return 0.05 + 0.2 * math.sin(math.pi * max(0, min(1, y / EAVE))) * math.cos(math.pi * u / (2.2 * half))

    y, high = -0.55, 0.3
    while y < EAVE - 0.05:
        spans = [(-half, half)]
        for (c, sill, w, h, _) in openings:
            if y + high > sill + 0.02 and y < sill + h - 0.02:
                spans = [q for a, b in spans for q in ((a, min(b, c - w / 2)), (max(a, c + w / 2), b)) if q[1] - q[0] > 0.05]
        for a, b in spans:
            u = a
            while u < b - 0.01:
                end = min(b, u + r(1.6, 3.8))
                if b - end < 0.5:
                    end = b
                luck = r()
                if luck > 0.045 or y < 0.2:
                    mid = (u + end) / 2
                    turn = r(-0.5, 0.5) if luck > 0.09 else r(-7, 7)
                    p.add(box(-(end - u) / 2 + 0.008, (end - u) / 2 - 0.008, 0, high + 0.05, 0, 0.032), OLD[int(r(0, 3.99))], place @ move(mid, y, out(mid, y)) @ rot("Z", turn) @ rot("X", -5))
                u = end
        y += high
    for c, sill, w, h, kind in openings:
        o = out(c, sill + h / 2)
        m = place @ move(c, sill, o)
        t = 0.13
        for x in (-w / 2 - t / 2, w / 2 + t / 2):
            p.add(box(x - t / 2, x + t / 2, -0.05, h + 0.1, -o - 0.3, 0.09), BEAM, m @ rot("Z", r(-1, 1)))
        p.add(box(-w / 2 - 0.22, w / 2 + 0.22, h, h + 0.15, -o - 0.3, 0.13), BEAM, m @ rot("Z", r(-2, 2)))
        if kind in ("shut", "open"):
            p.add(box(-w / 2 - 0.2, w / 2 + 0.2, -0.12, 0, -o - 0.3, 0.17), BEAM, m @ rot("Z", r(-2, 2)))
        if kind == "shut":
            p.add(box(-0.03, 0.03, 0, h, -0.12, -0.07), BEAM, m)
            p.add(box(-w / 2, w / 2, h * 0.52, h * 0.52 + 0.05, -0.12, -0.07), BEAM, m)
        if kind == "door":
            for i in range(5):
                x = -w / 2 + w * i / 5
                p.add(box(x + 0.006, x + w / 5 - 0.006, 0.02, h - r(0, 0.03), -0.14, -0.08), DARK, m)
        n = {"shut": 4, "door": 4, "open": 0, "way": 0}[kind]
        for i in range(n):
            at = h * (i + 0.5) / n + r(-0.06, 0.06)
            turn = r(-13, 13)
            long = w / 2 + r(0.16, 0.38)
            q = m @ move(r(-0.06, 0.06), at, 0.11 + 0.015 * i) @ rot("Z", turn)
            p.add(box(-long, long, -r(0.09, 0.13), r(0.09, 0.13), 0, 0.035), FRESH[i % 2], q)
            for s in (-1, 1):
                for v in (-0.04, 0.05):
                    p.add(box(s * (long - 0.12) - 0.012, s * (long - 0.12) + 0.012, v - 0.012, v + 0.012, 0.03, 0.05), NAIL, q)
        if kind == "open":  # broken out, from the inside: stumps, and one board hanging by its nail
            for s, long, v in ((-1, 0.5, 0.25), (1, 0.42, 0.42), (1, 0.3, 1.45)):
                x0 = s * (w / 2 + 0.25)
                p.add(prism(ccw([(x0, v), (x0 - s * long, v + 0.04), (x0 - s * (long - 0.14), v + 0.1), (x0 - s * (long + 0.06), v + 0.17), (x0, v + 0.22)]), 0.1, 0.135), FRESH[0], m)
            p.add(box(-0.11, 0.11, -1.5, 0.08, 0, 0.035), FRESH[1], m @ move(-w / 2 - 0.12, 1.5, 0.12) @ rot("Z", -9))
        if kind == "way":  # the door's gone, but for a bit by its hinge
            p.add(prism(ccw([(-w / 2, 0.02), (-w / 2 + 0.2, 0.02), (-w / 2 + 0.34, 0.5), (-w / 2 + 0.16, 0.7), (-w / 2 + 0.24, 1.3), (-w / 2 + 0.08, 1.5), (-w / 2, 2.2)]), -0.12, -0.06), DARK, m)


def leanto(p, r):
    """A shed against the east wall, going its own way."""
    z0, z1, deep = -5.4, -1.0, 2.1
    m = move(A + 0.05, 0, 0)
    for z, s in ((z0, -1), (z1, 1)):
        y = -0.5
        while y < 2.35:
            long = deep if y < 1.6 else deep * (2.6 - y)
            p.add(box(0, max(0.3, long) + r(-0.05, 0.05), 0, 0.33, 0, 0.035), OLD[int(r(0, 3.99))], m @ move(0, y, z) @ rot("Z", r(-1.5, 1.5)))
            y += 0.3
    y = -0.5
    while y < 1.7:
        z = z0
        while z < z1 - 0.01:
            end = min(z1, z + r(1.2, 2.6))
            if r() > 0.06:
                p.add(box(0, 0.035, 0, 0.33, z + 0.01, end - 0.01), OLD[int(r(0, 3.99))], m @ move(deep, y, 0) @ rot("X", r(-1, 1)) @ rot("Z", 5))
            z = end
        y += 0.3
    p.add(box(-0.1, deep + 0.45, 0, 0.08, z0 - 0.3, z1 + 0.3), TILES, m @ move(0, 2.75, 0) @ rot("Z", -21) @ rot("X", 2.5))
    p.add(box(0.3, 1.3, -0.4, 1.7, 0.02, 0.05), DARK, m @ move(0, 0, z1) @ rot("Z", 2))
    p.add(box(0.1, 1.5, 0.8, 0.98, 0.05, 0.085), FRESH[0], m @ move(0, 0, z1) @ rot("Z", 12))


def dormer(p, r, m):
    """A window in the roof, looking out along +z; y = 0: its sill."""
    w, h, deep = 0.95, 1.5, 3.2
    y = -0.7
    while y < h + 0.95:
        half = w + 0.06 if y < h - 0.1 else (w + 0.06) * (h + 1.05 - y) / 1.15
        for a, b in (((-half, -0.52), (0.52, half)) if 0.1 < y + 0.15 < 1.3 else ((-half, half),)):
            if b - a > 0.05:
                p.add(box(a, b, 0, 0.33, 0, 0.035), OLD[int(r(0, 3.99))], m @ move(0, y, 0) @ rot("Z", r(-1.5, 1.5)))
        y += 0.3
    p.add(box(-0.55, 0.55, 0.08, 1.32, -0.1, -0.06), "#0d0b10:plain", m)
    for i in range(3):
        p.add(box(-0.78, 0.78, -0.1, 0.1, 0.05, 0.085), FRESH[i % 2], m @ move(0, 0.3 + 0.42 * i, 0.01 * i) @ rot("Z", r(-14, 14)))
    for s in (-1, 1):
        p.add(box(-0.03, 0.03, -0.7, h, -deep, 0), OLD[1], m @ move(s * w, 0, 0))
        p.add(box(-0.12, 1.5, 0, 0.09, -deep, 0.35), TILES, m @ move(0, h + 1.12, 0) @ rot("Y", 0 if s > 0 else 180) @ (move() if s > 0 else move(0, 0, deep - 0.35)) @ rot("Z", -46))


def shell(name="shackShell"):
    r = Rand(31)
    p = Piece(name, on=None, smooth=20)
    siding(p, move(0, 0, -B) @ rot("Y", 180), A, [(-c, *rest) for c, *rest in NORTH], r)
    siding(p, move(0, 0, B), A, SOUTH, r)
    siding(p, move(A, 0, 0) @ rot("Y", 90), B, [(-c, *rest) for c, *rest in EAST], r)
    siding(p, move(-A, 0, 0) @ rot("Y", -90), B, WEST, r)
    for x in (-1, 1):
        for z in (-1, 1):
            p.add(tube([(x * (A + 0.06), -0.7, z * (B + 0.06)), (x * (A + 0.16), 3.5, z * (B + 0.14)), (x * (A + 0.06), EAVE + 0.1, z * (B + 0.06))], 0.17, 4), BEAM)
    # The gables, all the way up.
    for s in (-1, 1):
        place = move(0, 0, s * B) @ (rot("Y", 180) if s < 0 else move())
        y = EAVE - 0.06
        while y < RIDGE - 0.5:
            half = (A + 0.1) * (RIDGE - 0.15 - y) / (RIDGE - EAVE)
            side = -1 if s < 0 else 1
            u = -half
            while u < half - 0.01:
                end = min(half, u + r(1.4, 3.4))
                if half - end < 0.5:
                    end = half
                hole = abs(y + 0.15 - 10.0) < 0.62 and u < 0.62 and end > -0.62
                if hole:
                    parts = [(u, min(end, -0.6)), (max(u, 0.6), end)]
                else:
                    parts = [(u, end)] if r() > 0.05 else []
                for a, b in parts:
                    if b - a > 0.08:
                        p.add(box(a + 0.008, b - 0.008, 0, 0.35, 0, 0.032), OLD[int(r(0, 3.99))], place @ move(side * lean(y), y, 0.05) @ rot("Z", r(-0.7, 0.7)) @ rot("X", -5))
                u = end
            y += 0.3
        # The attic's round window, with nothing behind it but the dark.
        m = place @ move((-1 if s < 0 else 1) * lean(10), 10.0, 0.04)
        p.add(prism(circle(0, 0, 0.62, 16), -0.12, -0.08, back=False), "#0d0b10:plain", m)
        p.add(prism(circle(0, 0, 0.76, 16), 0, 0.12, [circle(0, 0, 0.58, 16)]), BEAM, m)
        for a in (8, 95):
            p.add(box(-0.6, 0.6, -0.03, 0.03, 0.02, 0.07), BEAM, m @ rot("Z", a))
    leanto(p, r)
    # A porch over the front door, held up by one and a half posts.
    m = move(-4.5, 0, -B - 0.1)
    p.add(tube([(-0.95, -0.4, -1.45), (-0.88, 2.5, -1.4)], 0.075, 5), BEAM, m)
    p.add(tube([(0.95, -0.4, -1.45), (1.02, 1.1, -1.4)], 0.075, 5), BEAM, m)
    p.add(box(-1.2, 1.2, 0, 0.07, -1.75, 0.1), TILES, m @ move(0, 2.95, 0) @ rot("Z", -7) @ rot("X", -14))
    return p


def roof(name="shackRoof"):
    r = Rand(12)
    p = Piece(name, on=None, smooth=28)
    ns, nt = 9, 13
    for side in (-1, 1):
        rows = []
        for i in range(ns + 1):
            s = i / ns
            row = []
            for k in range(nt + 1):
                t = k / nt
                y = lerp(EAVE - 0.65, RIDGE, s) - 0.42 * math.sin(math.pi * s) - 0.55 * math.sin(math.pi * t) * s ** 1.5
                x = side * lerp(A + 0.75, 0.0, s) + lean(y)
                rough = 0.0 if i in (ns,) else r(-0.06, 0.06)
                row.append((x, y + rough, lerp(-B - 0.8, B + 0.8, t) + (r(-0.12, 0.12) if k in (0, nt) else 0)))
            rows.append(row)
        flat = [v for row in rows for v in row]
        gone = {(7, 3), (6, 3), (3, 9), (4, 9), (2, 1)} if side < 0 else {(5, 6), (1, 10), (7, 10)}
        polys, uvs = [], []
        for i in range(ns):
            for k in range(nt):
                if (i, k) in gone:
                    continue
                q = [i * (nt + 1) + k, i * (nt + 1) + k + 1, (i + 1) * (nt + 1) + k + 1, (i + 1) * (nt + 1) + k]
                polys.append(tuple(q[::-1] if side < 0 else q))
                polys[-1] = tuple(q if side < 0 else q[::-1])
                uvs.append([(flat[v][2], (v // (nt + 1)) * 1.24) for v in polys[-1]])
        top = new()
        faces(top, flat, polys, uvs)
        p.add(top, TILES)
        under = new()
        faces(under, [(x, y - 0.13, z) for x, y, z in flat], [q[::-1] for q in polys])
        p.add(under, DARK)
        # Rafters, showing through the holes, and the boards along the edges.
        for k in range(0, nt + 1, 2):
            pts = [rows[i][k] for i in range(0, ns + 1, 3)]
            p.add(tube([(x, y - 0.16, min(B + 0.6, max(-B - 0.6, z))) for x, y, z in pts], 0.08, 4), BEAM)
        p.add(tube([(x, y - 0.07, z) for x, y, z in rows[0]], 0.1, 4), BEAM)
        for k in (0, nt):
            p.add(tube([(x, y - 0.05, z) for x, y, z in [rows[i][k] for i in range(ns + 1)]], 0.13, 4), BEAM)
        ridge = rows[ns]
    p.add(tube([(x, y + 0.03, z) for x, y, z in ridge], 0.12, 5), "#33313a:rock")
    dormer(p, r, move(-4.75, 9.35, -1.9) @ rot("Y", -90) @ rot("Z", 5))
    dormer(p, r, move(5.0, 9.15, -3.1) @ rot("Y", 90) @ rot("Z", -7))
    # A chimney that was straight once.
    x, z, y, turn = 5.1, 0.5, 7.6, 0.0
    for i in range(9):
        w = 1.1 - 0.035 * i
        p.add(cube(w, 0.86, w * 0.85, 0.02), SOOT, move(x, y, z) @ rot("Y", turn) @ rot("Z", -1.6 * i))
        y += 0.82
        x += 0.018 * i * i * 0.3
        turn += r(-5, 6)
    p.add(cube(1.05, 0.2, 0.95, 0.03), "#6a5a55:rock", move(x + 0.02, y, z) @ rot("Y", turn) @ rot("Z", -14))
    p.add(lathe([(0.17, 0), (0.15, 0.6), (0.19, 0.66)], 8), "#7a4a38:rock", move(x + 0.05, y + 0.18, z) @ rot("Z", -20))
    return p


def fence(name, seed):
    """Two meters of crooked pickets."""
    r = Rand(seed)
    p = Piece(name, on=None, smooth=25)
    for y in (0.42, 1.12):
        p.add(box(-1.03, 1.03, 0, 0.09, -0.03, 0.03), BEAM, move(0, y, 0) @ rot("Z", r(-3.5, 3.5)))
    p.add(box(-0.075, 0.075, -0.5, 1.6, -0.075, 0.075, 0.01), BEAM, move(-1, 0, -0.06) @ rot("Z", r(-5, 5)) @ rot("X", r(-5, 5)))
    for i in range(7):
        if r() < 0.13:
            continue
        w, h = r(0.075, 0.1), r(1.25, 1.75) if r() > 0.15 else r(0.5, 0.9)
        x = -0.84 + i * 0.285
        p.add(prism([(-w, -0.2), (w, -0.2), (w * r(0.8, 1.1), h - r(0.05, 0.25)), (r(-0.04, 0.04), h), (-w, h - r(0.05, 0.25))], 0.03, 0.058), OLD[i % 4], move(x, 0, 0) @ rot("Z", r(-6, 6)))
    return p


def bed(name="shackBed"):
    """A magnificent four-poster once: 2.5 long, 2.1 wide, its head at -x."""
    r = Rand(5)
    p = Piece(name, smooth=45)
    L, W, H = 2.5, 2.1, 2.55
    post = [(0.07, 0), (0.09, 0.12), (0.055, 0.24), (0.085, 0.55), (0.05, 0.7), (0.06, 1.2), (0.042, 1.95), (0.075, 2.15), (0.05, 2.3), (0.06, H)]
    for x in (-L / 2, L / 2):
        for z in (-W / 2, W / 2):
            broken = x > 0 and z > 0
            p.add(turned([(a, min(b, 1.35)) for a, b in post[:7]] if broken else post, 10), DARK, move(x, 0, z))
    p.add(box(-L / 2, L / 2, 0.26, 0.5, -W / 2, W / 2, 0.02), DARK)
    head = [(-W / 2, 0), (W / 2, 0), (W / 2, 0.75), (0.5, 0.95), (0.2, 1.3), (0, 1.38), (-0.2, 1.3), (-0.5, 0.95), (-W / 2, 0.75)]
    p.add(prism(head, -0.04, 0.04, bevel=0.015), DARK, move(-L / 2, 0.45, 0) @ rot("Y", 90))
    p.add(pillow(L - 0.14, 0.32, W - 0.12, 0.2, 18, 6), LINEN, move(0, 0.62, 0) @ rot("Z", -1.5))
    p.add(pillow(L * 0.6, 0.2, W + 0.02, 0.2, 18, 7), RAG, move(L * 0.16, 0.73, 0.08) @ rot("Y", 7))
    for z, a in ((-0.5, 12), (0.42, -20)):
        p.add(pillow(0.46, 0.2, 0.75, 0.42, 12, 6), LINEN, move(-L / 2 + 0.42, 0.86, z) @ rot("Y", a) @ rot("Z", 14))
    # The canopy has come down at the broken post.
    p.add(box(-L / 2 - 0.06, L / 2 + 0.06, -0.03, 0.05, -W / 2 - 0.06, W / 2 + 0.06, 0.01), DARK, move(0, H - 0.16, 0) @ rot("X", 6) @ rot("Z", -5))

    def rag(a, b, y1, drop, seed, tilt=(0, 0)):
        """Hangings along a line, in shreds at the bottom."""
        q = Rand(seed)
        bm = new()
        n = 14 if is_far() else 34
        top, mid, low = [], [], []
        dx, dz = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dz)
        shred = 0.0
        for i in range(n + 1):
            s = i / n
            if i % 3 == 0:
                shred = q(0.0, 0.62)
            k = 0.05 * math.sin(s * l * 13)
            x, z = lerp(a[0], b[0], s) - dz / l * k, lerp(a[1], b[1], s) + dx / l * k
            y = y1 + lerp(tilt[0], tilt[1], s)
            top.append((lerp(a[0], b[0], s), y, lerp(a[1], b[1], s)))
            mid.append((x, y - drop * 0.4, z))
            low.append((x, y - drop * (1 - shred) - (0.12 if i % 3 == 1 else 0), z))
        rows = [low, mid, top]
        v = [c for row in rows for c in row]
        polys = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(2) for i in range(n)]
        faces(bm, v, polys)
        faces(bm, v, [q_[::-1] for q_ in polys])
        return bm

    x0, x1, z0, z1 = -L / 2, L / 2, -W / 2 - 0.05, W / 2 + 0.05
    p.add(rag((x0, z0), (x0 + 0.85, z0), H - 0.02, 2.1, 3), RAG)
    p.add(rag((x1 - 0.75, z0), (x1, z0), H - 0.14, 1.7, 4), RAG)
    p.add(rag((x0, z1), (x0 + 0.95, z1), H - 0.24, 1.9, 6, (0, -0.06)), RAG)
    p.add(rag((x0, z0), (x1, z0), H - 0.02, 0.42, 7, (0.0, -0.2)), RAG)
    p.add(rag((x1 + 0.05, z1), (x1 + 0.05, z0), H - 0.38, 0.5, 8, (0.0, 0.2)), RAG)
    return p


def piano(name="shackPiano"):
    """An upright piano with its front torn open, 1.6 m wide, its back at z = 0."""
    r = Rand(8)
    p = Piece(name, on=["ground", "wall"], smooth=40)
    for s in (-1, 1):
        p.add(prism([(0, 0), (0.62, 0), (0.62, 0.1), (0.42, 0.16), (0.4, 0.55), (0.62, 0.66), (0.62, 0.8), (0.36, 0.86), (0.32, 1.28), (0, 1.28)], -0.03, 0.03, bevel=0.008), EBONY, move(s * 0.79, 0, 0) @ rot("Y", -90))
    p.add(box(-0.78, 0.78, 0.08, 1.26, 0, 0.05), DARK)
    p.add(box(-0.84, 0.84, 0, 0.05, 0, 0.36), EBONY, move(0, 1.27, 0) @ rot("Z", 1.5))
    p.add(box(-0.78, 0.78, 0.08, 0.6, 0.3, 0.34), EBONY)
    p.add(box(-0.78, 0.78, 0.6, 0.68, 0.05, 0.62), EBONY)
    # What's left of its keys, and of its strings.
    for i in range(36):
        if r() < 0.17:
            continue
        x = -0.75 + i * 0.0422
        p.add(box(x, x + 0.038, 0, 0.03, 0.4, 0.6), IVORY, move(0, 0.68 + (0.03 if r() < 0.15 else 0), 0) @ rot("X", r(-1, 1)))
        if i % 7 not in (2, 6) and r() > 0.2:
            p.add(box(x + 0.028, x + 0.05, 0.71, 0.735, 0.4, 0.52), "#17131a:plain+fine")
    p.add(box(-0.74, 0.74, 0.84, 1.22, 0.05, 0.07), "#8a6a34:metal")
    for i in range(20):
        x = -0.7 + i * 0.073
        if i % 6 == 4:
            p.add(tube([(x, 0.86, 0.1), (x + 0.05, 1.1, 0.2), (x + 0.14, 1.3, 0.34), (x + 0.1, 1.42, 0.42), (x + 0.16, 1.4, 0.5)], 0.004, 4), "#a8a08c:metal+fine")
        else:
            p.add(box(x, x + 0.007, 0.84, 1.22, 0.09, 0.097), "#a8a08c:metal+fine")
    p.add(prism(ccw([(-0.78, 0), (-0.1, 0), (-0.22, 0.12), (-0.05, 0.2), (-0.3, 0.3), (-0.26, 0.38), (-0.78, 0.38)]), 0.3, 0.325), EBONY, move(0, 0.86, 0))
    p.add(prism(ccw([(0, 0), (0.62, 0.03), (0.5, 0.2), (0.6, 0.36), (0.1, 0.34)]), 0, 0.025), EBONY, move(0.1, 0.02, 0.95) @ rot("X", -86) @ rot("Z", 25))
    return p


def broken_chair(name="brokenChair"):
    """A chair on its side, one leg bitten off."""
    p = Piece(name, on=None, smooth=40)
    m = move(0, 0.235, 0) @ rot("Z", 87)
    p.add(box(-0.23, 0.23, 0.44, 0.48, -0.22, 0.22, 0.01), DARK, m)
    for x, z, h in ((-0.2, -0.19, 0), (0.2, -0.19, 0), (-0.2, 0.19, 0), (0.2, 0.19, 0.26)):
        p.add(tube([(x, h, z), (x * 0.98, 0.45, z * 0.98)], [0.012 if h else 0.02, 0.022], 6), DARK, m)
    for x in (-0.2, 0.2):
        p.add(tube([(x, 0.46, -0.2), (x, 1.0, -0.27)], 0.02, 6), DARK, m)
    for y in (0.62, 0.8, 0.95):
        p.add(box(-0.2, 0.2 if y != 0.8 else 0.02, y, y + 0.07, -0.25, -0.225), DARK, m)
    p.add(tube([(0.55, 0.02, 0.5), (0.8, 0.02, 0.62)], [0.02, 0.012], 6), DARK)
    return p


def rubble(name, seed):
    """Splintered boards and plaster on the floor, 1.8 m across."""
    r = Rand(seed)
    p = Piece(name, on=None, smooth=25)
    for i in range(9):
        long, w = r(0.4, 1.3), r(0.05, 0.11)
        q = [(-long / 2, -w), (long / 2 - r(0, 0.1), -w), (long / 2 - r(0.1, 0.2), 0), (long / 2, w * 0.6), (long / 2 - 0.12, w), (-long / 2 + r(0, 0.15), w)]
        p.add(prism(ccw(q), 0, 0.025), (OLD + [DARK])[i % 5], move(r(-0.6, 0.6), 0.004 + 0.022 * i, r(-0.6, 0.6)) @ rot("Y", r(0, 180)) @ rot("Z", r(-3, 3)) @ rot("X", -90))
    for i in range(12):
        a, d = r(0, TAU), r(0.2, 0.95)
        p.add(cube(r(0.05, 0.16), r(0.02, 0.05), r(0.05, 0.14)), "#9a917e:rock", move(math.cos(a) * d, 0, math.sin(a) * d) @ rot("Y", r(0, 90)))
    return p


def paper(name, seed):
    """What's left of a strip of wallpaper, 1 m wide and 1 m high: torn along
    its edges, and coming away at the top."""
    r = Rand(seed)
    p = Piece(name, on=None, smooth=50)
    n = 7 if is_far() else 15
    low = [(i / n - 0.5, max(0.0, r(-0.05, 0.3) * (1 if i % 2 else 0.4))) for i in range(n + 1)]
    top = [(i / n - 0.5, 1 - (0.05 + 0.2 * smooth((i / n - 0.45) * 2.2) + r(0, 0.05))) for i in range(n + 1)]
    for (x0, a), (x1, b), (_, c), (_, d) in zip(low, low[1:], top, top[1:]):
        faces_ = new()
        faces(faces_, [(x0, a, 0.012), (x1, b, 0.012), (x1, d, 0.012), (x0, c, 0.012)], [(0, 1, 2, 3)])
        shade = 0.12 * math.sin(x0 * 23 + seed)
        tint(faces_, lambda q: shade - 0.25 * (1 - q[1]) ** 2)
        p.add(faces_, "accent:plain")
    # The piece that has come loose, hanging over itself: its pale back.
    curl = [(0.02, 0.0), (0.05, 0.035), (0.09, 0.05), (0.12, 0.02), (0.11, -0.05), (0.09, -0.16)]
    flap = new()
    m = len(curl)
    verts = []
    for i in range(6):
        x = 0.05 + 0.42 * i / 5
        y = 1 - (0.05 + 0.2 * smooth((x + 0.05) * 2.2))
        k = 0.5 + 0.5 * math.sin(i * 1.3 + seed) ** 2
        verts += [(x + 0.02 * math.sin(j + i), y + dy * (0.7 + k), 0.012 + dz * (0.6 + 0.6 * k)) for j, (dz, dy) in enumerate(curl)]
    polys = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(5) for j in range(m - 1)]
    faces(flap, verts, polys)
    faces(flap, verts, [q[::-1] for q in polys])
    p.add(flap, "#b3a88e:plain")
    return p


def claws(name="clawMarks"):
    """Four gouges in a wall, 0.9 m long (y = 0: their middle)."""
    p = Piece(name, on=None, smooth=60)
    for i in range(4):
        x, long = -0.21 + i * 0.14, 0.42 - 0.05 * abs(i - 1.4)
        pts = [(x + 0.12 * s * s + 0.16 * s, -long * s, 0) for s in [k / 5 for k in range(-5, 6)]]
        wide = [0.022 * (1 - (k / 5) ** 2) + 0.003 for k in range(-5, 6)]
        edge = [(q[0] - w, q[1]) for q, w in zip(pts, wide)] + [(q[0] + w, q[1]) for q, w in reversed(list(zip(pts, wide)))]
        p.add(prism(ccw(edge), 0, 0.012, back=False), "#17110d:plain")
        rim = [(q[0] - w - 0.012, q[1]) for q, w in zip(pts, wide)] + [(q[0] + w + 0.012, q[1]) for q, w in reversed(list(zip(pts, wide)))]
        p.add(prism(ccw(rim), 0, 0.008, back=False), "#a58a66:grain+fine")
    return p


def build():
    """Everything in shack.pack: (piece, how far shade reaches, rays)."""
    return [
        (shell(), 0.6, 20),
        (roof(), 0.9, 20),
        (fence("shackFence1", 3), 0.2, 14),
        (fence("shackFence2", 9), 0.2, 14),
        (bed(), 0.5, 26),
        (piano(), 0.3, 24),
        (broken_chair(), 0.2, 20),
        (rubble("shackRubble1", 4), 0.12, 14),
        (rubble("shackRubble2", 15), 0.12, 14),
        (paper("tornPaper1", 3), 0.04, 6),
        (paper("tornPaper2", 11), 0.04, 6),
        (claws(), 0.05, 6),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
