# More outfits, sewn from the parts in clothes.py.

import math

import bmesh
from mathutils import Matrix, Vector, noise

from .body import HIP, SHOULDER, SHIN, SOLE, THIGH, WAIST, along_arm, along_leg, bend_spine, crease, curve, cut, grid, limb, trunk, weigh
from .clothes import (BOOTS, BRASS, DARK, GOLD, LEATHER, MAIN, PANTS, SHADE, SKIN, STEEL, STRAP, TRIM, Surface, away, belt, boot, bracer, button, crest_spot, facing, fix_cape,
                      fix_out, folds_top, forearm, hood_down, hoop, inward, lapels, lifted, neck_hole, on_line, outfit, over_shoulder, pouch, ribbon, round_waist, sash_tails, shirt_collar, skirt, skirt_at,
                      sleeve, smoothed, split, stud, top, trousers, tuck, vee)
from .shapes import *

WHITE, CREAM = "#ece6d8:cloth", "#e9e1cf:cloth"
FUR = "#efe8da:fur"
BONE = "#e2d8bd:bone"
OUT = lambda u: Vector((math.sin(u * TAU), 0, math.cos(u * TAU)))


def sew(p, bm, mat, chain="spine", at=bend_spine):
    p.add(weigh(bm, chain, at), mat)


def star_on(at, u, v, length, wide, r, up=0.004, points=8, thin=0.34):
    """A star lying on a skirt's cloth."""

    def on(x, y, h):
        return at(u + x / wide, v - y / length) + OUT(u) * h

    rays = [(math.sin(TAU * k / points) * r * (1 if k % 2 == 0 else thin), math.cos(TAU * k / points) * r * 1.25 * (1 if k % 2 == 0 else thin)) for k in range(points)]
    bm = new()
    faces(bm, [on(0, 0, up + 0.004)] + [on(x, y, up) for x, y in rays], [(0, 1 + k, 1 + (k + 1) % points) for k in range(points)])
    return fix_cape(bm)


def uniform():
    """A knitted jumper over a shirt and tie."""
    p = outfit("uniform", 5400)
    bm = top(0.017, seed=11.0, loose=0.75)
    s = Surface(bm)
    chest, cloth, _ = cut(bm, vee(0.345, 0.070))
    under = Surface(chest)
    tie = smoothed([under.on(0, lerp(0.505, 0.335, i / 9), False, 0.004) for i in range(10)])
    lapels(p, s, 0.345, TRIM, wide=0.024, thick=0.006, under=(chest, cloth))
    p.add(chest, WHITE)
    p.add(cloth, MAIN)
    neck_hole(p, mat=WHITE)
    shirt_collar(p, s, WHITE)
    # The tie: a knot, and stripes across it.
    n = 10
    for i in range(n - 1):
        w = lambda t: 0.034 + 0.016 * t
        a, b = tie[i], tie[i + 1]
        t0, t1 = i / (n - 1), (i + 1) / (n - 1)
        for part, mat in ((0.0, DARK), (0.62, TRIM)):
            q0, q1 = a[0].lerp(b[0], part), a[0].lerp(b[0], 1.0 if part else 0.62)
            sew(p, ribbon([(q0, a[1]), (q0.lerp(q1, 0.5), a[1]), (q1, b[1])], lerp(w(t0), w(t1), part), 0.006, flat=True), mat)
    q, up = tie[0]
    sew(p, transform(ball(0.021, 0.017, 0.013, 8, 6), Matrix.Translation(q + up * 0.006 + Vector((0, 0.004, 0)))), DARK)
    skirt(p, MAIN, 0.135, 0.020, 0.008, 11.0, hem=TRIM, hem_wide=0.030, rows=4, n=56)
    belt(p, MAIN, y=0.018, wide=0.062, thick=0.007, out=0.026)  # (its ribbed waist)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.065), (0.10, 0.063), (0.24, 0.059), (0.40, 0.054), (0.50, 0.050), (0.535, 0.040)], 11.0, 1.1, cuff=TRIM, cuff_wide=0.032)
        chain = f"arm{'R' if side > 0 else 'L'}"
        sew(p, fix_out(limb(side, SHOULDER, [(0.525, 0.036), (0.550, 0.037), (0.552, 0.033)], 14, 3)), WHITE, chain, along_arm)
        boot(p, BOOTS, side, 0.12)
    trousers(p, PANTS, 0.006, down=0.80)
    crest_spot(p, s, 0.094, 0.33)
    return p


def gown():
    """A fitted bodice, puffed sleeves and a wide skirt."""
    p = outfit("gown", 6000)
    bm = grid(48, 36, lambda u, v: trunk(u, lerp(0.545, -0.06, v), 0.010 - 0.010 * math.exp(-(((lerp(0.545, -0.06, v) - 0.10) / 0.09) ** 2)) + 0.004 * crease(math.sin(u * TAU) * 2, v * 6, math.cos(u * TAU) * 2, 12.0)))
    fix_out(bm)
    s = Surface(bm)

    def low(c):  # a wide neckline, a little deeper in front
        edge = 0.440 + 0.080 * smooth((abs(c.x) - 0.045) / 0.060) + 0.045 * smooth((c.z + 0.02) / 0.08)
        return c.y - edge

    neck, cloth, lines = cut(bm, low)
    sew(p, neck, SKIN)
    sew(p, cloth, MAIN)
    for line in lines[:1]:
        sew(p, ribbon([(q + n * 0.002, n) for q, n in smoothed(line, 3)], 0.020, 0.006), TRIM, at=1)
    # Laced down the front.
    for sx in (1, -1):
        line = on_line(s, [(0.040 * sx, 0.425), (0.034 * sx, 0.30), (0.022 * sx, 0.18), (0.012 * sx, 0.06)], 0.002, 14)
        sew(p, ribbon(line, 0.012, 0.005), TRIM)
    for i in range(6):
        y = 0.385 - i * 0.052
        w = lerp(0.036, 0.016, i / 5)
        for d in (1, -1):
            sew(p, ribbon(on_line(s, [(-w * d, y - 0.013), (w * d, y + 0.013)], 0.006, 4), 0.006, 0.003), "#f2ead8:plain")
    skirt(p, MAIN, 0.84, 0.215, 0.066, 12.0, hem=TRIM, hem_wide=0.060, n=70, rows=14, panel=(0.095, 0.012, DARK, TRIM), deep=0.022)
    belt(p, TRIM, y=0.022, wide=0.060, thick=0.009, out=0.024)
    # A bow at the back.
    c = trunk(0, 0.030, 0.030)
    for sx in (1, -1):
        loop = [(c + Vector((sx * x, y, z)), Vector((0, a, b)).normalized()) for x, y, z, a, b in ((0.0, 0.0, 0.006, 0, 1), (0.045, 0.022, 0.024, -0.3, 1), (0.085, 0.022, 0.020, 0.1, 1), (0.092, 0.002, 0.012, 1, 0.5), (0.060, -0.014, 0.010, 0.6, 1), (0.0, 0.0, 0.010, 0, 1))]
        sew(p, ribbon(loop, 0.044, 0.005, lambda t: 0.45 + 0.55 * math.sin(math.pi * t)), TRIM, at=0.15)
        tail = [(c + Vector((sx * (0.010 + 0.050 * t), -0.27 * t, 0.012 + 0.090 * t + 0.008 * math.sin(t * 8))), Vector((0, 0.3, 1)).normalized()) for t in (i / 7 for i in range(8))]
        sew(p, ribbon(tail, 0.046, 0.004, lambda t: 0.5 + 0.5 * smooth(t * 2), flat=True), TRIM, at=0)
    sew(p, transform(ball(0.020, 0.018, 0.014, 8, 6), Matrix.Translation(c + Vector((0, 0, 0.012)))), TRIM, at=0.15)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.078), (0.05, 0.090), (0.11, 0.090), (0.165, 0.070), (0.190, 0.056)], 12.0, 1.5, cuff=TRIM, cuff_wide=0.022, n=26, rows=22)
        forearm(p, side, (0.043, 0.044, 0.030), start=0.150, muscle=0.5)
        boot(p, BOOTS, side, 0.12, trimmed=TRIM)
    trousers(p, PANTS, -0.010, down=0.80)
    crest_spot(p, s, 0.090, 0.355)
    return p


