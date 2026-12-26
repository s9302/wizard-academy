# Monsters and bosses, each on a skeleton of its own. Run by build.sh.
#
# Like people, they look toward -z, in meters from their middle (the ground is
# MONSTERS[kind].height below it: shared/src/monsters.ts). The joints' names
# are the ones the motion code turns (client/src/motion/beasts.ts, giants.ts,
# fliers.ts); where they are is up to the model.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import pack
from lib.body import grid, lining
from lib.clay import *
from lib.shapes import *

SIDES = (("R", 1), ("L", -1))


def eye(b, joint, at, r, color, yaw=0.0, pitch=0.0, mirror=True):
    """A glowing eye with a slit for a pupil, looking this way (degrees: out
    to its side, and up)."""
    bm = new()
    rings, n = (3, 8) if is_far() else (5, 14)
    verts, uvs = [Vector((0, 0, -r))], [(0.0, 0.0)]
    for j in range(1, rings + 1):
        t = math.radians(80) * j / rings
        for i in range(n):
            a = TAU * i / n
            d = Vector((math.cos(a) * math.sin(t), math.sin(a) * math.sin(t), -math.cos(t)))
            verts.append(d * r)
            uvs.append((d.x, d.y))
    polys = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    polys += [(1 + j * n + i, 1 + j * n + (i + 1) % n, 1 + (j + 1) * n + (i + 1) % n, 1 + (j + 1) * n + i) for j in range(rings - 1) for i in range(n)]
    faces(bm, verts, polys, [[uvs[i] for i in f] for f in polys])
    bm.normal_update()
    if sum(f.normal.z for f in bm.faces) > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    place = Matrix.Translation(at) @ rot("Y", -yaw) @ rot("X", pitch)
    if mirror:
        b.both(joint, bm, f"{color}:slit", place)
    else:
        b.put_on(joint, bm, f"{color}:slit", place)


# ---- Shadow Wolf ----


def wolf():
    b = Beast("wolf", [
        ("body", None, 0, 0, 0),
        ("chest", "body", 0, 0.06, 0),
        ("hips", "body", 0, 0.06, 0),
        ("neck", "chest", 0, 0.14, -0.56),
        ("head", "neck", 0, 0.2, -0.24),
        ("jaw", "head", 0, -0.055, -0.09),
        *[row for end, part, z in (("F", "chest", -0.42), ("B", "hips", 0.42)) for n, s in SIDES for row in (
            (f"leg{end}{n}", part, s * 0.17, -0.1, z),
            (f"knee{end}{n}", f"leg{end}{n}", 0, -0.34, 0),
            (f"paw{end}{n}", f"knee{end}{n}", 0, -0.35, 0),
        )],
        ("tail1", "hips", 0, 0.14, 0.6),
        ("tail2", "tail1", 0, 0, 0.27),
        ("tail3", "tail2", 0, 0, 0.27),
    ])
    FUR = "#1b1826>#9a92b4:fur"
    c = Clay(0.011)
    # Ribs, breast, withers and shoulder blades; then the narrow waist.
    c.ball((0, 0.05, -0.20), (0.175, 0.255, 0.40), "chest", 0.06)
    c.ball((0, -0.03, -0.47), (0.14, 0.20, 0.17), "chest", 0.08)
    c.ball((0, 0.21, -0.36), (0.10, 0.13, 0.24), "chest", 0.08)
    c.ball((0.115, 0.05, -0.43), (0.07, 0.19, 0.12), "chest", 0.05, rot("X", -18))
    c.rod([(0, 0.10, -0.02, 0.160), (0, 0.115, 0.20, 0.138), (0, 0.105, 0.42, 0.150)], "hips", 0.08, 0.86)
    c.ball((0, 0.08, 0.47), (0.14, 0.17, 0.165), "hips", 0.08)
    # Neck and head.
    c.rod(spline([(0, 0.11, -0.42, 0.185), (0, 0.24, -0.58, 0.165), (0, 0.36, -0.72, 0.130), (0, 0.415, -0.80, 0.115)], 3), "neck", 0.08, 0.86)
    c.ball((0, 0.445, -0.870), (0.118, 0.105, 0.135), "head", 0.05)
    c.ball((0.068, 0.410, -0.905), (0.058, 0.070, 0.085), "head", 0.04)
    c.rod([(0, 0.425, -0.95, 0.082), (0, 0.404, -1.05, 0.066), (0, 0.396, -1.14, 0.057), (0, 0.394, -1.195, 0.046)], "head", 0.035)
    c.ball((0.046, 0.500, -0.965), (0.038, 0.022, 0.050), "head", 0.025, rot("Y", 20))
    c.ball((0.074, 0.468, -1.004), 0.022, None, 0.012, dig=True)
    c.block((0, 0.305, -1.13), (0.3, 0.09, 0.40), None, 0.012, 0.01, dig=True)
    # Legs: the front ones from the shoulder, the back ones with a thigh.
    c.rod([(0.130, 0.03, -0.42, 0.100), (0.158, -0.13, -0.428, 0.078), (0.17, -0.27, -0.422, 0.050), (0.17, -0.37, -0.42, 0.043)], "legFR", 0.05)
    c.ball((0.155, -0.14, -0.340), (0.036, 0.060, 0.045), "legFR", 0.05)
    c.rod([(0.17, -0.37, -0.42, 0.045), (0.17, -0.42, -0.42, 0.040), (0.17, -0.56, -0.418, 0.030), (0.17, -0.69, -0.42, 0.036)], "kneeFR", 0.03)
    c.ball((0.095, 0.01, 0.45), (0.090, 0.18, 0.155), "legBR", 0.06)
    c.rod([(0.145, -0.02, 0.41, 0.110), (0.166, -0.17, 0.372, 0.080), (0.17, -0.28, 0.41, 0.050), (0.17, -0.37, 0.45, 0.036)], "legBR", 0.05)
    c.ball((0.17, -0.375, 0.468), (0.028, 0.040, 0.034), "kneeBR", 0.03)
    c.rod([(0.17, -0.38, 0.450, 0.036), (0.17, -0.48, 0.432, 0.031), (0.17, -0.60, 0.424, 0.029), (0.17, -0.69, 0.42, 0.035)], "kneeBR", 0.03)
    for end, z in (("F", -0.42), ("B", 0.42)):
        c.ball((0.17, -0.742, z - 0.035), (0.050, 0.034, 0.070), f"paw{end}R", 0.03)
        for dx in (-0.034, -0.0115, 0.0115, 0.034):
            c.ball((0.17 + dx, -0.752, z - 0.100 + abs(dx) * 0.5), (0.0165, 0.022, 0.034), f"paw{end}R", 0.012)
    c.rod([(0, 0.17, 0.56, 0.060), (0, 0.20, 0.66, 0.052), (0, 0.20, 0.87, 0.066)], "tail1", 0.05)
    c.rod([(0, 0.20, 0.87, 0.066), (0, 0.20, 1.14, 0.064)], "tail2", 0.03)
    c.rod([(0, 0.20, 1.14, 0.064), (0, 0.20, 1.36, 0.016)], "tail3", 0.03)

    def light(p, n):
        """Dark along its back, legs' fronts and the top of its head; pale below."""
        x, y, z = p.T
        low = step(0.10, -0.55, n[:, 1]) * 0.55 + step(0.12, -0.18, y) * 0.35
        muzzle = np.maximum(step(-0.96, -1.03, z) * step(0.462, 0.415, y), step(-0.84, -0.90, z) * step(0.425, 0.385, y)) * 0.8
        brow = step(0.030, 0.0, np.hypot(np.abs(x) - 0.050, (z + 0.985) * 0.8)) * step(0.48, 0.495, y) * 0.5
        chest = step(-0.40, -0.60, z) * step(0.30, 0.10, y) * step(0.16, 0.06, np.abs(x)) * 0.7
        legs = step(-0.18, -0.40, y) * (0.25 + 0.35 * step(0.17, 0.12, np.abs(x)))
        spots = 0.22 * bumps(p, 0.16, 5) + 0.12 * bumps(p, 0.05, 9)
        return np.clip(np.maximum.reduce([low, muzzle, brow, chest, legs]) + 0.10 + spots, 0, 1)

    def down(p, n):
        return ((p[:, 1] < -0.16) & (np.abs(p[:, 2]) < 0.75)).astype(np.float32)

    b.clay(c, FUR, 5200, blend=light, flow=down, move=lambda p, n: 0.006 * bumps(p, 0.05, 3) + 0.003 * bumps(p, 0.02, 4))
    # Fur: a thick ruff, a ridge down the back, a brush of a tail, and longer
    # hair under the belly and behind the legs.
    def lie(p, n):
        x, y, z = p.T
        way = np.stack([x * 0.3, -0.42 + 0 * y, 1 + 0 * z], axis=1)
        leg = step(-0.12, -0.24, y)[:, None]
        way = way * (1 - leg) + np.stack([0 * x, -1 + 0 * y, 0.32 + 0 * z], axis=1) * leg
        cheek = (step(-0.80, -0.86, z) * step(0.03, 0.07, np.abs(x)))[:, None]
        way = way * (1 - cheek) + np.stack([np.sign(x) * 0.7, -0.45 + 0 * y, 0.8 + 0 * z], axis=1) * cheek
        tail = step(0.60, 0.68, z)[:, None]
        return way * (1 - tail) + np.stack([x * 1.2, (y - 0.2) * 1.2, 1 + 0 * z], axis=1) * tail

    def ruff(p):
        x, y, z = p.T
        return step(-0.26, -0.42, z) * step(-0.90, -0.80, z) * step(-0.10, 0.02, y)

    def ridge(p, n):
        return step(0.45, 0.8, n[:, 1]) * step(-0.8, -0.6, p[:, 2]) * step(0.0, 0.1, p[:, 1])

    def thick(p, n):
        x, y, z = p.T
        back_of_legs = step(0.2, 0.7, n[:, 2]) * step(-0.10, -0.2, y) * step(-0.52, -0.34, y)
        cheek = step(-0.80, -0.86, z) * step(-0.93, -0.90, z) * step(0.06, 0.085, np.abs(x)) * step(0.47, 0.43, y)
        belly = step(-0.45, -0.8, n[:, 1]) * step(-0.25, -0.12, y)
        flank = 0.22 * step(-0.18, -0.08, y) * step(-0.80, -0.7, z)
        return np.maximum.reduce([ruff(p), 0.9 * ridge(p, n), 1.0 * step(0.60, 0.68, z), 0.8 * back_of_legs, 0.9 * cheek, 0.6 * belly, flank])

    def long(p, n):
        z = p[:, 2]
        return 0.075 + 0.075 * ruff(p) + 0.03 * ridge(p, n) + 0.05 * step(0.62, 0.8, z) - 0.03 * step(-0.12, -0.25, p[:, 1]) - 0.025 * step(-0.80, -0.86, z)

    b.soft(fur(c, 520, lie, long, seed=3, wide=0.34, lift=0.32, where=thick, blend=lambda p, n: np.clip(light(p, n) + 0.05, 0, 1)), FUR, c)
    # Ears: thin, hollow in front.
    e = Clay(0.006)
    e.rod([(0.070, 0.505, -0.835, 0.052), (0.088, 0.575, -0.826, 0.043), (0.104, 0.645, -0.815, 0.008)], "head", 0.02, 0.42, (0.25, 0, 1))
    e.ball((0.091, 0.572, -0.871), (0.033, 0.064, 0.034), None, 0.012, rot("Z", -13), dig=True)
    b.clay(e, FUR, 320, blend=lambda p, n: 0.05 + 0.5 * step(-0.2, -0.8, n[:, 2]))
    # The lower jaw, its tongue and all their teeth.
    j = Clay(0.007)
    j.rod([(0, 0.340, -0.915, 0.054), (0, 0.326, -1.01, 0.045), (0, 0.327, -1.09, 0.037), (0, 0.332, -1.150, 0.028)], "jaw", 0.02, 1.3)
    j.block((0, 0.400, -1.06), (0.3, 0.105, 0.5), None, 0.008, 0.01, dig=True)
    b.clay(j, FUR, 260, blend=lambda p, n: 0.55 + 0.3 * step(0, -0.8, n[:, 1]))
    gum = "#4a1a24:plain"
    b.put_on("jaw", tube([(0, 0.346, -0.92), (0, 0.349, -1.02), (0, 0.348, -1.09), (0, 0.348, -1.145)], [0.036, 0.036, 0.032, 0.012], 6, flat=0.25), gum)
    b.put_on("head", tube([(0, 0.352, -0.94), (0, 0.352, -1.08), (0, 0.354, -1.18)], [0.042, 0.040, 0.022], 6, flat=0.2), gum)
    tooth = "#e9e2d0:bone"
    b.both("head", spike([(0.038, 0.358, -1.158, 0.0095), (0.041, 0.334, -1.167, 0.0072), (0.040, 0.305, -1.160, 0)], 6), tooth)
    b.both("jaw", spike([(0.028, 0.341, -1.125, 0.0085), (0.031, 0.363, -1.133, 0.0062), (0.031, 0.384, -1.129, 0)], 6), tooth)
    if not is_far():
        for i in range(5):
            z = -1.128 + i * 0.036
            x = 0.041 + i * 0.0060
            b.both("head", spike([(x, 0.356, z, 0.0066), (x, 0.346, z, 0.0055), (x, 0.332 - 0.003 * (i % 2), z, 0)], 4, rows=2), tooth)
            b.both("jaw", spike([(x - 0.009, 0.345, z + 0.02, 0.0062), (x - 0.009, 0.355, z + 0.02, 0.005), (x - 0.009, 0.366, z + 0.02, 0)], 4, rows=2), tooth)
        for k in (0.008, 0.023):
            b.both("head", spike([(k, 0.358, -1.192, 0.0055), (k, 0.345, -1.194, 0)], 4, rows=1), tooth)
    # Nose, eyes and claws.
    b.put_on("head", ball(0.027, 0.021, 0.018, 10, 6), "#0b0a10:plain", move(0, 0.414, -1.236))
    eye(b, "head", (0.0725, 0.466, -0.998), 0.0205, "#b48cff", yaw=36, pitch=6)
    for end, z in (("F", -0.42), ("B", 0.42)):
        for dx in (-0.034, -0.0115, 0.0115, 0.034):
            q = z - 0.128 + abs(dx) * 0.5
            b.both(f"paw{end}R", spike([(0.17 + dx, -0.750, q, 0.0075), (0.17 + dx, -0.752, q - 0.018, 0.006), (0.17 + dx, -0.768, q - 0.034, 0)], 4, rows=2), "#15131c:plain")
    return b


# ---- On a person's skeleton ----

# (client/src/motion/rig.ts has the same numbers.)
PERSON = [
    ("body", None, 0, 0, 0),
    ("hips", "body", 0, -0.02, 0),
    ("chest", "body", 0, 0, 0),
    ("head", "chest", 0, 0.71, 0),
    *[row for n, s in SIDES for row in (
        (f"arm{n}", "chest", s * 0.205, 0.46, 0),
        (f"elbow{n}", f"arm{n}", 0, -0.30, 0),
        (f"hand{n}", f"elbow{n}", 0, -0.31, 0),
        (f"grip{n}", f"hand{n}", 0, 0, 0),
        (f"leg{n}", "hips", s * 0.1, 0, 0),
        (f"knee{n}", f"leg{n}", 0, -0.43, 0),
        (f"foot{n}", f"knee{n}", 0, -0.39, 0),
    )],
]


def rod(points, n=7, flat=1.0, each=0):
    """A stick along (x, y, z, thickness); each: rounded into a curve, that
    many steps between every two."""
    pts = spline(points, 2 if is_far() else each) if each else points
    return tube([p[:3] for p in pts], [p[3] for p in pts], n, flat=flat)


def rags(rings, seed, cut=0.05, n=30, thick=0.004):
    """Torn cloth hung on rings of points from its top to its hem (each a
    function of 0..1 round it); the hem is in shreds up to `cut` long."""
    n = fewer(n, 12)
    rng = np.random.default_rng(seed)
    tear = [float(rng.uniform(0, 1)) ** 1.6 for _ in range(n)]
    rows = []
    for j, ring in enumerate(rings):
        rows.append([Vector(ring(i / n)) for i in range(n)])
    last = rows[-1]
    for i in range(n):
        up = (rows[-2][i] - last[i]).normalized()
        last[i] = last[i] + up * (tear[i] * cut * (1.0 if i % 2 else 0.35))
    bm = new()
    verts = [p for r in rows for p in r]
    polys, uvs = [], []
    for j in range(len(rows) - 1):
        for i in range(n):
            k = (i + 1) % n
            polys.append((j * n + i, (j + 1) * n + i, (j + 1) * n + k, j * n + k))
            uvs.append([(0, 0)] * 4)
    faces(bm, verts, polys, uvs)
    # (Its inside too.)
    bm.normal_update()
    inner = bm.copy()
    for v, q in [(v, v.normal.copy()) for v in inner.verts]:
        v.co -= q * thick
    bmesh.ops.reverse_faces(inner, faces=inner.faces[:])
    mesh = bpy.data.meshes.new("tmp")
    inner.to_mesh(mesh)
    inner.free()
    bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    return bm


def claw(b, at, mat, nail, k=1.0, curl=(0.25, 0.45, 0.40), spread=1.0, long=1.0, thin=1.0, nails=0.016, count=4, tris=520, lead=0.09, wrist=0.0195, joint="handR", arm="elbowR", bumpy=1.0, **how):
    """A hand hanging down from `at` (a right one, and its mirror image): palm
    in, thumb in front. curl: how far the three joints of each finger bend
    (radians); nails: how long those are."""
    c = Clay(0.0042 * k)
    q = lambda x, y, z: (at[0] + x * k, at[1] + y * k, at[2] + z * k)
    c.rod([(*q(0, lead, 0), wrist * 1.12 * k), (*q(0, 0.01, 0), wrist * k)], arm, 0.01 * k, 0.86)
    c.rod([(*q(0, 0.0, 0), wrist * k), (*q(-0.001, -0.030, 0), wrist * 0.98 * k)], joint, 0.012 * k, 0.86)
    c.ball(q(-0.001, -0.056, 0.001), (0.0135 * k, 0.042 * k, 0.035 * k), joint, 0.012 * k)
    c.ball(q(-0.008, -0.040, -0.020), (0.0125 * k, 0.027 * k, 0.017 * k), joint, 0.012 * k)
    tips = []

    def finger_(start, a, pieces, r, z, out):
        p, line = Vector(start), []
        for i, (bend, much) in enumerate(pieces):
            a += bend
            d = Vector((-math.sin(a), -math.cos(a), z)) if out is None else (out.normalized() + Vector((-math.sin(a), 0, 0)) * 0.6).normalized()
            d.normalize()
            line += [(*p, r * (1.04 + 0.14 * bumpy - 0.08 * i)), (*(p + d * much * 0.5), r * (0.92 - 0.14 * bumpy - 0.06 * i))]
            p = p + d * much
        line.append((*p, r * 0.66))
        c.rod([(*q(*l[:3]), l[3] * k) for l in line], joint, 0.007 * k)
        tips.append((p, d, r))

    for i in range(count):
        t = (i - (count - 1) / 2) / 1.5
        z = t * 0.0265
        size = long * (1.04 - 0.09 * (t + 0.35) ** 2 - 0.06 * max(0, t))
        finger_((0.002, -0.088 + 0.006 * t * t, z), 0.0, [(curl[0], 0.043 * size), (curl[1], 0.028 * size), (curl[2], 0.021 * size)], 0.0085 * thin * (1.1 if count < 4 else 1), t * 0.16 * spread, None)
    finger_((-0.010, -0.028, -0.028), 0.0, [(0.1, 0.034 * long), (0.35, 0.027 * long), (0.3, 0.020 * long)], 0.0100 * thin, 0, Vector((-0.10, -0.72, -0.62 * spread)))
    b.clay(c, mat, tris, **how)
    if nails and not is_far():
        for p, d, r in tips:
            down = (d + Vector((-0.35, -0.25, 0))).normalized()
            pts = [p - d * r * 0.8, p + d * nails * 0.4, p + d * nails * 0.65 + down * nails * 0.35]
            b.both(joint, spike([(*q(*pts[0]), r * 0.74 * k), (*q(*pts[1]), r * 0.52 * k), (*q(*pts[2]), 0)], 5, 0.7, rows=2), nail)
    return c


# ---- Skeleton ----

BONE = "#e3dcc4:bone"
OLD = "#c4b794:bone"


def skull(b, bone, k=1.0, joint="head", at=Vector((0, 0.71, 0)), teeth=BONE, tris=1700, jaw="jaw"):
    """A skull around `at` (its middle, at the height of its eyes), k times
    life size, on two joints: the head and its "jaw"."""
    q = lambda x, y, z: (at.x + x * k, at.y + y * k, at.z + z * k)
    r3 = lambda x, y, z: (x * k, y * k, z * k)
    r4 = lambda pts: [(*q(x, y, z), r * k) for x, y, z, r in pts]
    c = Clay(0.0045 * k, middle=at.x)
    c.ball(q(0, 0.048, 0.016), r3(0.076, 0.080, 0.096), joint, 0.02 * k)
    c.ball(q(0, 0.050, -0.040), r3(0.062, 0.054, 0.048), joint, 0.03 * k)
    c.rod(r4([(0, 0.012, -0.094, 0.0125), (0.030, 0.017, -0.090, 0.0135), (0.054, 0.006, -0.070, 0.012), (0.062, -0.012, -0.058, 0.008)]), joint, 0.018 * k)
    c.rod(r4([(0.026, -0.040, -0.086, 0.012), (0.052, -0.034, -0.070, 0.0125), (0.068, -0.026, -0.036, 0.0080), (0.071, -0.018, 0.004, 0.0070)]), joint, 0.014 * k)
    c.ball(q(0, -0.058, -0.066), r3(0.036, 0.034, 0.036), joint, 0.02 * k)
    c.rod(r4([(0, 0.004, -0.100, 0.0085), (0, -0.018, -0.112, 0.006)]), joint, 0.012 * k)
    c.ball(q(0, -0.030, 0.040), r3(0.045, 0.040, 0.050), joint, 0.03 * k)
    c.ball(q(0.034, -0.010, -0.098), r3(0.0215, 0.0190, 0.034), None, 0.008 * k, rot("Z", -14), dig=True)
    c.ball(q(0.0062, -0.044, -0.108), r3(0.0072, 0.0155, 0.022), None, 0.005 * k, rot("Z", 14), dig=True)
    c.ball(q(0.088, 0.006, -0.046), r3(0.021, 0.036, 0.034), None, 0.018 * k, dig=True)
    c.ball(q(0.052, -0.074, -0.052), r3(0.017, 0.030, 0.034), None, 0.012 * k, dig=True)

    def dark(p, n):
        p = (p - np.array(q(0, 0, 0), np.float32)) / k
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        hole = step(1.0, 0.55, np.sqrt(((x - 0.034) / 0.022) ** 2 + ((y + 0.010) / 0.020) ** 2)) * step(-0.092, -0.078, z)
        nose = step(1.0, 0.6, np.sqrt((x / 0.012) ** 2 + ((y + 0.044) / 0.017) ** 2)) * step(-0.106, -0.094, z)
        return -0.92 * np.maximum(hole, nose) + 0.06 * bumps(p, 0.05, 7)

    b.clay(c, bone, tris, move=lambda p, n: (0.0012 * bumps(p / k, 0.022, 2) - 0.0016 * step(0.12, 0.0, np.abs(bumps(p / k, 0.075, 8))) * step(0.02, 0.05, (p[:, 1] - at.y) / k)) * k, tone=dark)
    j = Clay(0.0045 * k, middle=at.x)
    j.rod(r4([(0.063, -0.030, 0.008, 0.0085), (0.061, -0.070, 0.004, 0.0115), (0.055, -0.098, -0.014, 0.0115), (0.036, -0.119, -0.056, 0.0110), (0.014, -0.128, -0.088, 0.0125), (0, -0.129, -0.093, 0.0130)]), jaw, 0.01 * k)
    j.rod(r4([(0.050, -0.099, -0.020, 0.006), (0.033, -0.106, -0.062, 0.0065), (0.012, -0.110, -0.088, 0.0070), (0, -0.110, -0.091, 0.0070)]), jaw, 0.012 * k)
    b.clay(j, bone, tris * 0.32, move=lambda p, n: 0.001 * k * bumps(p / k, 0.022, 3))
    grin(b, q, k, teeth, joint, jaw=jaw)


def grin(b, q, k, mat, joint="head", up=(-0.080, -0.0985), low=(-0.1125, -0.0985), wide=0.0305, z=(-0.100, -0.0955), gone=((3,), (-2, 5)), n=6, big=0.0040, crooked=0.0, jaw="jaw"):
    """Two rows of teeth on a curve; some are gone. q(x, y, z): where a spot
    of the head is; up, low: each row's root and tip."""
    if is_far():
        return
    rng = np.random.default_rng(12)
    for top in (True, False):
        for i in range(-n, n + 1):
            if i in gone[0 if top else 1]:
                continue
            a = i / (n + 0.6)
            x = wide * math.sin(a * 1.35) / math.sin(1.35) * (1 if top else 0.94)
            back_ = z[0 if top else 1] + 0.040 * a * a
            thick = big * (1 - 0.15 * abs(a))
            root, tip = (up[0], up[1] - 0.0025 * (abs(i) == 2)) if top else low
            lean, short = rng.uniform(-1, 1, 2) * crooked
            tip = lerp(tip, root, abs(short) * 0.5)
            t = tube([q(x, root, back_), q(x + lean * 0.3 * thick, lerp(root, tip, 0.6), back_ - 0.0012), q(x + lean * thick, tip, back_ - 0.0005)], [thick * 0.8 * k, thick * k, thick * 0.72 * k], 5, flat=0.85)
            b.put_on(joint if top else jaw, t, mat)


def vertebra(y, z, r, lean=0.0):
    """One bone of a spine, its middle at (0, y, z)."""
    bm = lathe([(r * 0.9, -r * 0.46), (r * 0.80, 0), (r * 0.9, r * 0.46)], 7)
    for part in (
        tube([(0, 0, r * 0.7), (0, -r * 1.0, r * 2.4)], [r * 0.42, r * 0.2], 3),
        tube([(-r * 1.75, r * 0.1, r * 0.95), (0, 0, r * 0.7), (r * 1.75, r * 0.1, r * 0.95)], [r * 0.2, r * 0.36, r * 0.2], 3),
    ):
        mesh = bpy.data.meshes.new("tmp")
        part.to_mesh(mesh)
        part.free()
        bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
    return transform(bm, move(0, y, z) @ rot("X", lean))


BACK = spline([(-0.05, 0.050), (0.02, 0.034), (0.14, 0.030), (0.28, 0.056), (0.40, 0.060), (0.50, 0.042), (0.58, 0.022), (0.64, 0.014)], 8)


def back(y):
    """Where the spine is (z) at this height."""
    for (y0, z0), (y1, z1) in zip(BACK, BACK[1:]):
        if y <= y1:
            return lerp(z0, z1, (y - y0) / (y1 - y0))
    return BACK[-1][1]


def rib(i, broken=1.0, s=1):
    """The i-th pair's right rib, from the spine round to the breastbone.
    broken: how much of it is left."""
    w = (0.056, 0.086, 0.106, 0.120, 0.130, 0.136, 0.138, 0.136, 0.130, 0.120)[i]
    front = (-0.058, -0.080, -0.093, -0.101, -0.106, -0.106, -0.100, -0.090, -0.074, -0.050)[i]
    y0 = lerp(0.478, 0.205, i / 9)
    drop = lerp(0.050, 0.092, i / 9)
    end = min(broken, (1, 1, 1, 1, 1, 1, 0.94, 0.86, 0.70, 0.56)[i])
    pts = []
    steps = 5 if is_far() else 9
    for k in range(steps + 1):
        a = math.pi * end * k / steps
        t = a / math.pi
        rise = 0.05 * smooth((t - 0.72) / 0.28) * (i / 9) ** 0.8
        pts.append((s * (0.013 + (w - 0.013) * math.sin(a) ** 0.82), y0 - drop * smooth(t * 1.15) + rise, lerp(back(y0) + 0.004, front, (1 - math.cos(a)) / 2), 0.0068 * (1 + 0.25 * math.sin(a)) * (0.8 if k == steps and end < 0.95 else 1)))
    return tube([p[:3] for p in pts], [p[3] for p in pts], 4, flat=0.8)