def wrap():
    """A robe folded across the chest, with hanging sleeves and a wide sash."""
    p = outfit("wrap", 5600)
    bm = top(0.016, seed=13.0, loose=0.8)
    s = Surface(bm)
    neck, cloth, _ = cut(bm, vee(0.400, 0.066))
    bands = []
    for sx, end, low, off in ((1, -0.105, 0.09, 0.002), (-1, 0.125, 0.07, 0.006)):  # (the second lies on the first)
        front = on_line(s, [(0.066 * sx, 0.525), (0.050 * sx, 0.470), (0.020 * sx, 0.405), (lerp(0, end, 0.35), 0.31), (lerp(0, end, 0.75), 0.18), (end, low)], off, 24)
        back = [s.round(lerp(math.pi / 2 * 1.32, 0, i / 7) * sx, lerp(0.530, 0.545, i / 7), 0.003) for i in range(8)]
        bands.append(smoothed(back[::-1] + front[1:]))
    for line in bands:
        for c in (neck, cloth):
            tuck(c, line, 0.040, 0.004)
        sew(p, ribbon(line, 0.046, 0.007, flat=True), TRIM)
        sew(p, ribbon([(q + n * 0.004, n) for q, n in line], 0.012, 0.006), DARK)
    p.add(neck, CREAM)
    p.add(cloth, MAIN)
    neck_hole(p, mat=CREAM)
    skirt(p, MAIN, 0.80, 0.125, 0.036, 13.0, hem=DARK, hem_wide=0.050, panel=(0.030, 0.012, MAIN, TRIM), inside=DARK, deep=0.026)
    belt(p, DARK, y=0.050, wide=0.130, thick=0.011, out=0.034)
    belt(p, TRIM, y=0.050, wide=0.026, thick=0.017, out=0.034)
    sash_tails(p, TRIM, 0.045, 0.040, (0.36, 0.29), 0.042, z=trunk(0.5, 0.045, 0.052).z)
    for side in (1, -1):
        # They hang down behind the wrist.
        hang = lambda d: (-0.034 * (1 - smooth((d + 0.05) / 0.11)), 0.050 * smooth((d - 0.20) / 0.28))
        sleeve(p, MAIN, side, [(0, 0.067), (0.10, 0.068), (0.22, 0.074), (0.34, 0.096), (0.44, 0.116), (0.49, 0.120)], 13.0, 1.0, (0.62, 1.12), cuff=DARK, cuff_wide=0.045, n=26, rows=34, shift=hang)
        forearm(p, side, start=0.36)
        boot(p, "#2a2430:grain", side, 0.13)
    trousers(p, PANTS, -0.010, down=0.80)
    crest_spot(p, s, 0.105, 0.335)
    return p


def winter():
    """A buttoned coat with fur at its edges, and a long striped scarf."""
    p = outfit("winter", 6200)
    bm = top(0.020, seed=14.0, loose=0.7)
    s = Surface(bm)
    sew(p, bm, MAIN)
    skirt(p, MAIN, 0.46, 0.125, 0.026, 14.0, rows=9)
    at = skirt_at(HIP.y + 0.05, 0.46, 0.125, 0.026, 14.0)
    # (Its fur is thicker than the cloth is wavy.)
    hem = grid(48, 6, lambda u, v: at(u, lerp(0.86, 1.02, v)) + OUT(u) * (0.024 * math.sin(math.pi * v) ** 0.6 - 0.002 + 0.006 * noise.noise(Vector((math.sin(u * TAU) * 9, v * 4, math.cos(u * TAU) * 9)))))
    sew(p, fix_out(hem), FUR, "skirt", 0)
    front = on_line(s, [(0.0, 0.045), (0.0, 0.20), (0.0, 0.36), (0.0, 0.46)], 0.003, 14)
    sew(p, ribbon([(q + Vector((0.040, 0, 0.004)), n) for q, n in front], 0.010, 0.005), DARK)
    for i in range(4):
        for x in (0.036, -0.036):
            button(p, s, x, 0.365 - i * 0.082, 0.0125, GOLD)
    belt(p, LEATHER, wide=0.050, buckle=BRASS, out=0.030)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.069), (0.10, 0.068), (0.24, 0.064), (0.40, 0.060), (0.50, 0.057)], 14.0, 1.0)
        chain = f"arm{'R' if side > 0 else 'L'}"
        cuff = limb(side, SHOULDER, [(0.462, 0.054), (0.468, 0.070), (0.490, 0.077), (0.514, 0.072), (0.522, 0.050)], 18, 7, lambda a, d: 0.006 * noise.noise(Vector((math.sin(a) * 4, d * 60, math.cos(a) * 4 + side))))
        sew(p, fix_out(cuff), FUR, chain, along_arm)
        bare = limb(side, SHOULDER, [(0.49, 0.036), (0.545, 0.032), (0.575, 0.031)], 12, 4)
        sew(p, fix_out(bare), SKIN, chain, along_arm)
        boot(p, BOOTS, side, 0.27, r=0.060)
        d = THIGH + SHIN - 0.27
        sew(p, fix_out(limb(side, HIP, [(d - 0.020, 0.060), (d - 0.014, 0.078), (d + 0.010, 0.086), (d + 0.034, 0.080), (d + 0.042, 0.064)], 18, 7, lambda a, q: 0.006 * noise.noise(Vector((math.sin(a) * 4, q * 60, math.cos(a) * 4 - side))), (0.98, 1.02), lambda q: (0, 0.004))), FUR, f"leg{'R' if side > 0 else 'L'}", along_leg)
    trousers(p, PANTS, -0.010, down=0.62)

    # The scarf: twice round the neck, both ends down the front.
    stripes = 9
    for turn, (y0, r0, thick) in enumerate(((0.500, 0.112, 0.034), (0.536, 0.096, 0.030))):
        def roll(u, v):
            a, b = u * TAU, v * TAU
            c = math.cos(a)
            r = r0 + math.cos(b) * thick * 0.72 + 0.004 * math.sin(a * 6 + turn * 2 + b)
            return Vector((math.sin(a) * r * 1.10, y0 + math.sin(b) * thick - 0.020 * smooth(-c) + 0.010 * smooth(c) + 0.006 * math.sin(a * 2 + turn), c * r * 0.96 + 0.004))

        n = stripes * 4
        whole = grid(n, 9, roll)
        whole.faces.index_update()
        middle = lambda f: Vector((math.sin((f.index % n + 0.5) / n * TAU) * r0 * 1.1, y0, math.cos((f.index % n + 0.5) / n * TAU) * r0 * 0.96))
        whole.normal_update()
        bmesh.ops.reverse_faces(whole, faces=[f for f in whole.faces if f.normal.dot(f.calc_center_median() - middle(f)) < 0])
        ids = [(f.index % n) // 2 % 2 for f in whole.faces]
        for k, mat in ((0, TRIM), (1, DARK)):
            part = whole.copy()
            bmesh.ops.delete(part, geom=[f for f, i in zip(part.faces[:], ids) if i != k], context="FACES")
            sew(p, part, mat, at=1)
        whole.free()
    for x0, x1, low in ((0.030, 0.036, 0.10), (-0.030, -0.062, 0.19)):
        line = smoothed([s.on(lerp(x0, x1, t), lerp(0.485, low, t), False, 0.010 + 0.012 * (1 - t)) for t in (i / 24 for i in range(25))])
        for i in range(0, 24, 3):
            sew(p, ribbon(line[i:i + 4], 0.062, 0.009, flat=True), (TRIM, DARK)[i // 3 % 2])
        end, n = line[-1]
        for k in range(6):
            q = end + Vector((-0.026 + k * 0.0105, 0.004, 0))
            sew(p, ribbon([(q, n), (q + Vector((0, -0.020, -0.002)), n), (q + Vector((0.002, -0.040, 0)), n)], 0.0085, 0.004), TRIM)
    crest_spot(p, s, 0.118, 0.345)
    return p


def traveler():
    """A striped poncho with a fringe, a bedroll on the back."""
    p = outfit("traveler", 6200)
    shirt = "#8a7a62:cloth"
    bm = top(0.010, seed=15.0)
    s0 = Surface(bm)
    sew(p, bm, shirt)
    skirt(p, shirt, 0.24, 0.045, 0.018, 15.0, rows=6)
    belt(p, LEATHER, buckle=BRASS)
    pouch(p, 0.13, 0.0)
    pouch(p, -0.14, 0.0, k=0.85)
    for side in (1, -1):
        sleeve(p, shirt, side, [(0, 0.058), (0.10, 0.057), (0.24, 0.055), (0.40, 0.051), (0.50, 0.044), (0.54, 0.041)], 15.0, 1.0)
        bracer(p, LEATHER, side, 0.43, 0.55, 0.052, 0.042, trim=STRAP)
        boot(p, BOOTS, side, 0.30, cuff=LEATHER, r=0.059, straps=1)
    trousers(p, PANTS, 0.006, down=0.60)

    slices = curve([(0.0, 0.092, 0.084, 0.542), (0.12, 0.130, 0.102, 0.529), (0.28, 0.215, 0.128, 0.503), (0.42, 0.276, 0.146, 0.460), (0.55, 0.300, 0.158, 0.405), (0.78, 0.322, 0.176, 0.310), (1.0, 0.338, 0.192, 0.215)])

    def cloth(u, v, off=0.0):
        a = u * TAU
        sn, co = math.sin(a), math.cos(a)
        rx, rz, y = slices(v)
        y -= 0.140 * smooth((abs(co) - 0.15) / 0.85) * smooth((v - 0.35) / 0.65) * v
        out = 0.012 * smooth((v - 0.35) / 0.5) * math.sin(a * 9 + 1 + 2 * noise.noise(Vector((sn, v, co)))) + off
        return Vector((sn * (rx + out), y, co * (rz + out)))

    n = 60
    bands = ((0.0, 0.50, MAIN), (0.50, 0.56, TRIM), (0.56, 0.64, DARK), (0.64, 0.70, TRIM), (0.70, 0.84, MAIN), (0.84, 0.90, TRIM), (0.90, 1.0, DARK))
    whole = fix_out(grid(n, 24, cloth))
    s = Surface(whole)
    whole.free()
    for a, b, mat in bands:
        rows = max(1, round((b - a) * 22))
        sew(p, fix_out(grid(n, rows, lambda u, v, a=a, b=b: cloth(u, lerp(a, b, v)))), mat, at=1)
    sew(p, fix_out(grid(30, 6, lambda u, v: cloth(u, lerp(0.40, 0.995, v), -0.006)), inward=True), SHADE, at=1)
    for i in range(56):
        u = (i + 0.5) / 56
        q, w = cloth(u, 0.99), OUT(u)
        sew(p, ribbon([(q, w), (q + Vector((0, -0.022, 0)) + w * 0.003, w), (q + Vector((0, -0.046, 0)), w)], 0.013, 0.005, lambda t: 1 - 0.4 * t), TRIM, at=1)
    # A thick rolled collar.
    ring = [tuple(trunk(i / 24, 0.538 - 0.014 * smooth(-math.cos(i / 24 * TAU)), 0.022)) for i in range(25)]
    sew(p, tube(ring, 0.017, 7, caps=False), MAIN, at=1)
    # The bedroll, on two straps.
    c = Vector((0, 0.395, 0.232))
    roll = transform(lathe([(0, -0.200), (0.045, -0.200), (0.060, -0.190), (0.062, 0.0), (0.060, 0.190), (0.045, 0.200), (0, 0.200)], 16, cap=False), Matrix.Translation(c) @ rot("Z", 90))
    sew(p, fix_normals(roll), "#7d6a8f:cloth", at=1)
    for x in (0.110, -0.110):
        sew(p, transform(lathe([(0.061, -0.014), (0.067, -0.012), (0.067, 0.012), (0.061, 0.014)], 16, cap=False), Matrix.Translation(c + Vector((x, 0, 0))) @ rot("Z", 90)), LEATHER, at=1)
        line = []
        for i in range(17):
            t = i / 16
            z = lerp(0.158, -0.15, t)
            hit = s.cast((x, 0.9, z), (0, -1, 0))
            if hit:
                line.append((hit[0] + hit[1] * 0.004, hit[1]))
        if len(line) > 3:
            sew(p, ribbon(smoothed(line), 0.026, 0.006, flat=True), LEATHER, at=1)
    crest_spot(p, s, 0.0, 0.400)
    return p


def duelist():
    """A long open coat over a waistcoat, a cravat at the neck."""
    p = outfit("duelist", 6400)
    vest = "#d8cdb4:cloth"
    inner = top(0.010, seed=16.0, loose=0.4)
    s0 = Surface(inner)
    sew(p, inner, vest)
    coat = top(0.024, seed=16.0, loose=0.6)
    s = Surface(coat)
    edge = lambda y: 0.050 + 0.036 * smooth((y - 0.12) / 0.32) + 0.018 * smooth((0.10 - y) / 0.14)
    gap, cloth, _ = cut(coat, lambda c: edge(c.y) - abs(c.x) if c.z < 0 else -0.05)
    gap.free()
    sew(p, cloth, MAIN)
    # Turned-back edges, wide at the chest.
    for sx in (1, -1):
        ys = [lerp(-0.05, 0.525, i / 26) for i in range(27)]
        line = smoothed([s.on(sx * (edge(y) + 0.010 + 0.014 * smooth((y - 0.18) / 0.12)), y, False, 0.003) for y in ys], 3)
        sew(p, ribbon(line, 0.062, 0.007, lambda t: 0.34 + 0.66 * smooth((t - 0.38) / 0.22), flat=True), TRIM)
        for i in range(5):
            button(p, s, sx * (edge(0.06 + i * 0.055) + 0.034 + 0.016 * smooth((i - 1) / 2)), 0.06 + i * 0.055, 0.0095, GOLD)
    for i in range(6):
        button(p, s0, 0.0, 0.345 - i * 0.050, 0.0075, BRASS)
    # A standing collar.
    def collar(u, v):
        a = lerp(-1, 1, u) * math.radians(138)
        r = lerp(0.086, 0.112, v)
        return Vector((math.sin(a) * r * 1.05, 0.515 + 0.078 * v * (0.65 + 0.35 * math.cos(a * 0.6)), math.cos(a) * r * 0.96 + 0.006))

    sew(p, fix_cape(grid(24, 5, collar, closed=False)), MAIN, at=1)
    sew(p, fix_cape(grid(24, 5, lambda u, v: collar(u, v) + inward(collar, u, v, 0.007), closed=False), True), TRIM, at=1)
    sew(p, tube([tuple(collar(0, v / 4)) for v in range(5)] + [tuple(collar(u / 18, 1)) for u in range(1, 18)] + [tuple(collar(1, v / 4)) for v in range(4, -1, -1)], 0.005, 5), TRIM, at=1)
    # The cravat: a band round the neck and three falls of lace.
    sew(p, fix_out(grid(24, 4, lambda u, v: trunk(u, lerp(0.560, 0.500, v), 0.008 + 0.007 * math.sin(math.pi * v)))), WHITE, at=1)
    for i, (y, w, long) in enumerate(((0.400, 0.074, 0.075), (0.440, 0.064, 0.065), (0.478, 0.050, 0.055))):
        q, n = s0.on(0, y, False, 0.010 + 0.006 * i)

        def lace(u, v, y=y, w=w, long=long, i=i):
            x = lerp(-1, 1, u)
            q, _ = s0.on(x * w * 0.5 * (0.45 + 0.55 * v), max(0.30, y - long * v * 0.8), False, 0.0)
            return Vector((x * w * 0.5 * (0.45 + 0.55 * v), y + 0.030 - long * v - 0.004 * math.cos(x * 9), q.z - 0.012 - 0.006 * i - 0.007 * math.sin(x * 11 + i) * v))

        sew(p, fix_cape(grid(14, 5, lace, closed=False)), "#f4f0e6:cloth", at=1)
    q, n = s0.on(0, 0.500, False, 0.020)
    sew(p, transform(stud([(0, 0.010), (0.008, 0.008), (0.014, 0.0)], 8, sides=True), facing(q, n) @ rot("X", 90)), "#d8425a:plain+glow", at=1)
    skirt(p, MAIN, 0.62, 0.125, 0.040, 16.0, hem=TRIM, hem_wide=0.030, rows=11, panel=(0.085, 0.014, MAIN, TRIM), split_=True)
    belt(p, LEATHER, y=0.004, wide=0.046, buckle=GOLD, out=0.034)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.067), (0.10, 0.064), (0.24, 0.058), (0.36, 0.056), (0.46, 0.058)], 16.0, 0.9)
        chain = f"arm{'R' if side > 0 else 'L'}"
        # Wide cuffs, buttoned back, and lace out of them.
        sew(p, fix_out(limb(side, SHOULDER, [(0.372, 0.056), (0.374, 0.076), (0.40, 0.078), (0.462, 0.070), (0.468, 0.056)], 20, 8, None, (0.94, 1.06))), TRIM, chain, along_arm)
        for i in range(3):
            d = 0.392 + i * 0.026
            a = Vector((side * (SHOULDER.x + 0.073 - 0.0025 * i), SHOULDER.y - d, 0.0))
            sew(p, transform(stud([(0, 0.004), (0.006, 0.004), (0.008, 0)], 8), Matrix.Translation(a) @ rot("Z", -90 * side)), GOLD, chain, along_arm)
        frill = limb(side, SHOULDER, [(0.44, 0.042), (0.48, 0.047), (0.515, 0.058), (0.518, 0.052), (0.48, 0.038)], 24, 8, lambda a, d: 0.008 * math.sin(a * 8) * smooth((d - 0.46) / 0.04))
        sew(p, fix_out(frill), "#f4f0e6:cloth", chain, along_arm)
        forearm(p, side, start=0.44)
        boot(p, "#2c2420:grain", side, 0.33, cuff="#2c2420:grain", r=0.059)
    trousers(p, PANTS, 0.002, down=0.56)
    a, n = s.on(0.112, 0.365, False, 0.0125)  # (on the turned-back edge)
    p.extra["crest"] = [round(v, 4) for v in (*a, *n)]
    return p