def finger(pts, r=0.0052):
    """Three or four little bones, knuckles between them."""
    out = []
    for a, b in zip(pts, pts[1:]):
        a, b = Vector(a), Vector(b)
        out += [(*a.lerp(b, 0.05), r * 1.3), (*a.lerp(b, 0.5), r * 0.74)]
    return rod(out + [(*pts[-1], r * 0.5)], 4)


def bony_hand(b, side, grip, big=1.0, bone=None):
    """The bones of a hand below its joint: closed round a handle that runs
    forward, or half open like a claw."""
    n = "R" if side > 0 else "L"
    OLD = bone or "#c4b794:bone"
    o = b.at[f"hand{n}"]
    at = lambda *p: (o.x + side * p[0] * big, o.y + p[1] * big, o.z + p[2] * big)
    for k in range(4):
        z = -0.032 + k * 0.0205
        long = (0.95, 1.05, 1.0, 0.82)[k]
        root = [(0.004, 0.050, z * 0.45), (0.016, -0.012, z)]
        if grip:
            tips = [(0.012, -0.036, z), (-0.013, -0.040, z), (-0.023, -0.015, z)]
        else:
            tips = [(0.013, -0.012 - 0.038 * long, z * 1.18), (0.000, -0.012 - 0.066 * long, z * 1.3), (-0.018, -0.012 - 0.082 * long, z * 1.38)]
        b.put_on(f"hand{n}", finger([at(*p) for p in root + tips], 0.0052 * big), OLD)
    thumb = [(-0.002, 0.046, -0.018), (-0.016, 0.012, -0.040), (-0.024, -0.016, -0.036), (-0.018, -0.032, -0.018)] if grip else [(-0.002, 0.046, -0.018), (-0.016, 0.012, -0.042), (-0.026, -0.016, -0.050), (-0.034, -0.036, -0.046)]
    b.put_on(f"hand{n}", finger([at(*p) for p in thumb], 0.0058 * big), OLD)
    b.put_on(f"hand{n}", ball(0.021 * big, 0.015 * big, 0.024 * big, 8, 5), OLD, move(*at(0.002, 0.056, 0)))


def skeleton():
    b = Beast("skeleton", PERSON + [("jaw", "head", 0, -0.03, 0.008)], smooth=66)
    b.extra["person"] = True
    skull(b, BONE)
    for s in (1, -1):
        # (A spark deep in each eye.)
        b.put_on("head", ball(0.0085, seg=8, rings=5), "#ff7a3c:plain+glow", move(s * 0.034, 0.700, -0.080))
    # Spine, ribs, breastbone, collarbones, shoulder blades.
    y = -0.035
    while y < 0.625:
        r = lerp(0.0225, 0.0135, smooth((y + 0.03) / 0.62))
        b.put_on("hips" if y < -0.01 else "chest" if y < 0.555 else "head", vertebra(y, back(y), r, 14 * math.sin((y - 0.05) * 6)), OLD)
        y += r * 1.35
    for i in range(10):
        for s in (1, -1):
            b.put_on("chest", rib(i, 0.47 if (i, s) in ((5, 1), (7, -1)) else 1.0, s), BONE)
    b.put_on("chest", rod([(0, 0.452, -0.060, 0.017), (0, 0.425, -0.076, 0.021), (0, 0.395, -0.090, 0.0135), (0, 0.340, -0.105, 0.0155), (0, 0.300, -0.112, 0.013), (0, 0.268, -0.112, 0.006)], 6, flat=0.5), BONE)
    b.both("chest", rod([(0.014, 0.450, -0.064, 0.011), (0.070, 0.470, -0.060, 0.0085), (0.135, 0.482, -0.030, 0.0080), (0.190, 0.484, 0.000, 0.0115)], 6, each=2), BONE)
    blade = Clay(0.007, mirror=True)
    blade.rod([(0.062, 0.455, 0.074, 0.013), (0.085, 0.400, 0.088, 0.013), (0.098, 0.330, 0.094, 0.010), (0.102, 0.290, 0.092, 0.007)], "chest", 0.03, 0.55, (0, 0, 1))
    blade.rod([(0.075, 0.430, 0.084, 0.009), (0.130, 0.462, 0.072, 0.0095), (0.180, 0.484, 0.036, 0.0125), (0.206, 0.488, 0.006, 0.0105)], "chest", 0.02)
    blade.rod([(0.105, 0.300, 0.092, 0.007), (0.140, 0.380, 0.072, 0.0095), (0.180, 0.448, 0.026, 0.0165)], "chest", 0.03, 0.6, (0, 0, 1))
    b.clay(blade, BONE, 420)
    pelvis = Clay(0.007)
    pelvis.rod([(0.022, 0.028, 0.070, 0.018), (0.075, 0.058, 0.052, 0.0145), (0.118, 0.050, 0.008, 0.0145), (0.126, 0.020, -0.040, 0.0120)], "hips", 0.03)
    pelvis.ball((0.082, 0.010, 0.022), (0.050, 0.052, 0.022), "hips", 0.03, rot("Y", 28) @ rot("X", -12))
    pelvis.rod([(0.126, 0.020, -0.040, 0.0125), (0.092, -0.030, -0.036, 0.0165), (0.045, -0.052, -0.056, 0.0125), (0, -0.056, -0.062, 0.0125)], "hips", 0.02)
    pelvis.rod([(0.098, -0.030, -0.006, 0.022), (0.082, -0.075, 0.006, 0.0165), (0.050, -0.082, -0.026, 0.0110), (0.016, -0.060, -0.058, 0.0110)], "hips", 0.015)
    pelvis.rod([(0, 0.040, 0.060, 0.030), (0, -0.010, 0.074, 0.024), (0, -0.055, 0.066, 0.010)], "hips", 0.02)
    pelvis.ball((0.030, -0.035, 0.010), (0.045, 0.05, 0.040), None, 0.02, dig=True)
    b.clay(pelvis, OLD, 700)
    for n, s in SIDES:
        a, e = b.at[f"arm{n}"], b.at[f"elbow{n}"]
        line = lambda o, pts: [(o.x + s * x, o.y + y, o.z + z, r) for x, y, z, r in pts]
        b.put_on(f"arm{n}", rod(line(a, [(-0.014, 0.014, 0, 0.012), (-0.006, 0.006, 0, 0.0235), (0.004, -0.018, 0, 0.0215), (0.004, -0.055, 0, 0.0135), (0, -0.150, 0.003, 0.0108), (0, -0.240, 0.002, 0.0130), (0, -0.276, 0, 0.0200), (0, -0.298, 0, 0.0195), (0, -0.312, 0, 0.010)]), 8), BONE)
        b.put_on(f"elbow{n}", rod(line(e, [(-0.010, 0.020, 0.013, 0.0110), (-0.010, -0.006, 0.010, 0.0145), (-0.010, -0.060, 0.004, 0.0090), (-0.012, -0.150, 0.004, 0.0075), (-0.013, -0.235, 0.002, 0.0078), (-0.013, -0.256, 0, 0.0095)]), 6), OLD)
        b.put_on(f"elbow{n}", rod(line(e, [(0.012, -0.010, -0.002, 0.0125), (0.013, -0.028, -0.002, 0.0095), (0.013, -0.110, -0.008, 0.0082), (0.010, -0.190, -0.010, 0.0095), (0.008, -0.238, -0.002, 0.0145), (0.006, -0.256, 0, 0.0110)]), 6), BONE)
        bony_hand(b, s, s > 0)
        h, k, f = b.at[f"leg{n}"], b.at[f"knee{n}"], b.at[f"foot{n}"]
        b.put_on(f"leg{n}", rod(line(h, [(-0.018, 0.010, 0, 0.0160), (-0.006, 0.004, 0, 0.0245), (0.010, -0.010, 0, 0.0175), (0.030, -0.030, 0.002, 0.0215), (0.028, -0.070, 0, 0.0185), (0.020, -0.200, -0.010, 0.0145), (0.008, -0.320, -0.006, 0.0160), (0.002, -0.385, 0, 0.0265), (0, -0.412, 0.004, 0.0320), (0, -0.430, 0.004, 0.0250)]), 8), BONE)
        b.put_on(f"knee{n}", ball(0.017, 0.020, 0.010, 8, 5), OLD, move(k.x, k.y + 0.002, k.z - 0.036))
        b.put_on(f"knee{n}", rod(line(k, [(0, -0.002, 0.004, 0.0240), (0, -0.016, 0.004, 0.0315), (0, -0.050, -0.004, 0.0195), (0, -0.150, -0.008, 0.0140), (0, -0.290, -0.002, 0.0120), (0, -0.350, 0, 0.0160), (-0.004, -0.378, 0, 0.0205), (-0.004, -0.392, 0, 0.0130)]), 7), BONE)
        b.put_on(f"knee{n}", rod(line(k, [(0.026, -0.034, 0.014, 0.0100), (0.027, -0.090, 0.012, 0.0062), (0.024, -0.280, 0.008, 0.0060), (0.021, -0.375, 0.004, 0.0110), (0.020, -0.398, 0.002, 0.0070)]), 5), OLD)
        foot = Clay(0.006, mirror=False)
        q = lambda x, y, z: (f.x + s * x, f.y + y, f.z + z)
        foot.ball(q(0, -0.034, 0.034), (0.018, 0.022, 0.030), f"foot{n}", 0.02)
        foot.ball(q(0, -0.012, -0.004), (0.022, 0.018, 0.026), f"foot{n}", 0.02)
        foot.ball(q(0.002, -0.026, -0.036), (0.026, 0.016, 0.026), f"foot{n}", 0.02)
        b.clay(foot, OLD, 160)
        for i in range(5):
            x = -0.022 + i * 0.0115
            long = (1.0, 1.02, 0.96, 0.88, 0.78)[i]
            b.put_on(f"foot{n}", finger([q(x * 0.8, -0.028, -0.045), q(x * 1.25, -0.050, -0.045 - 0.055 * long), q(x * 1.35, -0.056, -0.045 - 0.078 * long), q(x * 1.4, -0.057, -0.045 - 0.096 * long)], 0.0072 if i == 0 else 0.0056), BONE)
    # What's left of its clothes: a belt with torn cloth, a ragged scarf, one
    # rusty shoulder plate.
    CLOTH, IRON, LEATHER = "#6b2f29:cloth", "#9b9a9c:metal", "#3b2a20:hide"
    around = lambda w, d, y, z=0.0: lambda u: (math.sin(u * TAU) * w, y, z + math.cos(u * TAU) * d)

    def hang(j):
        t = j / 4
        def at(u):
            a = u * TAU
            fold = 0.010 * math.sin(a * 9 + 1) * t + 0.006 * math.sin(a * 17) * t
            side = abs(math.sin(a)) ** 1.5
            return (math.sin(a) * (0.142 + 0.028 * t + fold), 0.020 - 0.30 * t * (1 - 0.35 * side), 0.012 + math.cos(a) * (0.100 + 0.030 * t + fold))
        return at

    # (Its lower part goes with the legs.)
    def on_legs(p):
        x, y, z = p.T
        k = 0.72 * step(0.0, -0.26, y)
        r = step(-0.05, 0.05, x)
        return {"hips": 1 - k, "legR": k * r, "legL": k * (1 - r)}

    b.hang(rags([hang(j) for j in range(5)], 5, 0.13, 30), CLOTH, on_legs)
    b.put_on("hips", tube([(math.sin(a) * 0.147, 0.022 + 0.006 * math.sin(a), 0.012 + math.cos(a) * 0.106) for a in (TAU * i / 20 for i in range(21))], 0.0125, 6, caps=False, flat=1.5), LEATHER)
    b.put_on("hips", prism(rounded(0.060, 0.050, 0.012), -0.004, 0.006, bevel=0.002), IRON, move(0, 0.020, -0.103), wear=0.4)

    def scarf(j):
        t = j / 4
        def at(u):
            a = u * TAU
            front = max(0.0, -math.cos(a))
            back_ = max(0.0, math.cos(a))
            fold = 0.006 * math.sin(a * 7 + 2) + 0.004 * math.sin(a * 13)
            return (math.sin(a) * (0.066 + 0.105 * t ** 0.8 + fold), 0.555 - 0.045 * t - (0.075 * front + 0.055 * back_) * t * t, 0.010 + math.cos(a) * (0.060 + 0.066 * t ** 0.8 + fold))
        return at

    b.put_on("chest", rags([scarf(j) for j in range(5)], 11, 0.06, 28), CLOTH)
    dome = [(0.094, -0.020), (0.105, -0.022), (0.106, -0.015), (0.100, -0.011), (0.094, 0.026), (0.074, 0.060), (0.040, 0.082), (0.0, 0.088)]
    o = b.at["armL"]
    place = move(o.x - 0.004, o.y + 0.004, o.z) @ rot("Z", 24)
    rusty = lambda p: 0.30 + 0.5 * bumps(p, 0.05, 6)
    b.put_on("armL", displace(lathe(dome, 16, sz=0.92, cap=False), lambda v, n: 0.0035 * noise_at(v * 30)), IRON, place, wear=rusty)
    b.put_on("armL", lathe([(0.0, 0.082), (0.070, 0.054), (0.094, -0.020)], 12, sz=0.92, cap=False), "#2a1d18:hide", place)
    for i in range(5):
        a = TAU * (0.30 + 0.10 * i)
        b.put_on("armL", ball(0.007, seg=6, rings=4), IRON + "+fine", place @ move(math.sin(a) * 0.099, -0.006, math.cos(a) * 0.092))
    # The sword it was buried with: rusty, its edge full of notches.
    g = b.at["gripR"]
    b.put_on("gripR", old_sword(), "#b9bcc4:metal", move(*g), wear=lambda p: 0.36 + 0.45 * bumps(p, 0.09, 2) - 0.25 * step(0.012, 0.03, np.abs(p[:, 0])))
    b.put_on("gripR", rod([(0, -0.085, 0, 0.0150), (0, 0.0, 0, 0.0165), (0, 0.092, 0, 0.0150)], 8), LEATHER, move(*g))
    b.put_on("gripR", rod([(-0.098, 0.112, 0, 0.0105), (-0.05, 0.101, 0, 0.0095), (0, 0.098, 0, 0.0125), (0.05, 0.101, 0, 0.0095), (0.098, 0.112, 0, 0.0105)], 6), IRON, move(*g), wear=0.55)
    b.put_on("gripR", ball(0.022, 0.020, 0.018, 9, 6), IRON, move(g.x, g.y - 0.102, g.z), wear=0.5)
    return b


# ---- Zombie ----


def zombie():
    b = Beast("zombie", PERSON + [("jaw", "head", 0, -0.03, 0.008)], smooth=66)
    b.extra["person"] = True
    SKIN, NAIL = "#93a87c>#4a583f:face", "#3a3426:plain"
    SHIRT, TROUSERS, ROPE, DARK = "#74879a>#434d57:cloth", "#5a5266>#302c38:cloth", "#a08656:cloth", "#17131a:cloth"
    k = 1.10
    q = lambda x, y, z: (x * k, 0.708 + y * k, -0.030 + z * k)
    r3 = lambda x, y, z: (x * k, y * k, z * k)
    r4 = lambda pts: [(*q(x, y, z), r * k) for x, y, z, r in pts]

    # Its head: gaunt, a heavy brow over deep eyes, hollow cheeks.
    h = Clay(0.0046)
    h.ball(q(0, 0.046, 0.018), r3(0.079, 0.082, 0.098), "head", 0.02)
    h.ball(q(0, 0.044, -0.044), r3(0.066, 0.052, 0.050), "head", 0.03)
    h.rod(r4([(0, 0.016, -0.098, 0.0125), (0.032, 0.022, -0.094, 0.0145), (0.058, 0.008, -0.072, 0.0125)]), "head", 0.016)
    h.rod(r4([(0.024, -0.038, -0.088, 0.012), (0.054, -0.028, -0.070, 0.0135), (0.074, -0.016, -0.030, 0.0100)]), "head", 0.016)
    h.rod(r4([(0, 0.006, -0.104, 0.0085), (0, -0.018, -0.121, 0.0105), (0, -0.030, -0.127, 0.0115)]), "head", 0.012)
    h.ball(q(0.0105, -0.034, -0.110), r3(0.0085, 0.0075, 0.012), "head", 0.008)
    h.ball(q(0, -0.058, -0.074), r3(0.040, 0.028, 0.038), "head", 0.02)
    h.rod(r4([(0.030, -0.075, -0.080, 0.0065), (0, -0.071, -0.111, 0.0085)]), "head", 0.010)
    h.ball(q(0, -0.030, 0.030), r3(0.052, 0.050, 0.060), "head", 0.03)
    h.ball(q(0.086, -0.010, 0.014), r3(0.0085, 0.029, 0.019), "head", 0.010, rot("Y", -24) @ rot("X", 10))
    h.ball(q(0.094, -0.008, 0.006), r3(0.006, 0.018, 0.010), None, 0.006, rot("Y", -24), dig=True)
    h.ball(q(0.034, -0.005, -0.108), r3(0.0215, 0.0165, 0.029), None, 0.010, rot("Z", -10), dig=True)
    h.ball(q(0.0055, -0.041, -0.121), r3(0.0042, 0.0042, 0.008), None, 0.003, dig=True)
    h.ball(q(0.066, -0.062, -0.062), r3(0.017, 0.030, 0.034), None, 0.018, dig=True)
    h.ball(q(0.094, 0.012, -0.050), r3(0.021, 0.036, 0.036), None, 0.018, dig=True)
    h.block(q(0, -0.106, -0.085), r3(0.072, 0.045, 0.085), None, 0.008, 0.01, dig=True)
    # (Its neck, all sinews.)
    h.rod([(0, 0.665, 0.008, 0.050), (0, 0.605, 0.018, 0.045), (0, 0.565, 0.024, 0.046)], "head", 0.03)
    h.rod([(0, 0.565, 0.024, 0.046), (0, 0.505, 0.028, 0.058), (0, 0.470, 0.024, 0.074)], "chest", 0.03)
    h.rod([(0.056, 0.672, -0.004, 0.0115), (0.040, 0.590, -0.022, 0.0115), (0.016, 0.495, -0.044, 0.0110)], "head", 0.010)
    h.ball((0, 0.584, -0.034), (0.013, 0.018, 0.014), "head", 0.012)

    def sick(p, n):
        """Darker where it's sunken, and blotchy."""
        d = (p - np.array(q(0, 0, 0), np.float32)) / k
        x, y, z = np.abs(d[:, 0]), d[:, 1], d[:, 2]
        eyes = step(1.6, 0.7, np.sqrt(((x - 0.034) / 0.022) ** 2 + ((y + 0.005) / 0.019) ** 2)) * step(-0.05, -0.07, z)
        cheeks = step(1.3, 0.3, np.sqrt(((x - 0.058) / 0.022) ** 2 + ((y + 0.060) / 0.032) ** 2)) * step(0, -0.03, z)
        lips = step(0.014, 0.004, np.abs(y + 0.075)) * step(0.042, 0.03, x) * step(-0.06, -0.08, z)
        return np.clip(np.maximum.reduce([0.95 * eyes, 0.6 * cheeks, 0.8 * lips]) + 0.24 + 0.42 * rough(p, 0.075, 4), 0, 1)

    wrinkles = lambda p, n: 0.0022 * bumps(p, 0.020, 2) + 0.0014 * bumps(p, 0.009, 5) + 0.0016 * np.sin((p[:, 1] - 0.708) / k * 520) * step(0.035, 0.055, (p[:, 1] - 0.708) / k) * step(-0.06, -0.09, p[:, 2])
    b.clay(h, SKIN, 1900, blend=sick, move=wrinkles)
    j = Clay(0.0046)
    j.rod(r4([(0.068, -0.030, 0.006, 0.012), (0.064, -0.070, 0.000, 0.0155), (0.050, -0.102, -0.034, 0.0165), (0.022, -0.121, -0.074, 0.0180), (0, -0.124, -0.086, 0.0195)]), "jaw", 0.014)
    j.ball(q(0, -0.112, -0.040), r3(0.044, 0.017, 0.046), "jaw", 0.018)
    j.rod(r4([(0.034, -0.099, -0.062, 0.0070), (0, -0.103, -0.097, 0.0090)]), "jaw", 0.010)
    b.clay(j, SKIN, 460, blend=lambda p, n: np.clip(0.40 + 0.45 * rough(p, 0.06, 9), 0, 1), move=lambda p, n: 0.0018 * bumps(p, 0.02, 7))
    b.put_on("head", ball(0.034 * k, 0.018 * k, 0.040 * k, 10, 6), "#2a0f12:plain", move(*q(0, -0.078, -0.058)))
    b.put_on("jaw", tube([q(0, -0.098, -0.030), q(0, -0.094, -0.062), q(0.003, -0.095, -0.090)], [0.020 * k, 0.020 * k, 0.011 * k], 6, flat=0.35), "#5a2a2c:plain")
    grin(b, q, k, "#c9b987:bone", up=(-0.078, -0.0935), low=(-0.108, -0.0945), wide=0.029, z=(-0.103, -0.096), gone=((-4, -1, 3), (-3, 0, 4)), crooked=0.7)
    for s in (1, -1):
        b.put_on("head", ball(0.0150 * k, seg=10, rings=6), "#a89c74:plain", move(*q(s * 0.034, -0.006, -0.0755)))
        b.put_on("head", ball(0.0074 * k, seg=8, rings=5), "#ff4326:plain+glow", move(*q(s * 0.0335, -0.007, -0.0850)))
    # What's left of its hair, in strings.
    def scalp(p, n):
        d = (p - np.array(q(0, 0, 0), np.float32)) / k
        hair = step(0.050, 0.070, d[:, 1] + 0.42 * np.maximum(d[:, 2], -0.02)) * step(-0.066, -0.050, d[:, 2])
        return hair * step(-0.10, 0.10, bumps(p, 0.05, 15)) + 1e-7

    b.soft(strands(h, 74, (0.10, 0.23), scalp, seed=6, wide=0.0065, start=0.5, way=lambda p, n: np.stack([p[:, 0] * 5, 0 * p[:, 0], np.where(p[:, 2] < -0.05, -0.2, 0.5)], axis=1)), "#3a362b>#4a4434:hair", h)

    # Its body: a sunken chest, arms and legs of skin and bone.
    c = Clay(0.0085)
    c.ball((0, 0.33, 0.014), (0.146, 0.165, 0.094), "chest", 0.05)
    c.rod([(0, 0.22, 0.010, 0.112), (0, 0.06, 0.006, 0.102)], "chest", 0.05, 0.84, (0, 0, 1))
    c.rod([(0, 0.465, 0.016, 0.058), (0.10, 0.475, 0.012, 0.050), (0.185, 0.455, 0.002, 0.048)], "chest", 0.04)
    c.ball((0, -0.02, 0.004), (0.130, 0.085, 0.098), "hips", 0.05)
    arms = Clay(0.0070)
    arms.rod([(0.198, 0.420, 0, 0.045), (0.212, 0.360, 0, 0.041), (0.207, 0.235, 0, 0.033), (0.205, 0.165, 0, 0.036)], "armR", 0.035)
    arms.rod([(0.205, 0.160, 0.004, 0.036), (0.205, 0.075, 0, 0.037), (0.205, -0.050, 0, 0.026), (0.205, -0.135, 0, 0.021)], "elbowR", 0.02)
    arms.ball((0.207, 0.160, 0.030), (0.016, 0.022, 0.014), "elbowR", 0.014)
    c.rod([(0.100, -0.030, 0, 0.082), (0.104, -0.200, 0, 0.064), (0.100, -0.400, 0, 0.046), (0.100, -0.440, -0.004, 0.048)], "legR", 0.04)
    c.rod([(0.100, -0.450, -0.006, 0.047), (0.100, -0.560, 0.014, 0.046), (0.100, -0.740, 0.006, 0.029), (0.100, -0.810, 0.004, 0.030)], "kneeR", 0.02)
    c.ball((0.100, -0.450, -0.032), (0.030, 0.034, 0.026), "kneeR", 0.02)

    def shape(p, n):
        ribs = np.sin(p[:, 1] * TAU / 0.052 + np.abs(p[:, 0]) * 9) * step(0.12, 0.17, p[:, 1]) * step(0.42, 0.36, p[:, 1]) * step(0.16, 0.13, np.abs(p[:, 0]))
        return 0.0050 * ribs + 0.0035 * bumps(p, 0.05, 1) + 0.0018 * bumps(p, 0.018, 3)

    blotchy = lambda p, n: np.clip(0.28 + 0.55 * rough(p, 0.10, 4) + 0.25 * step(-0.05, -0.14, p[:, 1]) * step(0.15, 0.18, np.abs(p[:, 0])), 0, 1)

    def covered(p, n):
        x, y, z = p.T
        holes = (np.hypot(x - 0.085, y - 0.235) < 0.10) & (z < 0) | (np.hypot(x + 0.07, y - 0.30) < 0.09) & (z > 0) | (np.abs(x) < 0.05) & (y > 0.3) & (z < 0) | (np.hypot(np.abs(x) - 0.11, y + 0.42) < 0.09) & (z < 0)
        return ~holes & (y > np.where(x > 0, -0.60, -0.40)) & (y < 0.42)

    b.clay(c, SKIN, 1500, blend=blotchy, move=shape, drop=covered)
    b.clay(arms, SKIN, 620, blend=blotchy, move=lambda p, n: 0.0030 * bumps(p, 0.04, 1) + 0.0016 * bumps(p, 0.016, 3))
    claw(b, (0.205, -0.15, 0), SKIN, NAIL, 1.12, curl=(0.10, 0.42, 0.38), spread=1.5, long=1.12, thin=0.92, nails=0.017, tris=520, blend=lambda p, n: np.clip(0.5 + 0.5 * rough(p, 0.05, 6), 0, 1))
    foot = Clay(0.0060)
    foot.rod([(0.100, -0.780, 0.004, 0.029), (0.100, -0.835, 0.004, 0.032)], "kneeR", 0.02)
    foot.ball((0.100, -0.862, 0.024), (0.029, 0.029, 0.036), "footR", 0.02)
    foot.rod([(0.101, -0.845, -0.004, 0.030), (0.104, -0.868, -0.062, 0.025), (0.106, -0.878, -0.110, 0.021)], "footR", 0.02, 1.5)
    for i in range(5):
        x = 0.070 + i * 0.0165
        far = (0.150, 0.152, 0.146, 0.136, 0.124)[i]
        foot.rod([(x, -0.880, -far + 0.040, 0.0115), (x, -0.880, -far, 0.0125 if i == 0 else 0.0095)], "footR", 0.007)
    b.clay(foot, SKIN, 420, blend=lambda p, n: np.clip(0.55 + 0.4 * rough(p, 0.05, 2), 0, 1), move=lambda p, n: 0.0015 * bumps(p, 0.02, 1))

    # Its clothes: a torn shirt, trousers in shreds, a rope for a belt.
    t = Clay(0.0090)
    t.ball((0, 0.335, 0.012), (0.168, 0.176, 0.118), "chest", 0.06)
    t.rod([(0, 0.24, 0.010, 0.140), (0, 0.08, 0.006, 0.136)], "chest", 0.06, 0.86, (0, 0, 1))
    t.rod([(0, 0.02, 0.006, 0.140), (0, -0.09, 0.006, 0.158)], "hips", 0.06, 0.86, (0, 0, 1))
    t.rod([(0, 0.470, 0.014, 0.070), (0.10, 0.480, 0.010, 0.062), (0.175, 0.462, 0.002, 0.060)], "chest", 0.05)
    sleeves = Clay(0.0085)
    sleeves.ball((0.176, 0.462, 0.002), 0.058, "chest", 0.02)
    sleeves.rod([(0.186, 0.462, 0, 0.060), (0.216, 0.370, 0, 0.057), (0.211, 0.230, 0, 0.052), (0.207, 0.155, 0, 0.053)], "armR", 0.03)
    sleeves.rod([(0.207, 0.155, 0, 0.053), (0.207, 0.020, 0, 0.050)], "elbowR", 0.02)

    jags = lambda p: 0.035 * bumps(p * np.array([1, 0.25, 1], np.float32), 0.055, 21) + 0.022 * bumps(p * np.array([1, 0.3, 1], np.float32), 0.022, 5)
    short_ = lambda p: np.where(p[:, 0] > 0, p[:, 1] - 0.245, p[:, 1] - 0.085) + jags(p)

    def torn(p):
        x, y, z = p.T
        jag = jags(p)
        hem = y + 0.085 + jag * 1.3
        neck = np.sqrt(x * x * 1.1 + (y - 0.565) ** 2 + (z + 0.035) ** 2) - 0.098 - 0.4 * jag
        slit = np.sqrt((x * 3.1) ** 2 + ((y - 0.43) * 0.62) ** 2) * 1.0 - 0.055 + 0.3 * jag + np.where(z > 0, 9, 0)
        hole = np.sqrt((x - 0.085) ** 2 + ((y - 0.235) * 0.75) ** 2) - 0.050 + 0.8 * jag + np.where(z > 0, 9, 0)
        hole2 = np.sqrt((x + 0.07) ** 2 + ((y - 0.30) * 1.2) ** 2) - 0.045 + 0.9 * jag + np.where(z < 0, 9, 0)
        return np.minimum.reduce([hem, neck, slit, hole, hole2])

    folds = lambda p, n: 0.0085 * bumps(p, 0.085, 11) + 0.0045 * bumps(p, 0.034, 12) + 0.004 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 11) * step(0.12, -0.05, p[:, 1]) * step(0.17, 0.15, np.abs(p[:, 0]))
    grime = lambda p, n: np.clip(0.25 + 0.6 * rough(p, 0.13, 8) + 0.5 * step(0.05, -0.10, p[:, 1]), 0, 1)
    b.clay(t, SHIRT, 1250, cut=torn, inside=DARK, move=folds, blend=grime)
    b.clay(sleeves, SHIRT, 620, cut=short_, inside=DARK, move=lambda p, n: 0.006 * bumps(p, 0.055, 11) + 0.004 * bumps(p * np.array([1, 2, 1], np.float32), 0.03, 12), blend=grime)
    l = Clay(0.0090)
    l.rod([(0, 0.035, 0.004, 0.138), (0, -0.06, 0.004, 0.140)], "hips", 0.05, 0.84, (0, 0, 1))
    l.rod([(0.098, -0.060, 0.002, 0.092), (0.108, -0.220, 0.002, 0.080), (0.104, -0.430, 0.000, 0.072)], "legR", 0.03)
    l.rod([(0.104, -0.430, 0.000, 0.072), (0.104, -0.580, 0.006, 0.072), (0.106, -0.760, 0.010, 0.078)], "kneeR", 0.03)

    def shreds(p):
        x, y, z = p.T
        jag = 0.055 * bumps(p * np.array([1, 0.2, 1], np.float32), 0.05, 33) + 0.03 * bumps(p * np.array([1, 0.3, 1], np.float32), 0.021, 6)
        hem = np.where(x > 0, y + 0.70 + jag, y + 0.50 + jag)
        knee = np.sqrt((x - 0.11) ** 2 + ((y + 0.42) * 0.8) ** 2) - 0.045 + 0.6 * jag + np.where(z > 0, 9, 0)
        return np.minimum.reduce([hem, knee, 0.015 - y + 0.0 * x])

    b.clay(l, TROUSERS, 1050, cut=shreds, inside=DARK, move=lambda p, n: 0.008 * bumps(p, 0.075, 14) + 0.005 * bumps(p * np.array([1, 2.2, 1], np.float32), 0.045, 15), blend=lambda p, n: np.clip(0.25 + 0.6 * rough(p, 0.12, 18) + 0.5 * step(-0.35, -0.65, p[:, 1]), 0, 1))
    ring = [(math.sin(a) * 0.156, 0.012 + 0.006 * math.sin(2 * a + 1), 0.006 + math.cos(a) * 0.136) for a in (TAU * i / 26 for i in range(27))]
    b.put_on("hips", tube(ring, 0.0105, 6, caps=False), ROPE)
    knot = (0.030, 0.012, -0.136)
    b.put_on("hips", ball(0.017, 0.015, 0.015, 8, 5), ROPE, move(*knot))
    b.put_on("hips", rod([(0.030, 0.008, -0.142, 0.0085), (0.040, -0.050, -0.156, 0.0085), (0.046, -0.130, -0.150, 0.0080), (0.044, -0.150, -0.150, 0.0125)], 5, each=2), ROPE)
    b.put_on("hips", rod([(0.026, 0.006, -0.142, 0.0085), (0.012, -0.040, -0.154, 0.0085), (0.008, -0.085, -0.152, 0.0080), (0.008, -0.102, -0.151, 0.0120)], 5, each=2), ROPE)
    return b