def ranger():
    """Leather over a green shirt, half a cloak, and a quiver."""
    p = outfit("ranger", 6400)
    shirt, hide, dark = "#5f6b4a:cloth", "#7a5636:grain", "#4d3521:grain"
    under = top(0.010, seed=17.0)
    s0 = Surface(under)
    neck, cloth, _ = cut(under, vee(0.435, 0.050, 9))
    p.add(neck, SKIN)
    p.add(cloth, shirt)
    # A jerkin, cut out round the arms, laced in front.
    whole = fix_out(grid(60, 36, lambda u, v: trunk(u, lerp(0.545, -0.045, v), 0.024)))

    def sewn(c):
        arm = math.hypot((c.z - 0.002) / 0.082, (c.y - 0.392) / 0.116) - 1
        open_ = abs(c.x) - 0.012 - 0.060 * smooth((c.y - 0.30) / 0.22) if c.z < 0 else 0.2
        return min(arm * 0.1, open_, 0.531 - c.y)

    vest, rest, edges = cut(whole, sewn)
    rest.free()
    s = Surface(vest)
    s.trees += s0.trees
    strap = over_shoulder(s, -1, 0.130, -0.105, 0.06, 0.009)
    tuck(vest, strap, 0.036, 0.005)
    sew(p, vest, hide)
    for line in edges[:4]:
        if len(line) > 6:
            sew(p, ribbon([(q + n * 0.001, n) for q, n in smoothed(line, 3)], 0.013, 0.006), dark)
    for i in range(6):
        y = 0.075 + i * 0.042
        for d in (1, -1):
            sew(p, ribbon(on_line(s, [(-0.022 * d, y - 0.011), (0.022 * d, y + 0.011)], 0.008, 4), 0.006, 0.003), "#d8c49a:plain")
    sew(p, ribbon(strap, 0.036, 0.007, flat=True), dark)
    skirt(p, DARK, 0.30, 0.060, 0.020, 17.0, hem=hide, hem_wide=0.022, rows=6)
    # Leather flaps over it.
    for k in range(6):
        a = math.pi + (k - 2.5) * 0.62 + (0.4 if k > 2 else -0.4)
        rows = []
        for i in range(6):
            t = i / 5
            r = 0.190 + 0.050 * t
            w = 0.050 * (1 - 0.5 * smooth((t - 0.6) / 0.4))
            rows.append([tuple(Vector((math.sin(a + q * w / 0.18) * r, -0.006 - 0.150 * t, math.cos(a + q * w / 0.18) * r * 0.86))) for q in (-1, -0.5, 0, 0.5, 1)])
        sew(p, fix_cape(loft(rows, closed=False, caps=False)), hide, at=0)
        rim = [Vector(r[0]) for r in rows] + [Vector(q) for q in rows[-1][1:-1]] + [Vector(r[-1]) for r in reversed(rows)]
        sew(p, ribbon([(q, Vector((q.x, 0, q.z)).normalized()) for q in rim], 0.009, 0.005), dark, at=0)
    belt(p, dark, buckle=BRASS, out=0.030)
    pouch(p, 0.14, 0.0, mat=hide)
    # The quiver, slung across the back.
    lean = Matrix.Translation((0.050, 0.330, 0.178)) @ rot("Z", -24) @ rot("X", -4)
    sew(p, transform(lathe([(0, -0.215), (0.034, -0.210), (0.040, -0.200), (0.050, 0.150), (0.055, 0.155), (0.055, 0.175), (0.047, 0.176), (0.044, 0.120), (0, 0.118)], 14, cap=False), lean), hide, at=1)
    for y in (-0.170, 0.060, 0.158):
        r = lerp(0.042, 0.052, (y + 0.17) / 0.33)
        sew(p, transform(lathe([(r - 0.002, y - 0.011), (r + 0.006, y - 0.009), (r + 0.006, y + 0.009), (r - 0.002, y + 0.011)], 14, cap=False), lean), dark, at=1)
    rnd = Rand(6)
    for i in range(6):
        a = TAU * i / 6 + 0.3
        x, z = math.cos(a) * 0.024, math.sin(a) * 0.024
        h = 0.265 + rnd(-0.02, 0.025)
        sew(p, transform(tube([(x * 0.8, 0.12, z * 0.8), (x * 1.3, h, z * 1.3)], 0.0032, 5), lean), "#c9a878:plain", at=1)
        for k in range(3):
            b = TAU * k / 3 + i
            d = Vector((math.cos(b), 0, math.sin(b)))
            side = d.cross(Vector((0, 1, 0)))
            c = Vector((x * 1.3, h - 0.030, z * 1.3))
            sew(p, transform(ribbon([(c + d * 0.008 + Vector((0, y, 0)), side) for y in (-0.028, 0.0, 0.026)], 0.017, 0.002, lambda t: 0.6 + 0.4 * t), lean), (TRIM, "#e8e0d0:plain")[k > 0], at=1)
    for side in (1, -1):
        sleeve(p, shirt, side, [(0, 0.062), (0.10, 0.060), (0.24, 0.055), (0.40, 0.049), (0.52, 0.041), (0.55, 0.040)], 17.0, 1.0)
        bracer(p, hide, side, 0.39, 0.55, 0.054, 0.044, trim=dark)
        boot(p, dark, side, 0.31, cuff=hide, r=0.059, straps=1)
    trousers(p, "#4a4234:cloth", 0.003, down=0.58)

    # The cowl: over the shoulders, and down between them.
    slices = curve([(0.0, 0.098, 0.088, 0.538), (0.25, 0.165, 0.112, 0.520), (0.5, 0.250, 0.140, 0.488), (0.72, 0.284, 0.154, 0.436), (1.0, 0.300, 0.166, 0.350)])

    def cowl(u, v, off=0.0):
        a = u * TAU
        sn, co = math.sin(a), math.cos(a)
        rx, rz, y = slices(v)
        y += (0.075 * smooth(-co) - 0.050 * smooth(co)) * smooth((v - 0.3) / 0.7)
        out = 0.010 * smooth((v - 0.35) / 0.5) * math.sin(a * 8 + 1 + 2 * noise.noise(Vector((sn, v, co)))) + off
        # Its edge is cut in points.
        y -= 0.018 * smooth((v - 0.8) / 0.2) * abs(math.sin(a * 9))
        return Vector((sn * (rx + out), y, co * (rz + out)))

    sew(p, fix_out(grid(72, 14, cowl)), MAIN, at=1)
    sew(p, fix_out(grid(36, 5, lambda u, v: cowl(u, lerp(0.45, 0.995, v), -0.006)), inward=True), SHADE, at=1)
    hood_down(p, MAIN, 0.9, 5.0)
    q, n = s0.on(0, 0.452, False, 0.040)
    sew(p, transform(stud([(0, 0.008), (0.012, 0.007), (0.021, 0.003), (0.022, 0)], 12), facing(q, n) @ rot("X", 90)), BRASS, at=1)
    crest_spot(p, s, 0.085, 0.27)
    return p