# ---- Wings, flames ----


def sail(fingers, rows=6, across=5, scallop=0.20, belly=0.03):
    """Skin stretched between the fingers of a wing (each a line of points, in
    order), both sides of it. Its outer edge curves in between two fingers."""
    if is_far():
        rows, across = 3, 2
    bm = new()
    lines = []
    for f in fingers:
        pts = [Vector(p[:3]) for p in f]
        lens = [0.0]
        for a, b in zip(pts, pts[1:]):
            lens.append(lens[-1] + (b - a).length)

        def at(t, pts=pts, lens=lens):
            want = t * lens[-1]
            for i in range(1, len(pts)):
                if want <= lens[i] or i == len(pts) - 1:
                    return pts[i - 1].lerp(pts[i], (want - lens[i - 1]) / max(1e-9, lens[i] - lens[i - 1]))

        lines.append((at, lens[-1]))
    verts, polys, uvs = [], [], []
    for k, ((a, la), (b, lb)) in enumerate(zip(lines, lines[1:])):
        first = len(verts)
        mid = (b(0.7) - a(0.7)).cross(a(1.0) - a(0.2))
        mid = mid.normalized() if mid.length > 1e-6 else Vector((0, 1, 0))
        if mid.y > 0:
            mid = -mid
        for j in range(rows + 1):
            for i in range(across + 1):
                u, v = i / across, j / rows
                t = v * (1 - scallop * math.sin(math.pi * u) ** 0.8)
                p = a(t).lerp(b(t), u) + mid * (belly * math.sin(math.pi * u) * math.sin(math.pi * min(1, v * 0.8 + 0.1)))
                verts.append(p)
        put = lambda i, j: (k + i / across, j / rows * (la + lb) / 2 * 3)
        for j in range(rows):
            for i in range(across):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                poly = tuple(first + y * (across + 1) + x for x, y in q)
                if len({tuple(round(c, 5) for c in verts[n]) for n in poly}) < 3:
                    continue
                polys.append(poly)
                uvs.append([put(x, y) for x, y in q])
    faces(bm, verts, polys, uvs)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bm.normal_update()
    back = bm.copy()
    bmesh.ops.reverse_faces(back, faces=back.faces[:])
    mesh = bpy.data.meshes.new("tmp")
    back.to_mesh(mesh)
    back.free()
    bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    return bm


def flame(b, joint, at, r, core, lick, count=7, seed=1, rise=1.0, twist=0.0):
    """A ball of fire (or of something worse): a bright heart, and tongues
    licking up round it."""
    b.put_on(joint, ball(r, seg=12, rings=8), f"{core}:plain+glow", move(*at))
    rng = np.random.default_rng(seed)
    for i in range(3 if is_far() else count):
        a = TAU * (i + rng.uniform(-0.2, 0.2)) / count
        low = rng.uniform(-0.7, 0.1)
        w = math.sqrt(1 - low * low)
        big = rng.uniform(0.75, 1.2)
        p = lambda ang, y, d: (at[0] + math.cos(a + ang) * d * r, at[1] + y * r, at[2] + math.sin(a + ang) * d * r)
        t = twist
        b.put_on(joint, spike([(*p(0, low, w * 0.86), r * 0.34 * big), (*p(0.25 + t, low + 0.75 * rise, 1.16), r * 0.32 * big), (*p(0.55 + 2 * t, low + 1.45 * rise, 0.86), r * 0.20 * big), (*p(0.80 + 3 * t, low + 2.1 * rise * big, 0.55), 0)], 5, 0.6, rows=6), f"{lick}:plain+glow")


# ---- Witch ----


def witch():
    b = Beast("witch", [
        ("body", None, 0, 0, 0),
        ("broom", "body", 0, -0.35, 0),
        ("hips", "body", 0, -0.24, 0.08),
        ("chest", "hips", 0, 0.12, 0),
        ("head", "chest", 0, 0.5, 0),
        ("hat", "head", 0, 0.2, 0),
        ("tip", "hat", 0, 0.25, 0),
        *[row for n, s in SIDES for row in (
            (f"arm{n}", "chest", s * 0.2, 0.38, 0),
            (f"elbow{n}", f"arm{n}", 0, -0.26, 0),
            (f"hand{n}", f"elbow{n}", 0, -0.27, 0),
            (f"leg{n}", "hips", s * 0.12, -0.08, -0.06),
            (f"knee{n}", f"leg{n}", 0, -0.28, 0),
        )],
        ("fire", "handR", -0.062, -0.150, -0.030),
    ], smooth=62)
    SKIN, HAIR = "#a6cb84>#566f3c:face", "#a59db5>#5d5570:hair"
    DRESS, BLACK, GOLD, DARK = "#6b3da3>#2b1849:cloth", "#352c44>#17131f:cloth", "#c9a24a:metal", "#130f1a:cloth"
    k = 1.20
    q = lambda x, y, z: (x * k, 0.452 + y * k, 0.050 + z * k)
    r3 = lambda x, y, z: (x * k, y * k, z * k)
    r4 = lambda pts: [(*q(x, y, z), r * k) for x, y, z, r in pts]

    # A hooked nose with a wart, a chin to match, eyes like a cat's.
    h = Clay(0.0046)
    h.ball(q(0, 0.046, 0.018), r3(0.077, 0.082, 0.096), "head", 0.02)
    h.ball(q(0, 0.036, -0.046), r3(0.060, 0.050, 0.046), "head", 0.03)
    h.rod(r4([(0, 0.008, -0.100, 0.0100), (0.030, 0.019, -0.096, 0.0115), (0.057, 0.021, -0.070, 0.0095)]), "head", 0.014)
    h.rod(r4([(0.022, -0.036, -0.088, 0.012), (0.052, -0.026, -0.074, 0.0170), (0.072, -0.010, -0.034, 0.011)]), "head", 0.016)
    h.rod(r4([(0, 0.004, -0.102, 0.0095), (0, -0.006, -0.126, 0.0125), (0, -0.024, -0.152, 0.0138), (0, -0.050, -0.164, 0.0100), (0, -0.066, -0.158, 0.0055)]), "head", 0.014)
    h.ball(q(0.0120, -0.040, -0.126), r3(0.0095, 0.0085, 0.013), "head", 0.008)
    h.ball(q(0, -0.062, -0.076), r3(0.041, 0.030, 0.038), "head", 0.02)
    h.rod(r4([(0.040, -0.066, -0.076, 0.0055), (0.020, -0.078, -0.102, 0.0060), (0, -0.080, -0.112, 0.0062)]), "head", 0.008)
    h.rod(r4([(0.064, -0.030, 0.004, 0.012), (0.058, -0.072, -0.006, 0.0135), (0.038, -0.104, -0.048, 0.0145), (0.014, -0.122, -0.092, 0.0150), (0, -0.126, -0.112, 0.0165)]), "head", 0.014)
    h.rod(r4([(0, -0.127, -0.110, 0.0160), (0, -0.127, -0.136, 0.0125), (0, -0.117, -0.148, 0.0080)]), "head", 0.014)
    h.rod(r4([(0.036, -0.092, -0.070, 0.0065), (0.018, -0.102, -0.098, 0.0070), (0, -0.104, -0.108, 0.0072)]), "head", 0.010)
    h.ball(q(0, -0.112, -0.044), r3(0.042, 0.016, 0.046), "head", 0.02)
    h.rod(r4([(0.076, -0.024, 0.006, 0.0165), (0.092, -0.002, 0.016, 0.0155), (0.124, 0.030, 0.040, 0.0050)]), "head", 0.012, 0.45, (0.5, 0, -1))
    h.ball(q(0.0325, -0.001, -0.109), r3(0.0205, 0.0140, 0.027), None, 0.008, rot("Z", 12), dig=True)
    h.ball(q(0.066, -0.060, -0.062), r3(0.015, 0.027, 0.034), None, 0.016, dig=True)
    h.rod(r4([(0.036, -0.089, -0.072, 0.0045), (0.018, -0.0905, -0.106, 0.0045), (0, -0.0915, -0.118, 0.0045)]), None, 0.004, dig=True)
    h.rod(r4([(0.016, -0.015, -0.101, 0.0048), (0.034, -0.021, -0.100, 0.0055), (0.052, -0.012, -0.086, 0.0045)]), "head", 0.006)
    h.rod([(0, 0.405, 0.070, 0.044), (0, 0.330, 0.086, 0.040), (0, 0.270, 0.088, 0.054)], "head", 0.03)
    h.rod([(0.050, 0.405, 0.050, 0.0095), (0.034, 0.330, 0.050, 0.0095), (0.012, 0.270, 0.036, 0.0090)], "head", 0.010)

    def green(p, n):
        d = (p - np.array(q(0, 0, 0), np.float32)) / k
        x, y, z = np.abs(d[:, 0]), d[:, 1], d[:, 2]
        eyes = step(1.7, 0.7, np.sqrt(((x - 0.0325) / 0.023) ** 2 + ((y + 0.003) / 0.019) ** 2)) * step(-0.05, -0.07, z)
        lips = step(0.016, 0.006, np.abs(y + 0.091)) * step(0.044, 0.036, x) * step(-0.05, -0.07, z)
        cheeks = step(1.3, 0.3, np.sqrt(((x - 0.058) / 0.020) ** 2 + ((y + 0.058) / 0.03) ** 2)) * step(0, -0.03, z)
        tip = step(0.03, 0.0, np.sqrt(x**2 + (y + 0.055) ** 2 + (z + 0.158) ** 2)) * 0.35
        return np.clip(np.maximum.reduce([0.85 * eyes, 0.9 * lips, 0.5 * cheeks, tip]) + 0.12 + 0.30 * rough(p, 0.07, 4), 0, 1)

    b.clay(h, SKIN, 1900, blend=green, move=lambda p, n: 0.0018 * bumps(p, 0.018, 2) + 0.0010 * bumps(p, 0.008, 5) + 0.0016 * np.sin((p[:, 1] - 0.452) / k * 480) * step(0.026, 0.045, (p[:, 1] - 0.452) / k) * step(0.01, -0.02, p[:, 2]))
    for x, y, z, r in ((0.0085, -0.014, -0.1525, 0.0058), (-0.030, -0.110, -0.092, 0.0050), (-0.048, 0.030, -0.082, 0.0038)):
        b.put_on("head", ball(r * k, seg=8, rings=5), "#7c8f52:face", move(*q(x, y, z)))
    eye(b, "head", q(0.0325, -0.002, -0.0790), 0.0172 * k, "#ffd23a", yaw=8, pitch=0)
    grin(b, q, k, "#d9c98d:bone", up=(-0.078, -0.0925), low=(-0.105, -0.0925), wide=0.030, z=(-0.1085, -0.1050), gone=((-5, -3, -2, 0, 3, 5), (-5, -4, -1, 1, 4)), crooked=0.8, jaw="head", big=0.0044)
    if not is_far():
        for i, (x, y, z) in enumerate(((0.018, 0.018, -0.110), (0.030, 0.026, -0.108), (0.044, 0.030, -0.098), (0.056, 0.029, -0.084))):
            b.both("head", spike([(*q(x, y, z), 0.0052 * k), (*q(x + 0.013, y + 0.007, z - 0.007), 0.0042 * k), (*q(x + 0.030, y + 0.013 + 0.004 * i, z + 0.004), 0)], 4, 0.6, rows=3), HAIR)
    ring_ = [(math.cos(a) * 0.016, math.sin(a) * 0.020 - 0.020, 0) for a in (TAU * i / 12 for i in range(13))]
    b.both("head", tube([Vector(p) + Vector(q(0.088, -0.030, 0.012)) for p in ring_], 0.0028, 5, caps=False), GOLD)

    def scalp(p, n):
        d = (p - np.array(q(0, 0, 0), np.float32)) / k
        return step(0.030, 0.050, d[:, 1] + 0.75 * d[:, 2]) * step(0.110, 0.095, d[:, 1]) * step(-0.055, -0.035, d[:, 2]) + 1e-7

    # Under a crooked hat with a wide, floppy brim.
    def brim(u, v):
        a = u * TAU
        r = lerp(0.108, 0.345, v)
        wave = 0.022 * math.sin(2 * a + 0.6) + 0.012 * math.sin(5 * a + 2) + 0.006 * math.sin(9 * a)
        x, z = math.sin(a) * r, math.cos(a) * r * 0.98
        return (x, 0.552 + wave * v**1.5 - 0.045 * v**2.2 + 0.05 * (math.exp(-(v / 0.12) ** 2)) - 0.10 * z * v, 0.066 + z)

    top = grid(fewer(30, 14), fewer(4, 2), brim)
    under = lining(top, 0.008)
    rim = [Vector(brim(i / 30, 1.0)) for i in range(31)]
    worn = lambda p: np.clip(0.35 + 0.6 * rough(p, 0.12, 3), 0, 1)
    b.put_on("head", under, BLACK, wear=worn)
    b.put_on("head", top, BLACK, wear=worn)
    b.put_on("head", tube([p - Vector((0, 0.004, 0)) for p in rim], 0.0075, 4, caps=False), BLACK, wear=0.2)
    hat = Clay(0.0085)
    hat.rod([(0, 0.560, 0.066, 0.126), (0, 0.620, 0.068, 0.118), (0, 0.720, 0.074, 0.098), (0.008, 0.830, 0.086, 0.076)], "hat", 0.02)
    hat.rod([(0.008, 0.830, 0.086, 0.076), (0.022, 0.930, 0.110, 0.053), (0.030, 1.010, 0.155, 0.034), (0.022, 1.055, 0.222, 0.018), (0.004, 1.050, 0.285, 0.009)], "tip", 0.02)
    hat.mirror = False
    crumple = lambda p, n: 0.008 * bumps(p, 0.075, 21) + 0.0055 * np.sin(p[:, 1] * 105 + 3 * bumps(p, 0.12, 2) + 2.2 * np.sin(np.arctan2(p[:, 0], p[:, 2] - 0.07))) * step(0.70, 0.80, p[:, 1])
    b.clay(hat, BLACK, 700, blend=lambda p, n: worn(p), move=crumple, drop=lambda p, n: p[:, 1] < 0.555)
    band = lambda y, grow: [(math.sin(a) * (0.121 + grow), y + 0.004 * math.sin(a * 2), 0.0675 + math.cos(a) * (0.121 + grow)) for a in (TAU * i / 24 for i in range(25))]
    b.put_on("hat", tube(band(0.595, 0.0), 0.0052, 6, caps=False, flat=4.2), "#7d46b8:cloth")
    b.put_on("hat", prism(rounded(0.062, 0.056, 0.010), -0.004, 0.006, holes=[rounded(0.036, 0.030, 0.006)], bevel=0.0015), GOLD, move(0, 0.596, -0.060) @ rot("X", -8))

    # A purple dress, a ragged shawl, a belt with a bottle on it.
    c = Clay(0.0085)
    c.ball((0, 0.135, 0.086), (0.122, 0.150, 0.088), "chest", 0.05)
    c.ball((0, 0.180, 0.130), (0.105, 0.100, 0.070), "chest", 0.05)
    c.rod([(0, 0.05, 0.080, 0.104), (0, -0.070, 0.080, 0.086)], "chest", 0.05, 0.9, (0, 0, 1))
    c.rod([(0, -0.10, 0.080, 0.088), (0, -0.220, 0.080, 0.122)], "hips", 0.05)
    c.rod([(0, 0.245, 0.094, 0.052), (0.10, 0.258, 0.088, 0.050), (0.165, 0.250, 0.082, 0.048)], "chest", 0.04)
    b.clay(c, DRESS, 900, blend=lambda p, n: np.clip(0.22 + 0.5 * rough(p, 0.11, 6) + 0.5 * step(0.4, 0.9, n[:, 2]), 0, 1), move=lambda p, n: 0.0045 * bumps(p, 0.05, 6) + 0.0030 * np.sin(np.arctan2(p[:, 0], p[:, 2] - 0.08) * 16) * step(0.02, -0.08, p[:, 1]))
    arm = Clay(0.0080)
    arm.ball((0.178, 0.252, 0.080), 0.046, "chest", 0.02)
    arm.rod([(0.190, 0.252, 0.080, 0.047), (0.202, 0.140, 0.080, 0.042), (0.200, 0.010, 0.080, 0.044)], "armR", 0.03)
    arm.rod([(0.200, 0.010, 0.080, 0.044), (0.200, -0.100, 0.082, 0.058), (0.200, -0.240, 0.088, 0.088)], "elbowR", 0.03)
    jag = lambda p: 0.045 * bumps(p * np.array([1, 0.15, 1], np.float32), 0.045, 31) + 0.02 * bumps(p * np.array([1, 0.2, 1], np.float32), 0.018, 6)
    b.clay(arm, DRESS, 700, cut=lambda p: p[:, 1] + 0.205 + jag(p) + 0.25 * (p[:, 2] - 0.08), inside=DARK, blend=lambda p, n: np.clip(0.22 + 0.5 * rough(p, 0.11, 6) + 0.7 * step(-0.08, -0.22, p[:, 1]), 0, 1), move=lambda p, n: 0.0055 * bumps(p, 0.05, 8) + 0.005 * np.sin(np.arctan2(p[:, 0] - 0.2, p[:, 2] - 0.08) * 8) * step(-0.03, -0.18, p[:, 1]))
    claw(b, (0.200, -0.27, 0.080), SKIN, "#2f2a1f:plain", 0.96, curl=(0.05, 0.35, 0.45), spread=1.5, long=1.22, thin=0.86, nails=0.016, tris=440, wrist=0.0170, blend=lambda p, n: np.clip(0.30 + 0.5 * rough(p, 0.04, 6), 0, 1))

    def skirt(j):
        t = j / 7
        def at(u):
            a = u * TAU
            fold = (0.022 * math.sin(a * 8 + 1) + 0.010 * math.sin(a * 15 + 2)) * t**0.8
            w = lerp(0.112, 0.262, t**0.75) + fold
            return (math.sin(a) * w, -0.185 - 0.47 * t - 0.03 * math.cos(a) * t, lerp(0.080, 0.050, t) + math.cos(a) * (w * 0.92))
        return at

    def on_broom(p):
        x, y, z = p.T
        t = step(-0.19, -0.44, y)
        legs = t * (0.50 + 0.50 * step(0.20, 0.0, z))
        knee = legs * 0.30 * step(-0.60, -0.76, y)
        r = step(-0.07, 0.07, x)
        return {"hips": 1 - legs, "legR": (legs - knee) * r, "legL": (legs - knee) * (1 - r), "kneeR": knee * r, "kneeL": knee * (1 - r)}

    b.hang(rags([skirt(j * 7 / 5) for j in range(6)], 8, 0.11, 38), DRESS, on_broom, wear=lambda p: np.clip(0.15 + 0.45 * rough(p, 0.12, 6) + 0.75 * step(-0.45, -0.68, p[:, 1]), 0, 1))

    def shawl(j):
        t = j / 5
        def at(u):
            a = u * TAU
            front, back_ = max(0.0, -math.cos(a)), max(0.0, math.cos(a))
            fold = (0.007 * math.sin(a * 7 + 2) + 0.004 * math.sin(a * 13)) * t
            side = abs(math.sin(a)) ** 1.4
            return (math.sin(a) * (0.062 + 0.158 * t**0.75 + fold), 0.315 - 0.030 * t - (0.120 * front**2 + 0.150 * back_**2 + 0.035 * side) * t * t, 0.088 + math.cos(a) * (0.058 + 0.075 * t**0.7 + fold) - 0.004 * t)
        return at

    b.put_on("chest", rags([shawl(j * 5 / 4) for j in range(5)], 14, 0.075, 32), "#4d4a66>#23202f:cloth", wear=lambda p: np.clip(0.3 + 0.6 * rough(p, 0.09, 9), 0, 1))
    b.put_on("chest", ball(0.017, 0.019, 0.010, 10, 6), "#7dffb0:plain+glow", move(0, 0.190, -0.044))
    b.put_on("chest", tube([(math.cos(a) * 0.021, 0.190 + math.sin(a) * 0.023, -0.043) for a in (TAU * i / 14 for i in range(15))], 0.0042, 5, caps=False), GOLD)
    belt = [(math.sin(a) * 0.097, -0.085 + 0.004 * math.sin(a), 0.080 + math.cos(a) * 0.092) for a in (TAU * i / 22 for i in range(23))]
    b.put_on("chest", tube(belt, 0.0068, 6, caps=False, flat=3.0), "#3c2a20:hide")
    b.put_on("chest", prism(rounded(0.050, 0.048, 0.010), -0.004, 0.005, holes=[rounded(0.028, 0.026, 0.005)], bevel=0.001), GOLD, move(0, -0.085, -0.016))
    flask = lathe([(0.0, -0.060), (0.026, -0.052), (0.031, -0.034), (0.022, -0.012), (0.009, 0.0), (0.009, 0.016), (0.012, 0.018)], 9)
    b.put_on("hips", flask, "#72e08a:plain+glow", move(0.108, -0.125, 0.045))
    b.put_on("hips", lathe([(0.010, 0.012), (0.0105, 0.030), (0.0, 0.031)], 7), "#8a6a44:grain", move(0.108, -0.125, 0.045))
    # Striped stockings and pointed boots.
    leg = Clay(0.0075)
    leg.rod([(0.112, -0.300, 0.035, 0.058), (0.120, -0.450, 0.020, 0.046), (0.120, -0.600, 0.018, 0.039)], "legR", 0.02)
    leg.rod([(0.120, -0.600, 0.018, 0.039), (0.120, -0.680, 0.030, 0.038), (0.120, -0.800, 0.024, 0.025)], "kneeR", 0.02)
    b.clay(leg, "#d9d0e6>#3a2260:cloth", 640, blend=lambda p, n: (np.sin(p[:, 1] * TAU / 0.066) > 0).astype(np.float32), drop=lambda p, n: p[:, 1] > -0.555)
    boot = Clay(0.0065)
    boot.rod([(0.120, -0.745, 0.026, 0.036), (0.120, -0.840, 0.026, 0.033)], "kneeR", 0.02)
    boot.rod([(0.120, -0.868, 0.034, 0.033), (0.121, -0.876, -0.030, 0.031), (0.122, -0.880, -0.090, 0.020), (0.123, -0.866, -0.140, 0.011), (0.123, -0.832, -0.164, 0.008), (0.123, -0.812, -0.150, 0.006)], "kneeR", 0.02)
    b.clay(boot, "#2c2530:hide", 460)
    b.both("kneeR", tube([(0.120 + math.sin(a) * 0.041, -0.742, 0.026 + math.cos(a) * 0.041) for a in (TAU * i / 14 for i in range(15))], 0.0062, 5, caps=False, flat=1.8), "#3d3342:hide")
    b.both("kneeR", prism(rounded(0.034, 0.030, 0.006), -0.003, 0.004, holes=[rounded(0.020, 0.016, 0.003)]), GOLD, move(0.121, -0.846, -0.040) @ rot("X", -62))

    b.soft(strands(h, 78, (0.16, 0.36), scalp, seed=9, wide=0.0092, steps=4, start=0.25, way=lambda p, n: np.stack([p[:, 0] * 3, 0 * p[:, 0] - 0.3, np.where(p[:, 2] < 0.02, 0.05, 0.5)], axis=1), keep=[c]), "#a59db5:hair", h)

    # Her broom: a crooked stick, a bundle of twigs, a lantern at its nose.
    WOOD, TWIG, CORD = "#7d5535:bark", "#b08a50:grain", "#5b4128:cloth"
    stick = rod([(0.012, -0.372, -0.900, 0.015), (0.004, -0.356, -0.780, 0.0205), (-0.006, -0.346, -0.500, 0.0225), (0.004, -0.350, -0.150, 0.0235), (0, -0.352, 0.200, 0.0245), (0.004, -0.348, 0.520, 0.0250), (0, -0.350, 0.760, 0.0260)], 8, each=3)
    b.put_on("broom", displace(stick, lambda v, n: 0.0035 * noise_at(v * 22)), WOOD)
    b.put_on("broom", rod([(-0.004, -0.340, -0.560, 0.012), (0.008, -0.312, -0.590, 0.010), (0.014, -0.300, -0.625, 0.007)], 5), WOOD)
    b.put_on("broom", transform(lathe([(0.026, 0.0), (0.064, 0.06), (0.082, 0.14), (0.100, 0.28), (0.080, 0.40), (0.0, 0.44)], 10), move(0, -0.35, 0.68) @ rot("X", 90)), "#8a6838:grain")
    rng = np.random.default_rng(3)
    for i in range(16 if is_far() else 74):
        a, out = i * 2.399963, math.sqrt((i + 0.5) / 74)
        w0, w1 = 0.020 + 0.034 * out, 0.045 + 0.110 * out * rng.uniform(0.8, 1.15)
        long = rng.uniform(0.46, 0.60) - 0.05 * out
        x, y = math.cos(a), math.sin(a)
        if out < 0.55 and not is_far():
            continue
        b.put_on("broom", spike([(x * w0, -0.35 + y * w0, 0.665, 0.0090), (x * (w0 + 0.034), -0.35 + y * (w0 + 0.034), 0.740, 0.0090), (x * lerp(w0, w1, 0.75), -0.35 + y * lerp(w0, w1, 0.75), 0.68 + long * 0.55, 0.0082), (x * w1 * rng.uniform(0.86, 1.1), -0.35 + y * w1 - 0.012, 0.68 + long, 0.0022)], 3, rows=3), TWIG, wear=None)
    for z, r in ((0.700, 0.066), (0.722, 0.072), (0.742, 0.079)):
        b.put_on("broom", tube([(math.cos(a) * r, -0.35 + math.sin(a) * r, z + 0.004 * math.sin(a * 2)) for a in (TAU * i / 12 for i in range(13))], 0.0085, 4, caps=False), CORD)
    lamp = (0.012, -0.500, -0.860)
    b.put_on("broom", tube([(0.012, -0.372, -0.860), (0.013, -0.420, -0.860), (0.012, -0.440, -0.860)], 0.0032, 4), "#4a4650:metal")
    b.put_on("broom", lathe([(0.0, 0.058), (0.012, 0.052), (0.040, 0.034), (0.042, 0.028), (0.0, 0.028)], 6), "#4a4650:metal", move(*lamp))
    b.put_on("broom", lathe([(0.0, -0.052), (0.036, -0.052), (0.038, -0.044), (0.0, -0.044)], 6), "#4a4650:metal", move(*lamp))
    b.put_on("broom", lathe([(0.024, -0.044), (0.030, -0.010), (0.024, 0.028)], 6, cap=False), "#ffc25a:plain+glow", move(*lamp))
    for i in range(6):
        a = TAU * (i + 0.5) / 6
        b.put_on("broom", tube([(math.sin(a) * 0.034, -0.046, math.cos(a) * 0.034), (math.sin(a) * 0.036, 0.030, math.cos(a) * 0.036)], 0.0032, 4), "#4a4650:metal+fine", move(*lamp))
    o = b.at["fire"]
    flame(b, "fire", tuple(o), 0.070, "#f4d6ff", "#b95cff", 8, 4, rise=0.8, twist=0.35)
    return b