def skull(p, at, out, k, chain="spine", along=1):
    """A small carved skull, sewn on."""
    m = facing(at, out) @ Matrix.Scale(k, 4)
    head = ball(0.040, 0.040, 0.034, 12, 9)
    displace(head, lambda q, n: -0.006 * math.exp(-(((q.y + 0.008) / 0.016) ** 2)) * smooth(abs(q.x) / 0.03))
    sew(p, transform(head, m @ move(0, 0.012, 0.012)), BONE, chain, along)
    sew(p, transform(loft([[(x * w, y, z) for x, z in ((-1, 0.008), (-0.8, 0.036), (0.8, 0.036), (1, 0.008))] for y, w in ((-0.014, 0.024), (-0.034, 0.020), (-0.044, 0.016))]), m), BONE, chain, along)
    for x in (0.015, -0.015):
        sew(p, transform(ball(0.0105, 0.011, 0.008, 8, 6), m @ move(x, 0.006, 0.040)), "#17131a:plain", chain, along)
        sew(p, transform(ball(0.0038, seg=6, rings=4), m @ move(x, 0.006, 0.0478)), "#7dffa0:plain+glow", chain, along)
    sew(p, transform(ball(0.005, 0.007, 0.004, 6, 4), m @ move(0, -0.011, 0.045)), "#17131a:plain", chain, along)
    for i in range(4):
        sew(p, transform(box(-0.0012, 0.0012, -0.040, -0.024, 0.0355, 0.0372), m @ move(-0.0105 + i * 0.007, 0, 0)), "#17131a:plain", chain, along)


def gravecaller():
    """Tattered robes, ribs and horns of bone, and small green lights."""
    p = outfit("gravecaller", 7000)
    p.details = None
    bm = top(0.016, seed=18.0)
    s = Surface(bm)
    sew(p, bm, MAIN)
    length, flare = 0.74, 0.150
    skirt(p, MAIN, length, flare, 0.055, 18.0, panel=(0.050, 0.010, DARK, DARK))
    at = skirt_at(HIP.y + 0.05, length, flare, 0.055, 18.0)
    # Rags over it, longer than the cloth under them.
    r = Rand(18)
    for ring, (n, v0, v1) in enumerate(((19, 0.58, 1.04), (15, 0.22, 0.74))):
        for i in range(n):
            u = (i + 0.5 * ring + r(-0.2, 0.2)) / n
            if abs(u % 1 - 0.5) < 0.055:
                continue
            end = v1 + r(-0.10, 0.06)
            drift = r(-0.012, 0.012)
            line = [(at((u + drift * t) % 1, min(1.0, lerp(v0, end, t))) + OUT(u) * (0.006 + 0.006 * math.sin(math.pi * t)) - Vector((0, max(0.0, lerp(v0, end, t) - 1) * length, 0)), OUT(u)) for t in (k / 7 for k in range(8))]
            sew(p, ribbon(line, r(0.060, 0.085), 0.004, lambda t: (0.7 + 0.3 * smooth(t * 3)) * (1 - 0.85 * smooth((t - 0.62) / 0.38)) * (1 + 0.16 * math.sin(t * 17 + i))), (DARK, MAIN)[i % 3 == 0], "skirt", 0)
    # Ribs, laid on the chest, and the breastbone.
    sew(p, ribbon(smoothed([s.on(0, lerp(0.445, 0.215, i / 9), False, 0.004) for i in range(10)]), 0.024, 0.010, lambda t: 1 - 0.45 * t), BONE)
    for i in range(4):
        y = 0.425 - i * 0.056
        for sx in (1, -1):
            line = smoothed([s.round(math.pi - sx * lerp(0.05, 1.42 - 0.10 * i, t), y - 0.030 * math.sin(math.pi * min(1, t * 1.15)) + 0.022 * t, 0.004) for t in (k / 12 for k in range(13))])
            sew(p, ribbon(line, 0.019, 0.010, lambda t: 1 - 0.55 * smooth((t - 0.4) / 0.6)), BONE)
    belt(p, "#2b2320:grain", wide=0.056, out=0.028)
    q, n = round_waist(0.010, 0.036)(0.5)
    skull(p, q, n, 0.95, along=0.15)
    f = round_waist(-0.004, 0.036)
    for i, u in enumerate((0.36, 0.31, 0.65)):  # vials on the belt
        q, _ = f(u)
        sew(p, transform(lathe([(0, -0.040), (0.012, -0.038), (0.014, -0.030), (0.013, -0.008), (0.006, 0.0), (0.006, 0.008), (0, 0.008)], 9, cap=False), Matrix.Translation(q + OUT(u) * 0.010 + Vector((0, -0.020, 0)))), ("#59e08a:plain+glow", "#8a5fd0:plain+glow", "#59e08a:plain+glow")[i], at=0.1)
        sew(p, transform(ball(0.0075, 0.006, 0.0075, 7, 4), Matrix.Translation(q + OUT(u) * 0.010 + Vector((0, -0.010, 0)))), "#7a5236:grain", at=0.1)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.067), (0.10, 0.066), (0.24, 0.064), (0.34, 0.074), (0.44, 0.092), (0.48, 0.100)], 18.0, 1.3, (0.88, 1.12))
        chain = f"arm{'R' if side > 0 else 'L'}"
        for i in range(11):  # torn at the end
            a = TAU * i / 11
            o = Vector((math.sin(a) * 0.88, 0, math.cos(a) * 1.12))
            c = Vector((side * SHOULDER.x, SHOULDER.y, 0))
            line = [(c + o * (0.092 + 0.014 * t) + Vector((0, -0.425 - (0.095 + 0.035 * math.sin(i * 2.7)) * t, 0)), o.normalized()) for t in (0, 0.33, 0.66, 1)]
            sew(p, ribbon(line, 0.056, 0.004, lambda t: 1 - 0.8 * smooth((t - 0.35) / 0.65)), DARK if i % 2 else MAIN, chain, along_arm)
        # Bandaged arms.
        prof = [(0.33, 0.044), (0.40, 0.046), (0.50, 0.037), (0.552, 0.034)]
        sew(p, fix_out(limb(side, SHOULDER, prof, 14, 22, lambda a, d: 0.0022 * abs(math.sin(d * 150 + a)))), "#b8ad94:cloth", chain, along_arm)
        boot(p, "#2b2320:grain", side, 0.20, straps=2)
        # Horns on the shoulder, out of a plate of bone.
        c = Vector((side * (SHOULDER.x - 0.004), SHOULDER.y - 0.012, 0))
        lift = lambda q: 0.62
        cap = grid(18, 6, lambda u, v: c + Vector((math.sin(u * TAU) * math.sin(v * 1.35), math.cos(v * 1.35), math.cos(u * TAU) * math.sin(v * 1.35))) * (0.088 + 0.004 * math.sin(u * TAU * 5)))
        sew(p, away(cap, c), BONE, chain, lift)
        for k, (lean, long) in enumerate(((-0.55, 0.095), (0.0, 0.145), (0.55, 0.095))):
            d = Vector((side * 0.62, 0.78, lean)).normalized()
            root = c + d * 0.078
            pts = [tuple(root + d * long * t + Vector((side * 0.035, 0.030, 0)) * t * t + Vector((-side * 0.050, 0.02, 0)) * t**3) for t in (i / 7 for i in range(8))]
            sew(p, tube(pts, [lerp(0.022, 0.002, (i / 7) ** 0.8) + 0.0012 * math.sin(i * 3.1) for i in range(8)], 8), BONE, chain, lift)
    trousers(p, PANTS, -0.010, down=0.80)
    hood_down(p, DARK, 1.0, 6.0)
    crest_spot(p, s, 0.098, 0.225)
    return p


def stargazer():
    """A robe like the night sky, and a golden ring of stars behind the shoulders."""
    p = outfit("stargazer", 7000)
    p.details = None
    glow = "#ffe9a0:plain+glow"
    bm = top(0.017, seed=19.0)
    s = Surface(bm)
    chest, cloth, _ = cut(bm, vee(0.300, 0.072))
    lapels(p, s, 0.300, TRIM, wide=0.030, under=(chest, cloth))
    p.add(chest, DARK)
    p.add(cloth, MAIN)
    neck_hole(p, mat=DARK)
    length, flare = 0.85, 0.190
    at = skirt(p, MAIN, length, flare, 0.058, 19.0, hem=DARK, hem_wide=0.150, n=70, rows=14, panel=(0.075, 0.012, DARK, TRIM))
    r = Rand(19)
    for i in range(34):
        u, v = (i * 0.381966 + r(-0.01, 0.01)) % 1, r(0.24, 0.80)
        if abs(u - 0.5) < 0.09:
            continue
        sew(p, star_on(at, u, v, length, TAU * (WAIST + flare * v), r(0.009, 0.021)), GOLD if i % 3 else glow, "skirt", 0)
    for i in range(22):
        u = i / 22
        if abs(u - 0.5) > 0.09:
            sew(p, star_on(at, u, 0.91 + 0.025 * (i % 2), length, TAU * (WAIST + flare * 0.9), 0.013), GOLD, "skirt", 0)
    # The moon, waxing and waning down the front.
    for i, k in enumerate((-0.45, 0.35, 1.0, 0.35, -0.45)):
        v = 0.20 + i * 0.135
        wide = TAU * (WAIST + flare * v)
        rad = 0.026
        flip = 1 if i < 2 else -1
        outer = [(math.sin(TAU / 2 * j / 10) * rad, math.cos(TAU / 2 * j / 10) * rad) for j in range(11)]
        inner = [(-x * k, y) for x, y in reversed(outer[1:-1])]
        ring = [((0.5 + flip * x / wide), v - y / length) for x, y in outer + inner]
        bm = new()
        pts = [at(u, w) + OUT(u) * 0.0055 for u, w in ring]
        m = len(outer)
        # (Strips between its two edges: a crescent isn't round about its middle.)
        polys = [(0, 1, len(pts) - 1)] + [(j, j + 1, len(pts) - 1 - j, len(pts) - j) for j in range(1, m - 2)] + [(m - 2, m - 1, m)]
        faces(bm, pts, polys)
        sew(p, fix_cape(bm), glow, "skirt", 0)
    belt(p, TRIM, wide=0.070, thick=0.011, out=0.027)
    belt(p, GOLD, wide=0.012, thick=0.016, out=0.027, y=0.034)
    belt(p, GOLD, wide=0.012, thick=0.016, out=0.027, y=-0.010)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.069), (0.10, 0.069), (0.22, 0.068), (0.32, 0.080), (0.42, 0.104), (0.49, 0.124)], 19.0, 1.1, (0.84, 1.14), cuff=TRIM, cuff_wide=0.040, n=26, rows=36, inside=DARK)
        chain = f"arm{'R' if side > 0 else 'L'}"
        sew(p, fix_out(limb(side, SHOULDER, [(0.38, 0.040), (0.46, 0.043), (0.535, 0.036), (0.55, 0.036)], 14, 6)), DARK, chain, along_arm)
        boot(p, BOOTS, side, 0.15, trimmed=TRIM)
    trousers(p, PANTS, -0.010, down=0.80)

    # A short cape round the shoulders.
    slices = curve([(0.0, 0.094, 0.086, 0.540), (0.25, 0.150, 0.106, 0.523), (0.5, 0.236, 0.134, 0.494), (0.75, 0.284, 0.154, 0.442), (1.0, 0.298, 0.168, 0.375)])

    def cape(u, v, off=0.0):
        a = u * TAU
        sn, co = math.sin(a), math.cos(a)
        rx, rz, y = slices(v)
        y += 0.125 * smooth((-co - 0.35) / 0.6) * smooth((v - 0.25) / 0.75) - 0.060 * smooth(co) * v
        out = 0.007 * smooth((v - 0.4) / 0.4) * math.sin(a * 11) + off
        return Vector((sn * (rx + out), y, co * (rz + out)))

    sew(p, fix_out(grid(52, 12, lambda u, v: cape(u, v * 0.92))), DARK, at=1)
    sew(p, fix_out(grid(52, 2, lambda u, v: cape(u, lerp(0.92, 1, v), 0.004))), TRIM, at=1)
    sew(p, fix_out(grid(30, 5, lambda u, v: cape(u, lerp(0.45, 0.99, v), -0.006)), inward=True), SHADE, at=1)
    for sx in (1, -1):  # clasps, and a chain between them
        q = cape(0.5 - sx * 0.085, 0.80, 0.008)
        sew(p, transform(stud([(0, 0.010), (0.014, 0.008), (0.022, 0.003), (0.023, 0)], 12), facing(q, Vector((sx * 0.5, 0.3, -1))) @ rot("X", 90)), GOLD, at=1)
    a, b = cape(0.415, 0.80, 0.014), cape(0.585, 0.80, 0.014)
    sew(p, ribbon([(a.lerp(b, i / 10) + Vector((0, -0.040 * math.sin(math.pi * i / 10), -0.022 * math.sin(math.pi * i / 10))), Vector((0, 0, -1))) for i in range(11)], 0.008, 0.006), GOLD, at=1)

    # The ring: gold, tilted, with rays and stars on it.
    c, big = Vector((0, 0.520, 0.215)), 0.300
    lean = Matrix.Translation(c) @ rot("X", 8)
    on = lambda a, k=1.0: (math.sin(a) * big * k, math.cos(a) * big * k, 0.0)
    for k, thick in ((1.0, 0.0095), (0.86, 0.0055)):
        sew(p, transform(tube([on(TAU * i / 48, k) for i in range(49)], thick, 7, caps=False), lean), GOLD, at=1)
    for i in range(12):
        a = TAU * i / 12
        long = 1.24 if i % 3 == 0 else 1.13
        sew(p, transform(tube([on(a, 0.86), on(a, 1.0), on(a, long)], [0.004, 0.007, 0.0012], 6), lean), GOLD, at=1)
        if i % 3:
            x, y, _ = on(a + TAU / 24, 0.93)
            rays = [(math.sin(TAU * j / 8) * (0.022 if j % 2 == 0 else 0.008), math.cos(TAU * j / 8) * (0.022 if j % 2 == 0 else 0.008)) for j in range(8)][::-1]
            sew(p, transform(prism(rays, -0.005, 0.005, bevel=0.002), lean @ move(x, y, 0)), glow, at=1)
    for sx in (1, -1):  # what holds it
        sew(p, transform(tube([on(sx * 2.25, 0.86), (sx * 0.12, -0.16, -0.055), (sx * 0.07, -0.10, -0.085)], 0.007, 6), lean), GOLD, at=1)
    crest_spot(p, s, 0.100, 0.300)
    return p