# ---- Fire Imp ----


def imp():
    b = Beast("imp", [
        ("body", None, 0, 0, 0),
        ("hips", "body", 0, -0.12, 0),
        ("chest", "body", 0, -0.14, 0),
        ("head", "chest", 0, 0.44, -0.02),
        ("jaw", "head", 0, 0.07, -0.06),
        *[row for n, s in SIDES for row in (
            (f"arm{n}", "chest", s * 0.29, 0.34, 0),
            (f"elbow{n}", f"arm{n}", 0, -0.22, 0),
            (f"hand{n}", f"elbow{n}", 0, -0.23, 0),
            (f"leg{n}", "hips", s * 0.12, -0.12, 0),
            (f"knee{n}", f"leg{n}", 0, -0.18, 0),
        )],
        ("wingR", "chest", 0.16, 0.36, 0.2),
        ("tipR", "wingR", 0.42, 0.2, 0.02),
        ("wingL", "chest", -0.16, 0.36, 0.2, -1),
        ("tipL", "wingL", 0.42, 0.2, 0.02),
        ("tail1", "hips", 0, -0.06, 0.14),
        ("tail2", "tail1", 0, 0, 0.22),
        ("tail3", "tail2", 0, 0, 0.22),
        ("fire", "handR", -0.085, -0.19, -0.02),
    ], smooth=62)
    SKIN, HORN, CLAW = "#ff9458>#8a1a10:hide", "#3a2420>#120a0a:bone", "#1d1212:plain"
    # A pot belly under a wiry chest, and a head too big for it.
    c = Clay(0.0095)
    c.ball((0, 0.080, 0.010), (0.200, 0.165, 0.130), "chest", 0.05)
    c.ball((0.082, 0.120, -0.075), (0.090, 0.075, 0.060), "chest", 0.03)
    c.ball((0, -0.060, -0.030), (0.165, 0.150, 0.150), "chest", 0.06)
    c.ball((0, -0.190, 0.010), (0.145, 0.095, 0.120), "hips", 0.05)
    c.rod([(0, 0.190, 0.040, 0.070), (0.130, 0.205, 0.020, 0.070), (0.235, 0.205, 0.004, 0.066)], "chest", 0.04)
    c.rod([(0, 0.180, 0.020, 0.090), (0, 0.300, -0.005, 0.088)], "chest", 0.05)
    c.ball((0.120, 0.150, 0.120), (0.070, 0.090, 0.050), "chest", 0.04)
    c.rod([(0.110, -0.215, 0.010, 0.092), (0.122, -0.320, -0.010, 0.082), (0.120, -0.415, -0.006, 0.050)], "legR", 0.04)
    c.rod([(0.120, -0.420, -0.004, 0.049), (0.120, -0.480, 0.034, 0.042), (0.120, -0.560, 0.022, 0.030), (0.120, -0.595, 0.002, 0.032)], "kneeR", 0.02)
    c.rod([(0, -0.185, 0.100, 0.058), (0, -0.182, 0.180, 0.046), (0, -0.180, 0.360, 0.034)], "tail1", 0.04)
    c.rod([(0, -0.180, 0.360, 0.034), (0, -0.180, 0.580, 0.026)], "tail2", 0.02)
    c.rod([(0, -0.180, 0.580, 0.026), (0, -0.180, 0.790, 0.016)], "tail3", 0.02)

    def hot(p, n):
        x, y, z = p.T
        belly = step(0.0, -0.6, n[:, 2]) * step(0.17, 0.05, np.abs(x)) * step(0.22, 0.10, y) * step(-0.26, -0.18, y)
        ends = np.maximum(step(-0.36, -0.52, y), step(0.25, 0.60, z))
        return np.clip(0.50 - 0.55 * belly + 0.28 * step(-0.1, 0.8, n[:, 2]) + 0.5 * ends + 0.25 * rough(p, 0.09, 4), 0, 1)

    creases = lambda p, n: 0.004 * bumps(p, 0.045, 1) + 0.0035 * np.sin(p[:, 1] * 150) * step(0.13, 0.05, np.abs(p[:, 0])) * step(-0.10, -0.14, p[:, 2]) * step(-0.13, -0.09, p[:, 1]) * step(0.03, 0.0, p[:, 1])
    b.clay(c, SKIN, 2500, blend=hot, move=creases)
    a = Clay(0.0080)
    a.ball((0.262, 0.200, 0.002), 0.066, "chest", 0.02)
    a.ball((0.288, 0.195, 0.0), (0.066, 0.072, 0.066), "armR", 0.03)
    a.rod([(0.292, 0.165, 0, 0.056), (0.294, 0.060, 0, 0.050), (0.290, -0.020, 0.004, 0.036)], "armR", 0.03)
    a.rod([(0.290, -0.020, 0.004, 0.038), (0.292, -0.085, 0, 0.041), (0.290, -0.180, 0, 0.028), (0.290, -0.235, 0, 0.024)], "elbowR", 0.02)
    b.clay(a, SKIN, 640, blend=lambda p, n: np.clip(0.42 + 0.5 * step(0.0, -0.20, p[:, 1]) + 0.25 * rough(p, 0.09, 4), 0, 1), move=lambda p, n: 0.003 * bumps(p, 0.04, 2))
    claw(b, (0.290, -0.25, 0), SKIN, CLAW, 1.30, curl=(0.10, 0.50, 0.50), spread=1.3, long=0.95, thin=1.15, nails=0.016, count=3, tris=420, blend=lambda p, n: np.clip(0.85 + 0.3 * rough(p, 0.05, 6), 0, 1))
    # Its face: a wide grin, a snub nose, burning eyes.
    q = lambda x, y, z: (x, 0.500 + y, -0.010 + z)
    h = Clay(0.0070)
    h.ball(q(0, 0.030, 0.010), (0.170, 0.140, 0.150), "head", 0.04)
    h.ball(q(0, -0.045, -0.055), (0.140, 0.075, 0.110), "head", 0.05)
    h.rod([(*q(0, 0.030, -0.155), 0.026), (*q(0.060, 0.052, -0.150), 0.029), (*q(0.120, 0.090, -0.105), 0.022)], "head", 0.03)
    h.rod([(*q(0.055, -0.050, -0.140), 0.026), (*q(0.115, -0.030, -0.100), 0.030), (*q(0.150, 0.020, -0.030), 0.022)], "head", 0.03)
    h.ball(q(0, -0.022, -0.172), (0.034, 0.024, 0.026), "head", 0.018)
    h.ball(q(0.026, -0.030, -0.166), (0.018, 0.015, 0.020), "head", 0.010)
    h.ball(q(0.013, -0.036, -0.188), (0.006, 0.006, 0.010), None, 0.004, dig=True)
    h.ball(q(0.072, 0.012, -0.165), (0.044, 0.028, 0.050), None, 0.014, rot("Z", 16), dig=True)
    h.block(q(0, -0.112, -0.11), (0.23, 0.075, 0.20), None, 0.014, 0.02, dig=True)
    h.rod([(*q(0.145, 0.020, 0.010), 0.034), (*q(0.205, 0.045, 0.030), 0.032), (*q(0.290, 0.085, 0.060), 0.020), (*q(0.335, 0.108, 0.080), 0.0115)], "head", 0.03, 0.5, (0.25, 0.2, -1))
    h.rod([(*q(0.180, 0.040, -0.004), 0.013), (*q(0.265, 0.078, 0.030), 0.009)], None, 0.012, dig=True)

    def face_(p, n):
        d = p - np.array(q(0, 0, 0), np.float32)
        x, y, z = np.abs(d[:, 0]), d[:, 1], d[:, 2]
        eyes = step(1.7, 0.8, np.sqrt(((x - 0.072) / 0.050) ** 2 + ((y - 0.012) / 0.036) ** 2)) * step(-0.05, -0.10, z)
        return np.clip(np.maximum(0.9 * eyes, 0.42 + 0.40 * step(0.06, 0.16, y) + 0.4 * step(0.0, 0.10, z) + 0.45 * step(0.20, 0.33, x)) + 0.22 * rough(p, 0.08, 4), 0, 1)

    b.clay(h, SKIN, 1700, blend=face_, move=lambda p, n: 0.0028 * bumps(p, 0.032, 2) + 0.002 * bumps(p, 0.014, 5))
    j = Clay(0.0070)
    j.rod([(*q(0.128, -0.060, -0.010), 0.022), (*q(0.112, -0.105, -0.060), 0.027), (*q(0.060, -0.128, -0.128), 0.028), (*q(0, -0.134, -0.150), 0.030)], "jaw", 0.02)
    j.ball(q(0, -0.128, -0.070), (0.100, 0.024, 0.085), "jaw", 0.02)
    b.clay(j, SKIN, 420, blend=lambda p, n: np.clip(0.40 + 0.25 * rough(p, 0.08, 4), 0, 1), move=lambda p, n: 0.002 * bumps(p, 0.03, 2))
    b.put_on("head", ball(0.110, 0.040, 0.105, 12, 6), "#3a0c0a:plain", move(*q(0, -0.078, -0.045)))
    b.put_on("jaw", tube([q(0, -0.106, -0.03), q(0, -0.100, -0.09), q(0.006, -0.103, -0.150)], [0.045, 0.042, 0.018], 7, flat=0.3), "#c23a4a:plain")
    if not is_far():
        for i in range(-5, 6):
            t = i / 5.5
            x, z = 0.104 * math.sin(t * 1.45), -0.045 - 0.112 * math.cos(t * 1.45)
            big = 1.7 if abs(i) == 3 else 1.0
            b.put_on("head", spike([(*q(x, -0.074, z), 0.0090), (*q(x, -0.092 - 0.004 * big, z - 0.002), 0.0072), (*q(x * 0.98, -0.092 - 0.022 * big, z), 0)], 5, rows=2), "#f2e6c4:bone")
            if abs(i) != 3:
                b.put_on("jaw", spike([(*q(x * 0.96, -0.112, z + 0.004), 0.0085), (*q(x * 0.96, -0.096, z + 0.002), 0.0066), (*q(x * 0.95, -0.080, z + 0.004), 0)], 5, rows=2), "#f2e6c4:bone")
    eye(b, "head", q(0.0700, 0.012, -0.112), 0.0400, "#ffd23a", yaw=14, pitch=0)
    for i in range(3):
        b.put_on("jaw", spike([(*q((i - 1) * 0.020, -0.150, -0.150), 0.012), (*q((i - 1) * 0.028, -0.190, -0.166), 0.009), (*q((i - 1) * 0.030, -0.228 - 0.02 * (i == 1), -0.158), 0)], 5, rows=3), CLAW)
    # Ridged horns, a crest of spikes down its back, hooves.
    horn = [(*q(0.088, 0.110, -0.060), 0.040), (*q(0.120, 0.190, -0.080), 0.034), (*q(0.158, 0.270, -0.060), 0.025), (*q(0.170, 0.335, 0.000), 0.013), (*q(0.150, 0.370, 0.055), 0)]
    bm = spike(horn, 9, rows=22)
    b.both("head", displace(bm, lambda v, n: 0.0034 * math.sin((v.y - 0.6) * 190)), HORN, wear=lambda p: step(0.65, 0.86, p[:, 1]))
    line = [(0.655, 0.075, 0.052), (0.610, 0.130, 0.050), (0.545, 0.155, 0.046), (0.220, 0.120, 0.050), (0.150, 0.150, 0.050), (0.070, 0.150, 0.046), (-0.010, 0.135, 0.042), (-0.090, 0.128, 0.040)]
    for y, z, l in line:
        jnt = "head" if y > 0.4 else "chest"
        b.put_on(jnt, spike([(0, y - 0.012, z - 0.014, 0.017), (0, y + 0.012, z + l * 0.5, 0.011), (0, y + 0.030, z + l * 1.05, 0)], 5, 1.4, rows=3), HORN, wear=0.6)
    for dx in (-0.0165, 0.0165):
        hoof = loft([[(dx + math.sin(u) * r * 0.62, y, z0 + math.cos(u) * r) for u in (TAU * i / 9 for i in range(9))] for y, r, z0 in ((-0.578, 0.026, 0.004), (-0.600, 0.036, 0.000), (-0.628, 0.043, -0.012), (-0.640, 0.044, -0.014))])
        b.both("kneeR", fix_normals(hoof), CLAW, move(0.120, 0, 0))
    b.soft(fur(c, 190, lambda p, n: np.stack([p[:, 0] * 0.6, -1 + 0 * p[:, 0], 0.35 + 0 * p[:, 0]], axis=1), lambda p, n: 0.060 + 0.015 * bumps(p, 0.05, 2), seed=4, wide=0.30, lift=0.25, where=lambda p, n: step(-0.19, -0.26, p[:, 1]) * step(-0.60, -0.52, p[:, 1]) * step(0.20, 0.15, p[:, 2]) + 1e-7), "#4a1410:fur", c)
    # The spade on its tail.
    spade = loft([[(x * w, -0.180 + y, z) for x, y in ((-1, 0), (0, 0.016), (1, 0), (0, -0.016))] for z, w in ((0.770, 0.012), (0.800, 0.030), (0.830, 0.066), (0.850, 0.062), (0.900, 0.034), (0.960, 0.003))])
    b.put_on("tail3", fix_normals(spade), HORN, wear=0.2)
    # Wings like a bat's.
    o, w = b.at["wingR"], b.at["tipR"]
    P = lambda x, y, z: (o.x + x, o.y + y, o.z + z)
    arm_ = [P(-0.06, -0.02, -0.03), P(0.0, 0.0, 0.0), P(0.20, 0.13, 0.015), P(0.42, 0.20, 0.02)]
    f1 = [P(0.42, 0.20, 0.02), P(0.62, 0.225, 0.03), P(0.80, 0.19, 0.02), P(0.92, 0.10, 0.0)]
    f2 = [P(0.42, 0.20, 0.02), P(0.58, 0.10, 0.05), P(0.70, -0.04, 0.06), P(0.76, -0.20, 0.05)]
    f3 = [P(0.42, 0.20, 0.02), P(0.46, 0.04, 0.06), P(0.47, -0.14, 0.08), P(0.43, -0.32, 0.07)]
    f4 = [P(0.05, 0.03, 0.0), P(0.10, -0.08, 0.03), P(0.11, -0.22, 0.04), P(0.07, -0.33, 0.03)]
    SAIL, BONE_ = "#7a1c14:membrane", "#5a1410:hide"
    split_ = lambda p: {"wingR": step(o.x + 0.47, o.x + 0.39, p[:, 0]), "tipR": 1 - step(o.x + 0.47, o.x + 0.39, p[:, 0])}
    flip = lambda bm: transform(bm, Matrix.Diagonal((-1, 1, 1, 1)))
    left = lambda p: {f"{n[:-1]}L": v for n, v in split_(p * np.array([-1, 1, 1], np.float32)).items()}

    def pair(bm, mat):
        """The right wing's, and the left one's."""
        other_ = bm.copy()
        b.hang(bm, mat, split_)
        b.hang(flip(other_), mat, left)

    curve_ = lambda pts: [p[:3] for p in spline(pts, 5)]
    pair(sail([curve_(f1), curve_(f2), curve_(f3)], 7, 5, 0.22, 0.03), SAIL)
    inner = [curve_([P(0.42, 0.20, 0.02), *f3[1:]]), [Vector(a_).lerp(Vector(b_), 0.5) for a_, b_ in zip(curve_([P(0.24, 0.15, 0.016), P(0.27, -0.02, 0.05), P(0.27, -0.18, 0.06), P(0.26, -0.30, 0.055)]), curve_([P(0.24, 0.15, 0.016), P(0.27, -0.02, 0.05), P(0.27, -0.18, 0.06), P(0.26, -0.30, 0.055)]))], curve_(f4)]
    pair(sail(inner, 7, 4, 0.16, 0.02), SAIL)
    pair(rod([(*arm_[0], 0.034), (*arm_[1], 0.032), (*arm_[2], 0.024), (*arm_[3], 0.021)], 7, each=3), BONE_)
    for f, r in ((f1, 0.016), (f2, 0.0135), (f3, 0.0130)):
        pair(rod([(*p, r * k_) for p, k_ in zip(f, (1.15, 0.85, 0.62, 0.25))], 5, each=3), BONE_)
    pair(rod([(*p, 0.012 * k_) for p, k_ in zip(f4, (1.2, 0.9, 0.7, 0.3))], 5, each=2), BONE_)
    pair(spike([(*P(0.415, 0.205, 0.015), 0.018), (*P(0.425, 0.255, -0.010), 0.012), (*P(0.445, 0.290, -0.045), 0)], 6, rows=4), CLAW)
    o = b.at["fire"]
    flame(b, "fire", tuple(o), 0.078, "#fff0b8", "#ff8a24", 8, 2, rise=1.15)
    return b


# ---- Golem ----


def on_skin(clay, x, y, z=-9.0, way=(0, 0, 1)):
    """Where a line from (x, y, z) this way first meets a clay's skin."""
    p, d = np.array([(x, y, z)], np.float32), np.array([way], np.float32)
    for _ in range(90):
        far = float(clay.far_from(p)[0])
        if far < 0.0008:
            break
        p = p + d * max(far * 0.8, 0.0005)
    return Vector(p[0].tolist())


def golem(name, size, wide, stone, dark, light, moss=0.0, seed=1):
    """Boulders held together by magic; its middle is 1.4 m up at size 1."""
    w = wide
    S = lambda *p: tuple(v * size for v in p)
    b = Beast(name, [
        ("body", None, 0, 0, 0),
        ("hips", "body", *S(0, -0.42, 0)),
        ("chest", "body", *S(0, -0.2, 0)),
        ("head", "chest", *S(0, 1.26, -0.16)),
        ("jaw", "head", *S(0, 0, -0.1)),
        *[row for n, s in SIDES for row in (
            (f"arm{n}", "chest", *S(s * (0.78 * w + 0.16), 0.98, 0)),
            (f"elbow{n}", f"arm{n}", *S(0, -0.64, 0)),
            (f"hand{n}", f"elbow{n}", *S(0, -0.66, 0)),
            (f"leg{n}", "hips", *S(s * 0.34 * w, 0, 0)),
            (f"knee{n}", f"leg{n}", *S(0, -0.43, 0)),
            (f"foot{n}", f"knee{n}", *S(0, -0.4, 0)),
        )],
    ], smooth=58)
    b.small = 0.05
    b.extra["big"] = size
    number = [seed * 100]
    STONE, DARK, MOSS = f"{stone}:rock", f"{dark}:rock", "#7d9a44>#3f5a2a:leaf"

    def rocks(joint, mat, tris, *list_, grow=0.0, digs=(), cell=0.024, plain=None, bare=None):
        """Stones on one joint (middle, size, and how boxy), grown together
        where they touch; with moss on top. plain(p): where it's smooth
        (0..1); bare(p): where nothing grows."""
        no = lambda f, p: f(p / size) if f else 0.0
        c = Clay(cell * size, mirror=False)
        for at, big, boxy in list_:
            number[0] += 1
            c.stone(S(*at), S(*big), number[0], joint, 0.012 * size, 15, 0.13, boxy, rot("Y", (number[0] * 37) % 24 - 12))
        for f in digs:
            f(c)
        chips = lambda p, n: size * (0.020 * rough(p / size, 0.26, number[0]) + 0.007 * bumps(p / size, 0.055, 3) - 0.030 * step(0.62, 0.9, bumps(p / size, 0.17, number[0] + 5))) * (1 - no(plain, p))
        b.clay(c, mat, tris, move=chips, blend=lambda p, n: np.clip(0.42 - 0.45 * n[:, 1] + 0.45 * rough(p / size, 0.33, 4), 0, 1), tone=lambda p, n: 0.10 * bumps(p / size, 0.12, 8))
        if moss and grow > 0:
            m = Clay(cell * size * 1.15, mirror=False)
            m.lumps = c.lumps
            how = lambda p, n: step(0.15, 0.75, n[:, 1]) * (0.75 + 0.9 * rough(p / size, 0.30, 21)) * grow - 0.28 + (moss - 1) * 0.3 - 1.5 * no(plain, p) - 1.5 * no(bare, p)
            b.clay(m, MOSS, round(tris * 0.55 * grow), move=lambda p, n: size * (0.020 * rough(p / size, 0.26, number[0]) + np.clip(how(p, n), -0.5, 0.40) * 0.085 + 0.010 * bumps(p / size, 0.05, 2) * (how(p, n) > 0)),
                   blend=lambda p, n: np.clip(0.5 + 0.6 * rough(p / size, 0.12, 6) - 0.3 * n[:, 1], 0, 1), drop=lambda p, n: how(p, n) < -0.24)
        return c

    # What shines between the stones.
    ember = lambda joint, at, r: b.put_on(joint, ball(r * size, seg=10, rings=6), f"{light}:plain+glow", move(*S(*at)))
    rocks("hips", DARK, 420, ((0, -0.40, 0.02), (0.92 * w, 0.42, 0.72), 0.7), ((0.30 * w, -0.44, -0.12), (0.44, 0.36, 0.50), 0.4), ((-0.32 * w, -0.42, -0.10), (0.42, 0.38, 0.52), 0.5))
    rocks("chest", DARK, 380, ((0.02, 0.00, 0.02), (0.96 * w, 0.44, 0.74), 0.5), ((-0.22 * w, 0.02, -0.16), (0.48 * w, 0.38, 0.52), 0.4))
    ember("chest", (0, -0.20, 0), 0.30)
    # The chest, a rune carved in it.
    carve = []
    front = [((0.13 * w, 0.62, -0.07), (1.20 * w, 0.82, 0.98), 0.85), ((-0.56 * w, 0.55, -0.01), (0.60 * w, 0.80, 0.88), 0.6), ((0, 0.62, 0.22), (1.30 * w, 0.92, 0.70), 0.6), ((0.42 * w, 0.99, 0.06), (0.74 * w, 0.50, 0.78), 0.5), ((-0.44 * w, 0.97, 0.05), (0.70 * w, 0.54, 0.80), 0.6), ((0.02, 1.00, 0.12), (0.80, 0.42, 0.72), 0.4), ((0, 0.64, -0.44), (0.80, 0.70, 0.30), 1.0)]
    ring = [(0.17 * math.cos(TAU * i / 18), 0.66 + 0.17 * math.sin(TAU * i / 18)) for i in range(19)]
    rune = [ring, [(0, 0.40), (0, 0.92)], [(-0.105, 0.60), (0, 0.72), (0.105, 0.60)], [(-0.30, 0.66), (-0.205, 0.66)], [(0.205, 0.66), (0.30, 0.66)], [(-0.075, 0.42), (0, 0.49), (0.075, 0.42)]]

    def groove(c):
        for line in rune:
            pts = [on_skin(c, x * size, y * size, -3 * size) for x, y in line]
            carve.append(pts)
        for pts in carve:
            c.rod([(*p, 0.024 * size) for p in pts], None, 0.006 * size, dig=True)

    round_rune = lambda p: step(0.47, 0.34, np.hypot(p[:, 0], p[:, 1] - 0.66)) * step(-0.05, -0.25, p[:, 2])
    torso = rocks("chest", STONE, 1500, *front, grow=1.0, digs=(groove,), plain=round_rune)
    for pts in carve:
        b.put_on("chest", tube([p + Vector((0, 0, 0.010 * size)) for p in pts], 0.0165 * size, 5), f"{light}:plain+glow")
    # A head without a neck: a heavy brow, a jaw like a drawer.
    def sockets(c):
        for s in (1, -1):
            c.ball(S(s * 0.185, 1.270, -0.53), S(0.118, 0.074, 0.160), None, 0.02 * size, rot("Z", -14 * s), dig=True)

    rocks("head", STONE, 760, ((0, 1.30, -0.14), (0.70, 0.52, 0.62), 0.8), ((0.03, 1.46, -0.28), (0.82, 0.20, 0.44), 0.9), ((-0.02, 1.16, -0.40), (0.30, 0.22, 0.24), 0.5), grow=1.0, digs=(sockets,), cell=0.020, bare=lambda p: step(1.47, 1.40, p[:, 1]))
    for s in (1, -1):
        b.put_on("head", transform(ball(0.068 * size, 0.036 * size, 0.034 * size, 10, 6), rot("Z", -14 * s)), f"{light}:plain+glow", move(*S(s * 0.185, 1.266, -0.392)))
    rocks("jaw", DARK, 300, ((0, 1.00, -0.40), (0.62, 0.21, 0.46), 0.9), cell=0.020)
    for i, x in enumerate((-0.20, -0.07, 0.08, 0.21)):
        b.put_on("jaw", box(-0.045 * size, 0.045 * size, 0, (0.075 + 0.02 * (i % 2)) * size, -0.035 * size, 0.035 * size, 0.012 * size), STONE, move(*S(x, 1.08, -0.555 + 0.25 * x * x)), wear=0.2)
    ember("chest", (0, 1.02, -0.12), 0.22)
    for n, s in SIDES:
        x, l = s * (0.78 * w + 0.16), s * 0.34 * w
        rocks(f"arm{n}", STONE, 420, ((x + s * 0.02, 0.84, 0), (0.78, 0.68, 0.78), 0.35), grow=1.1)
        rocks(f"arm{n}", DARK, 240, ((x, 0.42, 0.01), (0.40, 0.56, 0.42), 0.6))
        ember(f"elbow{n}", (x, 0.14, 0), 0.165)
        rocks(f"elbow{n}", STONE, 460, ((x, -0.10, 0.0), (0.54, 0.50, 0.56), 0.7), ((x + s * 0.02, -0.34, -0.02), (0.46, 0.30, 0.48), 0.8), grow=0.5)
        ember(f"hand{n}", (x, -0.50, 0), 0.14)
        rocks(f"hand{n}", DARK, 520, ((x, -0.64, 0), (0.50, 0.30, 0.52), 0.8), *[((x + s * 0.03, -0.83 + 0.015 * i, -0.165 + 0.165 * i), (0.24, 0.30, 0.155), 0.8) for i in range(3)], ((x - s * 0.20, -0.70, -0.19), (0.18, 0.28, 0.18), 0.6), cell=0.020)
        rocks(f"leg{n}", DARK, 260, ((l, -0.62, 0), (0.46, 0.48, 0.48), 0.6))
        ember(f"knee{n}", (l, -0.85, 0), 0.15)
        rocks(f"knee{n}", STONE, 320, ((l, -1.04, 0.0), (0.52, 0.40, 0.54), 0.7), ((l, -0.90, -0.20), (0.30, 0.26, 0.20), 0.5), grow=0.4)
        rocks(f"foot{n}", DARK, 420, ((l, -1.29, -0.02), (0.56, 0.24, 0.62), 0.8), *[((l + s * dx, -1.325, -0.36), (0.19, 0.17, 0.24), 0.7) for dx in (-0.19, 0.0, 0.19)], cell=0.020)
    if moss:
        # Ferns and a few flowers have taken root on it.
        rng = np.random.default_rng(seed)
        for i in range(10 if is_far() else 26):
            x, z = rng.uniform(-0.78, 0.78) * w, rng.uniform(-0.22, 0.34)
            top = on_skin(torso, x * size, 3 * size, z * size, (0, -1, 0))
            for j in range(3):
                a = rng.uniform(0, TAU)
                l = size * rng.uniform(0.10, 0.20)
                d = Vector((math.cos(a), 0, math.sin(a)))
                b.put_on("chest", spike([(*(top - Vector((0, 0.02 * size, 0))), 0.012 * size), (*(top + d * l * 0.35 + Vector((0, l * 0.75, 0))), 0.017 * size), (*(top + d * l + Vector((0, l * 0.65, 0))), 0)], 3, 0.4, rows=3), "#6f9a3f>#48702f:leaf", wear=float(rng.uniform(0, 1)))
            if i % 5 == 0:
                q = top + Vector((0, 0.13 * size, 0))
                b.put_on("chest", spike([(*top, 0.006 * size), (*q, 0.005 * size)], 3, rows=1), "#6f9a3f>#48702f:leaf")
                for k_ in range(5):
                    a = TAU * k_ / 5
                    b.put_on("chest", ball(0.018 * size, 0.007 * size, 0.013 * size, 6, 4), "#f1e8f6:plain", move(*(q + Vector((math.cos(a), 0, math.sin(a))) * 0.020 * size)) @ rot("Y", -math.degrees(a)))
                b.put_on("chest", ball(0.010 * size, seg=6, rings=4), "#f2c744:plain", move(*q))
    return b


# ---- Slime ----


def slime():
    """Jelly, with what it ate still in it. (Its joints sit on the floor, so
    it squashes down onto it.)"""
    b = Beast("slime", [
        ("body", None, 0, 0, 0),
        ("goo", "body", 0, -0.6, 0),
        ("core", "goo", 0.06, 0.5, 0.08),
        ("bones", "core", 0, 0, 0),
        ("face", "goo", 0, 0.68, -0.6),
    ], smooth=70)
    G = lambda x, y, z: (x, y - 0.6, z)
    JELLY = "#58dd6a>#1d8a3c:jelly"
    o = b.at["bones"]
    q = lambda x, y, z: (o.x + x, o.y + y, o.z + z)
    skull(b, "#efe6cb:bone", 1.45, "bones", Vector(q(-0.05, 0.03, -0.12)), "#f3ead0:bone", 900, "bones")
    b.put_on("bones", rod([(*q(0.10, -0.24, 0.20), 0.034), (*q(0.13, -0.20, 0.17), 0.026), (*q(0.24, 0.0, 0.05), 0.018), (*q(0.32, 0.17, -0.04), 0.022), (*q(0.335, 0.20, -0.06), 0.032)], 7, each=2), "#e3d8b8:bone")
    for i, (x, y, z, l) in enumerate(((-0.30, -0.16, 0.10, 0.20), (-0.27, -0.24, 0.20, 0.17))):
        b.put_on("bones", rod([(*q(x, y, z), 0.014), (*q(x + 0.08, y - 0.05, z - l * 0.5), 0.013), (*q(x + 0.24, y - 0.02, z - l * 0.75), 0.011)], 5, each=3), "#e3d8b8:bone")
    for x, y, z, a, c in ((0.20, -0.26, -0.20, 30, 60), (0.02, -0.30, -0.27, 75, 10), (-0.16, -0.28, -0.24, 50, 140), (0.27, 0.10, 0.22, 80, 80)):
        b.put_on("bones", lathe([(0.0, -0.008), (0.050, -0.008), (0.054, -0.005), (0.054, 0.005), (0.050, 0.008), (0.045, 0.0055), (0.0, 0.0055)], 14), "#ffc940:metal", move(*q(x, y, z)) @ rot("Y", c) @ rot("X", a))
    # A darker heart, and bubbles on their way up.
    heart = Clay(0.022, mirror=False)
    heart.ball(q(0.02, 0.0, 0.16), (0.20, 0.17, 0.15), "core", 0.05).ball(q(-0.13, 0.10, 0.20), (0.11, 0.12, 0.10), "core", 0.05).ball(q(0.12, 0.14, 0.18), 0.09, "core", 0.05)
    b.clay(heart, "#1c7a38>#0f5226:jelly", 260, move=lambda p, n: 0.02 * bumps(p, 0.12, 4))
    rng = np.random.default_rng(8)
    for i in range(6 if is_far() else 17):
        a, r, y = rng.uniform(0, TAU), rng.uniform(0.18, 0.52), rng.uniform(0.18, 0.92)
        r *= math.sqrt(max(0.05, 1 - ((y - 0.45) / 0.62) ** 2))
        b.put_on("goo", ball(float(rng.uniform(0.012, 0.038)), seg=8, rings=5), "#d9ffd6:jelly", move(*G(math.cos(a) * r, y, math.sin(a) * r)))
    # The jelly: a sagging dome, drops running down it, a puddle it sits in.
    c = Clay(0.020, mirror=False)
    c.ball(G(0, 0.47, 0), (0.67, 0.56, 0.66), "goo", 0.10)
    c.ball(G(0.02, 0.18, 0.02), (0.77, 0.25, 0.76), "goo", 0.14)
    c.ball(G(0, 0.03, 0), (0.86, 0.075, 0.85), "goo", 0.10)
    c.ball(G(0.10, 0.96, 0.08), (0.22, 0.17, 0.20), "goo", 0.14)
    c.rod([(*G(0.13, 1.08, 0.09), 0.085), (*G(0.17, 1.16, 0.12), 0.050), (*G(0.22, 1.18, 0.16), 0.026)], "goo", 0.07)
    for a, top, low, r in ((0.5, 0.80, 0.42, 0.070), (1.35, 0.72, 0.22, 0.085), (2.3, 0.84, 0.52, 0.060), (3.6, 0.76, 0.30, 0.080), (4.05, 0.60, 0.34, 0.055), (5.2, 0.82, 0.38, 0.075), (5.9, 0.62, 0.20, 0.065)):
        at = lambda y, out=0.0: G(math.cos(a) * (0.68 * math.sqrt(max(0, 1 - ((y - 0.47) / 0.58) ** 2)) + out), y, math.sin(a) * (0.67 * math.sqrt(max(0, 1 - ((y - 0.47) / 0.58) ** 2)) + out))
        c.rod([(*at(top, -0.05), r * 0.7), (*at((top + low) / 2, -0.02), r * 0.72), (*at(low, 0.0), r)], "goo", 0.06)
    for i in range(9):
        a = i * 2.399963
        c.ball(G(math.cos(a) * 0.84, 0.03, math.sin(a) * 0.82), (0.13, 0.055, 0.12), "goo", 0.06)
    low = lambda p: step(0.25, -0.05, p[:, 1] + 0.6)
    b.clay(c, JELLY, 2300, move=lambda p, n: 0.022 * bumps(p, 0.30, 5) + 0.006 * bumps(p, 0.11, 6), blend=lambda p, n: np.clip(0.15 + 0.6 * low(p) + 0.4 * rough(p, 0.35, 2), 0, 1), drop=lambda p, n: (n[:, 1] < -0.7) & (p[:, 1] < -0.55))
    # Two eyes and a wide mouth, floating in its front.
    f = b.at["face"]
    F = lambda x, y, z: (f.x + x, f.y + y, f.z + z)
    for s in (1, -1):
        b.put_on("face", ball(0.098, 0.115, 0.075, 14, 9), "#0b1a10:plain", move(*F(s * 0.215, 0.0, -0.005)) @ rot("Y", -s * 20))
        b.put_on("face", ball(0.030, 0.034, 0.018, 8, 5), "#f4fff2:plain+glow", move(*F(s * 0.215 - 0.034, 0.042, -0.066)))
        b.put_on("face", ball(0.013, seg=6, rings=4), "#f4fff2:plain+glow", move(*F(s * 0.215 + 0.036, -0.040, -0.064)))
    mouth = Clay(0.010, mirror=True)
    mouth.rod([(*F(0, -0.215, -0.045), 0.050), (*F(0.10, -0.200, -0.035), 0.044), (*F(0.175, -0.160, -0.010), 0.018)], "face", 0.02)
    b.clay(mouth, "#0f3319:plain", 220)
    if not is_far():
        for x, big in ((-0.085, 1.0), (0.095, 0.85), (0.005, 0.7)):
            b.put_on("face", spike([(*F(x, -0.172, -0.078), 0.017 * big), (*F(x, -0.198, -0.086), 0.012 * big), (*F(x, -0.226, -0.084), 0)], 5, rows=2), "#eaffdf:plain")
    return b


# ---- Dragons ----


def ridged(points, n=8, rows=16, rings=170.0, deep=0.05, flat=1.0):
    """A horn with rings round it."""
    line = spline(points, max(1, round(rows / (len(points) - 1))))
    if not is_far():
        line = [(*p[:3], p[3] * (1 + deep * (1 if i % 2 else -1))) if 0 < i < len(line) - 1 else p for i, p in enumerate(line)]
    return spike(line, n, flat, rows=len(line) - 1)


def drake(b, k, hk, neck, body, tail, end, legs, wing, skin, belly, horn, spine, eye_, claw_, tris=5200):
    """A dragon's body on the joints of `b`. k: how big (1: a 1 m chest); hk:
    its head. neck, tail: how thick at each joint, and at the end; body: how
    thick the chest, waist and hips are; end: where the tail ends (z); legs:
    rows of (joint's end "F" or "B", upper and lower bone, how stout); wing:
    how thick its arm is at the shoulder."""
    at = b.at
    zs, zh = at["legFR"].z, at["legBR"].z
    c = Clay(0.019 * k)
    P = lambda name: at[name]
    chest, waist, hips = body
    c.ball((0, -0.02 * k, zs + 0.10 * k), (chest * 0.98, chest * 0.96, 0.56 * k), "chest", 0.10 * k)
    c.ball((0, -0.09 * k, zs - 0.18 * k), (chest * 0.74, chest * 0.80, 0.38 * k), "chest", 0.10 * k)
    c.rod([(0, 0, zs + 0.3 * k, chest * 0.90), (0, 0.03 * k, (zs + zh) / 2 + 0.12 * k, waist), (0, 0.04 * k, zh, hips)], "chest", 0.10 * k)
    w_ = P("wingR")
    c.ball((0.30 * k, 0.20 * k, w_.z + 0.06 * k), (0.16 * k, 0.18 * k, 0.28 * k), "chest", 0.08 * k)
    c.rod([(0.28 * k, 0.16 * k, w_.z + 0.10 * k, 0.19 * k), (w_.x, w_.y, w_.z, wing * 1.22)], "chest", 0.09 * k)
    names = [f"neck{i}" for i in range(1, 9) if f"neck{i}" in at] + ["head"]
    c.rod([(0, 0.04 * k, zs - 0.12 * k, chest * 0.78), (*P("neck1"), neck[0])], "chest", 0.10 * k)
    for i, (n0, n1) in enumerate(zip(names, names[1:])):
        c.rod([(*P(n0), neck[i]), (*P(n1), neck[i + 1])], n0, 0.04 * k)
    tails = [f"tail{i}" for i in range(1, 9) if f"tail{i}" in at]
    c.rod([(0, 0.03 * k, zh + 0.05 * k, hips * 0.96), (*P("tail1"), tail[0])], "chest", 0.10 * k)
    stops = [P(t) for t in tails] + [Vector((0, P(tails[-1]).y, end))]
    for i, t in enumerate(tails):
        c.rod([(*stops[i], tail[i]), (*stops[i + 1], tail[i + 1])], t, 0.04 * k)
    claws = []
    for e, up, low, fat in legs:
        o, kn = P(f"leg{e}R"), P(f"knee{e}R")
        f = fat * k
        back = e == "B"
        c.ball((o.x - 0.05 * f, o.y + 0.05 * f, o.z), (0.17 * f, 0.30 * f, 0.27 * f) if back else (0.16 * f, 0.27 * f, 0.21 * f), f"leg{e}R", 0.09 * k)
        bend = (-0.07 if back else 0.03) * f
        c.rod([(o.x, o.y, o.z, (0.17 if back else 0.13) * f), (o.x + 0.015 * f, o.y - up * 0.55, o.z + bend * 0.8, (0.125 if back else 0.095) * f), (kn.x, kn.y, kn.z + bend, (0.086 if back else 0.068) * f)], f"leg{e}R", 0.05 * k)
        c.rod([(kn.x, kn.y, kn.z + bend, (0.086 if back else 0.068) * f), (kn.x, kn.y - low * 0.45, kn.z + (0.075 if back else 0.0) * f, 0.060 * f), (kn.x, kn.y - low * 0.90, kn.z + 0.03 * f, 0.056 * f)], f"knee{e}R", 0.03 * k)
        g = kn.y - low
        for i, (dx, dz, l) in enumerate(((-0.085, -0.12, 1.0), (0.0, -0.155, 1.12), (0.085, -0.12, 1.0), (0.0, 0.10, 0.6))):
            a, m, t = Vector((kn.x, g + 0.05 * f, kn.z + 0.01 * f)), Vector((kn.x + dx * f * 0.8, g + 0.045 * f, kn.z + dz * f * 0.62)), Vector((kn.x + dx * f * 1.25, g + 0.030 * f, kn.z + dz * f * 1.15 * l))
            c.rod([(*a, 0.050 * f), (*m, 0.036 * f), (*t, 0.029 * f)], f"knee{e}R", 0.02 * k)
            d = (t - m).normalized()
            claws.append((f"knee{e}R", [(*(t - d * 0.01 * f), 0.026 * f), (*(t + d * 0.055 * f + Vector((0, 0.008 * f, 0))), 0.019 * f), (*(t + d * 0.115 * f - Vector((0, 0.030 * f, 0))), 0)]))
    top_y = lambda p, n: step(0.15, 0.85, n[:, 1])
    spots = lambda p, n: np.clip(0.30 + 0.45 * top_y(p, n) + 0.42 * rough(p / k, 0.30, 5) + 0.25 * step(-0.55, -0.95, p[:, 1] / k), 0, 1)
    b.clay(c, skin, tris, blend=spots, move=lambda p, n: k * (0.008 * bumps(p / k, 0.13, 1) + 0.004 * bumps(p / k, 0.05, 2)))

    # Plates under its throat, belly and tail, each lapping over the next.
    zz = [P("head").z, *[P(n).z for n in reversed(names[:-1])], zs - 0.1 * k, zs + 0.15 * k, zh, *[s_.z for s_ in stops]]
    rr = [neck[len(names) - 1], *reversed(neck[: len(names) - 1]), chest * 0.85, chest, hips, *tail[: len(stops)]]
    yy = [P("head").y, *[P(n).y for n in reversed(names[:-1])], 0, 0, 0.03 * k, *[s_.y for s_ in stops]]
    zz, rr, yy = map(np.array, (zz, rr, yy))
    order = np.argsort(zz)
    R, Y = (lambda z: np.interp(z, zz[order], rr[order])), (lambda z: np.interp(z, zz[order], yy[order]))

    def under(p):
        x, y, z = p.T
        r = R(z)
        return np.minimum.reduce([0.66 * r - np.abs(x), Y(z) - 0.30 * r - y, stops[-1].z - 0.35 * (stops[-1].z - stops[-2].z) - z])

    m = Clay(0.019 * k)
    m.lumps = [l for l in c.lumps if l.joint and not l.joint.startswith(("leg", "knee"))]
    lap = lambda z: np.mod(z / k / 0.125, 1.0)
    b.clay(m, belly, round(tris * 0.34), cut=under, move=lambda p, n: k * (0.010 + 0.016 * lap(p[:, 2])), blend=lambda p, n: np.clip(0.75 * step(0.35, 0.0, lap(p[:, 2])) + 0.25 * rough(p / k, 0.2, 7), 0, 1))

    # A row of spines from its head to the end of its tail.
    where = [P("head").z + 0.10 * hk]
    while where[-1] < stops[-1].z - 0.20 * k:
        where.append(where[-1] + 0.155 * k * (1.0 + 0.25 * math.sin(where[-1] * 9 / k)))
    for z in where[:: 2 if is_far() else 1]:
        r = float(R(z))
        big = k * (0.075 + 0.36 * min(r / k, 0.42))
        joint = "chest"
        for n0, n1 in zip(names, names[1:]):
            if P(n1).z <= z < P(n0).z:
                joint = n0
        for i, t in enumerate(tails):
            if z >= stops[i].z:
                joint = t
        y = on_skin(c, 0, 9 * k, z, (0, -1, 0)).y
        b.put_on(joint, spike([(0, y - 0.03 * k, z - 0.10 * big, 0.22 * big), (0, y + 0.42 * big, z + 0.12 * big, 0.15 * big), (0, y + 0.92 * big, z + 0.52 * big, 0)], 5, 1.9, rows=4), spine, wear=lambda p, y=y, big=big: step(y, y + big, p[:, 1]))
    for joint, pts in claws:
        b.both(joint, spike(pts, 5, rows=3), claw_)

    # Its head.
    o = P("head")
    q = lambda x, y, z: (o.x + x * hk, o.y + y * hk, o.z + z * hk)
    r3 = lambda x, y, z: (x * hk, y * hk, z * hk)
    r4 = lambda pts: [(*q(x, y, z), r * hk) for x, y, z, r in pts]
    h = Clay(0.0105 * hk)
    h.rod(r4([(0, 0.0, 0.10, 0.150), (0, 0.030, -0.04, 0.140)]), "head", 0.05 * hk)
    h.ball(q(0, 0.055, -0.07), r3(0.150, 0.120, 0.185), "head", 0.05 * hk)
    h.rod(r4([(0, 0.040, -0.20, 0.115), (0, 0.012, -0.42, 0.084), (0, 0.010, -0.60, 0.072)]), "head", 0.05 * hk, 1.12)
    h.ball(q(0, 0.040, -0.635), r3(0.070, 0.045, 0.052), "head", 0.03 * hk)
    h.ball(q(0.044, 0.060, -0.632), r3(0.028, 0.026, 0.038), "head", 0.02 * hk)
    h.ball(q(0.052, 0.062, -0.668), r3(0.013, 0.011, 0.020), None, 0.006 * hk, dig=True)
    h.rod(r4([(0.040, 0.118, -0.32, 0.024), (0.108, 0.150, -0.21, 0.040), (0.150, 0.132, -0.05, 0.036), (0.150, 0.095, 0.07, 0.022)]), "head", 0.03 * hk)
    h.ball(q(0.120, -0.005, -0.06), r3(0.060, 0.080, 0.125), "head", 0.04 * hk)
    h.rod(r4([(0.112, -0.040, -0.12, 0.026), (0.092, -0.042, -0.38, 0.025), (0.056, -0.034, -0.60, 0.028), (0, -0.030, -0.665, 0.030)]), "head", 0.025 * hk)
    h.rod(r4([(0.055, 0.062, -0.34, 0.016), (0.040, 0.066, -0.54, 0.014)]), "head", 0.02 * hk)
    h.ball(q(0.128, 0.080, -0.222), r3(0.036, 0.032, 0.056), None, 0.012 * hk, rot("Y", 22), dig=True)
    h.block(q(0, -0.108, -0.42), r3(0.40, 0.095, 0.66), None, 0.012 * hk, 0.01 * hk, dig=True)

    def mask(p, n):
        d = (p - np.array(q(0, 0, 0), np.float32)) / hk
        x, y, z = np.abs(d[:, 0]), d[:, 1], d[:, 2]
        eyes = step(1.8, 0.8, np.sqrt(((y - 0.080) / 0.045) ** 2 + ((z + 0.222) / 0.066) ** 2)) * step(0.05, 0.09, x)
        return np.clip(np.maximum.reduce([0.95 * eyes, 0.28 + 0.45 * step(0.2, 0.9, n[:, 1]), 0.7 * step(-0.50, -0.64, z)]) + 0.36 * rough(d, 0.13, 3), 0, 1)

    b.clay(h, skin, 1900, blend=mask, move=lambda p, n: hk * (0.0045 * bumps(p / hk, 0.055, 1) + 0.0025 * bumps(p / hk, 0.022, 2)))
    j = Clay(0.0105 * hk)
    j.rod(r4([(0.098, -0.070, -0.02, 0.040), (0.088, -0.094, -0.16, 0.040), (0.058, -0.104, -0.40, 0.033), (0.028, -0.100, -0.58, 0.029), (0, -0.098, -0.615, 0.030)]), "jaw", 0.03 * hk)
    j.ball(q(0, -0.108, -0.26), r3(0.078, 0.026, 0.25), "jaw", 0.03 * hk)
    b.clay(j, skin, 520, blend=lambda p, n: np.clip(0.30 + 0.4 * rough(p / hk, 0.13, 3), 0, 1), move=lambda p, n: hk * 0.004 * bumps(p / hk, 0.05, 1))
    b.put_on("head", tube([q(0, -0.052, -0.10), q(0, -0.050, -0.36), q(0, -0.046, -0.60)], [0.090 * hk, 0.070 * hk, 0.040 * hk], 8, flat=0.22), "#5e1b22:plain")
    b.put_on("jaw", tube([q(0, -0.082, -0.10), q(0, -0.074, -0.26), q(0, -0.066, -0.42), q(0.006, -0.070, -0.52)], [0.040 * hk, 0.040 * hk, 0.030 * hk, 0.012 * hk], 7, flat=0.35), "#b23b4c:plain")
    if not is_far():
        for i in range(8):
            t = i / 7
            z, x = lerp(-0.615, -0.20, t), lerp(0.050, 0.098, t**0.8)
            big = (1.5, 1.0, 0.75, 1.25, 0.9, 0.75, 0.7, 0.6)[i]
            b.both("head", spike([(*q(x, -0.054, z), 0.0135 * hk * big**0.5), (*q(x, -0.076 - 0.010 * big, z - 0.004), 0.0095 * hk * big**0.5), (*q(x * 0.97, -0.082 - 0.032 * big, z + 0.006), 0)], 5, rows=2), "#f0e6cc:bone")
            b.both("jaw", spike([(*q(x * 0.90, -0.092, z + 0.026), 0.0120 * hk), (*q(x * 0.90, -0.068, z + 0.022), 0.0085 * hk), (*q(x * 0.89, -0.046 + 0.012 * (i == 0), z + 0.028), 0)], 5, rows=2), "#f0e6cc:bone")
    e_ = q(0.1050, 0.080, -0.212)
    eye(b, "head", e_, 0.0400 * hk, eye_, yaw=62, pitch=6)
    age = lambda p: np.clip(((p[:, 2] - o.z) / hk) / 0.55, 0, 1)
    b.both("head", ridged([(*q(0.085, 0.140, 0.00), 0.052 * hk), (*q(0.138, 0.240, 0.14), 0.044 * hk), (*q(0.196, 0.300, 0.34), 0.030 * hk), (*q(0.225, 0.290, 0.52), 0.015 * hk), (*q(0.212, 0.245, 0.64), 0)], 9, 20), horn, wear=age)
    b.both("head", spike([(*q(0.140, 0.055, 0.05), 0.030 * hk), (*q(0.215, 0.070, 0.18), 0.021 * hk), (*q(0.262, 0.050, 0.32), 0)], 6, rows=5), horn, wear=age)
    b.both("head", spike([(*q(0.138, -0.030, 0.04), 0.024 * hk), (*q(0.198, -0.055, 0.13), 0.017 * hk), (*q(0.236, -0.090, 0.23), 0)], 6, rows=4), horn, wear=age)
    b.put_on("head", spike([(*q(0, 0.070, -0.575), 0.026 * hk), (*q(0, 0.125, -0.565), 0.017 * hk), (*q(0, 0.180, -0.515), 0)], 6, rows=4), horn, wear=0.5)
    for i in range(3):
        b.both("jaw", spike([(*q(0.080 - 0.018 * i, -0.115, -0.10 - 0.15 * i), 0.018 * hk), (*q(0.092 - 0.02 * i, -0.160, -0.05 - 0.15 * i), 0.011 * hk), (*q(0.096 - 0.02 * i, -0.190, 0.01 - 0.15 * i), 0)], 5, rows=3), horn, wear=0.4)
    return c


def dragon():
    NECK, TAIL = (0.45, 0.41, 0.39), (0.6, 0.55, 0.51, 0.47)
    b = Beast("dragon", [
        ("body", None, 0, 0, 0),
        ("chest", "body", 0, 0, 0),
        ("neck1", "chest", 0, 0.12, -0.75),
        ("neck2", "neck1", 0, 0, -NECK[0]),
        ("neck3", "neck2", 0, 0, -NECK[1]),
        ("head", "neck3", 0, 0, -NECK[2]),
        ("jaw", "head", 0, -0.075, -0.14),
        ("fire", "head", 0, -0.06, -0.66),
        *[(f"tail{i + 1}", f"tail{i}" if i else "chest", 0, 0, TAIL[i - 1] if i else 0.82) for i in range(4)],
        *[row for e, z, k in (("F", -0.45, 0.8), ("B", 0.5, 1.0)) for n, s in SIDES for row in (
            (f"leg{e}{n}", "chest", s * 0.35, -0.25, z),
            (f"knee{e}{n}", f"leg{e}{n}", 0, -0.38 * k, 0),
        )],
        ("wingR", "chest", 0.38, 0.3, -0.35),
        ("tipR", "wingR", 1.8, 0.42, -0.12),
        ("wingL", "chest", -0.38, 0.3, -0.35, -1),
        ("tipL", "wingL", 1.8, 0.42, -0.12),
    ], smooth=60)
    HORN, CLAW = "#4a3a30>#efe2c2:bone", "#2a1c18:plain"
    drake(b, 1.0, 0.98, (0.285, 0.225, 0.185, 0.160), (0.47, 0.335, 0.335), (0.275, 0.185, 0.125, 0.078, 0.032), 2.95, (("F", 0.30, 0.27, 0.86), ("B", 0.38, 0.33, 1.0)), 0.108,
          "#d8472e>#5c120c:scales", "#efbd62>#a8682a:hide", HORN, "#5a1a12>#2a0c0a:bone", "#ffc93a", CLAW)
    spade = loft([[(x * w, y, z) for x, y in ((-1, 0), (0, 0.022), (1, 0), (0, -0.022))] for z, w in ((2.86, 0.020), (2.94, 0.055), (3.00, 0.150), (3.05, 0.142), (3.16, 0.080), (3.34, 0.004))])
    b.put_on("tail4", fix_normals(spade), "#5a1a12>#2a0c0a:bone", wear=0.3)
    # Wings: an arm (shoulder, elbow, wrist), and from the wrist four fingers
    # with skin between them; the last one's sail goes back to the body.
    o = b.at["wingR"]
    P = lambda x, y, z: (o.x + x, o.y + y, o.z + z)
    W = (1.8, 0.42, -0.12)
    F = lambda *pts: [P(W[0] + x, W[1] + y, W[2] + z) for x, y, z in ((0, 0, 0), *pts)]
    f1 = F((0.55, 0.02, 0.10), (0.98, -0.08, 0.34), (1.22, -0.27, 0.70))
    f2 = F((0.38, -0.02, 0.38), (0.62, -0.18, 0.86), (0.70, -0.42, 1.34))
    f3 = F((0.12, -0.05, 0.50), (0.22, -0.18, 1.06), (0.22, -0.42, 1.60))
    f4 = F((-0.05, -0.10, 0.52), (-0.11, -0.28, 1.10), (-0.15, -0.47, 1.67))
    BONE_, SAIL = "#7a2016>#3c0f0b:hide", "#9c2a1c:membrane"
    curve_ = lambda pts: [p[:3] for p in spline(pts, 5)]
    line = curve_([P(0, 0, 0), P(0.95, 0.30, 0.05), P(*W)])
    b.both("tipR", sail([curve_(f1), curve_(f2), curve_(f3), curve_(f4)], 9, 6, 0.20, 0.07), SAIL)
    body_ = [P(0.02, 0.0, 0.02), P(-0.02, -0.02, 0.35), P(0.02, -0.06, 0.75), P(0.10, -0.12, 1.10)]
    mid = [P(0.95, 0.30, 0.05), P(0.92, 0.18, 0.45), P(0.84, 0.02, 0.95), P(0.74, -0.18, 1.40)]
    b.both("wingR", sail([curve_(f4), curve_(mid), curve_(body_)], 9, 6, 0.14, 0.06), SAIL)
    arm_ = Clay(0.016)
    arm_.rod([(*P(0, 0, 0), 0.108), (*P(0.22, 0.07, 0.01), 0.108), (*P(0.45, 0.15, 0.02), 0.088), (*P(0.95, 0.30, 0.05), 0.066)], "wingR", 0.04)
    arm_.rod([(*P(0.95, 0.30, 0.05), 0.066), (*P(1.20, 0.35, 0.0), 0.062), (*P(1.80, 0.42, -0.12), 0.046)], "wingR", 0.03)
    arm_.mirror = True
    b.clay(arm_, "#d8472e>#5c120c:scales", 620, blend=lambda p, n: np.clip(0.55 + 0.4 * rough(p, 0.2, 2), 0, 1))
    for f, r in ((f1, 0.046), (f2, 0.036), (f3, 0.034), (f4, 0.034)):
        b.both("tipR", rod([(*p, r * k_) for p, k_ in zip(f, (1.05, 0.80, 0.58, 0.22))], 6, each=3), BONE_, wear=0.4)
    b.both("wingR", rod([(*p, 0.020 * k_) for p, k_ in zip(mid, (1.1, 0.9, 0.6, 0.25))], 5, each=2), BONE_, wear=0.4)
    b.both("tipR", spike([(*P(W[0] - 0.01, W[1] + 0.02, W[2] - 0.02), 0.046), (*P(W[0] + 0.02, W[1] + 0.13, W[2] - 0.09), 0.030), (*P(W[0] + 0.08, W[1] + 0.20, W[2] - 0.20), 0)], 7, rows=5), HORN, wear=0.4)
    flame(b, "fire", tuple(b.at["fire"]), 0.085, "#fff0b8", "#ff8a24", 7, 3, rise=0.6)
    return b