# ---- The houses' own uniforms: one cut for each, in the house's color ----


def stand_collar(p, high, mat, lining, trim, open_=22):
    """A stiff collar standing round the neck, a gap in front."""

    def at(u, v):
        a = lerp(-1, 1, u) * math.radians(180 - open_)
        r = lerp(0.090, 0.106, v)
        return Vector((math.sin(a) * r * 1.06, 0.512 + high * v * (0.80 + 0.20 * math.cos(a)), math.cos(a) * r * 0.97 + 0.005))

    sew(p, fix_cape(grid(26, 4, at, closed=False)), mat, at=1)
    sew(p, fix_cape(grid(26, 4, lambda u, v: at(u, v) + inward(at, u, v, 0.007), closed=False), True), lining, at=1)
    edge = [tuple(at(0, v / 3)) for v in range(4)] + [tuple(at(u / 20, 1)) for u in range(1, 20)] + [tuple(at(1, v / 3)) for v in range(3, -1, -1)]
    sew(p, tube(edge, 0.0045, 5), trim, at=1)


def blazer():
    """A short jacket with two rows of buttons, edged, over a waistcoat."""
    p = outfit("blazer", 6000)
    bm = top(0.021, seed=21.0, loose=0.55)
    s = Surface(bm)
    chest, cloth, _ = cut(bm, vee(0.255, 0.078))
    lapels(p, s, 0.255, DARK, wide=0.046, thick=0.007, under=(chest, cloth))
    under = Surface(chest)
    p.add(chest, CREAM)
    p.add(cloth, MAIN)
    neck_hole(p, mat=WHITE)
    shirt_collar(p, s, WHITE)
    # A bow at the neck.
    q, n = under.on(0, 0.490, False, 0.014)
    for sx in (1, -1):
        loop = [(q + Vector((sx * x, y, -z)), Vector((0, 0.1, -1)).normalized()) for x, y, z in ((0.004, 0, 0.004), (0.022, 0.003, 0.010), (0.046, 0.004, 0.004))]
        sew(p, ribbon(loop, 0.034, 0.010, lambda t: 0.45 + 0.55 * t, flat=True), TRIM, at=1)
        end = [(q + Vector((sx * (0.004 + 0.016 * t), -0.075 * t, -0.002)), Vector((0, 0.1, -1)).normalized()) for t in (0, 0.33, 0.66, 1)]
        sew(p, ribbon(end, 0.020, 0.005, flat=True), TRIM, at=1)
    sew(p, transform(ball(0.011, 0.012, 0.010, 8, 6), Matrix.Translation(q + Vector((0, 0, -0.007)))), DARK, at=1)
    for i in range(3):
        for x in (0.046, -0.046):
            button(p, s, x, 0.205 - i * 0.062, 0.0115, GOLD)
    skirt(p, MAIN, 0.185, 0.045, 0.010, 21.0, hem=TRIM, hem_wide=0.014, rows=5, n=56, panel=(0.020, 0.010, DARK, TRIM))
    belt(p, DARK, y=0.020, wide=0.026, thick=0.006, out=0.030)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.067), (0.10, 0.064), (0.24, 0.059), (0.40, 0.054), (0.525, 0.049)], 21.0, 0.8, cuff=DARK, cuff_wide=0.052)
        chain = f"arm{'R' if side > 0 else 'L'}"
        band = limb(side, SHOULDER, [(0.466, 0.052), (0.467, 0.061), (0.476, 0.061), (0.477, 0.052)], 18, 3)
        sew(p, fix_out(band), TRIM, chain, along_arm)
        sew(p, fix_out(limb(side, SHOULDER, [(0.515, 0.037), (0.545, 0.038), (0.547, 0.033)], 14, 3)), WHITE, chain, along_arm)
        boot(p, BOOTS, side, 0.12)
    trousers(p, PANTS, 0.006, down=0.80)
    crest_spot(p, s, 0.108, 0.335)
    return p