def wyrm():
    """The Frost Wyrm: a dragon of ice, big enough to stand on."""
    NECK, TAIL = (0.85, 0.80, 0.75), (1.2, 1.15, 1.1, 1.05, 1.0)
    b = Beast("wyrm", [
        ("body", None, 0, 0, 0),
        ("chest", "body", 0, 0, 0),
        ("neck1", "chest", 0, 0.2, -1.9),
        ("neck2", "neck1", 0, 0, -NECK[0]),
        ("neck3", "neck2", 0, 0, -NECK[1]),
        ("head", "neck3", 0, 0, -NECK[2]),
        ("jaw", "head", 0, -0.18, -0.34),
        ("fire", "head", 0, -0.14, -1.50),
        *[(f"tail{i + 1}", f"tail{i}" if i else "chest", 0, 0 if i else -0.05, TAIL[i - 1] if i else 2.1) for i in range(5)],
        *[row for e, z in (("F", -1.35), ("B", 1.35)) for n, s in SIDES for row in (
            (f"leg{e}{n}", "chest", s * 0.95, -0.55, z),
            (f"knee{e}{n}", f"leg{e}{n}", 0, -0.78, 0),
        )],
        *[row for n, s in SIDES for row in (
            (f"wing{n}", "chest", s * 0.95, 0.6, -0.8, *([-1] if s < 0 else [])),
            (f"tip{n}", f"wing{n}", 2.75, 0, 0),
            (f"sail{n}", f"wing{n}", 0, 0, 0),
            (f"fan{n}", f"tip{n}", 0, 0, 0),
        )],
    ], smooth=60)
    b.small = 0.06
    b.extra["big"] = 2.0
    SKIN, HORN, ICE = "#b9dff2>#2f6088:scales", "#dff6ff>#7fc4e6:ice", "#e4f8ff>#8fd4f2:ice"
    drake(b, 2.05, 2.15, (0.60, 0.48, 0.40, 0.345), (0.98, 0.76, 0.78), (0.60, 0.44, 0.33, 0.235, 0.150, 0.060), 7.45, (("F", 0.78, 0.88, 0.98), ("B", 0.78, 0.88, 1.05)), 0.24,
          SKIN, "#f1fbff>#9fcbe2:hide", HORN, ICE, "#8ff4ff", "#dff6ff:ice", tris=6000)
    # A crown of icicles, a beard of them, and a club of ice on its tail.
    o, hk = b.at["head"], 2.15
    q = lambda x, y, z: (o.x + x * hk, o.y + y * hk, o.z + z * hk)
    for i, (x, y, z, l) in enumerate(((0.040, 0.165, -0.10, 0.12), (0.045, 0.165, 0.02, 0.16), (0.10, 0.150, 0.10, 0.13), (0.155, 0.06, 0.12, 0.12))):
        b.both("head", spike([(*q(x, y - 0.02, z), 0.022 * hk), (*q(x * 1.25, y + l * 0.6, z + l * 0.45), 0.014 * hk), (*q(x * 1.5, y + l, z + l * 1.2), 0)], 5, rows=3), ICE, wear=0.2)
    for i in range(5):
        z = -0.56 + 0.11 * i
        for s in (1, -1):
            l = 0.075 + 0.05 * ((i * 7 + (s > 0) * 3) % 5) / 5
            b.put_on("jaw", spike([(*q(s * (0.018 + 0.010 * i), -0.120, z), 0.0105 * hk), (*q(s * (0.018 + 0.010 * i), -0.120 - l * 0.6, z + 0.012), 0.0065 * hk), (*q(s * (0.018 + 0.010 * i), -0.120 - l, z + 0.02), 0)], 5, rows=2), ICE, wear=0.1)
    rng = np.random.default_rng(6)
    t = b.at["tail5"]
    for i in range(6 if is_far() else 13):
        a, l = i * 2.399963, rng.uniform(0.45, 0.85)
        z = 0.62 + 0.032 * i
        d = Vector((math.cos(a), math.sin(a), rng.uniform(0.5, 1.2))).normalized()
        r = Vector((0, t.y, t.z + z))
        b.put_on("tail5", spike([(*(r - d * 0.05), 0.095), (*(r + d * l * 0.5), 0.070), (*(r + d * l), 0)], 5, rows=2), ICE, wear=float(rng.uniform(0, 0.6)))
    b.put_on("tail5", spike([(0, t.y, t.z + 0.85, 0.12), (0, t.y, t.z + 1.25, 0.09), (0, t.y, t.z + 1.75, 0)], 6, rows=3), ICE, wear=0.2)
    # Shards of ice on its shoulders.
    for i, (x, z, l) in enumerate(((0.62, -1.45, 0.55), (0.78, -1.15, 0.42), (0.50, -1.10, 0.62), (0.66, -0.50, 0.40), (0.55, 1.10, 0.45), (0.42, 1.45, 0.38))):
        c = b.clays[0]
        p = on_skin(c, x, 9, z, (0, -1, 0))
        d = Vector((0.45, 1, 0.55)).normalized()
        b.both("chest", spike([(*(p - d * 0.08), 0.115), (*(p + d * l * 0.55), 0.075), (*(p + d * l), 0)], 5, rows=2), ICE, wear=0.3)
    # Wings: an arm in two halves along x, and on each a sail between long
    # fingers (they close like fans).
    w, tip = b.at["wingR"], b.at["tipR"]
    P = lambda x, y, z: (w.x + x, w.y + y, w.z + z)
    T = lambda x, y, z: (tip.x + x, tip.y + y, tip.z + z)
    curve_ = lambda pts: [p[:3] for p in spline(pts, 5)]
    SAIL, BONE_ = "#8fc7ea:membrane", "#8fbbd6>#3d6d92:hide"
    g0 = [P(-0.05, 0, 0.0), P(-0.02, -0.02, 1.0), P(0.05, -0.05, 2.0), P(0.10, -0.12, 2.95)]
    g1 = [P(1.40, 0, 0), P(1.42, 0.02, 1.0), P(1.44, -0.02, 2.1), P(1.40, -0.12, 3.15)]
    g2 = [P(2.72, 0, 0), P(2.74, 0.03, 1.1), P(2.74, 0.0, 2.2), P(2.70, -0.10, 3.35)]
    b.both("sailR", sail([curve_(g0), curve_(g1), curve_(g2)], 9, 6, 0.13, 0.12), SAIL)
    e2 = [T(-0.03, 0, 0), T(-0.01, 0.03, 1.1), T(-0.01, 0.0, 2.2), T(-0.05, -0.10, 3.35)]
    e3 = [T(0.05, 0, 0), T(0.55, 0.04, 1.0), T(1.00, 0.02, 2.0), T(1.25, -0.08, 2.95)]
    e4 = [T(0.08, 0, 0), T(0.95, 0.04, 0.60), T(1.80, 0.03, 1.25), T(2.35, -0.05, 1.85)]
    e5 = [T(0.10, 0, 0), T(1.10, 0.03, 0.08), T(2.10, 0.02, 0.20), T(2.95, -0.04, 0.45)]
    b.both("fanR", sail([curve_(e2), curve_(e3), curve_(e4), curve_(e5)], 9, 6, 0.17, 0.10), SAIL)
    for joint, f, r in (("sailR", g1, 0.060), ("sailR", g2, 0.066), ("fanR", e3, 0.060), ("fanR", e4, 0.060)):
        b.both(joint, rod([(*p, r * k_) for p, k_ in zip(f, (1.1, 0.85, 0.6, 0.22))], 6, each=3), BONE_, wear=0.4)
    arm_ = Clay(0.034)
    arm_.rod([(*P(0, 0, 0), 0.240), (*P(0.45, 0.03, 0.0), 0.235), (*P(0.95, 0.07, -0.03), 0.170), (*P(1.40, 0.05, -0.02), 0.145), (*P(1.70, 0.05, -0.05), 0.160), (*P(2.30, 0.02, -0.03), 0.125), (*P(2.75, 0, 0), 0.125)], "wingR", 0.06)
    arm_.rod([(*T(0, 0, 0), 0.115), (*T(0.40, 0.04, -0.03), 0.105), (*T(1.6, 0.03, 0.09), 0.070), (*T(2.98, -0.04, 0.45), 0.024)], "tipR", 0.05)
    b.clay(arm_, SKIN, 900, blend=lambda p, n: np.clip(0.45 + 0.45 * rough(p, 0.4, 2), 0, 1), move=lambda p, n: 0.012 * bumps(p, 0.2, 1))
    b.both("tipR", spike([(*T(-0.02, 0.04, -0.02), 0.105), (*T(0.02, 0.28, -0.20), 0.068), (*T(0.12, 0.42, -0.48), 0)], 7, rows=5), HORN, wear=0.3)
    flame(b, "fire", tuple(b.at["fire"]), 0.10, "#bdeaff", "#4fb0ee", 7, 3, rise=0.6)  # (the game adds the mist)
    return b


# ---- The Basilisk ----

BASILISK = {"joints": 26, "long": 19.5}  # (client/src/motion/basilisk.ts bends it)