def mantle():
    """A scalloped cape to the elbows over a long belted tunic."""
    p = outfit("mantle", 6200)
    bm = top(0.014, seed=22.0, loose=0.7)
    s0 = Surface(bm)
    sew(p, bm, DARK)
    skirt(p, DARK, 0.42, 0.090, 0.030, 22.0, hem=TRIM, hem_wide=0.024, rows=9)
    belt(p, LEATHER, wide=0.040, buckle=BRASS, out=0.026)
    for side in (1, -1):
        sleeve(p, DARK, side, [(0, 0.061), (0.10, 0.060), (0.24, 0.056), (0.40, 0.051), (0.535, 0.042)], 22.0, 0.9, cuff=TRIM, cuff_wide=0.022)
        boot(p, BOOTS, side, 0.26, r=0.059)
    trousers(p, PANTS, -0.004, down=0.62)
    slices = curve([(0.0, 0.094, 0.086, 0.540), (0.14, 0.150, 0.112, 0.526), (0.32, 0.240, 0.136, 0.494), (0.48, 0.286, 0.152, 0.440), (0.72, 0.306, 0.168, 0.350), (1.0, 0.322, 0.184, 0.262)])

    def cape(u, v, off=0.0):
        a = u * TAU
        sn, co = math.sin(a), math.cos(a)
        rx, rz, y = slices(v)
        y -= 0.022 * abs(math.sin(a * 7)) ** 0.7 * smooth((v - 0.7) / 0.3)
        out = 0.011 * smooth((v - 0.35) / 0.5) * math.cos(a * 14) + off
        return Vector((sn * (rx + out), y, co * (rz + out)))

    whole = fix_out(grid(84, 20, cape))
    s = Surface(whole)
    whole.free()
    for a, b, mat, up in ((0.0, 0.86, MAIN, 0.0), (0.86, 0.91, TRIM, 0.002), (0.91, 0.96, MAIN, 0.0), (0.96, 1.0, TRIM, 0.002)):
        sew(p, fix_out(grid(84, max(1, round((b - a) * 20)), lambda u, v, a=a, b=b, up=up: cape(u, lerp(a, b, v), up))), mat, at=1)
    sew(p, fix_out(grid(42, 5, lambda u, v: cape(u, lerp(0.40, 0.99, v), -0.007)), inward=True), SHADE, at=1)
    stand_collar(p, 0.052, MAIN, TRIM, TRIM)
    # Fastened with a moon and two stars.
    for x, y, r in ((0.0, 0.468, 0.019), (0.0, 0.415, 0.011), (0.0, 0.372, 0.011)):
        q, n = s.on(x, y, False, 0.004)
        rays = [(math.sin(TAU * k / 10) * r * (1 if k % 2 == 0 else 0.48), math.cos(TAU * k / 10) * r * (1 if k % 2 == 0 else 0.48)) for k in range(10)][::-1]
        sew(p, transform(prism(rays, 0, 0.006, bevel=0.0015, back=False), facing(q, n)), "#cfd6e4:metal", at=1)
    crest_spot(p, s, 0.108, 0.395)
    return p


def knit():
    """A knitted slipover with a band of diamonds, sleeves rolled up."""
    p = outfit("knit", 6000)
    shirt = WHITE
    under = top(0.010, seed=23.0, loose=0.8)
    s0 = Surface(under)
    sew(p, split(under, lambda c: c.y > 0.18)[0], shirt)
    neck_hole(p, mat=shirt)
    shirt_collar(p, s0, shirt)

    def body(u, v):
        y = lerp(0.545, -0.050, v)
        return trunk(u, y, 0.023 + 0.40 * folds_top(u, y, 23.0))

    whole = fix_out(grid(64, 40, body))

    def sewn(c):
        arm = math.hypot((c.z - 0.002) / 0.080, (c.y - 0.398) / 0.112) - 1
        open_ = abs(c.x) - 0.070 * min(1.0, max(0.0, (c.y - 0.360) / 0.160)) if c.z < 0 and c.y > 0.360 else 0.2
        return min(arm * 0.1, open_, 0.531 - c.y)

    vest, rest, edges = cut(whole, sewn)
    rest.free()
    s = Surface(vest)
    s.trees += s0.trees
    sew(p, vest, MAIN)
    for line in edges[:3]:
        sew(p, ribbon(lifted(smoothed(line, 3), 0.001), 0.020, 0.006), TRIM)
    # Diamonds round the chest, between two stripes.
    for y in (0.268, 0.172):
        sew(p, hoop(lambda k, y=y: s.round(k * TAU, y, 0.001), 40, 0.010, 0.004), TRIM)
    for i in range(16):
        q, n = s.round((i + 0.5) / 16 * TAU, 0.220, 0.001)
        sew(p, transform(prism([(0, 0.032), (-0.022, 0), (0, -0.032), (0.022, 0)], 0, 0.0035, bevel=0.001, back=False), facing(q, n)), (TRIM, DARK)[i % 2])
    belt(p, TRIM, y=-0.030, wide=0.044, thick=0.007, out=0.030)
    # A soft tie, tucked in.
    q, n = s0.on(0, 0.500, False, 0.010)
    sew(p, transform(ball(0.018, 0.015, 0.012, 8, 6), Matrix.Translation(q)), DARK, at=1)
    sew(p, ribbon(on_line(s0, [(0, 0.490), (0, 0.440), (0, 0.375)], 0.007, 6), 0.036, 0.006, lambda t: 0.75 + 0.25 * t, flat=True), DARK)
    for side in (1, -1):
        sleeve(p, shirt, side, [(0, 0.061), (0.08, 0.065), (0.18, 0.066), (0.26, 0.063), (0.315, 0.056)], 23.0, 1.1, cuff=shirt, cuff_wide=0.050, n=20, rows=26)
        forearm(p, side, start=0.28, muscle=0.6)
        boot(p, BOOTS, side, 0.12)
    trousers(p, PANTS, 0.010, down=0.80)
    crest_spot(p, s, 0.082, 0.335)
    return p


def frock():
    """A narrow coat to the knee, a high collar, buttoned aslant."""
    p = outfit("frock", 6000)
    bm = top(0.017, seed=24.0, loose=0.45)
    s = Surface(bm)
    line = on_line(s, [(0.030, 0.525), (0.098, 0.440), (0.086, 0.300), (0.040, 0.140), (0.020, 0.030)], 0.002, 22)
    tuck(bm, line, 0.022, 0.003)
    sew(p, bm, MAIN)
    sew(p, ribbon(line, 0.020, 0.006, flat=True), TRIM)
    for x, y in ((0.070, 0.440), (0.074, 0.370), (0.063, 0.300), (0.044, 0.230), (0.022, 0.160), (0.004, 0.090)):
        button(p, s, x, y, 0.0095, "#c3c8d2:metal")
    stand_collar(p, 0.082, MAIN, DARK, TRIM, 16)
    sew(p, fix_out(grid(24, 3, lambda u, v: trunk(u, lerp(0.572, 0.520, v), 0.006))), WHITE, at=1)
    skirt(p, MAIN, 0.50, 0.090, 0.026, 24.0, hem=DARK, hem_wide=0.030, rows=10, panel=(0.030, 0.010, DARK, TRIM))
    belt(p, DARK, y=0.016, wide=0.050, thick=0.009, buckle="#c3c8d2:metal", out=0.027)
    for side in (1, -1):
        sleeve(p, MAIN, side, [(0, 0.064), (0.10, 0.060), (0.24, 0.054), (0.40, 0.049), (0.530, 0.046)], 24.0, 0.7, cuff=DARK, cuff_wide=0.090)
        chain = f"arm{'R' if side > 0 else 'L'}"
        for i in range(3):
            a = Vector((side * (SHOULDER.x + 0.054), SHOULDER.y - 0.460 - i * 0.024, 0.0))
            sew(p, transform(stud([(0, 0.004), (0.0055, 0.004), (0.007, 0)], 8), Matrix.Translation(a) @ rot("Z", -90 * side)), "#c3c8d2:metal", chain, along_arm)
        boot(p, "#1f1b24:grain", side, 0.26, r=0.058)
    trousers(p, PANTS, -0.006, down=0.62)
    crest_spot(p, s, -0.090, 0.345)
    return p


OUTFITS = [uniform, gown, wrap, winter, traveler, duelist, ranger, gravecaller, stargazer, blazer, mantle, knit, frock]