def basilisk():
    """The serpent under the school: twenty meters of it, laid out straight
    behind its neck. Its spine is a row of joints that each hang from the
    body, since the game puts every one of them where it wants it."""
    n, long = BASILISK["joints"], BASILISK["long"]
    gap = long / (n - 1)
    b = Beast("basilisk", [
        ("body", None, 0, 0, 0),
        *[(f"spine{i}", "body", 0, 0, i * gap) for i in range(n)],
        ("head", "body", 0, 0, 0),
        ("jaw", "head", 0, -0.16, -0.30),
        ("eyes", "head", 0, 0.0, 0.0),
        ("glare", "head", 0, 0.34, -1.02),
        ("fire", "head", 0, -0.16, -1.75),
    ], smooth=60)
    b.small = 0.06
    b.extra["big"] = 1.7
    b.extra["spine"] = {"joints": n, "gap": round(gap, 5)}
    SKIN, BELLY, HORN = "#6f9a3c>#17301f:scales", "#d6cf94>#77783c:hide", "#e8dfb4>#5a4a2c:bone"
    girth = lambda z: 0.47 + 0.42 * smooth((z - 0.6) / 4.6) - 0.80 * smooth((z - 8.5) / 11.2) ** 1.25

    def spine(p):
        t = np.clip(p[:, 2] / gap, 0, n - 1.0001)
        i = t.astype(int)
        w = np.zeros((len(p), n), np.float32)
        k = t - i
        w[np.arange(len(p)), i] = 1 - k
        w[np.arange(len(p)), i + 1] += k
        return {f"spine{j}": w[:, j] for j in range(n)}

    # Its back and its belly: half rings, all the way down.
    rows = 34 if is_far() else 118
    def half(a0, a1, around, plated):
        around = max(4, around // 2) if is_far() else around
        verts, polys = [], []
        for i in range(rows + 1):
            z = long * i / rows
            r = max(0.03, girth(z))
            for k in range(around + 1):
                a = math.radians(lerp(a0, a1, k / around))
                c, s = math.cos(a), math.sin(a)
                q = r
                if plated:
                    q *= 0.985 + (0.055 if i % 2 else 0.0)
                else:
                    q *= 1 + 0.05 * max(0.0, s) ** 6  # (a ridge down its back)
                verts.append((c * q * 1.06, s * q * (0.94 if s > 0 else 0.86), z))
        m = around + 1
        for i in range(rows):
            for k in range(around):
                polys.append((i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k))
        bm = new()
        faces(bm, [Vector(v) for v in verts], polys)
        bm.normal_update()
        f = bm.faces[:][0]
        c = f.calc_center_median()
        if f.normal.dot(Vector((c.x, c.y, 0))) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        return bm

    def pattern(p):
        x, y, z = p.T
        r = np.array([girth(float(q)) for q in z], np.float32)
        band = 0.5 + 0.5 * np.sin(z * 2.9 + 0.8 * np.abs(x) / np.maximum(r, 0.05))
        return np.clip(0.18 + 0.5 * step(0.35, 0.8, band) * step(-0.2, 0.5, y / np.maximum(r, 0.05)) + 0.3 * step(0.5, 1.0, y / np.maximum(r, 0.05)) + 0.3 * rough(p, 0.5, 5), 0, 1)

    b.hang(half(-32, 212, 16, False), SKIN, spine, wear=pattern)
    b.hang(half(210, 330, 7, True), BELLY, spine, wear=lambda p: np.clip(0.25 + 0.3 * rough(p, 0.4, 3), 0, 1))
    b.hang(fix_normals(tube([(0, 0, long - 0.1), (0, 0.02, long + 0.7), (0, 0.06, long + 1.5)], [max(0.04, girth(long)), 0.045, 0.004], 7)), SKIN, spine, wear=0.7)
    # Spines down its back, tallest behind the head.
    z = 0.7
    while z < long - 0.6:
        r = girth(z)
        big = 0.30 + 0.62 * r * (1 - 0.35 * smooth(z / long))
        y = r * 0.95
        for s in ((0,) if z > 5 else (-0.24, 0, 0.24)):
            l = big * (1.0 if s == 0 else 0.62)
            bm = spike([(s * r * 1.5, y * (1 - abs(s) * 0.5) - 0.06, z - 0.10 * l, 0.17 * l), (s * r * 1.9, y * (1 - abs(s) * 0.5) + 0.34 * l, z + 0.16 * l, 0.11 * l), (s * r * 2.1, y * (1 - abs(s) * 0.5) + 0.62 * l, z + 0.62 * l, 0)], 5, 1.7, rows=3)
            b.hang(bm, HORN, lambda p, z=z: spine(np.repeat([[0, 0, z]], len(p), 0)), wear=lambda p, y=y, l=l: 1 - step(y - 0.1, y + 0.6 * l, p[:, 1]))
        z += (0.62 if z < 9 else 0.5) * (2 if is_far() else 1)

    # Its head: broad and flat, twice as long as a person is wide.
    h = Clay(0.034)
    h.rod([(0, 0.0, 0.40, 0.48), (0, 0.02, -0.10, 0.50)], "head", 0.16)
    h.ball((0, 0.10, -0.42), (0.66, 0.40, 0.62), "head", 0.2)
    h.ball((0.42, 0.00, -0.30), (0.36, 0.34, 0.46), "head", 0.16)  # venom glands
    h.rod([(0, 0.10, -0.80, 0.42), (0, 0.04, -1.30, 0.33), (0, -0.01, -1.78, 0.25), (0, -0.03, -1.98, 0.20)], "head", 0.16, 1.28)
    h.rod([(0.16, 0.44, -1.32, 0.075), (0.40, 0.50, -1.00, 0.125), (0.58, 0.42, -0.60, 0.12), (0.60, 0.30, -0.20, 0.09)], "head", 0.1)  # brow
    h.rod([(0.62, -0.10, -0.40, 0.10), (0.50, -0.14, -1.05, 0.09), (0.32, -0.16, -1.65, 0.085), (0, -0.17, -2.06, 0.09)], "head", 0.08)  # lip
    h.ball((0.13, 0.13, -1.95), (0.08, 0.07, 0.10), "head", 0.05)
    h.ball((0.15, 0.15, -2.05), (0.042, 0.036, 0.07), None, 0.02, dig=True)
    h.ball((0.47, 0.28, -1.00), (0.15, 0.125, 0.19), None, 0.04, rot("Y", 24), dig=True)
    h.block((0, -0.42, -1.15), (1.9, 0.44, 2.3), None, 0.04, 0.04, dig=True)
    b.clay(h, SKIN, 2600, move=lambda p, n: 0.016 * bumps(p, 0.16, 1) + 0.008 * bumps(p, 0.07, 2),
           blend=lambda p, n: np.clip(0.22 + 0.5 * step(0.3, 0.95, n[:, 1]) + 0.6 * step(0.24, 0.08, np.hypot(np.abs(p[:, 0]) - 0.5, (p[:, 2] + 1.0) * 0.8)) + 0.3 * rough(p, 0.35, 3), 0, 1))
    j = Clay(0.034)
    j.rod([(0.52, -0.26, -0.20, 0.14), (0.46, -0.32, -0.75, 0.135), (0.30, -0.33, -1.45, 0.11), (0, -0.32, -1.86, 0.10)], "jaw", 0.1)
    j.ball((0, -0.36, -0.85), (0.44, 0.10, 0.90), "jaw", 0.1)
    b.clay(j, SKIN, 760, blend=lambda p, n: np.clip(0.12 + 0.3 * rough(p, 0.35, 3), 0, 1), move=lambda p, n: 0.012 * bumps(p, 0.14, 1))
    b.put_on("head", tube([(0, -0.20, -0.25), (0, -0.19, -1.1), (0, -0.18, -1.85)], [0.42, 0.33, 0.16], 9, flat=0.2), "#6a1c26:plain")
    b.put_on("jaw", tube([(0, -0.28, -0.25), (0, -0.265, -1.0), (0, -0.27, -1.7)], [0.38, 0.30, 0.14], 9, flat=0.2), "#8a2a36:plain")
    fork = [(0, -0.22, -0.7, 0.07), (0, -0.19, -1.5, 0.055), (0, -0.21, -2.1, 0.045)]
    b.put_on("jaw", rod(fork, 6, 1.6, each=3), "#c23a52:plain")
    b.both("jaw", rod([(0.01, -0.21, -2.08, 0.036), (0.07, -0.23, -2.32, 0.024), (0.17, -0.20, -2.52, 0.004)], 5), "#c23a52:plain")
    IVORY = "#f4ecd2:bone"
    # Two fangs as long as an arm, and rows of smaller ones.
    b.both("head", spike([(0.25, -0.16, -1.72, 0.088), (0.27, -0.46, -1.80, 0.068), (0.26, -0.78, -1.74, 0.036), (0.25, -0.96, -1.64, 0)], 8, rows=6), IVORY)
    b.both("jaw", spike([(0.19, -0.27, -1.70, 0.055), (0.20, -0.06, -1.76, 0.038), (0.20, 0.10, -1.72, 0)], 6, rows=4), IVORY)
    if not is_far():
        for i in range(9):
            t = i / 8
            zz, x = lerp(-1.5, -0.45, t), lerp(0.37, 0.56, t)
            l = (0.30, 0.20, 0.26, 0.17, 0.23, 0.15, 0.19, 0.13, 0.12)[i]
            b.both("head", spike([(x, -0.17, zz, 0.036), (x * 1.01, -0.17 - l * 0.6, zz - 0.02, 0.024), (x * 0.98, -0.17 - l, zz + 0.03, 0)], 5, rows=2), IVORY)
            b.both("jaw", spike([(x * 0.86, -0.26, zz + 0.06, 0.032), (x * 0.86, -0.26 + l * 0.5, zz + 0.05, 0.022), (x * 0.85, -0.26 + l * 0.85, zz + 0.08, 0)], 5, rows=2), IVORY)
    # Horns swept back, a frill of them behind its jaws, and its plume.
    b.both("head", ridged([(0.36, 0.44, -0.55, 0.15), (0.52, 0.72, -0.10, 0.12), (0.66, 0.86, 0.50, 0.075), (0.70, 0.84, 1.05, 0)], 9, 16), HORN, wear=lambda p: 1 - step(-0.5, 0.9, p[:, 2]))
    for i, (x, y, l) in enumerate(((0.62, 0.22, 0.95), (0.70, 0.00, 0.85), (0.66, -0.22, 0.70))):
        b.both("head", spike([(x, y, -0.12, 0.10), (x + 0.28 * l, y + 0.05, 0.28 * l, 0.07), (x + 0.46 * l, y + 0.02 - 0.1 * i, 0.85 * l, 0)], 6, rows=4), HORN, wear=0.35)
    for i in range(7):
        s = (i - 3) / 3
        b.put_on("head", spike([(s * 0.16, 0.46, -0.45 + 0.1 * abs(s), 0.05), (s * 0.36, 0.98 - 0.18 * abs(s), -0.10, 0.085), (s * 0.55, 1.22 - 0.35 * abs(s), 0.55, 0)], 5, 0.4, rows=5), "#c22a28:plain")
    # Its eyes. Do not look at them. ("glare": how bright they are when it
    # opens them wide.)
    eye(b, "eyes", (0.475, 0.285, -1.035), 0.150, "#ffe23a", yaw=52, pitch=8)
    b.both("head", ball(0.105, 0.09, 0.13, 10, 7), "#1a0c0c:plain", move(0.455, 0.275, -1.0) @ rot("Y", 24))
    for s in (1, -1):
        b.put_on("glare", ball(0.17, 0.12, 0.17, 10, 7), "#fff6b0:plain+glow", move(s * 0.56, 0.30, -1.09))
    flame(b, "fire", tuple(b.at["fire"]), 0.10, "#eaffb0", "#6fe03a", 7, 3, rise=0.6)
    return b


# ---- Robes with nobody's legs in them ----


def veil(b, y, long, top, bottom, rows=6, around=12):
    """Points for cloth to hang from, in rings below the height y (the game
    moves them: Veil in client/src/motion/creature.ts). Gives the rule for
    Beast.hang."""
    b.extra["veil"] = {"y": y, "long": long, "top": top, "bottom": bottom, "rows": rows, "around": around}
    b.names += [f"veil{i}" for i in range(rows * around)]

    def how(p):
        at = np.clip((y - p[:, 1]) / long, 0, 1) * rows
        r0 = np.minimum(at.astype(int), rows - 1)
        turn = np.arctan2(p[:, 0], p[:, 2]) / TAU % 1 * around
        c0 = turn.astype(int) % around
        fr, fc = at - r0, turn - np.floor(turn)
        w = np.zeros((len(p), 1 + rows * around), np.float32)
        for r, wr in ((r0, 1 - fr), (r0 + 1, fr)):
            for c, wc in ((c0, 1 - fc), ((c0 + 1) % around, fc)):
                np.add.at(w, (np.arange(len(p)), np.where(r == 0, 0, 1 + (r - 1) * around + c)), wr * wc)
        return {"body": w[:, 0], **{f"veil{i}": w[:, 1 + i] for i in range(rows * around)}}

    return how


def shroud(nu, nv, at, frays=(0.0, 1.0)):
    """Torn cloth: at(u, v), round it and down. frays: how torn it is at its
    top and at its hem (1: nothing is left)."""
    if is_far():
        nu, nv = max(10, nu // 3), max(4, nv // 3)
    bm = grid(nu, nv, at, True, (1.0, 1.0))
    uv = bm.loops.layers.uv["uv"]
    for f in bm.faces:
        for loop in f.loops:
            u, v = loop[uv].uv
            loop[uv].uv = (u, lerp(*frays, v))
    return bm


def skirts(y, long, top, bottom, folds, deep, seed=0.0, out=0.75):
    """The cloth of a robe below the waist: f(round, down) -> point."""

    def at(u, v):
        a = u * TAU
        r = lerp(top, bottom, v**out)
        fold = math.sin(a * folds + 1.4 * math.sin(a * 2 + seed) + 0.5 * v) * 0.62 + 0.38 * math.sin(a * (2 * folds + 1) + 2 * seed - 0.8 * v)
        r += deep * v**0.6 * fold
        return (math.sin(a) * r, y - long * v, math.cos(a) * r)

    return at


def sleeve(s, x, y, elbow, wrist, r, flare, trail, folds=5, seed=0.0, deep=0.05):
    """A wide sleeve on an arm that hangs down at (x, y): the lengths down to
    its elbow and its wrist; r: how wide it is at the shoulder; flare: at its
    mouth; trail: how much further it hangs down behind."""

    def at(u, v):
        a = u * TAU
        behind = (1 + math.cos(a)) / 2
        t = v * (wrist + trail * behind**1.5)
        k = smooth(max(0.0, t - elbow * 0.7) / (wrist - elbow * 0.7))
        w = lerp(r, flare, k) + deep * (0.3 + 0.7 * k) * (0.6 * math.sin(a * folds + seed + 1.2 * v) + 0.4 * math.sin(a * (folds * 2 - 1) - seed))
        return (s * (x + 0.02) + math.sin(a) * w * 0.82, y - t, math.cos(a) * w + 0.42 * flare * k)

    return at


def on_arm(n, y, elbow, soft=0.16):
    """...and how it bends."""

    def how(p):
        k = step(y - elbow + soft, y - elbow - soft, p[:, 1])
        return {f"arm{n}": 1 - k, f"elbow{n}": k}

    return how


# ---- The Storm Wraith ----


def wraith():
    """A cloak with the night inside, and two claws full of storm."""
    b = Beast("wraith", [
        ("body", None, 0, 0, 0),
        ("chest", "body", 0, 0.6, 0),
        ("head", "chest", 0, 0.95, 0),
        *[row for n, s in SIDES for row in (
            (f"arm{n}", "chest", s * 0.72, 0.5, 0),
            (f"elbow{n}", f"arm{n}", 0, -0.78, 0),
            (f"hand{n}", f"elbow{n}", 0, -0.85, 0),
        )],
    ], smooth=75)
    b.small = 0.05
    b.extra["big"] = 3.0
    b.extra["edge"] = "#55c8ff"
    ROBE, INNER, CLOAK = "#3a2f6e:shroud", "#1c1740:shroud", "#453a80>#151030:cloth"
    # Hood, shoulders, chest.
    c = Clay(0.024)
    c.ball((0, 1.76, 0.08), (0.46, 0.53, 0.50), "head", 0.10)
    c.rod([(0, 2.04, 0.16, 0.30), (0, 2.24, 0.36, 0.20), (0, 2.26, 0.64, 0.115), (0, 2.10, 0.88, 0.045)], "head", 0.12)
    c.rod([(0, 1.50, 0.12, 0.34), (0, 1.26, 0.08, 0.40)], "chest", 0.12)
    c.rod([(0, 1.24, 0.05, 0.30), (0.40, 1.17, 0.02, 0.27), (0.70, 1.08, 0.0, 0.235)], "chest", 0.14)
    c.rod([(0, 1.10, 0.02, 0.43), (0, 0.50, 0.0, 0.46)], "chest", 0.12)
    c.ball((0, 1.68, -0.42), (0.33, 0.44, 0.60), None, 0.04, dig=True)
    c.rod([(0, 2.13, -0.34, 0.060), (0.20, 2.05, -0.35, 0.060), (0.345, 1.82, -0.31, 0.056), (0.350, 1.52, -0.29, 0.054), (0.22, 1.28, -0.36, 0.056), (0, 1.19, -0.42, 0.058)], "head", 0.05)
    way = lambda p: np.arctan2(p[:, 0], p[:, 2])
    inside = lambda p: step(1.0, 0.86, np.sqrt((p[:, 0] / 0.33) ** 2 + ((p[:, 1] - 1.68) / 0.44) ** 2)) * step(-0.36, -0.24, p[:, 2])
    creases = lambda p, n: (1 - inside(p)) * (0.026 * step(1.5, 0.9, p[:, 1]) * np.sin(way(p) * 13 + 3 * bumps(p, 0.5, 2)) + 0.030 * bumps(p * np.array([1.0, 0.45, 1.0], np.float32), 0.16, 3) + 0.010 * bumps(p, 0.07, 5))
    b.clay(c, CLOAK, 3000, move=creases, blend=lambda p, n: np.clip(0.25 + 0.5 * rough(p, 0.4, 1) + 0.4 * step(1.2, 0.6, p[:, 1]), 0, 1), tone=lambda p, n: -0.97 * inside(p))
    # Eyes that burn in there, trailing off.
    for s in (1, -1):
        b.put_on("head", transform(ball(0.078, 0.036, 0.030, 10, 6), rot("Z", -17 * s)), "#c9f4ff:plain+glow", move(s * 0.150, 1.735, -0.235))
        b.put_on("head", spike([(s * 0.165, 1.742, -0.245, 0.040), (s * 0.245, 1.785, -0.262, 0.026), (s * 0.300, 1.850, -0.258, 0.013), (s * 0.315, 1.920, -0.235, 0)], 6, 0.7, rows=6), "#5cc9ff:plain+glow")
    # A torn cape over its shoulders; its sides go with the arms.
    def cape(u, v):
        a = u * TAU
        side, front = abs(math.sin(a)), math.cos(a)
        r = lerp(0.40, 0.98 + 0.05 * math.sin(a * 9 + 1), smooth(v * 1.5) ** 0.8) + 0.05 * v * math.sin(a * 13 + 2 * math.sin(a * 2))
        drop = 0.10 * v + (0.62 + 0.16 * math.sin(a * 5 + 0.7)) * v**2.2
        return (math.sin(a) * r * 1.02, 1.42 - drop - 0.10 * v * side, 0.06 + front * r * 0.66)

    def on_arms(p):
        k = 0.8 * step(0.42, 0.92, np.abs(p[:, 0])) * step(1.45, 1.1, p[:, 1])
        right = p[:, 0] > 0
        return {"chest": 1 - k, "armR": k * right, "armL": k * ~right}

    b.hang(shroud(60, 9, cape, (0.18, 0.92)), ROBE, on_arms)
    # The robe, in two layers.
    how = veil(b, 1.05, 3.85, 0.45, 1.35)
    b.hang(shroud(66, 14, skirts(1.05, 3.55, 0.44, 1.42, 9, 0.13, 0.4), (0.0, 0.97)), ROBE, how)
    b.hang(shroud(44, 12, skirts(1.00, 3.85, 0.34, 0.98, 7, 0.11, 2.0), (0.0, 0.95)), INNER, how)
    for n, s in SIDES:
        b.hang(shroud(30, 11, sleeve(s, 0.72, 1.12, 0.80, 1.45, 0.235, 0.36, 0.75, seed=s), (0.0, 0.93)), ROBE, on_arm(n, 1.1, 0.78))
    # Its hands, and what they hold.
    o = b.at["handR"]
    claw(b, (o.x, o.y + 0.05, o.z), "#5c5790>#231d48:hide", "#120e26:plain", 3.7, curl=(0.20, 0.42, 0.42), spread=1.35, long=1.30, thin=0.78, nails=0.036, tris=900, blend=lambda p, n: np.clip(0.35 + 0.5 * rough(p, 0.12, 4) + 0.6 * step(-0.75, -1.05, p[:, 1]), 0, 1))
    for n, s in SIDES:
        x, y, z = b.at[f"hand{n}"]
        flame(b, f"hand{n}", (x - s * 0.17, y - 0.30, z - 0.05), 0.125, "#f2e2ff", "#a46bff", 8, 4 + s, rise=0.9, twist=0.35)
    return b


# ---- The Lich Sovereign ----


def gem(b, joint, at, r, mat, tall=1.5, sides=6, place=None):
    """A cut stone, pointed at both ends."""
    b.put_on(joint, lathe([(0.0, -r * tall), (r * 0.72, -r * tall * 0.45), (r, 0), (r * 0.72, r * tall * 0.55), (0.0, r * tall)], sides, cap=False, sides=True), mat, move(*at) @ (place or Matrix.Identity(4)))


def hoop(y, r, thick, sx=1.0, sz=1.0, n=28, a0=0.0, a1=TAU, sides=5, z=0.0):
    """A round trim, or a piece of one (angles from the back, a quarter turn
    is its left... the right side; the front is half a turn)."""
    n = fewer(n, 8)
    return tube([(math.sin(a) * r * sx, y, z + math.cos(a) * r * sz) for a in (lerp(a0, a1, i / n) for i in range(n + 1))], thick, sides, caps=a1 - a0 < TAU - 0.01)


def lame(low, top, wide, narrow, sx=1.0, sz=1.0, n=28, thick=0.03, bulge=0.012, arc=TAU, middle=math.pi):
    """A band of plate round something: from its lower edge up to its upper
    one, this wide there. arc: how much of the way round, `middle` in the
    middle of it (half a turn: the front)."""
    prof = [(narrow - thick, top - 0.01), (wide - thick, low + 0.012), (wide, low), (wide + 0.004, low + 0.02), (lerp(wide, narrow, 0.55) + bulge, lerp(low, top, 0.55)), (narrow, top)]
    return lathe(prof, n, arc=arc, phase=0.0 if arc >= TAU else middle - arc / 2, sx=sx, sz=sz, cap=False)


BOLT = [(-0.03, 0.34), (0.15, 0.34), (0.055, 0.07), (0.18, 0.07), (-0.10, -0.36), (-0.005, -0.05), (-0.14, -0.05)]


def lich():
    """A king who wouldn't die: a crowned skull, his ribs, and a soul where
    his heart was."""
    b = Beast("lich", [
        ("body", None, 0, 0, 0),
        ("chest", "body", 0, 0.5, 0),
        ("head", "chest", 0, 1.02, 0),
        ("jaw", "head", 0, 0.31, 0.01),
        ("ring", "chest", 0, 0.9, 0),
        *[row for n, s in SIDES for row in (
            (f"arm{n}", "chest", s * 0.82, 0.82, 0),
            (f"elbow{n}", f"arm{n}", 0, -0.64, 0),
            (f"hand{n}", f"elbow{n}", 0, -0.68, 0),
        )],
        ("grip", "handR", 0, -0.02, 0),
    ], smooth=66)
    b.small = 0.05
    b.extra["big"] = 3.0
    b.extra["edge"] = "#a45cff"
    ROBE, INNER, CLOTH, INSIDE = "#5a3490:shroud", "#2c1650:shroud", "#64399c>#2c1650:cloth", "#160a28:cloth"
    GOLD, STEEL, B1, B2 = "#e6b040:metal", "#544a70:metal", "#e9e1c8:bone", "#cdbf9c:bone"
    SOUL, PALE = "#9a5cff:plain+glow", "#e6d2ff:plain+glow"
    tarnish = lambda p: 0.22 + 0.4 * bumps(p, 0.14, 6)
    # Skull, and what burns in it.
    skull(b, B1, 4.0, "head", Vector((0, 1.95, -0.02)), "#e4d8b4:bone", 1700)
    for s in (1, -1):
        b.put_on("head", ball(0.042, seg=10, rings=6), PALE, move(s * 0.136, 1.912, -0.325))
        b.put_on("head", spike([(s * 0.136, 1.905, -0.335, 0.046), (s * 0.150, 1.985, -0.385, 0.030), (s * 0.172, 2.070, -0.395, 0.015), (s * 0.178, 2.150, -0.365, 0)], 6, 0.7, rows=5), SOUL)
    for i in range(5):
        y = 1.22 + 0.075 * i
        b.put_on("chest" if i < 3 else "head", vertebra(y, 0.07 - 0.008 * i, 0.062, 8), B2)
    # Crown: a band, tall points, stones.
    tip = move(0, 2.245, 0.025) @ rot("X", -7)
    band = lathe([(0.95, 0.075), (0.95, -0.075), (1.06, -0.085), (1.09, -0.055), (1.035, -0.035), (1.035, 0.040), (1.09, 0.060), (1.06, 0.088), (0.95, 0.075)], 30, sx=0.335, sz=0.425, cap=False)
    b.put_on("head", band, GOLD, tip, wear=tarnish)
    for i in range(10):
        a = TAU * i / 10
        tall = 0.40 + 0.16 * max(0.0, -math.cos(a)) if i % 2 else 0.25
        x, z = math.sin(a) * 0.35, math.cos(a) * 0.445
        b.put_on("head", spike([(x, 0.03, z, 0.056), (x * 1.10, 0.03 + tall * 0.35, z * 1.08, 0.050), (x * 1.20, 0.03 + tall * 0.72, z * 1.15, 0.026), (x * 1.18, 0.05 + tall, z * 1.14, 0)], 6, 0.5 if abs(math.sin(a)) < 0.7 else 0.8, rows=6), GOLD if i % 2 else "#d9cba6:bone", tip, wear=0.2 if i % 2 else 0)
        if i % 2:
            gem(b, "head", (0, 0, 0), 0.034, SOUL, 1.2, 6, tip @ move(x * 1.03, 0.002, z * 1.03))
    # Ribs, breastbone, spine; a soul in there.
    cage = move(0, 1.22 - 0.478 * 3.0, 0.05) @ scale(3.0)
    for i in range(10):
        for s in (1, -1):
            b.put_on("chest", rib(i, 0.5 if (i, s) in ((6, 1), (3, -1)) else 1.0, s), B1, cage)
    b.put_on("chest", rod([(0, 0.452, -0.060, 0.017), (0, 0.425, -0.076, 0.021), (0, 0.395, -0.090, 0.0135), (0, 0.340, -0.105, 0.0155), (0, 0.300, -0.112, 0.013), (0, 0.262, -0.112, 0.005)], 6, flat=0.5), B1, cage)
    for i in range(9):
        b.put_on("chest", vertebra(0.24 + 0.115 * i, 0.20 - 0.004 * i, 0.075, 4), B2)
    flame(b, "chest", (0, 0.80, -0.02), 0.115, "#f3e6ff", "#a45cff", 8, 5, rise=1.0, twist=0.2)
    # A robe over his shoulders, open in front.
    c = Clay(0.024)
    c.rod([(0, 1.18, 0.09, 0.36), (0, 0.75, 0.05, 0.45), (0, 0.22, 0.02, 0.42), (0, -0.05, 0.02, 0.42)], "chest", 0.10)
    c.rod([(0, 1.18, 0.07, 0.30), (0.45, 1.22, 0.04, 0.26), (0.80, 1.22, 0.0, 0.205)], "chest", 0.12)
    c.ball((0, 1.52, -0.02), (0.27, 0.26, 0.27), None, 0.06, dig=True)
    wide = lambda y: 0.035 + 0.30 * smooth((y - 0.10) / 1.15)
    open_ = lambda p: np.maximum(np.abs(p[:, 0]) - (0.035 + 0.30 * step(0.10, 1.25, p[:, 1]) ** 0.9), (p[:, 2] + 0.06) * 2)
    way = lambda p: np.arctan2(p[:, 0], p[:, 2])
    b.clay(c, CLOTH, 1800, cut=open_, inside=INSIDE, move=lambda p, n: 0.016 * step(1.2, 0.5, p[:, 1]) * np.sin(way(p) * 15 + 2.5 * bumps(p, 0.45, 2)) + 0.018 * bumps(p * np.array([1.0, 0.4, 1.0], np.float32), 0.15, 3),
           blend=lambda p, n: np.clip(0.25 + 0.5 * rough(p, 0.35, 1) + 0.35 * step(0.9, 0.3, p[:, 1]), 0, 1))
    for s in (1, -1):
        edge_ = [on_skin(c, s * (0.035 + 0.30 * float(step(0.10, 1.25, y)) ** 0.9 + 0.012), y) + Vector((0, 0, -0.012)) for y in (0.02 + 0.118 * i for i in range(12))]
        b.put_on("chest", tube(edge_, 0.026, 6), GOLD, wear=tarnish)
    b.put_on("chest", lathe([(0.265, 0.050), (0.265, -0.050), (0.330, -0.075), (0.345, -0.045), (0.310, 0.0), (0.315, 0.040), (0.295, 0.060), (0.265, 0.050)], 22, cap=False), GOLD, move(0, 1.335, 0.03) @ rot("X", -14), wear=tarnish)
    gem(b, "chest", (0, 1.235, -0.315), 0.050, SOUL, 1.4, 6)
    # A high collar behind his head.
    def collar(u, v):
        a = lerp(-2.05, 2.05, u)
        up = 0.62 + 0.14 * math.cos(a * 1.5)
        k = v ** 0.85
        r = lerp(0.40, 0.74, k) + 0.012 * math.sin(a * 11)
        return (math.sin(a) * r * 1.02, 1.30 + up * k, 0.10 + math.cos(a) * r * 0.78)

    for back in (False, True):
        bm = grid(20, 5, collar, False)
        bm.normal_update()
        if back:
            for v in bm.verts:
                v.co += v.normal * 0.018
        facing = sum((f.normal.x * f.calc_center_median().x + f.normal.z * (f.calc_center_median().z - 0.1)) for f in bm.faces) > 0
        if facing != (not back):
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        b.put_on("chest", bm, "#7d4bc4:cloth" if back else "#4a2a7a:cloth")
    b.put_on("chest", tube([Vector(collar(i / 24, 1.0)) for i in range(25)], 0.024, 5), GOLD, wear=tarnish)
    for i in (3, 9, 15, 21, 27):
        x, y, z = collar(i / 30, 1.0)
        b.put_on("chest", spike([(x, y - 0.02, z, 0.034), (x * 1.06, y + 0.10, z * 1.04, 0.024), (x * 1.12, y + 0.23, z * 1.06, 0)], 6, 0.7, rows=4), GOLD, wear=0.25)
    # Shoulder plates with horns of bone.
    for n, s in SIDES:
        o = b.at[f"arm{n}"]
        on = move(o.x + s * 0.03, o.y + 0.02, o.z) @ rot("Z", -s * 16)
        dome = [(0.255, -0.115), (0.335, -0.125), (0.342, -0.095), (0.322, -0.075), (0.300, 0.050), (0.225, 0.150), (0.115, 0.205), (0.0, 0.220)]
        b.put_on(f"arm{n}", lathe(dome, 24, sz=0.95, cap=False), STEEL, on, wear=lambda p: 0.18 + 0.3 * bumps(p, 0.12, 4))
        b.put_on(f"arm{n}", hoop(-0.108, 0.338, 0.022, 1.0, 0.95, 26), GOLD, on, wear=0.2)
        b.put_on(f"arm{n}", hoop(0.055, 0.302, 0.014, 1.0, 0.95, 24), GOLD, on, wear=0.2)
        for i, (z, l) in enumerate(((-0.17, 0.30), (0.0, 0.42), (0.17, 0.30))):
            b.put_on(f"arm{n}", spike([(s * 0.14, 0.13, z, 0.062), (s * (0.20 + 0.18 * l), 0.16 + 0.45 * l, z * 1.2, 0.046), (s * (0.20 + 0.18 * l), 0.16 + l, z * 1.35, 0)], 7, rows=6), "#4a3d33>#eadfc0:bone", on, wear=lambda p, l=l: np.clip((p[:, 1] - 0.10) / l, 0, 1))
        # Sleeves, the bones of his arms, gold round his wrists.
        b.hang(shroud(30, 11, sleeve(s, 0.82, 1.32, 0.66, 1.16, 0.20, 0.33, 0.62, seed=s + 2), (0.0, 0.86)), ROBE, on_arm(n, 1.32, 0.64))
        e, h = b.at[f"elbow{n}"], b.at[f"hand{n}"]
        b.put_on(f"elbow{n}", rod([(e.x + s * 0.035, e.y, 0.01, 0.050), (e.x + s * 0.040, e.y - 0.30, -0.02, 0.028), (e.x + s * 0.030, h.y + 0.20, -0.01, 0.040)], 7, each=3), B1)
        b.put_on(f"elbow{n}", rod([(e.x - s * 0.035, e.y, 0.04, 0.045), (e.x - s * 0.045, e.y - 0.30, 0.02, 0.024), (e.x - s * 0.040, h.y + 0.20, 0.0, 0.032)], 6, each=3), B2)
        b.put_on(f"elbow{n}", lathe([(0.080, 0.05), (0.080, -0.05), (0.100, -0.055), (0.108, -0.040), (0.096, -0.020), (0.096, 0.020), (0.108, 0.040), (0.100, 0.055), (0.080, 0.05)], 16, cap=False), GOLD, move(h.x, h.y + 0.235, 0), wear=0.2)
        bony_hand(b, s, s > 0, 3.0, B2)
    # Belt.
    b.put_on("body", lathe([(0.90, 0.075), (0.90, -0.075), (1.0, -0.08), (1.03, -0.055), (0.99, -0.035), (0.99, 0.035), (1.03, 0.055), (1.0, 0.08), (0.90, 0.075)], 30, sx=0.475, sz=0.475, cap=False), GOLD, move(0, 0.12, 0.02), wear=tarnish)
    b.put_on("body", lathe([(0.0, -0.035), (0.145, -0.035), (0.150, -0.010), (0.125, 0.018), (0.095, 0.022), (0.090, 0.008), (0.0, 0.008)], 20, sx=0.85), GOLD, move(0, 0.12, -0.475) @ rot("X", -90), wear=0.15)
    gem(b, "body", (0, 0.12, -0.500), 0.074, SOUL, 0.7, 8, rot("X", 90))
    # The robe below it: the outer one open in front, with gold down its edges.
    how = veil(b, 0.20, 2.75, 0.43, 1.12)
    skirt = skirts(0.20, 2.60, 0.44, 1.16, 9, 0.10, 1.1)

    def outer(u, v):
        gap = lerp(0.13, 0.50, v) / TAU
        return skirt(0.5 + gap + u * (1 - 2 * gap), v)

    n1, n2 = (24, 6) if is_far() else (62, 13)
    bm = grid(n1, n2, outer, False, (1.0, 0.97))
    b.hang(bm, ROBE, how)
    b.hang(shroud(42, 11, skirts(0.18, 2.72, 0.37, 0.92, 8, 0.09, 2.6), (0.0, 0.95)), INNER, how)
    for u in (0.0, 1.0):
        b.hang(tube([Vector(outer(u, 0.60 * i / 12)) for i in range(13)], [0.024] * 12 + [0.012], 6), GOLD, how, wear=tarnish)
    # A stole down his front, with runes.
    front = skirts(0.10, 2.0, 0.44, 1.02, 0, 0.0, 0.0)

    def stole(x0, x1, off, v0=0.0, v1=1.0):
        def at(u, v):
            v = lerp(v0, v1, v)
            p = Vector(front(0.5, v))
            x = lerp(x0, x1, u) * (0.75 + 0.45 * v)
            return (x, p.y - (0.16 * (1 - abs(x) / 0.25) if v > 0.999 else 0), p.z - off - 0.012 * math.sin(v * 9) + 0.25 * x * x)
        return at

    for x0, x1, off, mat, v1 in ((0.205, -0.205, 0.012, "#3a1c60:cloth", 1.0), (0.205, 0.165, 0.020, GOLD, 0.985), (-0.165, -0.205, 0.020, GOLD, 0.985)):
        bm = grid(8 if off < 0.015 else 1, 5 if is_far() else 14, stole(x0, x1, off, 0.0, v1), False)
        bm.normal_update()
        if sum(f.normal.z for f in bm.faces) > 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        b.hang(bm, mat, how, wear=0.15)
    if not is_far():
        for i, v in enumerate((0.16, 0.32, 0.48, 0.64, 0.80)):
            p = Vector(front(0.5, v))
            for line in ([(0, 0.085), (0, -0.085)], [(-0.05, 0.03), (0, 0.075), (0.05, 0.03)] if i % 2 else [(-0.05, -0.05), (0.05, 0.05)], [(-0.045, -0.04), (0.045, -0.04)] if i % 3 else [(-0.05, 0.05), (0.05, -0.05)]):
                b.hang(tube([(x, p.y + y, p.z - 0.024 - 0.012 * math.sin(v * 9) - 0.10 * y) for x, y in line], 0.009, 4), SOUL, how)
    # Souls that circle him.
    o = b.at["ring"]
    for i in range(5):
        a = TAU * i / 5
        at = (math.cos(a) * 1.15, o.y, math.sin(a) * 1.15)
        gem(b, "ring", at, 0.085, "#b48cff:plain+glow", 1.9)
        b.put_on("ring", hoop(0, 0.105, 0.010, n=11, sides=3), GOLD, move(*at) @ rot("X", 24))
    # The staff: three roots twined into one, claws of bone round a stone.
    g = b.at["grip"]
    S = lambda x, y, z: (g.x + x, g.y + y, g.z + z)
    for j in range(3):
        pts = []
        for i in range(23):
            t = i / 22
            a = TAU * (j / 3 + 2.2 * t)
            r = 0.030 + 0.030 * smooth((t - 0.86) / 0.14) + 0.006 * math.sin(i * 1.7 + j)
            pts.append(S(math.cos(a) * r, lerp(-1.45, 1.62, t), math.sin(a) * r))
        b.put_on("grip", tube(pts, [0.036 + 0.006 * math.sin(i * 1.1 + 2 * j) for i in range(23)], 5), "#4a3550>#241a2c:hide", wear=lambda p: np.clip(0.5 + 0.6 * bumps(p, 0.10, 3), 0, 1))
    b.put_on("grip", spike([(*S(0, -1.36, 0), 0.062), (*S(0, -1.52, 0), 0.050), (*S(0, -1.80, 0), 0)], 8, rows=4), GOLD, wear=0.3)
    for y, r in ((-1.34, 0.080), (-0.24, 0.078), (0.26, 0.078), (1.46, 0.088)):
        b.put_on("grip", lathe([(0.04, 0.045), (0.04, -0.045), (r, -0.040), (r + 0.012, -0.020), (r + 0.002, 0.0), (r + 0.012, 0.020), (r, 0.040), (0.04, 0.045)], 11, cap=False), GOLD, move(*S(0, y, 0)), wear=0.2)
    skull(b, B1, 1.35, "grip", Vector(S(0, 1.66, -0.02)), "#e4d8b4:bone", 480, "grip")
    for i in range(5):
        a = TAU * (i + 0.5) / 5
        q = lambda r, y: S(math.cos(a) * r, y, math.sin(a) * r)
        b.put_on("grip", spike([(*q(0.06, 1.66), 0.050), (*q(0.24, 1.84), 0.046), (*q(0.285, 2.08), 0.036), (*q(0.20, 2.34), 0.022), (*q(0.085, 2.50), 0)], 7, 0.8, rows=11), "#4a3d33>#eadfc0:bone", wear=lambda p: np.clip((p[:, 1] - g.y - 1.75) / 0.7, 0, 1))
    gem(b, "grip", S(0, 2.10, 0), 0.155, PALE, 1.55, 7)
    for i in range(4 if is_far() else 9):
        a = i * 2.399963
        q = lambda r, y, t=0.0: S(math.cos(a + t) * r, y, math.sin(a + t) * r)
        y = 1.92 + 0.045 * i
        b.put_on("grip", spike([(*q(0.12, y), 0.050), (*q(0.20, y + 0.12, 0.5), 0.038), (*q(0.18, y + 0.26, 1.0), 0.018), (*q(0.12, y + 0.38, 1.4), 0)], 5, 0.6, rows=5), SOUL)
    h = b.at["handL"]
    flame(b, "handL", (h.x + 0.12, h.y - 0.40, h.z - 0.03), 0.12, "#f3e6ff", "#a45cff", 8, 9, rise=1.0, twist=0.3)
    return b


# ---- The Storm Tyrant ----


def tyrant():
    """Six meters of armor with a thunderstorm in it, crowned."""
    b = Beast("tyrant", [
        ("body", None, 0, 0, 0),
        ("hips", "body", 0, -0.6, 0),
        ("clothF", "hips", 0, 0.2, -0.72),
        ("clothB", "hips", 0, 0.2, 0.72),
        ("chest", "body", 0, -0.35, 0),
        ("head", "chest", 0, 2.15, -0.1),
        *[row for n, s in SIDES for row in (
            (f"arm{n}", "chest", s * 1.72, 1.78, 0),
            (f"elbow{n}", f"arm{n}", 0, -1.15, 0),
            (f"hand{n}", f"elbow{n}", 0, -1.12, 0),
            (f"leg{n}", "hips", s * 0.72, 0, 0),
            (f"knee{n}", f"leg{n}", 0, -1.08, 0),
            (f"foot{n}", f"knee{n}", 0, -1.0, 0),
        )],
        ("grip", "handR", 0, -0.06, 0),
    ], smooth=48)
    b.small = 0.09
    b.extra["big"] = 3.0
    STEEL, DARK, GOLD = "#737a9c:metal", "#454a66:metal", "#e8ae38:metal"
    MAIL, CLOTH, LINE, LEATHER = "#3a3d52>#1b1c2a:hide", "#7a2547>#4a1430:cloth", "#24101c:cloth", "#4a3226>#2a1b15:hide"
    BOLTS, CORE, HEART = "#5fcfff:plain+glow", "#2f9fe8:plain+glow", "#d4f5ff:plain+glow"
    dull = lambda p: 0.10 + 0.26 * bumps(p, 0.35, 6)
    old = lambda p: 0.14 + 0.26 * bumps(p, 0.22, 3)
    up = lambda deg: rot("X", deg)

    # The breastplate: broad, a ridge down the middle.
    c = Clay(0.036)
    c.ball((0, 1.02, 0.02), (1.20, 0.90, 0.82), "chest", 0.20)
    c.rod([(0, 1.36, 0.02, 0.50), (0.80, 1.42, 0.0, 0.42), (1.30, 1.40, 0.0, 0.33)], "chest", 0.20)
    c.ball((0, 0.30, 0.0), (0.93, 0.66, 0.67), "chest", 0.20)
    c.ball((0.46, 1.14, -0.50), (0.60, 0.46, 0.38), "chest", 0.10)
    c.rod([(0, 1.62, -0.70, 0.05), (0, 1.10, -0.94, 0.07), (0, 0.70, -0.90, 0.05)], "chest", 0.14)
    c.ball((0, 2.02, -0.02), (0.50, 0.42, 0.46), None, 0.05, dig=True)
    c.ball((0, 1.02, -1.10), (0.36, 0.36, 0.24), None, 0.04, dig=True)
    c.block((0, -0.62, 0), (3, 1.3, 3), None, 0.02, 0.01, dig=True)
    b.clay(c, STEEL, 2100, move=lambda p, n: 0.010 * bumps(p, 0.30, 2) - 0.020 * step(0.74, 0.9, bumps(p, 0.22, 9)), blend=lambda p, n: np.clip(dull(p), 0, 1))
    # Gold laid along it: under the breast, up to the shoulders, down the middle.
    on = lambda x, y, lift=0.006: on_skin(c, x, y) + Vector((0, 0, -lift))
    b.both("chest", tube([on(x, y) for x, y in ((0.30, 0.66), (0.42, 0.655), (0.56, 0.68), (0.70, 0.74), (0.82, 0.84), (0.91, 0.97), (0.96, 1.11))], [0.034, 0.032, 0.030, 0.028, 0.026, 0.022, 0.012], 5), GOLD, wear=old)
    b.both("chest", tube([on(x, y) for x, y in ((0.10, 0.44), (0.22, 0.47), (0.38, 0.50), (0.54, 0.555), (0.68, 0.64), (0.79, 0.75))], [0.024, 0.024, 0.022, 0.020, 0.018, 0.010], 5), GOLD, wear=old)
    b.both("chest", tube([on(x, y) for x, y in ((0.33, 1.34), (0.46, 1.42), (0.62, 1.46), (0.80, 1.45), (0.98, 1.40))], [0.030, 0.027, 0.024, 0.020, 0.010], 5), GOLD, wear=old)
    b.put_on("chest", tube([on(0, y) for y in (0.60, 0.54, 0.47, 0.40)], [0.045, 0.050, 0.040, 0.026], 6), GOLD, wear=old)
    # What burns in it, in a ring of gold; lightning runs out over the plate.
    at = move(0, 1.02, -0.93) @ rot("X", -90)
    b.put_on("chest", lathe([(0.29, 0.02), (0.29, -0.06), (0.42, -0.06), (0.445, 0.0), (0.42, 0.045), (0.36, 0.060), (0.31, 0.050), (0.29, 0.02)], 28, cap=False), GOLD, at, wear=old)
    b.put_on("chest", lathe([(0.300, -0.05), (0.290, 0.03), (0.200, 0.105), (0.0, 0.130)], 9, cap=False, sides=True), CORE, at)
    for i in range(6):
        a = TAU * i / 6 + 0.3
        p_ = lambda r, y, t: (math.sin(a + t) * r, y, math.cos(a + t) * r)
        b.put_on("chest", spike([(*p_(0.02, 0.120, 0), 0.050), (*p_(0.10, 0.122, 0.5), 0.038), (*p_(0.18, 0.106, 0.9), 0.022), (*p_(0.25, 0.070, 1.2), 0)], 5, 0.5, rows=4), HEART, at)
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        b.put_on("chest", spike([(math.sin(a) * 0.43, 0.02, math.cos(a) * 0.43, 0.050), (math.sin(a) * 0.40, 0.12, math.cos(a) * 0.40, 0.036), (math.sin(a) * 0.27, 0.165, math.cos(a) * 0.27, 0)], 5, 0.8, rows=4), GOLD, at, wear=0.2)
    rng = np.random.default_rng(3)
    for i, (a, far) in enumerate(((0.35, 0.95), (1.05, 0.60), (2.1, 0.80), (2.75, 0.62), (3.55, 0.70), (4.2, 0.85), (5.2, 0.62), (5.95, 0.92))):
        pts, r = [], 0.45
        while r < far:
            bend = rng.uniform(-0.16, 0.16)
            pts.append(on_skin(c, math.cos(a + bend) * r, 1.02 + math.sin(a + bend) * r * 0.9) + Vector((0, 0, -0.004)))
            r += rng.uniform(0.09, 0.15)
        if len(pts) > 1:
            b.put_on("chest", tube(pts, [lerp(0.026, 0.008, k / (len(pts) - 1)) for k in range(len(pts))], 4), BOLTS)
    # Belly plates, belt, and the skirt of plates below it.
    for i, (low, top, r0, r1) in enumerate(((0.10, 0.36, 0.955, 0.915), (-0.12, 0.14, 0.935, 0.905), (-0.34, -0.08, 0.955, 0.905))):
        b.put_on("chest", lame(low, top, r0, r1, 1.0, 0.72, 24), STEEL if i % 2 else DARK, wear=dull)
    b.put_on("hips", lathe([(0.90, 0.13), (0.90, -0.13), (1.0, -0.14), (1.02, -0.10), (0.975, -0.07), (0.975, 0.07), (1.02, 0.10), (1.0, 0.14), (0.90, 0.13)], 32, sx=1.02, sz=0.745, cap=False), GOLD, move(0, -0.38, 0), wear=old)
    for i, (low, top, r0, r1) in enumerate(((-0.74, -0.46, 1.080, 1.005), (-0.95, -0.67, 1.150, 1.060))):
        b.put_on("hips", lame(low, top, r0, r1, 1.0, 0.76, 26), DARK if i % 2 else STEEL, wear=dull)
        b.put_on("hips", hoop(low + 0.012, r0, 0.022, 1.0, 0.76, 26, sides=3), GOLD, wear=old)
    b.put_on("hips", lathe([(0.88, -0.45), (1.02, -1.00), (0.94, -1.02), (0.80, -0.45)][::-1], 24, sx=1.0, sz=0.72, cap=False), MAIL, wear=0.5)
    b.put_on("hips", prism([(x * 1.25, y * 1.25) for x, y in circle(0, 0, 0.21, 8, math.pi / 8)], -0.035, 0.035, bevel=0.015), GOLD, move(0, -0.38, -0.765), wear=0.15)
    b.put_on("hips", prism([(x * 0.62, y * 0.62) for x, y in BOLT], 0, 0.02), BOLTS, move(0, -0.38, -0.80) @ rot("Y", 180))

    # Cloth in front and behind, with the storm's sign in gold.
    def flag(joint, side, w, long, off, seed):
        o = b.at[joint]
        teeth = [0.0, 0.10, 0.02, 0.14, 0.05, 0.16, 0.05, 0.13, 0.01, 0.09, 0.0]

        def at(x0, x1, lift, v1=1.0, rag=1.0):
            def f(u, v):
                v *= v1
                x = lerp(x0, x1, u)
                hem = np.interp((x / w + 0.5) * 10, range(11), teeth) * rag * smooth((v - 0.8) / 0.2)
                return (x * (1 + 0.16 * v), o.y - (long - hem) * v, o.z + side * (off + lift + 0.05 * v + 0.028 * v * math.sin(x * 11 + seed) + 0.012 * math.sin(v * 8 + x * 3)))
            return f

        for mat, x0, x1, lift, v1, flip_ in ((CLOTH, -w / 2, w / 2, 0.0, 1.0, False), (LINE, -w / 2, w / 2, -0.02, 1.0, True), (GOLD, -w / 2, -w / 2 + 0.07, 0.012, 0.93, False), (GOLD, w / 2 - 0.07, w / 2, 0.012, 0.93, False)):
            narrow = x1 - x0 < 0.2
            bm = grid(1 if narrow else 6 if is_far() else 14, 4 if is_far() else 9, at(x0, x1, lift, v1), False)
            bm.normal_update()
            if (sum(f.normal.z for f in bm.faces) * side > 0) == flip_:
                bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
            b.put_on(joint, bm, mat, wear=0.15 if mat == GOLD else (lambda p: np.clip(0.4 + 0.5 * rough(p, 0.5, 2) - 0.25 * (p[:, 1] - o.y), 0, 1)) if mat == CLOTH else 0)
        big = 1.15
        sign = prism([(x * big, y * big) for x, y in BOLT], 0, 0.018)
        b.put_on(joint, sign, GOLD, move(0, o.y - 0.86, o.z + side * (off + 0.065)) @ rot("Y", 180 if side < 0 else 0) @ rot("X", 2), wear=0.15)

    flag("clothF", -1, 1.05, 1.72, 0.14, 0.5)
    flag("clothB", 1, 1.30, 1.92, 0.10, 2.0)

    # Collar, and a mantle of fur round his shoulders.
    b.put_on("chest", lathe([(0.46, 2.04), (0.52, 1.60), (0.60, 1.56), (0.62, 1.60), (0.555, 1.80), (0.560, 2.00), (0.600, 2.075), (0.575, 2.10), (0.46, 2.04)], 26, sz=0.92, cap=False), DARK, move(0, 0, -0.03), wear=dull)
    b.put_on("chest", hoop(2.085, 0.588, 0.026, 1.0, 0.92, 24, sides=4, z=-0.03), GOLD, wear=old)
    m = Clay(0.040)
    m.rod([(0, 1.66, 0.56, 0.24), (0.52, 1.72, 0.42, 0.25), (0.98, 1.74, 0.10, 0.24), (1.06, 1.68, -0.26, 0.20), (0.80, 1.60, -0.56, 0.15), (0.62, 1.44, -0.74, 0.08)], "chest", 0.05)
    b.clay(m, "#5a5262>#2b2733:fur", 700, move=lambda p, n: 0.04 * bumps(p, 0.16, 3), blend=lambda p, n: np.clip(0.5 + 0.5 * rough(p, 0.3, 2), 0, 1))
    out = lambda p: np.stack([p[:, 0] * 0.9, -0.55 + 0 * p[:, 0], p[:, 2] * 1.1 + 0.1], axis=1)
    b.soft(fur(m, 320, lambda p, n: out(p) / np.maximum(np.linalg.norm(out(p), axis=1, keepdims=True), 1e-6), lambda p, n: 0.24 + 0.05 * bumps(p, 0.2, 2), seed=5, wide=0.42, lift=0.42, where=lambda p, n: 0.25 + 0.75 * step(-0.6, 0.3, n[:, 1]), blend=lambda p, n: np.clip(0.4 + 0.5 * rough(p, 0.3, 2), 0, 1)), "#6a6274>#2b2733:fur", m)

    # The helm: a visor like a ship's bow, and nothing behind it but light.
    h = Clay(0.020)
    side = rot("Y", -33)
    n_, u_ = Vector((0.545, 0, -0.839)), Vector((0.839, 0, 0.545))
    P = lambda u, y, lift: Vector((0.205, y, -0.415)) + u_ * u + n_ * lift
    h.ball((0, 2.47, -0.05), (0.485, 0.55, 0.53), "head", 0.05)
    h.block((0, 2.22, -0.08), (0.86, 0.60, 0.72), "head", 0.05, 0.16)
    h.block(P(0, 2.31, 0), (0.48, 0.62, 0.15), "head", 0.03, 0.025, side)
    h.block(P(-0.02, 1.98, -0.02), (0.42, 0.22, 0.14), "head", 0.03, 0.03, side @ rot("X", 12))
    h.block(P(0.015, 2.455, 0.04), (0.36, 0.082, 0.24), None, 0.006, 0.006, side @ rot("Z", 9), dig=True)
    h.block((0, 2.17, -0.62), (0.052, 0.36, 0.20), None, 0.006, 0.006, dig=True)
    h.block((0, 1.62, 0), (2, 0.5, 2), None, 0.02, 0.01, dig=True)
    b.clay(h, STEEL, 1900, move=lambda p, n: 0.004 * bumps(p, 0.20, 2) - 0.008 * step(0.80, 0.92, bumps(p, 0.14, 9)), blend=lambda p, n: np.clip(dull(p), 0, 1))
    slit = Matrix.Translation(P(0.015, 2.455, -0.055)) @ side @ rot("Z", 9)
    b.both("head", box(-0.19, 0.19, -0.050, 0.050, -0.012, 0.012), HEART, slit)
    b.put_on("head", box(-0.032, 0.032, 1.98, 2.36, -0.545, -0.525), BOLTS)
    frame = [(-0.190, -0.052), (0.195, -0.052), (0.215, 0.0), (0.195, 0.052), (-0.190, 0.052), (-0.190, -0.052)]
    b.both("head", tube([Matrix.Translation(P(0.015, 2.455, 0.078)) @ side @ rot("Z", 9) @ Vector((x, y, 0)) for x, y in frame], 0.0165, 4, caps=False), GOLD, wear=old)
    b.put_on("head", tube([(0, 2.72, -0.575), (0, 2.62, -0.632), (0, 2.42, -0.640)], [0.030, 0.034, 0.018], 5), GOLD, wear=old)
    for i in range(4):
        for j in range(2):
            b.both("head", box(-0.012, 0.012, -0.050, 0.050, -0.004, 0.004), "#0b0d14:plain", Matrix.Translation(P(-0.085 + 0.075 * i, 2.225 - 0.135 * j + 0.014 * i, 0.0745)) @ side)
    b.both("head", tube([P(u, y, l) for u, y, l in ((-0.235, 1.93, 0.070), (-0.10, 1.90, 0.062), (0.06, 1.915, 0.060), (0.20, 1.965, 0.055))], [0.022, 0.024, 0.022, 0.016], 5), GOLD, wear=old)
    for s in (1, -1):
        b.put_on("head", spike([(s * 0.36, 2.500, -0.400, 0.036), (s * 0.47, 2.555, -0.400, 0.028), (s * 0.57, 2.640, -0.330, 0.015), (s * 0.62, 2.760, -0.230, 0)], 5, 0.6, rows=6), BOLTS)
    # Crown.
    on = move(0, 2.76, -0.06) @ up(-5)
    b.put_on("head", lathe([(0.93, 0.10), (0.93, -0.10), (1.04, -0.115), (1.075, -0.08), (1.03, -0.055), (1.03, 0.055), (1.075, 0.08), (1.04, 0.115), (0.93, 0.10)], 32, sx=0.475, sz=0.535, cap=False), GOLD, on, wear=old)
    for i in range(11):
        a = math.pi + TAU * i / 11
        tall = 0.42 + 0.20 * max(0.0, -math.cos(a)) if i % 2 == 0 else 0.27
        d = Vector((math.sin(a) * 0.485, 0, math.cos(a) * 0.545))
        side = Vector((math.cos(a), 0, -math.sin(a)))
        ring_ = []
        for y, w, o_ in ((0.04, 0.085, 1.0), (0.10 + tall * 0.30, 0.062, 1.08), (0.10 + tall * 0.42, 0.095, 1.11), (0.10 + tall, 0.004, 1.16)):
            m_ = d * o_ + Vector((0, y, 0))
            n_ = d.normalized() * 0.022
            ring_.append([tuple(q) for q in (m_ + side * w, m_ + n_, m_ - side * w, m_ - n_)])
        b.put_on("head", fix_normals(loft(ring_)), GOLD, on, wear=0.18)
        if i % 2 == 0:
            gem(b, "head", (0, 0, 0), 0.046, BOLTS, 1.1, 6, on @ move(d.x * 1.06, 0, d.z * 1.06))

    def fist(n, s, closed):
        """A gauntlet: round a shaft that runs forward, or half open."""
        o, k = b.at[f"hand{n}"], 5.4
        q = lambda x, y, z: (o.x + s * x * k, o.y + y * k, o.z + z * k)
        g = Clay(0.022, mirror=False)
        g.ball(q(0.012, 0.045, 0.0), (0.024 * k, 0.040 * k, 0.045 * k), f"hand{n}", 0.05)
        for i in range(4):
            z = -0.034 + i * 0.0225
            root = [(0.010, 0.050, z * 0.8), (0.026, 0.010, z)]
            tips = [(0.022, -0.030, z), (-0.006, -0.043, z), (-0.028, -0.022, z)] if closed else [(0.026, -0.030, z * 1.1), (0.014, -0.062, z * 1.2), (-0.008, -0.082, z * 1.25)]
            for (a0, a1), r in zip(zip(root + tips, (root + tips)[1:]), (0.0125, 0.0130, 0.0115, 0.0105)):
                g.rod([(*q(*a0), r * k), (*q(*a1), r * k * 0.86)], f"hand{n}", 0.012)
        thumb = [(-0.004, 0.040, -0.030), (-0.026, 0.008, -0.052), (-0.030, -0.024, -0.040)] if closed else [(-0.004, 0.040, -0.030), (-0.022, 0.008, -0.056), (-0.030, -0.030, -0.066)]
        g.rod([(*q(*p), r * k) for p, r in zip(thumb, (0.0140, 0.0130, 0.0105))], f"hand{n}", 0.02)
        b.clay(g, DARK, 820, blend=lambda p, n_: np.clip(dull(p), 0, 1))
        b.put_on(f"hand{n}", ball(0.020 * k, 0.026 * k, 0.042 * k, 12, 7), STEEL, move(*q(0.024, 0.042, 0.0)), wear=0.2)
        for i in range(4):
            b.put_on(f"hand{n}", spike([(*q(0.030, 0.008, -0.034 + i * 0.0225), 0.045), (*q(0.047, 0.002, -0.034 + i * 0.0225), 0)], 5, rows=1), GOLD, wear=0.15)

    for n, s in SIDES:
        # Shoulders: a dome with three plates under it, and horns.
        o = b.at[f"arm{n}"]
        on = move(o.x + s * 0.04, o.y + 0.14, 0) @ rot("Z", -s * 13)
        out_ = s * math.pi / 2
        dome = [(0.50, -0.04), (0.655, -0.10), (0.690, -0.085), (0.665, -0.030), (0.625, 0.16), (0.490, 0.34), (0.270, 0.45), (0.0, 0.485)]
        b.put_on(f"arm{n}", lathe(dome, 22, sz=1.05, cap=False), STEEL, on, wear=dull)
        b.put_on(f"arm{n}", hoop(-0.088, 0.688, 0.032, 1.0, 1.05, 24, sides=4), GOLD, on, wear=old)
        for i in range(3):
            low = -0.30 - 0.17 * i
            r = 0.690 - 0.035 * i
            b.put_on(f"arm{n}", lame(low, low + 0.25, r, r - 0.045, 1.0, 1.05, 16, arc=3.9, middle=out_), DARK if i % 2 == 0 else STEEL, on, wear=dull)
            b.put_on(f"arm{n}", hoop(low + 0.012, r + 0.002, 0.018, 1.0, 1.05, 16, out_ - 1.95, out_ + 1.95, 3), GOLD, on, wear=old)
        for i, (z, l) in enumerate(((-0.34, 0.50), (0.0, 0.72), (0.34, 0.50))):
            b.put_on(f"arm{n}", spike([(s * 0.30, 0.28, z, 0.115), (s * (0.44 + 0.20 * l), 0.36 + 0.42 * l, z * 1.15, 0.082), (s * (0.40 + 0.16 * l), 0.38 + l, z * 1.30, 0)], 8, rows=7), GOLD, on, wear=0.2)
        # Arms: mail, plates, an elbow like a shield.
        b.put_on(f"arm{n}", rod([(o.x, o.y + 0.05, 0, 0.40), (o.x, o.y - 0.50, 0, 0.345), (o.x, o.y - 1.12, 0, 0.270)], 14), MAIL, wear=0.4)
        b.put_on(f"arm{n}", lame(o.y - 0.96, o.y - 0.50, 0.360, 0.395, 1, 1, 20), STEEL, move(o.x, 0, 0), wear=dull)
        e = b.at[f"elbow{n}"]
        b.put_on(f"elbow{n}", ball(0.320, 0.300, 0.330, 14, 8), DARK, move(e.x, e.y, 0.02), wear=dull)
        disc = [(0.0, -0.02), (0.330, -0.045), (0.350, -0.020), (0.320, 0.012), (0.170, 0.070), (0.110, 0.075), (0.0, 0.150)]
        b.put_on(f"elbow{n}", lathe(disc, 18), STEEL, move(e.x + s * 0.290, e.y, 0.02) @ rot("Z", -s * 90), wear=dull)
        b.put_on(f"elbow{n}", hoop(-0.018, 0.342, 0.020, n=20, sides=4), GOLD, move(e.x + s * 0.290, e.y, 0.02) @ rot("Z", -s * 90), wear=old)
        fore = [(0.26, e.y - 0.12), (0.24, e.y - 0.86), (0.340, e.y - 0.90), (0.350, e.y - 0.86), (0.285, e.y - 0.74), (0.300, e.y - 0.55), (0.395, e.y - 0.26), (0.440, e.y - 0.12), (0.425, e.y - 0.095), (0.26, e.y - 0.12)]
        b.put_on(f"elbow{n}", lathe(fore, 18, cap=False), STEEL, move(e.x, 0, 0), wear=dull)
        for y, r in ((e.y - 0.885, 0.350), (e.y - 0.105, 0.440)):
            b.put_on(f"elbow{n}", hoop(y, r, 0.024, n=18, sides=4), GOLD, move(e.x, 0, 0), wear=old)
        b.put_on(f"elbow{n}", tube([(e.x + s * r, y, 0) for r, y in ((0.440, e.y - 0.13), (0.405, e.y - 0.26), (0.312, e.y - 0.55), (0.296, e.y - 0.74), (0.340, e.y - 0.86))], [0.040, 0.048, 0.036, 0.028, 0.018], 6), GOLD, wear=0.2)
        fist(n, s, s > 0)
        # Legs.
        l, k_, f = b.at[f"leg{n}"], b.at[f"knee{n}"], b.at[f"foot{n}"]
        b.put_on(f"leg{n}", rod([(l.x, l.y + 0.05, 0, 0.42), (l.x, l.y - 0.55, 0, 0.385), (l.x, k_.y - 0.02, 0, 0.300)], 14), MAIL, wear=0.4)
        b.put_on(f"leg{n}", lame(k_.y + 0.20, l.y - 0.24, 0.385, 0.465, 1.0, 1.03, 18, arc=4.6, middle=math.pi), STEEL, move(l.x, 0, 0), wear=dull)
        b.put_on(f"leg{n}", hoop(k_.y + 0.215, 0.388, 0.022, 1.0, 1.03, 22, math.pi - 2.3, math.pi + 2.3, 4), GOLD, move(l.x, 0, 0), wear=old)
        b.put_on(f"knee{n}", ball(0.315, 0.300, 0.330, 14, 8), DARK, move(k_.x, k_.y, 0), wear=dull)
        b.put_on(f"knee{n}", lathe([(0.0, -0.02), (0.250, -0.050), (0.270, -0.020), (0.245, 0.020), (0.150, 0.095), (0.060, 0.120), (0.0, 0.250)], 16, sz=1.18), GOLD, move(k_.x, k_.y + 0.02, -0.290) @ rot("X", -90), wear=old)
        shin = [(0.24, k_.y - 0.16), (0.22, f.y + 0.10), (0.350, f.y + 0.06), (0.360, f.y + 0.10), (0.300, f.y + 0.22), (0.330, f.y + 0.42), (0.405, f.y + 0.64), (0.390, k_.y - 0.20), (0.425, k_.y - 0.13), (0.405, k_.y - 0.11), (0.24, k_.y - 0.16)]
        b.put_on(f"knee{n}", lathe(shin, 18, sz=1.06, cap=False), STEEL, move(k_.x, 0, 0.01), wear=dull)
        b.put_on(f"knee{n}", tube([(k_.x, y, 0.01 - r * 1.06) for r, y in ((0.425, k_.y - 0.13), (0.392, k_.y - 0.20), (0.408, f.y + 0.64), (0.334, f.y + 0.42), (0.304, f.y + 0.22), (0.352, f.y + 0.09))], [0.034, 0.044, 0.050, 0.042, 0.034, 0.022], 6), GOLD, wear=0.2)
        for y, r in ((f.y + 0.075, 0.358), (k_.y - 0.12, 0.425)):
            b.put_on(f"knee{n}", hoop(y, r, 0.022, 1.0, 1.06, 18, z=0.01, sides=4), GOLD, move(k_.x, 0, 0), wear=old)
        t = Clay(0.026, mirror=False)
        t.ball((f.x, f.y - 0.02, 0.10), (0.285, 0.26, 0.34), f"foot{n}", 0.06)
        t.rod([(f.x, f.y - 0.10, -0.05, 0.28), (f.x, f.y - 0.17, -0.42, 0.225), (f.x, f.y - 0.23, -0.74, 0.130)], f"foot{n}", 0.06, 1.08)
        t.block((f.x, f.y - 0.74, 0), (2, 0.80, 3), None, 0.01, 0.01, dig=True)
        steps_ = lambda p: np.mod(-p[:, 2] / 0.155, 1.0)
        b.clay(t, STEEL, 560, move=lambda p, n_: 0.030 * (1 - steps_(p)) * step(0.0, -0.10, p[:, 2]) * step(-0.2, 0.3, n_[:, 1]), blend=lambda p, n_: np.clip(dull(p) + 0.15 * steps_(p), 0, 1))
        b.put_on(f"foot{n}", spike([(f.x, f.y - 0.20, -0.72, 0.120), (f.x, f.y - 0.20, -0.86, 0.075), (f.x, f.y - 0.14, -0.98, 0)], 7, 1.2, rows=4), GOLD, wear=0.2)

    # The maul.
    g = b.at["grip"]
    S = lambda x, y, z: (g.x + x, g.y + y, g.z + z)
    b.put_on("grip", rod([(*S(0, -1.02, 0), 0.085), (*S(0, 0.3, 0), 0.078), (*S(0, 2.0, 0), 0.090)], 10, each=3), "#5a4030>#33231a:grain", wear=None)
    b.put_on("grip", tube([S(math.cos(i * 0.9) * 0.012, -0.62 + 0.028 * i, math.sin(i * 0.9) * 0.012) for i in range(42)], [0.100 if i % 2 else 0.088 for i in range(42)], 6), LEATHER, wear=lambda p: np.clip(0.5 + 0.7 * bumps(p, 0.12, 4), 0, 1))
    for y, r in ((-1.02, 0.115), (-0.66, 0.120), (0.58, 0.120), (1.30, 0.116), (1.74, 0.135)):
        b.put_on("grip", lathe([(0.05, 0.05), (0.05, -0.05), (r, -0.05), (r + 0.018, -0.025), (r + 0.004, 0.0), (r + 0.018, 0.025), (r, 0.05), (0.05, 0.05)], 14, cap=False), GOLD, move(*S(0, y, 0)), wear=old)
    b.put_on("grip", spike([(*S(0, -1.04, 0), 0.095), (*S(0, -1.16, 0), 0.080), (*S(0, -1.42, 0), 0)], 8, rows=4), DARK, wear=0.25)
    eight = lambda w, cut_: [(w, w - cut_), (w - cut_, w), (-w + cut_, w), (-w, w - cut_), (-w, -w + cut_), (-w + cut_, -w), (w - cut_, -w), (w, -w + cut_)]
    head = [(-0.80, 0.42, 0.10), (-0.75, 0.50, 0.12), (-0.50, 0.50, 0.12), (-0.44, 0.40, 0.12), (-0.20, 0.355, 0.12), (0.20, 0.355, 0.12), (0.44, 0.40, 0.12), (0.50, 0.50, 0.12), (0.75, 0.50, 0.12), (0.80, 0.42, 0.10)]
    b.put_on("grip", fix_normals(loft([[S(x, 2.30 + y, z) for x, y in eight(w, q_)] for z, w, q_ in head])), DARK, wear=lambda p: 0.2 + 0.4 * bumps(p, 0.3, 7))
    collar_ = lambda z0, z1, w: fix_normals(loft([[S(x, 2.30 + y, z) for x, y in eight(w_, 0.13)] for z, w_ in ((z0, w - 0.03), (z0 + 0.012, w), (z1 - 0.012, w), (z1, w - 0.03))]))
    for z0, z1, w in ((-0.68, -0.58, 0.525), (0.58, 0.68, 0.525), (-0.11, 0.11, 0.415)):
        b.put_on("grip", collar_(z0, z1, w), GOLD, wear=old)
    for z in (-0.80, 0.80):
        d = -1 if z < 0 else 1
        for i in range(3):
            for j in range(3):
                x, y = (i - 1) * 0.255, (j - 1) * 0.255
                b.put_on("grip", spike([(*S(x, 2.30 + y, z - d * 0.02), 0.135), (*S(x, 2.30 + y, z + d * 0.13), 0)], 4, rows=1), STEEL, wear=0.15)
    for s in (1, -1):
        b.put_on("grip", prism([(x * 0.9, y * 0.9) for x, y in BOLT], 0, 0.02), BOLTS, move(*S(s * 0.418, 2.30, 0)) @ rot("Y", 90 * s))
    b.put_on("grip", spike([(*S(0, 2.68, 0), 0.150), (*S(0, 2.80, 0), 0.115), (*S(0, 3.10, 0), 0)], 8, rows=4), GOLD, wear=0.2)
    return b


def noise_at(v):
    return float(bumps(np.array([tuple(v)], np.float32), 1.0, 3)[0])


def old_sword():
    """A blade with bites out of its edges."""
    rng = np.random.default_rng(4)
    rings = []
    rows = 6 if is_far() else 22
    for i in range(rows + 1):
        t = i / rows
        y = lerp(0.105, 0.80, t)
        w = lerp(0.031, 0.022, t) * (1 - smooth((t - 0.86) / 0.14) * 0.96)
        bite = [float(rng.uniform(0, 1)) ** 5 * 0.013 for _ in range(2)]
        if is_far():
            bite = [0, 0]
        h = 0.0052 * (1 - 0.5 * t)
        rings.append([(w - bite[0], y, 0), (w * 0.35, y, h), (-w * 0.35, y, h), (-w + bite[1], y, 0), (-w * 0.35, y, -h), (w * 0.35, y, -h)])
    return fix_normals(loft(rings))


def make():
    yield skeleton(), 0.25, 32
    yield zombie(), 0.25, 32
    yield witch(), 0.25, 32
    yield imp(), 0.25, 32
    yield slime(), 0.3, 32
    yield dragon(), 0.4, 32
    yield wyrm(), 1.0, 32
    yield basilisk(), 1.0, 32
    yield golem("golem", 1.0, 1.0, "#9c97ad>#5d586b", "#77728a>#3f3b4c", "#ffb347", 0.55, 1), 0.6, 32
    yield golem("elder", 1.5, 1.15, "#a5a1b0>#625e6e", "#7d788c>#44404f", "#ffb347", 1.0, 2), 0.9, 32
    yield wraith(), 0.9, 32
    yield lich(), 0.8, 32
    yield tyrant(), 1.1, 32
    yield wolf(), 0.25, 32


if __name__ == "__main__":
    pack.build(make, sys.argv[-1])
