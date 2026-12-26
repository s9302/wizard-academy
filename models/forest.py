# Who lives in the Forbidden Forest: centaurs, unicorns, thestrals, deer, a
# hippogriff, spiders as big as carthorses, and Grawp. And what stands and lies
# about in it: dead trees, fallen logs, webs. Run by build.sh.
#
# Creatures look toward -z, in meters from their middle; how high that is above
# the ground is in shared/src/levels/forestLife.ts. The joints' names are the
# ones client/src/motion/forest.ts and giants.ts turn.
#
# All the four-legged ones stand on the same bones (STEED), so one piece of
# code can walk them all; a deer is drawn smaller.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import noise

import people
from lib import clothes, hair, head as heads, pack
from lib.clay import *
from lib.shapes import *
from monsters import claw, on_skin, ridged, sail
from nature import foliage, limb

SIDES = (("R", 1), ("L", -1))
Z_FRONT, Z_BACK = -0.42, 0.50
FLOOR = -1.15


def steed(name, upper):
    """The bones they share; upper: rows for what's in front of the chest."""
    return Beast(name, [
        ("body", None, 0, 0, 0),
        ("chest", "body", 0, 0.05, 0),
        ("hips", "body", 0, 0.05, 0),
        *upper,
        *[row for end, part, z in (("F", "chest", Z_FRONT), ("B", "hips", Z_BACK)) for n, s in SIDES for row in (
            (f"leg{end}{n}", part, s * 0.17, -0.23, z),
            (f"knee{end}{n}", f"leg{end}{n}", 0, -0.44, 0),
            (f"paw{end}{n}", f"knee{end}{n}", 0, -0.43, 0),
        )],
        ("tail1", "hips", 0, 0.20, 0.74),
        ("tail2", "tail1", 0, -0.30, 0.10),
    ])


NECK = [("neck", "chest", 0, 0.17, -0.50), ("head", "neck", 0, 0.52, -0.42)]


def trunk(c, f=1.0, legs=1.0, front=True, rump=1.0):
    """A horse's body and legs. f: how stout; legs: how thick those are."""
    c.ball((0, 0.02, -0.20), (0.265 * f, 0.31 * (0.4 + 0.6 * f), 0.42), "chest", 0.08)
    c.ball((0, 0.02, -0.47), (0.205 * f, 0.25 * (0.5 + 0.5 * f), 0.19), "chest", 0.10)
    c.ball((0, 0.22, -0.34), (0.095 * f, 0.13, 0.26), "chest", 0.10)
    c.rod([(0, 0.03, -0.05, 0.275 * f), (0, 0.045, 0.20, 0.255 * f), (0, 0.07, 0.45, 0.250 * f)], "hips", 0.12)
    c.ball((0, 0.10, 0.52), (0.235 * f * rump, 0.235 * (0.4 + 0.6 * f), 0.25), "hips", 0.10)
    c.ball((0.12 * f, 0.02, 0.58), (0.125 * f, 0.24, 0.19), "legBR", 0.08)
    if front:
        c.ball((0.15 * f, -0.02, -0.43), (0.085 * f, 0.22, 0.14), "legFR", 0.07, rot("X", -14))
        c.rod([(0.165, -0.16, -0.43, 0.094 * legs), (0.170, -0.34, -0.425, 0.066 * legs), (0.170, -0.56, -0.42, 0.048 * legs), (0.170, -0.63, -0.425, 0.050 * legs)], "legFR", 0.06)
        c.rod([(0.170, -0.62, -0.425, 0.050 * legs), (0.170, -0.70, -0.42, 0.036 * legs), (0.170, -0.92, -0.42, 0.032 * legs), (0.170, -0.985, -0.425, 0.040 * legs), (0.170, -1.055, -0.445, 0.034 * legs)], "kneeFR", 0.03)
    # The back leg: a thigh, a gaskin that slants back, and the hock.
    c.rod([(0.160, -0.10, 0.50, 0.150 * legs), (0.168, -0.30, 0.485, 0.098 * legs), (0.170, -0.50, 0.555, 0.058 * legs), (0.170, -0.62, 0.590, 0.045 * legs)], "legBR", 0.07)
    c.ball((0.170, -0.605, 0.612), (0.034 * legs, 0.052, 0.036), "kneeBR", 0.03)
    c.rod([(0.170, -0.62, 0.585, 0.047 * legs), (0.170, -0.75, 0.545, 0.036 * legs), (0.170, -0.93, 0.512, 0.033 * legs), (0.170, -0.985, 0.505, 0.041 * legs), (0.170, -1.055, 0.485, 0.034 * legs)], "kneeBR", 0.03)


def hooves(b, mat, k=1.0, ends=("F", "B"), cloven=False):
    for e, z in (("F", Z_FRONT - 0.03), ("B", Z_BACK - 0.02)):
        if e not in ends:
            continue
        hoof = lathe([(0.064 * k, 0.0), (0.060 * k, 0.012), (0.047 * k, 0.085), (0.040 * k, 0.105), (0.0, 0.105)], 14, sz=1.22)
        b.both(f"paw{e}R", hoof, mat, move(0.17, FLOOR + 0.002, z))
        if cloven and not is_far():
            b.both(f"paw{e}R", box(-0.005, 0.005, 0, 0.085, -0.02, 0.012), "#050404:plain", move(0.17, FLOOR + 0.004, z - 0.068 * k))


def tail_of(b, dock, mat, count, long, seed=1, wide=0.013):
    """Long hair from the dock down, that swings in two halves."""
    c = Clay(0.012)
    c.rod([(0, 0.24, 0.70, 0.045), (0, 0.23, 0.79, 0.040), (0, 0.12, 0.85, 0.026)], "tail1", 0.03)
    b.clay(c, dock, 160)
    bm = strands(c, count, long, lambda p, n: step(0.68, 0.76, p[:, 2]) * 1.0 + 1e-6, seed=seed, wide=wide, start=0.25, steps=6, way=lambda p, n: np.stack([p[:, 0] * 3, 0 * p[:, 0] - 0.5, 0 * p[:, 0] + 0.45], axis=1))
    b.hang(bm, mat, lambda p: {"tail2": step(0.02, -0.18, p[:, 1]), "tail1": 1 - step(0.02, -0.18, p[:, 1])})


def back_and_down(p, n):
    """The way a coat lies: along the body, down the legs."""
    x, y, z = p.T
    leg = step(-0.15, -0.35, y)[:, None]
    return np.stack([x * 0.2, -0.4 + 0 * y, 1 + 0 * z], axis=1) * (1 - leg) + np.stack([0 * x, -1 + 0 * y, 0.2 + 0 * z], axis=1) * leg


def down(p, n):
    return (p[:, 1] < -0.24).astype(np.float32)


def plain_eye(b, at, r, color="#0c0908", shine=True):
    b.both("head", ball(r, seg=10, rings=7), f"{color}:plain", move(*at))


def horse_head(c, k=1.0, slim=1.0):
    """At the end of the neck, nose down and forward."""
    c.rod(spline([(0, 0.08, -0.42, 0.215 * slim), (0, 0.32, -0.62, 0.165 * slim), (0, 0.56, -0.80, 0.122 * slim), (0, 0.73, -0.93, 0.100 * slim)], 3), "neck", 0.10, 0.72)
    c.ball((0, 0.745, -0.985), (0.088, 0.105, 0.120), "head", 0.06)
    c.rod([(0, 0.735, -1.02, 0.088), (0, 0.640, -1.155, 0.070), (0, 0.535, -1.285, 0.054), (0, 0.480, -1.350, 0.052)], "head", 0.04)
    c.ball((0.045 * k, 0.635, -1.040), (0.042, 0.105, 0.095), "head", 0.05, rot("X", 35))
    c.ball((0, 0.462, -1.350), (0.054, 0.050, 0.056), "head", 0.03)
    c.ball((0, 0.425, -1.318), (0.036, 0.026, 0.042), "head", 0.025)
    c.ball((0.060, 0.735, -1.085), (0.026, 0.020, 0.040), "head", 0.025)
    c.ball((0.036, 0.485, -1.392), (0.010, 0.018, 0.014), None, 0.008, dig=True)
    c.ball((0.074, 0.712, -1.095), 0.020, None, 0.012, dig=True)
    c.block((0, 0.440, -1.385), (0.2, 0.006, 0.10), None, 0.006, 0.002, rot("X", 30), dig=True)


def ears(b, mat, at=(0.052, 0.835, -0.955), tall=0.125, out=0.02, r=0.030):
    e = Clay(0.007)
    x, y, z = at
    e.rod([(x, y, z, r * 0.9), (x + out * 0.6, y + tall * 0.5, z - 0.006, r), (x + out, y + tall, z - 0.012, 0.005)], "head", 0.02, 0.5, (0.35, 0, 1))
    e.ball((x + out * 0.55, y + tall * 0.45, z - r * 1.05), (r * 0.55, tall * 0.40, r * 0.8), None, 0.010, dig=True)
    b.clay(e, mat, 220, blend=lambda p, n: 0.15 + 0.5 * step(-0.2, -0.8, n[:, 2]))


def mane(b, c, mat, count, long, seed=1, lean=0.9):
    crest = lambda p, n: step(0.02, 0.0, np.abs(p[:, 0]) - 0.022) * step(0.25, 0.7, n[:, 1] + 0.5 * n[:, 2]) * step(0.28, 0.42, p[:, 1]) * step(-1.02, -0.97, p[:, 2]) * step(-0.36, -0.46, p[:, 2])
    way = lambda p, n: np.stack([0 * p[:, 0] + lean, 0 * p[:, 0] - 0.2, 0 * p[:, 0] + 0.35], axis=1)
    b.soft(strands(c, count, long, lambda p, n: crest(p, n) + 1e-9, seed=seed, wide=0.013, start=0.5, steps=5, way=way), mat, c)
    # The forelock.
    fore = lambda p, n: step(0.035, 0.02, np.abs(p[:, 0])) * step(0.80, 0.83, p[:, 1]) * step(-0.95, -1.0, p[:, 2])
    b.soft(strands(c, max(4, count // 9), (long[0] * 0.6, long[1] * 0.7), lambda p, n: fore(p, n) + 1e-9, seed=seed + 5, wide=0.011, start=0.4, steps=4, way=lambda p, n: np.stack([p[:, 0] * 4, 0 * p[:, 0], 0 * p[:, 0] - 1.0], axis=1)), mat, c)


# ---- Unicorn ----


def unicorn():
    b = steed("unicorn", NECK)
    COAT, HAIR = "coat>coat2:fur", "mane>mane2:hair"
    c = Clay(0.0135)
    trunk(c, 0.92, 0.90)
    horse_head(c)
    shade = lambda p, n: np.clip(0.30 * step(0.2, -0.8, n[:, 1]) + 0.55 * step(-0.55, -1.0, p[:, 1]) + 0.55 * step(-1.24, -1.36, p[:, 2]) * step(0.56, 0.48, p[:, 1]) + 0.15 * rough(p, 0.2, 2), 0, 1)
    b.clay(c, COAT, 5600, blend=shade, flow=down, move=lambda p, n: 0.004 * bumps(p, 0.09, 3))
    ears(b, COAT)
    plain_eye(b, (0.0700, 0.712, -1.090), 0.0215, "#141a2c")
    mane(b, c, HAIR, 150, (0.26, 0.46))
    tail_of(b, COAT, HAIR, 120, (0.75, 1.02))
    # Feathered feet.
    low = lambda p, n: step(-0.86, -0.93, p[:, 1]) * step(-1.05, -1.0, p[:, 1]) + 1e-7
    b.soft(fur(c, 170, lambda p, n: np.stack([p[:, 0] * 0, 0 * p[:, 0] - 1, 0.35 + 0 * p[:, 0]], axis=1), lambda p, n: 0 * p[:, 0] + 0.10, seed=4, wide=0.35, lift=0.3, where=low), HAIR, c)
    b.put_on("head", ridged([(0, 0.800, -1.075, 0.0230), (0, 0.98, -1.24, 0.0165), (0, 1.16, -1.405, 0.0090), (0, 1.26, -1.497, 0)], 9, 26, deep=0.10), "horn:bone+glow")
    hooves(b, "hoof:metal")
    return b


# ---- Deer ----


def deer(stag=True):
    b = steed("stag" if stag else "doe", [("neck", "chest", 0, 0.17, -0.48), ("head", "neck", 0, 0.55, -0.26)])
    COAT = "#6d4425>#d8bf97:fur" if stag else "#7d5230>#dcc6a0:fur"
    c = Clay(0.012)
    trunk(c, 0.72 if stag else 0.66, 0.66, rump=1.05)
    c.rod(spline([(0, 0.08, -0.42, 0.175), (0, 0.36, -0.57, 0.120 if stag else 0.100), (0, 0.62, -0.68, 0.086 if stag else 0.074), (0, 0.76, -0.76, 0.076)], 3), "neck", 0.09, 0.78)
    c.ball((0, 0.800, -0.800), (0.076, 0.080, 0.100), "head", 0.05)
    c.rod([(0, 0.780, -0.85, 0.070), (0, 0.725, -0.97, 0.049), (0, 0.685, -1.075, 0.036)], "head", 0.035)
    c.ball((0, 0.678, -1.085), (0.034, 0.032, 0.036), "head", 0.02)
    c.ball((0.056, 0.790, -0.885), (0.020, 0.018, 0.030), "head", 0.02)
    c.ball((0.064, 0.768, -0.888), 0.017, None, 0.010, dig=True)

    def shade(p, n):
        x, y, z = p.T
        belly = 0.8 * step(-0.35, -0.85, n[:, 1]) * step(-0.05, -0.18, y)
        rump = 0.95 * step(0.66, 0.74, z) * step(0.16, 0.10, np.abs(x)) * step(-0.12, 0.0, y)
        throat = 0.75 * step(0.2, -0.5, n[:, 1]) * step(0.40, 0.55, y) * step(-0.62, -0.72, z)
        inner = 0.5 * step(-0.2, -0.4, y) * step(0.17, 0.13, np.abs(x))
        ring = 0.7 * step(0.034, 0.022, np.sqrt((y - 0.77) ** 2 + (z + 0.888) ** 2)) * step(0.04, 0.05, np.abs(x))
        spots = 0.0 if stag else 0.75 * step(0.62, 0.72, bumps(p, 0.075, 8)) * step(0.0, 0.10, y) * step(-0.45, -0.3, z)
        return np.clip(np.maximum.reduce([belly, rump, throat, inner, ring, spots + 0 * x]) + 0.10 + 0.14 * rough(p, 0.18, 2), 0, 1)

    b.clay(c, COAT, 4200, blend=shade, flow=down, move=lambda p, n: 0.003 * bumps(p, 0.06, 3))
    if stag:  # a ruff
        where = lambda p, n: step(-0.40, -0.50, p[:, 2]) * step(0.05, 0.18, p[:, 1]) * step(0.66, 0.5, p[:, 1])
        b.soft(fur(c, 260, lambda p, n: np.stack([p[:, 0] * 0.3, 0 * p[:, 0] - 1, 0.25 + 0 * p[:, 0]], axis=1), lambda p, n: 0 * p[:, 0] + 0.12, seed=2, wide=0.32, lift=0.32, where=lambda p, n: where(p, n) + 1e-7, blend=lambda p, n: 0.12 + 0.2 * rough(p, 0.1, 4)), COAT, c)
    ears(b, COAT, (0.066, 0.845, -0.775), 0.135, 0.085, 0.034)
    plain_eye(b, (0.0600, 0.769, -0.886), 0.0185, "#120b08")
    b.put_on("head", ball(0.023, 0.018, 0.016, 9, 6), "#0d0a0a:plain", move(0, 0.690, -1.112))
    # A short tail, white underneath.
    t = Clay(0.010)
    t.rod([(0, 0.22, 0.74, 0.035), (0, 0.14, 0.82, 0.040), (0, 0.04, 0.835, 0.012)], "tail1", 0.02)
    b.clay(t, COAT, 150, blend=lambda p, n: np.clip(0.2 + 0.8 * step(-0.2, 0.5, n[:, 2]), 0, 1))
    if stag:
        ANT = "#8a6a48>#e6d6b4:bone"
        main = spline([(0.036, 0.865, -0.790, 0.0190), (0.105, 1.000, -0.730, 0.0165), (0.225, 1.150, -0.690, 0.0150), (0.300, 1.330, -0.740, 0.0125), (0.290, 1.500, -0.850, 0.0095), (0.245, 1.600, -0.925, 0.0)], 4)
        pale = lambda p: step(0.86, 1.55, p[:, 1])
        b.both("head", spike(main, 7, rows=20), ANT, wear=pale)
        for i, tip in ((2, (0.075, 0.965, -0.965)), (5, (0.155, 1.120, -0.935)), (9, (0.265, 1.300, -0.930)), (13, (0.420, 1.480, -0.760)), (15, (0.385, 1.590, -0.800))):
            x, y, z, r = main[i]
            t_ = Vector(tip)
            o = Vector((x, y, z))
            mid = o.lerp(t_, 0.55) + Vector((0, -0.025, 0))
            b.both("head", spike([(*o, r * 0.85), (*mid, r * 0.72), (*t_, 0)], 6, rows=5), ANT, wear=pale)
    hooves(b, "#17120f:plain", 0.72, cloven=True)
    return b


# ---- Thestral ----


def thestral():
    b = steed("thestral", NECK + [("wingR", "chest", 0.13, 0.20, -0.28), ("wingL", "chest", -0.13, 0.20, -0.28, -1)])
    HIDE = "#0b0b0f>#2c2b33:hide"
    c = Clay(0.0125)
    trunk(c, 0.66, 0.70)
    c.rod(spline([(0, 0.08, -0.42, 0.165), (0, 0.32, -0.62, 0.095), (0, 0.56, -0.80, 0.066), (0, 0.73, -0.93, 0.062)], 3), "neck", 0.09, 0.75)
    # A dragon's sort of head: a long, bony face.
    c.ball((0, 0.755, -0.985), (0.074, 0.088, 0.112), "head", 0.05)
    c.rod([(0, 0.735, -1.03, 0.070), (0, 0.625, -1.18, 0.048), (0, 0.520, -1.315, 0.038), (0, 0.478, -1.375, 0.034)], "head", 0.035)
    c.ball((0.044, 0.650, -1.045), (0.026, 0.085, 0.080), "head", 0.04, rot("X", 35))
    c.rod([(0.030, 0.800, -1.03, 0.017), (0.064, 0.765, -1.085, 0.018), (0.046, 0.66, -1.19, 0.013)], "head", 0.018)
    c.ball((0.078, 0.722, -1.090), (0.030, 0.028, 0.036), None, 0.014, dig=True)
    c.ball((0.052, 0.620, -1.150), (0.020, 0.030, 0.070), None, 0.016, rot("X", 38), dig=True)
    c.ball((0.026, 0.505, -1.390), (0.009, 0.013, 0.016), None, 0.006, dig=True)
    c.block((0, 0.455, -1.34), (0.2, 0.008, 0.17), None, 0.006, 0.002, rot("X", 36), dig=True)
    # Skin on bones: every rib, the spine, the hips.
    for i in range(11):
        y, z = 0.265 - 0.012 * abs(i - 4), -0.42 + i * 0.105
        c.ball((0, y, z), (0.017, 0.040, 0.026), "chest" if z < 0.1 else "hips", 0.025)
    c.ball((0.095, 0.21, 0.44), (0.030, 0.055, 0.075), "hips", 0.04)

    def bony(p, n):
        x, y, z = p.T
        ribs = np.sin((z + 0.10 * y) * TAU / 0.088) * step(-0.45, -0.36, z) * step(0.34, 0.24, z) * step(-0.27, -0.16, y) * step(0.24, 0.16, y) * step(0.05, 0.10, np.abs(x))
        hollow = -0.030 * step(0.18, 0.28, z) * step(0.44, 0.34, z) * step(-0.30, -0.12, y) * step(0.12, 0.0, y)
        return 0.0105 * ribs + hollow + 0.004 * bumps(p, 0.05, 3)

    b.clay(c, HIDE, 6000, move=bony, blend=lambda p, n: np.clip(0.30 + 0.45 * rough(p, 0.16, 3) + 0.35 * step(0.3, 0.9, n[:, 1]), 0, 1))
    ears(b, HIDE, (0.044, 0.825, -0.955), 0.10, 0.018, 0.021)
    # White eyes with nothing in them.
    b.both("head", ball(0.0185, seg=10, rings=7), "#e6ecf2:plain+glow", move(0.0610, 0.722, -1.088))
    mane(b, c, "#050507>#1b1b22:hair", 80, (0.16, 0.30), seed=3)
    tail_of(b, HIDE, "#050507>#1b1b22:hair", 64, (0.62, 0.92), seed=4)
    fang = "#d8d2c0:bone"
    b.both("head", spike([(0.022, 0.462, -1.372, 0.0065), (0.023, 0.440, -1.380, 0.005), (0.022, 0.418, -1.374, 0)], 5, rows=2), fang)
    # Wings like a bat's, half folded: the arm goes up and back, the fingers
    # trail behind it.
    o = Vector((0.13, 0.25, -0.28))
    P = lambda x, y, z: (o.x + x, o.y + y, o.z + z)
    elbow, wrist = P(0.26, 0.42, 0.34), P(0.40, 0.72, -0.10)
    ends = [P(0.62, 0.66, 1.28), P(0.52, 0.36, 1.34), P(0.40, 0.08, 1.20), P(0.24, -0.06, 0.92)]
    BONE_, SKIN_ = "#101014>#2a2a31:hide", "#14141a>#26262e:membrane"
    b.both("wingR", tube(*zip(*[(q[:3], q[3]) for q in spline([(*P(-0.04, -0.03, 0.02), 0.052), (*P(0.12, 0.20, 0.20), 0.038), (*elbow, 0.030)], 4)]), 7), BONE_, wear=0.3)
    b.both("wingR", tube([elbow, tuple(lerp(a, w, 0.5) + d for a, w, d in zip(elbow, wrist, (0.02, 0.02, 0.0))), wrist], [0.030, 0.022, 0.022], 7), BONE_, wear=0.4)
    fingers = []
    for e_ in ends:
        mid = tuple(lerp(a, w, 0.45) + d for a, w, d in zip(wrist, e_, (0.05, 0.10, 0.0)))
        line = [q[:3] for q in spline([wrist, mid, e_], 5)]
        fingers.append(line)
        b.both("wingR", tube(line, [lerp(0.016, 0.004, i / (len(line) - 1)) for i in range(len(line))], 5), BONE_, wear=0.5)
    root = [q[:3] for q in spline([wrist, elbow, P(0.03, 0.02, 0.42)], 5)]
    b.both("wingR", sail([*fingers, root], 7, 6, 0.24, 0.05), SKIN_)
    b.both("wingR", spike([(*wrist, 0.018), (*(Vector(wrist) + Vector((0.02, 0.07, -0.05))), 0.010), (*(Vector(wrist) + Vector((0.02, 0.10, -0.11))), 0)], 5, rows=3), "#3a3834:bone")
    hooves(b, "#08080a:plain", 0.86)
    return b


# ---- Hippogriff ----


def feathers(c, count, lie, long, where, seed, blend, wide=0.62, lift=0.16):
    return fur(c, count, lie, long, seed=seed, wide=wide, lift=lift, where=lambda p, n: where(p, n) + 1e-7, blend=blend, bend=0.1)


def hippogriff():
    b = steed("hippogriff", NECK + [("jaw", "head", 0, -0.10, -0.14), ("wingR", "chest", 0.20, 0.17, -0.34), ("wingL", "chest", -0.20, 0.17, -0.34, -1)])
    GREY = "#5b6069>#c3c8d0:fur"
    PLUME = "#4b5059>#d5d9df:hair"
    c = Clay(0.0135)
    trunk(c, 0.98, 1.0, front=False)
    c.ball((0.15, -0.02, -0.43), (0.090, 0.22, 0.15), "legFR", 0.07, rot("X", -14))
    c.rod([(0.165, -0.16, -0.43, 0.100), (0.170, -0.34, -0.425, 0.072), (0.170, -0.52, -0.42, 0.046)], "legFR", 0.06)
    c.rod(spline([(0, 0.08, -0.42, 0.225), (0, 0.32, -0.62, 0.180), (0, 0.56, -0.80, 0.138), (0, 0.72, -0.92, 0.120)], 3), "neck", 0.10, 0.80)
    # An eagle's head.
    c.ball((0, 0.785, -0.985), (0.112, 0.115, 0.145), "head", 0.06)
    c.ball((0, 0.770, -1.085), (0.074, 0.075, 0.075), "head", 0.05)
    c.rod([(0.040, 0.842, -1.10, 0.018), (0.082, 0.828, -1.035, 0.020), (0.105, 0.805, -0.960, 0.014)], "head", 0.02)
    c.ball((0.094, 0.788, -1.058), 0.028, None, 0.012, dig=True)
    eagle = lambda p: step(-0.10, -0.30, p[:, 2])
    dapple = lambda p, n: np.clip(0.26 + 0.35 * rough(p, 0.16, 3) + 0.35 * step(0.55, 0.75, bumps(p, 0.07, 5)) * step(0.0, 0.3, p[:, 2]) + 0.25 * step(0.5, -0.5, n[:, 1]) - 0.35 * step(-0.6, -1.0, p[:, 1]), 0, 1)
    b.clay(c, GREY, 5200, blend=dapple, flow=down, move=lambda p, n: 0.005 * bumps(p, 0.09, 3))
    lie = lambda p, n: np.stack([p[:, 0] * 0.4, 0 * p[:, 0] - 0.62, 0 * p[:, 0] + 0.8], axis=1)
    front = lambda p, n: step(-0.06, -0.30, p[:, 2]) * step(-0.50, -0.38, p[:, 1]) * step(-1.13, -1.06, p[:, 2])
    b.soft(feathers(c, 1150, lie, lambda p, n: 0.090 + 0.055 * step(-0.85, -0.55, p[:, 2]) - 0.045 * step(0.70, 0.80, p[:, 1]), front, 3, lambda p, n: np.clip(0.35 + 0.6 * bumps(p, 0.10, 6) + 0.25 * step(0.6, 0.8, p[:, 1]), 0, 1)), PLUME, c)
    # Its beak, hooked, and eyes like orange lamps.
    BEAK = "#2b2a2c>#c8b27a:bone"
    dark = lambda p: step(-1.33, -1.12, p[:, 2])
    b.put_on("head", spike(spline([(0, 0.785, -1.105, 0.060), (0, 0.782, -1.200, 0.050), (0, 0.745, -1.285, 0.034), (0, 0.670, -1.325, 0.014), (0, 0.630, -1.318, 0)], 3), 9, 0.80, rows=12), BEAK, wear=dark)
    b.put_on("jaw", spike([(0, 0.722, -1.095, 0.044), (0, 0.706, -1.180, 0.032), (0, 0.690, -1.262, 0)], 8, 0.9, rows=6), BEAK, wear=dark)
    b.both("head", ball(0.0055, 0.010, 0.014, 6, 4), "#0a0a0b:plain", move(0.0365, 0.795, -1.190))
    b.both("head", ball(0.0260, seg=12, rings=8), "#ef8a1c:plain", move(0.0805, 0.790, -1.055))
    b.both("head", ball(0.0130, seg=10, rings=6), "#080606:plain", move(0.0960, 0.791, -1.066))
    # Feathers that stand up at the back of its head.
    for i in range(7):
        a = (i - 3) * 0.23
        b.put_on("head", spike([(math.sin(a) * 0.075, 0.855, -0.925, 0.020), (math.sin(a) * 0.12, 0.905, -0.845, 0.026), (math.sin(a) * 0.15, 0.930 - 0.02 * abs(i - 3), -0.735, 0)], 5, 0.35, rows=4), PLUME, wear=lambda p: step(-0.93, -0.74, p[:, 2]) * 0.8)
    # An eagle's feet: scales and talons half a foot long.
    SCALE, TALON = "#8a7030>#d2ae52:scales", "#17161a:bone"
    leg = Clay(0.010)
    leg.rod([(0.170, -0.50, -0.42, 0.047), (0.170, -0.62, -0.425, 0.045)], "legFR", 0.02)
    leg.rod([(0.170, -0.62, -0.425, 0.044), (0.170, -0.80, -0.42, 0.034), (0.170, -0.98, -0.42, 0.037), (0.170, -1.05, -0.42, 0.045)], "kneeFR", 0.03)
    leg.ball((0.170, -1.085, -0.42), (0.052, 0.040, 0.056), "pawFR", 0.03)
    for dx, dz in ((-0.085, -0.13), (0.0, -0.165), (0.085, -0.13), (0.0, 0.12)):
        tip = Vector((0.17 + dx, -1.120, -0.42 + dz))
        leg.rod([(0.170, -1.085, -0.42, 0.036), (0.17 + dx * 0.55, -1.090, -0.42 + dz * 0.55, 0.028), (*tip, 0.021)], "pawFR", 0.015)
        d = Vector((dx, 0, dz)).normalized()
        b.both("pawFR", spike([(*(tip - d * 0.01), 0.019), (*(tip + d * 0.055 + Vector((0, 0.012, 0))), 0.014), (*(tip + d * 0.115 + Vector((0, -0.026, 0))), 0)], 6, rows=4), TALON)
    b.clay(leg, SCALE, 900, blend=lambda p, n: np.clip(0.5 + 0.5 * rough(p, 0.08, 3), 0, 1))
    tail_of(b, GREY, "#2c2f36>#6b7079:hair", 110, (0.70, 0.95), seed=6)
    # Folded wings: rows of long feathers over each other along its sides.
    w = Clay(0.013)
    w.rod([(0.225, 0.17, -0.42, 0.075), (0.265, 0.19, -0.20, 0.070), (0.275, 0.17, 0.10, 0.045)], "wingR", 0.05, 0.6)
    w.rod([(0.250, 0.10, -0.36, 0.070), (0.280, 0.08, -0.05, 0.060)], "wingR", 0.06, 0.5)
    b.clay(w, GREY, 520, blend=lambda p, n: 0.35 + 0.3 * rough(p, 0.1, 2))
    count = 6 if is_far() else 13
    for row, (n_, y0, y1, l0, l1, wide, x) in enumerate(((count, 0.02, 0.23, 0.95, 1.25, 0.062, 0.285), (count, -0.02, 0.24, 0.52, 0.62, 0.060, 0.305), (count, 0.00, 0.25, 0.26, 0.32, 0.055, 0.320))):
        for i in range(n_):
            t = i / (n_ - 1)
            y, l = lerp(y0, y1, t), lerp(l0, l1, t)
            z0 = lerp(-0.40, -0.16, t * 0.5) + 0.10 * row * 0
            a = Vector((x - 0.03 + 0.012 * t, y, z0))
            m_ = a + Vector((0.028, -0.06 * (1 - t), l * 0.5))
            e_ = a + Vector((-0.045, -0.16 * (1 - t) - 0.02, l))
            b.both("wingR", spike([(*a, wide * 0.7), (*m_, wide), (*(m_.lerp(e_, 0.7)), wide * 0.72), (*e_, 0)], 5, 0.16, rows=5), "#3f444d>#c2c7cf:hair", wear=(lambda p, z=e_.z, s=0.12 * (i % 3): np.clip(0.30 + s + 0.45 * step(z - 0.25, z - 0.5, p[:, 2]), 0, 1)))
    hooves(b, "#1a181a:plain", 1.0, ends=("B",))
    return b


# ---- Centaurs ----

K = 1.10  # a centaur's upper half against ours
WAIST = Vector((0, 0.20, -0.50))


def dress(b, joint, piece, place, colors):
    """A piece made for people (a head, hair, a hand) on one of our joints."""
    for i, mat in enumerate(piece.mats):
        bm = piece.bm.copy()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != i], context="FACES")
        color, pattern = mat.split("+")[0].split(":")
        if pattern in ("eye", "stubble"):
            pattern = "plain"
        b.put_on(joint, bm, f"{colors.get(color, color)}:{pattern}", place)
    return b


def eyeballs(b, place, white, iris, k=1.0):
    for s in (1, -1):
        c = heads.eye(s)
        for r, fwd, color in ((heads.BALL, 0.0, white), (0.0165 * k, heads.BALL - 0.0122 * k, iris), (0.0082 * k, heads.BALL - 0.0034 * k, "#070505")):
            b.put_on("head", ball(r, seg=14, rings=9), f"{color}:plain", place @ move(c.x, c.y, c.z - fwd))


def centaur(bearded=False):
    b = steed("centaurB" if bearded else "centaurA", [
        ("waist", "chest", *(WAIST - Vector((0, 0.05, 0)))),
        ("head", "waist", 0, 0.70 * K, 0),
        *[row for n, s in SIDES for row in ((f"arm{n}", "waist", s * 0.215 * K, 0.445 * K, 0), (f"elbow{n}", f"arm{n}", 0, -0.30 * K, 0), (f"hand{n}", f"elbow{n}", 0, -0.30 * K, 0))],
    ])
    COAT, HAIR, SKIN = "coat>coat2:fur", "hair>hair2:hair", "skin>skin2:face"
    c = Clay(0.0135)
    trunk(c, 1.0, 1.0)
    c.rod([(0, 0.04, -0.42, 0.235), (0, 0.16, -0.49, 0.175), (0, 0.27, -0.50, 0.142)], "chest", 0.10)
    socks = lambda p, n: np.clip(0.18 + 0.2 * rough(p, 0.2, 3) + 0.75 * step(-0.72, -0.86, p[:, 1]) + 0.2 * step(0.3, -0.8, n[:, 1]), 0, 1)
    b.clay(c, COAT, 5000, blend=socks, flow=down, move=lambda p, n: 0.005 * bumps(p, 0.09, 3))
    # Where the fur ends and the skin begins, round his waist.
    rim = lambda p, n: step(0.16, 0.21, p[:, 1]) * step(-0.28, -0.36, p[:, 2])
    b.soft(fur(c, 330, lambda p, n: np.stack([p[:, 0] * 0.6, 0 * p[:, 0] - 1, p[:, 2] * 0 + 0.1], axis=1), lambda p, n: 0 * p[:, 0] + 0.085, seed=3, wide=0.34, lift=0.25, where=lambda p, n: rim(p, n) + 1e-7, blend=lambda p, n: 0.2 + 0.2 * rough(p, 0.1, 3)), COAT, c)

    q = lambda x, y, z: (WAIST.x + x * K, WAIST.y + y * K, WAIST.z + z * K)
    r3 = lambda x, y, z: (x * K, y * K, z * K)
    r4 = lambda pts: [(*q(x, y, z), r * K) for x, y, z, r in pts]
    t = Clay(0.0088)
    t.ball(q(0, 0.355, 0.010), r3(0.158, 0.165, 0.100), "waist", 0.05)
    t.ball(q(0.070, 0.400, -0.062), r3(0.090, 0.060, 0.033), "waist", 0.018, rot("Z", 10))
    t.rod(r4([(0.135, 0.370, 0.022, 0.058), (0.112, 0.20, 0.012, 0.050)]), "waist", 0.04)
    t.rod(r4([(0, 0.23, 0.004, 0.118), (0, 0.02, -0.002, 0.120)]), "waist", 0.05, 0.80, (0, 0, 1))
    for i in range(3):
        t.ball(q(0.036, 0.265 - 0.066 * i, -0.090), r3(0.030, 0.027, 0.018), "waist", 0.014)
    t.rod(r4([(0, 0.505, 0.022, 0.060), (0.10, 0.490, 0.018, 0.052), (0.190, 0.452, 0.004, 0.050)]), "waist", 0.035)
    t.rod(r4([(0, 0.500, 0.016, 0.060), (0, 0.560, 0.010, 0.056)]), "waist", 0.03)
    t.rod(r4([(0, 0.560, 0.010, 0.056), (0, 0.640, 0.000, 0.053)]), "head", 0.03)
    t.ball(q(0.218, 0.438, 0.002), r3(0.060, 0.072, 0.063), "armR", 0.03)
    t.rod(r4([(0.215, 0.420, 0, 0.056), (0.220, 0.320, -0.004, 0.053), (0.216, 0.200, 0, 0.043), (0.215, 0.150, 0, 0.043)]), "armR", 0.03)
    t.rod(r4([(0.215, 0.145, 0, 0.043), (0.218, 0.080, -0.002, 0.046), (0.215, -0.050, 0, 0.032), (0.215, -0.150, 0, 0.027)]), "elbowR", 0.02)
    b.clay(t, SKIN, 3000, move=lambda p, n: 0.0014 * bumps(p, 0.05, 1), blend=lambda p, n: np.clip(0.16 + 0.35 * rough(p, 0.14, 4) + 0.35 * step(0.15, -0.6, n[:, 1]), 0, 1))
    if bearded:  # hair on his chest
        chest = lambda p, n: step(0.10, 0.04, np.abs(p[:, 0])) * step(WAIST.y + 0.20, WAIST.y + 0.33, p[:, 1]) * step(WAIST.y + 0.52, WAIST.y + 0.45, p[:, 1]) * step(-0.3, -0.7, n[:, 2])
        b.soft(fur(t, 150, lambda p, n: np.stack([-p[:, 0] * 3, 0 * p[:, 0] - 1, 0 * p[:, 0]], axis=1), lambda p, n: 0 * p[:, 0] + 0.040, seed=9, wide=0.22, lift=0.4, where=lambda p, n: chest(p, n) + 1e-8), HAIR, t)
    # A head like ours.
    at = Matrix.Translation(q(0, 0.70, 0)) @ scale(K * 0.94)
    colors = {"skin": "skin", "hair": "hair"}
    dress(b, "head", people.head("calm" if not bearded else "fierce"), at, colors)
    eyeballs(b, at, "#e8e3d8", "iris")
    for s, shut in zip((1, -1), (0.16, 0.16)):
        e = heads.eye(s)
        dress(b, "head", people.lid(s), at @ Matrix.Translation(e) @ Matrix.Rotation(-shut * heads.SHUT, 4, "X") @ Matrix.Translation(-e), colors)
    dress(b, "head", hair.wavy() if bearded else hair.long(), at, colors)
    if bearded:
        dress(b, "head", hair.beard(), at, colors)
        dress(b, "head", hair.mustache(), at, colors)
    for n, s in SIDES:
        dress(b, f"hand{n}", clothes.hands("open", s), Matrix.Translation(q(s * 0.010, -0.020, 0)) @ scale(K * 1.04), colors)
    # A quiver on his back, and a bow over his shoulder.
    WOOD, HIDE_ = "#5b3d24>#8a6238:grain", "#4a3020>#7a5434:hide"
    lean = Matrix.Translation(q(-0.02, 0.28, 0.135)) @ rot("Z", 24) @ rot("X", -6)
    b.put_on("waist", lathe([(0.0, -0.30), (0.048, -0.30), (0.055, -0.24), (0.064, 0.20), (0.070, 0.215), (0.060, 0.225), (0.050, 0.16), (0.0, 0.14)], 12), HIDE_, lean, wear=0.4)
    for y in (-0.16, 0.10):
        b.put_on("waist", lathe([(0.055, y - 0.014), (0.068, y - 0.010), (0.069, y + 0.010), (0.058, y + 0.014)], 12, cap=False), "#c09a4a:metal", lean)
    if not is_far():
        for i in range(7):
            a, r = i * 2.4, 0.010 + 0.0045 * i
            o = Vector((math.cos(a) * r, 0, math.sin(a) * r))
            top = 0.36 + 0.02 * (i % 3)
            b.put_on("waist", tube([o + Vector((0, 0.10, 0)), o + Vector((0, top, 0))], 0.0042, 5), WOOD, lean)
            b.put_on("waist", spike([(*(o + Vector((0, top - 0.10, 0))), 0.004), (*(o + Vector((0, top - 0.06, 0))), 0.016), (*(o + Vector((0, top, 0))), 0.012)], 3, rows=2), "#d6cfbd>#a33a2a:cloth", lean, wear=0.8 if i % 2 else 0.1)
    # (Its strap goes over his right shoulder and round his left side.)
    strap = [q(0.120, 0.300, 0.140), q(0.135, 0.470, 0.105), q(0.138, 0.535, 0.020)]
    for i in range(9):
        k = i / 8
        p = on_skin(t, q(lerp(0.120, -0.098, k), 0, 0)[0], q(0, lerp(0.455, 0.150, k), 0)[1])
        if abs(p.z) < 2:  # (it can miss him, right at his side)
            strap.append((p.x, p.y, p.z - 0.012))
    strap += [q(-0.135, 0.105, 0.0), q(-0.105, 0.100, 0.100)]
    b.put_on("waist", tube([p[:3] for p in spline(strap, 2)], 0.019, 6, flat=0.45), HIDE_, wear=0.2)
    bow = spline([(0.30, 0.62, 0.17, 0.007), (0.20, 0.50, 0.215, 0.013), (0.02, 0.27, 0.235, 0.017), (-0.17, 0.05, 0.225, 0.013), (-0.33, -0.08, 0.175, 0.007)], 4)
    b.put_on("waist", tube([q(*p[:3]) for p in bow], [p[3] * K for p in bow], 7), WOOD, wear=0.5)
    b.put_on("waist", tube([q(*bow[0][:3]), q(*bow[-1][:3])], 0.0022, 3), "#d8d0bc:plain")
    tail_of(b, COAT, HAIR, 110, (0.70, 0.98), seed=6)
    hooves(b, "#1c1714:plain", 1.05)
    return b


# ---- Spiders ----

LEG_Z = (-0.27, -0.10, 0.07, 0.23)
UPPER, LOWER = 0.66, 0.96


def spider():
    """An acromantula. Its middle is 0.55 m off the ground; its legs, hanging
    straight down here, are bent out to where they stand in the game."""
    b = Beast("spider", [
        ("body", None, 0, 0, 0),
        ("belly", "body", 0, 0.08, 0.34),
        *[(f"fang{n}", "body", s * 0.085, -0.03, -0.46) for n, s in SIDES],
        *[(f"feel{n}", "body", s * 0.17, -0.02, -0.42) for n, s in SIDES],
        *[row for i, z in enumerate(LEG_Z) for n, s in SIDES for row in ((f"leg{i}{n}", "body", s * 0.24, 0.0, z), (f"knee{i}{n}", f"leg{i}{n}", 0, -UPPER, 0))],
    ])
    HAIRY, SHELL = "coat>coat2:fur", "shell>coat:hide"
    c = Clay(0.013)
    c.ball((0, 0.03, -0.05), (0.275, 0.150, 0.350), "body", 0.05)
    c.ball((0, 0.10, -0.30), (0.165, 0.110, 0.170), "body", 0.07)
    c.rod([(0, 0.05, 0.25, 0.09), (0, 0.08, 0.40, 0.08)], "body", 0.05)
    for z in LEG_Z:
        c.ball((0.235, 0.0, z), (0.095, 0.080, 0.078), "body", 0.03)
    b.clay(c, HAIRY, 1900, blend=lambda p, n: np.clip(0.2 + 0.45 * rough(p, 0.12, 2) + 0.4 * step(0.02, 0.0, np.abs(np.abs(p[:, 0]) - 0.10 - 0.2 * (p[:, 2] + 0.3))) * step(0.4, 0.8, n[:, 1]), 0, 1), move=lambda p, n: 0.007 * bumps(p, 0.06, 2))
    a = Clay(0.016)
    a.ball((0, 0.20, 0.86), (0.400, 0.360, 0.500), "belly", 0.05)
    a.ball((0, 0.14, 0.45), (0.17, 0.15, 0.17), "belly", 0.10)
    a.rod([(0.05, 0.05, 1.28, 0.040), (0.06, 0.04, 1.42, 0.016)], "belly", 0.04)

    def marks(p, n):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        bars = step(0.35, 0.65, np.sin((z - 0.55 * x) * 24)) * step(0.02, 0.10, y) * step(0.30, 0.22, x) * step(0.45, 0.55, z)
        return np.clip(0.12 + 0.75 * bars + 0.35 * rough(p, 0.15, 4), 0, 1)

    b.clay(a, HAIRY, 1500, blend=marks, move=lambda p, n: 0.012 * bumps(p, 0.10, 2))
    lie = lambda p, n: np.stack([p[:, 0] * 0.6, 0 * p[:, 0] - 0.3, 0 * p[:, 0] + 1], axis=1)
    b.soft(fur(a, 520, lie, lambda p, n: 0 * p[:, 0] + 0.115, seed=2, wide=0.13, lift=0.75, blend=lambda p, n: np.clip(marks(p, n) + 0.1, 0, 1)), HAIRY, a)
    b.soft(fur(c, 300, lie, lambda p, n: 0 * p[:, 0] + 0.075, seed=3, wide=0.14, lift=0.85, where=lambda p, n: step(-0.3, 0.3, n[:, 1]) + 1e-7, blend=lambda p, n: 0.4 + 0.4 * rough(p, 0.1, 2)), HAIRY, c)
    # Eight eyes.
    for x, y, z, r in ((0.044, 0.150, -0.455, 0.036), (0.125, 0.140, -0.420, 0.024), (0.060, 0.215, -0.405, 0.022), (0.130, 0.195, -0.350, 0.019)):
        b.both("body", ball(r, seg=12, rings=8), "eyes:plain", move(x, y, z))
    # Pincers.
    f = Clay(0.010)
    f.rod([(0.080, 0.02, -0.42, 0.070), (0.090, -0.04, -0.52, 0.068), (0.088, -0.12, -0.56, 0.050)], "fangR", 0.03)
    b.clay(f, HAIRY, 420, blend=lambda p, n: 0.1 + 0.4 * rough(p, 0.08, 3), move=lambda p, n: 0.004 * bumps(p, 0.04, 2))
    b.both("fangR", spike(spline([(0.088, -0.125, -0.560, 0.040), (0.084, -0.215, -0.585, 0.028), (0.060, -0.300, -0.555, 0.014), (0.036, -0.345, -0.505, 0)], 3), 7, rows=9), "#0a0709>#3a1712:bone", wear=lambda p: step(-0.12, -0.34, p[:, 1]))
    b.both("feelR", tube([(0.17, -0.02, -0.40), (0.215, 0.03, -0.56), (0.205, -0.09, -0.70), (0.190, -0.24, -0.735)], [0.034, 0.032, 0.026, 0.012], 7), SHELL, wear=0.5)
    # Legs, in seven pieces like a spider's, stiff between hip and knee and
    # between knee and foot.
    rng = np.random.default_rng(5)
    for i, z in enumerate(LEG_Z):
        o = Vector((0.24, 0.0, z))
        up = [(0.02, 0.046), (0.10, 0.058), (0.30, 0.062), (0.52, 0.050), (0.63, 0.040), (UPPER, 0.046)]
        low = [(UPPER, 0.046), (UPPER + 0.09, 0.050), (UPPER + 0.30, 0.040), (UPPER + 0.42, 0.031), (UPPER + 0.47, 0.034), (UPPER + 0.75, 0.022), (UPPER + LOWER, 0.007)]
        for joint, line in ((f"leg{i}R", up), (f"knee{i}R", low)):
            b.both(joint, tube([(o.x, o.y - y, o.z) for y, _ in line], [r for _, r in line], 6 if is_far() else 9), SHELL, wear=lambda p: np.clip(0.35 + 0.55 * step(0.2, 0.7, np.sin(p[:, 1] * 19)) + 0.2 * bumps(p, 0.05, 3), 0, 1))
            if is_far():
                continue
            for _ in range(26):
                y = rng.uniform(line[0][0] + 0.03, line[-1][0] - 0.12)
                r = np.interp(y, [l[0] for l in line], [l[1] for l in line])
                g = rng.uniform(0, TAU)
                d = Vector((math.cos(g), 0, math.sin(g)))
                s_ = o + Vector((0, -y, 0)) + d * r * 0.85
                b.both(joint, spike([(*s_, 0.0052), (*(s_ + d * 0.060 + Vector((0, -0.055, 0))), 0)], 3, rows=1), HAIRY, wear=0.55)
    return b


# ---- Grawp ----

S = 2.75  # a giant's size against ours


def grawp():
    G = lambda *v: tuple(x * S for x in v)
    b = Beast("grawp", [
        ("body", None, 0, 0, 0),
        ("hips", "body", *G(0, -0.02, 0)),
        ("clothF", "hips", *G(0, 0.03, -0.16)),
        ("clothB", "hips", *G(0, 0.03, 0.16)),
        ("chest", "body", 0, 0, 0),
        ("head", "chest", *G(0, 0.640, -0.035)),
        *[row for n, s in SIDES for row in (
            (f"arm{n}", "chest", *G(s * 0.285, 0.445, 0)),
            (f"elbow{n}", f"arm{n}", *G(0, -0.34, 0)),
            (f"hand{n}", f"elbow{n}", *G(0, -0.34, 0)),
            (f"leg{n}", "hips", *G(s * 0.13, 0, 0)),
            (f"knee{n}", f"leg{n}", *G(0, -0.42, 0)),
            (f"foot{n}", f"knee{n}", *G(0, -0.38, 0)),
        )],
    ], smooth=66)
    b.small = 0.06
    b.extra["big"] = 2.4
    SKIN, HAIRY = "#a9805f>#74503a:face", "#2a1c13>#4a3524:hair"
    HIDE_, SEAM, DARK = "#6b4d31>#3c2a1b:hide", "#c3ab7c:cloth", "#1d140e:cloth"
    TROUSERS = "#5a5342>#322e25:cloth"
    ball_ = lambda c, at, r, *a, **k: c.ball(G(*at), G(*r), *a, **k)
    rod_ = lambda c, pts, *a, **k: c.rod([G(*p) for p in pts], *a, **k)

    # Barrel-chested, big-bellied, arms to his knees.
    c = Clay(0.026)
    ball_(c, (0, 0.33, 0.03), (0.235, 0.205, 0.165), "chest", 0.15)
    ball_(c, (0, 0.11, -0.025), (0.205, 0.180, 0.180), "chest", 0.15)
    rod_(c, [(0, 0.50, 0.05, 0.085), (0.13, 0.500, 0.035, 0.080), (0.26, 0.450, 0.005, 0.072)], "chest", 0.12)
    rod_(c, [(0, 0.48, 0.02, 0.105), (0, 0.585, -0.015, 0.095)], "chest", 0.10)
    ball_(c, (0, -0.03, 0.01), (0.185, 0.110, 0.155), "hips", 0.12)
    rod_(c, [(0.275, 0.430, 0, 0.082), (0.300, 0.330, 0, 0.078), (0.290, 0.190, 0, 0.060), (0.285, 0.105, 0, 0.060)], "armR", 0.09)
    rod_(c, [(0.285, 0.105, 0, 0.061), (0.290, 0.020, -0.005, 0.070), (0.285, -0.120, 0, 0.052), (0.285, -0.215, 0, 0.044)], "elbowR", 0.06)
    rod_(c, [(0.125, -0.03, 0, 0.105), (0.130, -0.22, 0, 0.088), (0.130, -0.42, 0, 0.066)], "legR", 0.09)
    rod_(c, [(0.130, -0.43, -0.004, 0.066), (0.130, -0.56, 0.016, 0.070), (0.130, -0.72, 0.006, 0.048), (0.130, -0.81, 0.004, 0.046)], "kneeR", 0.05)
    grubby = lambda p, n: np.clip(0.15 + 0.55 * rough(p, 0.45, 4) + 0.35 * step(-0.55 * S, -0.85 * S, p[:, 1]), 0, 1)
    hidden = lambda p, n: ((p[:, 1] > 0.02 * S) & (p[:, 1] < 0.40 * S) & (np.abs(p[:, 0]) < 0.19 * S)) | ((p[:, 1] < -0.04 * S) & (p[:, 1] > -0.44 * S) & (np.abs(p[:, 0]) < 0.24 * S))
    b.clay(c, SKIN, 3200, blend=grubby, move=lambda p, n: 0.012 * bumps(p, 0.16, 1) + 0.006 * bumps(p, 0.05, 3), drop=hidden)
    arms = lambda p, n: step(0.22 * S, 0.25 * S, np.abs(p[:, 0])) * step(0.36 * S, 0.1 * S, p[:, 1]) + 0.7 * step(-0.46 * S, -0.52 * S, p[:, 1]) + 1e-7
    b.soft(fur(c, 420, lambda p, n: np.stack([0 * p[:, 0], 0 * p[:, 0] - 1, 0 * p[:, 0] + 0.3], axis=1), lambda p, n: 0 * p[:, 0] + 0.10, seed=7, wide=0.10, lift=0.5, where=arms), HAIRY, c)
    claw(b, G(0.285, -0.235, 0), SKIN, "#5b4a36:plain", S * 1.42, curl=(0.22, 0.40, 0.34), thin=1.25, nails=0.010, tris=1300, wrist=0.024, bumpy=0.7, blend=lambda p, n: np.clip(0.3 + 0.5 * rough(p, 0.2, 6), 0, 1))
    foot = Clay(0.022)
    rod_(foot, [(0.130, -0.780, 0.004, 0.046), (0.130, -0.845, 0.012, 0.050)], "footR", 0.05)
    rod_(foot, [(0.130, -0.850, 0.030, 0.045), (0.134, -0.862, -0.060, 0.040), (0.138, -0.868, -0.130, 0.032)], "footR", 0.05, 1.4)
    for i in range(5):
        x, far_ = 0.092 + i * 0.0225, (0.205, 0.206, 0.196, 0.184, 0.168)[i]
        rod_(foot, [(x, -0.876, -far_ + 0.06, 0.0165), (x, -0.876, -far_, 0.0205 if i == 0 else 0.0150)], "footR", 0.02)
        b.both("footR", ball(*G(0.0125, 0.006, 0.010), 7, 4), "#5b4a36:plain", move(*G(x, -0.864, -far_ - 0.012)))
    b.clay(foot, SKIN, 700, blend=lambda p, n: np.clip(0.55 + 0.4 * rough(p, 0.2, 2), 0, 1), move=lambda p, n: 0.006 * bumps(p, 0.06, 1))

    # His head: like a boulder with ears. (Ours, pushed about.)
    at = Matrix.Translation(G(0, 0.735, -0.055)) @ Matrix.Diagonal((1.42 * S, 1.22 * S, 1.36 * S, 1))

    def lout(bm):
        """A nose like a potato, a heavy brow and jaw, everything a bit crooked."""
        for v in bm.verts:
            p = v.co
            nose = math.exp(-((p.x / 0.030) ** 2) - ((p.y + 0.040) / 0.030) ** 2) * smooth((-0.10 - p.z) / 0.03)
            p.x *= 1 + 0.65 * nose
            p.z -= 0.012 * nose
            p.y -= 0.006 * nose
            jaw = smooth((-0.055 - p.y) / 0.05) * smooth((0.02 - p.z) / 0.05) * smooth((p.y + 0.20) / 0.05)
            p.x *= 1 + 0.17 * jaw
            p.z -= 0.012 * jaw
            brow = math.exp(-(((p.y - 0.038) / 0.017) ** 2)) * smooth((-0.07 - p.z) / 0.03)
            p.z -= 0.010 * brow
            top = smooth((p.y - 0.05) / 0.08)
            p.y -= 0.018 * top
            p.y += 0.055 * p.x * smooth((-0.03 - p.y) / 0.05)
            d = noise.noise(p * 26) * 0.0022 + noise.noise(p * 60) * 0.0009
            p += p.normalized() * d
        return bm

    colors = {"skin": "#a9805f>#74503a", "hair": "#2a1c13", "#f3eee2": "#c9b67c", "#eee8da": "#bda968"}
    face = people.head("smile")
    lout(face.bm)
    dress(b, "head", face, at, colors)
    # Teeth like a row of old bricks.
    if not is_far():
        for i, (x, tall, z, up) in enumerate(((-0.018, 0.017, -0.1500, 1), (0.007, 0.021, -0.1545, 1), (0.024, 0.015, -0.1480, -1), (-0.005, 0.016, -0.1525, -1))):
            y = -0.101 + 0.055 * x
            b.put_on("head", cube(0.0115, tall, 0.007, 0.002), "#d2bf86>#8f7a45:bone", at @ move(x, y + up * -0.004, z - 0.0035) @ rot("Z", (i * 37) % 17 - 8), wear=0.3)
    eyeballs(b, at, "#ded3b8", "#6a5a2c", 1.05)
    for s in (1, -1):
        e = heads.eye(s)
        dress(b, "head", people.lid(s), at @ Matrix.Translation(e) @ Matrix.Rotation(-0.46 * heads.SHUT, 4, "X") @ Matrix.Translation(-e), colors)
    curls = hair.curly()
    for v in curls.bm.verts:
        v.co.y -= 0.018 * smooth((v.co.y - 0.05) / 0.08)
    dress(b, "head", curls, at, {"hair": "#2a1c13>#4a3524"})

    # What he wears: hides sewn together, trousers that were a tent once.
    t = Clay(0.028)
    ball_(t, (0, 0.33, 0.03), (0.257, 0.222, 0.187), "chest", 0.15)
    ball_(t, (0, 0.11, -0.025), (0.226, 0.195, 0.202), "chest", 0.15)
    rod_(t, [(0, 0.505, 0.05, 0.096), (0.13, 0.505, 0.035, 0.096), (0.235, 0.462, 0.010, 0.092)], "chest", 0.12)
    rod_(t, [(0, 0.02, 0.0, 0.205), (0, -0.10, 0.0, 0.215)], "hips", 0.15, 0.86, (0, 0, 1))
    wob = lambda p: 0.07 * bumps(p * np.array([1, 0.4, 1], np.float32), 0.30, 5) + 0.04 * bumps(p, 0.12, 8)

    def ragged(p):
        x, y, z = p.T
        hem = y + 0.145 * S + wob(p)
        neck = np.sqrt(x * x + (y - 0.62 * S) ** 2 + (z + 0.05 * S) ** 2) - 0.165 * S - 0.4 * wob(p)
        arm = 0.262 * S - np.abs(x) + 0.5 * wob(p)
        return np.minimum.reduce([hem, neck, arm])

    patches = lambda p, n: np.clip(0.2 + 0.8 * cells(p * np.array([1, 1, 1.6], np.float32), 0.62, 3)[1] * 0.8 + 0.3 * rough(p, 0.2, 2), 0, 1)
    seams = lambda p, n: 0.020 * bumps(p, 0.22, 11) - 0.022 * step(0.10, 0.0, cells(p * np.array([1, 1, 1.6], np.float32), 0.62, 3)[0])
    b.clay(t, HIDE_, 2600, cut=ragged, inside=DARK, move=seams, blend=patches)
    b.soft(fur(t, 420, lambda p, n: np.stack([p[:, 0] * 0.4, 0 * p[:, 0] - 1, 0 * p[:, 0]], axis=1), lambda p, n: 0 * p[:, 0] + 0.17, seed=5, wide=0.25, lift=0.3, where=lambda p, n: step(0.40 * S, 0.46 * S, p[:, 1]) * step(0.255 * S, 0.24 * S, np.abs(p[:, 0])) * step(0.10, 0.18, np.sqrt(p[:, 0] ** 2 + (p[:, 1] - 0.62 * S) ** 2 + (p[:, 2] + 0.05 * S) ** 2) - 0.10 * S) + 1e-7, blend=lambda p, n: 0.5 + 0.5 * rough(p, 0.2, 2)), "#7d6243>#40301f:fur", t)
    l = Clay(0.028)
    rod_(l, [(0, 0.02, 0.0, 0.190), (0, -0.06, 0.0, 0.195)], "hips", 0.12, 0.84, (0, 0, 1))
    rod_(l, [(0.125, -0.06, 0.0, 0.122), (0.134, -0.24, 0.0, 0.110), (0.132, -0.43, 0.0, 0.096)], "legR", 0.07)
    rod_(l, [(0.132, -0.43, 0.0, 0.096), (0.132, -0.60, 0.008, 0.096), (0.132, -0.70, 0.010, 0.100)], "kneeR", 0.06)
    b.clay(l, TROUSERS, 1500, cut=lambda p: np.minimum(p[:, 1] + 0.62 * S + 1.3 * wob(p), 0.0 * S - p[:, 1] + 0.05), inside=DARK, move=lambda p, n: 0.022 * bumps(p, 0.24, 14) + 0.012 * bumps(p * np.array([1, 2.2, 1], np.float32), 0.13, 15), blend=lambda p, n: np.clip(0.25 + 0.6 * rough(p, 0.4, 8) + 0.4 * step(-0.35 * S, -0.6 * S, p[:, 1]), 0, 1))
    # A ship's rope for a belt.
    ring = [G(math.sin(a) * 0.222, -0.005 + 0.008 * math.sin(2 * a + 1), -0.012 + math.cos(a) * 0.200) for a in (TAU * i / 30 for i in range(31))]
    b.put_on("hips", tube(ring, 0.018 * S, 7, caps=False), "#a08656:cloth")
    b.put_on("hips", ball(*G(0.030, 0.027, 0.024), 9, 6), "#a08656:cloth", move(*G(0.04, -0.005, -0.218)))
    for dx, l_ in ((0.055, 0.17), (0.025, 0.12)):
        b.put_on("clothF", tube([G(0.04, -0.010, -0.222), G(0.04 + dx * 0.6, -0.06, -0.240), G(0.04 + dx * 0.7, -0.01 - l_, -0.236)], [0.013 * S, 0.013 * S, 0.019 * S], 6), "#a08656:cloth")
    return b


# ---- What stands and lies in the forest ----


def snag(name, seed, h=8.0, thick=0.42, arms=7):
    """A dead tree: a twisted trunk and bare, clawing branches."""
    r = Rand(seed)
    p = Piece(name, smooth=60)
    lean = Vector((r(-0.6, 0.6), 0, r(-0.6, 0.6)))
    line = [Vector((0, -0.4, 0)), Vector((0, 0.4, 0)), Vector((lean.x * 0.2 + r(-0.15, 0.15), h * 0.3, lean.z * 0.2 + r(-0.15, 0.15))), Vector((lean.x * 0.7, h * 0.6, lean.z * 0.6)), Vector((lean.x * 0.9 + r(-0.3, 0.3), h, lean.z))]
    limb(p, line, [thick * 1.45, thick, thick * 0.72, thick * 0.42, 0.03], 10, 0.35, seed)
    for i in range(6):
        a = TAU * (i + r(-0.25, 0.25)) / 6
        d = Vector((math.cos(a), 0, math.sin(a)))
        limb(p, [d * thick * 0.3 + Vector((0, 0.9, 0)), d * thick * 1.2 + Vector((0, 0.28, 0)), d * thick * 2.7 + Vector((0, 0.02, 0)), d * thick * 3.8 + Vector((0, -0.25, 0))], [thick * 0.5, thick * 0.42, thick * 0.22, 0.03], 6, 0.2, i)
    for i in range(arms):
        t = lerp(0.32, 0.92, i / max(1, arms - 1))
        k = min(3, int(t * 4))
        root = line[1].lerp(line[2], (t - 0.05) / 0.25) if t < 0.3 else line[2].lerp(line[3], (t - 0.3) / 0.3) if t < 0.6 else line[3].lerp(line[4], (t - 0.6) / 0.4)
        a = i * 2.4 + r(-0.4, 0.4)
        d = Vector((math.cos(a), 0, math.sin(a)))
        l = h * lerp(0.42, 0.16, t) * r(0.8, 1.2)
        rad = thick * lerp(0.42, 0.14, t)
        q1 = root + d * l * 0.4 + Vector((0, l * 0.22, 0))
        q2 = root + d * l * 0.8 + Vector((r(-0.2, 0.2), l * r(0.0, 0.4), r(-0.2, 0.2)))
        q3 = q2 + d * l * 0.35 + Vector((0, l * r(-0.35, 0.15), 0))
        limb(p, [root, q1, q2, q3], [rad, rad * 0.65, rad * 0.35, 0.012], 5, 0.2, i + 9)
        if not is_far():
            for s in (-1, 1):
                side = Vector((-d.z, 0, d.x)) * s
                q4 = q1.lerp(q2, r(0.2, 0.8))
                limb(p, [q4, q4 + side * l * 0.18 + Vector((0, l * 0.1, 0)), q4 + side * l * 0.30 + d * l * 0.12 + Vector((0, -l * r(0.0, 0.2), 0))], [rad * 0.35, rad * 0.2, 0.008], 4, 0.1, i * 3 + s)
    return p


def old_tree(name, seed, h=13.0, thick=0.62, spread=4.4):
    """What the forest is made of: a great crooked trunk, bare for a long way
    up, and a dark roof of leaves."""
    r = Rand(seed)
    p = Piece(name, smooth=60)
    lean = Vector((r(-0.7, 0.7), 0, r(-0.7, 0.7)))
    fork = h * 0.52
    line = [Vector((0, -0.5, 0)), Vector((0, 0.5, 0)), Vector((lean.x * 0.5 + r(-0.25, 0.25), fork * 0.55, lean.z * 0.5 + r(-0.25, 0.25))), Vector((lean.x, fork, lean.z)), Vector((lean.x * 1.3, h * 0.80, lean.z * 1.3))]
    limb(p, line, [thick * 1.5, thick, thick * 0.74, thick * 0.60, 0.10], 11, 0.4, seed)
    for i in range(7):
        a = TAU * (i + r(-0.3, 0.3)) / 7
        d = Vector((math.cos(a), 0, math.sin(a)))
        k = r(0.8, 1.3)
        limb(p, [d * thick * 0.35 + Vector((0, 1.25 * k, 0)), d * thick * 1.15 + Vector((0, 0.36, 0)), d * thick * 2.4 * k + Vector((0, 0.05, 0)), d * thick * 3.6 * k + Vector((0, -0.35, 0))], [thick * 0.48, thick * 0.44, thick * 0.24, 0.04], 6, 0.25, i)
    balls = []
    n = 7
    for i in range(n):
        a = TAU * i / n + r(-0.3, 0.3)
        out_ = spread * r(0.50, 0.78)
        c = Vector((lean.x * 1.2 + math.cos(a) * out_, h * (0.70 + 0.10 * (i % 2)) + r(-0.4, 0.4), lean.z * 1.2 + math.sin(a) * out_))
        k = spread * r(0.42, 0.54)
        balls.append((tuple(c), (k, k * r(0.50, 0.62), k)))
        root = line[3] + Vector((0, h * 0.05 * (i % 3) - 0.3, 0))
        limb(p, [root, root.lerp(c, 0.5) + Vector((0, 0.35, 0)), c], [thick * 0.36, thick * 0.22, 0.05], 6, 0.2, i)
    balls.append(((lean.x * 1.3, h * 0.88, lean.z * 1.3), (spread * 0.60, spread * 0.36, spread * 0.60)))
    foliage(p, balls, r, per=5.5, size=0.80, wide=0.33, core=0.82, bright=-0.05)
    # Moss on its north side and beards of lichen from its boughs.
    return p


def fir(name, seed, h=17.0):
    """A great fir, bare below: a mast with dark boughs at the top."""
    from nature import pine

    return pine(name, seed, h, 3.1, 13, 0.40, 0.42)


def log(name, seed, l=6.0, thick=0.42):
    """A fallen trunk, mossy on top, hollow at one end (it lies along x)."""
    r = Rand(seed)
    p = Piece(name, smooth=60)
    limb(p, [(-l / 2, thick * 0.62, 0), (-l * 0.15, thick * 0.70, r(-0.15, 0.15)), (l * 0.2, thick * 0.66, r(-0.15, 0.15)), (l / 2, thick * 0.60, 0)], [thick, thick * 0.94, thick * 0.86, thick * 0.72], 12, 0.35, seed)
    for s, k in ((-1, 1.0), (1, 0.72)):
        end = lathe([(thick * k * 0.99, 0.02), (thick * k * 0.72, 0.03), (thick * k * 0.62, -0.30), (0, -0.34)], 12, cap=False)
        p.add(end, "#8a6a48:grain", move(s * l / 2, thick * (0.62 if s < 0 else 0.60), 0) @ rot("Z", -90 * s))
    for i in range(4):
        x, a = r(-l * 0.4, l * 0.4), r(0.3, 2.8)
        d = Vector((r(-0.2, 0.2), math.sin(a), math.cos(a)))
        o = Vector((x, thick * 0.65, 0)) + d * thick * 0.6
        limb(p, [o, o + d * 0.45, o + d * r(0.7, 1.3) + Vector((0.2, 0, 0))], [0.11, 0.08, 0.02], 5, 0.15, i)
    m = grid_moss(l, thick, seed)
    p.add(m, "#5d7a3a:leaf")
    return p


def grid_moss(l, thick, seed):
    """A blanket of moss over the top of a log."""
    bm = new()
    nx, na = (8, 4) if is_far() else (22, 8)
    verts = []
    for i in range(nx + 1):
        x = lerp(-l * 0.47, l * 0.44, i / nx)
        r = thick * lerp(1.02, 0.80, i / nx)
        w = 1.0 + 0.5 * noise.noise(Vector((x * 0.9, seed, 0)))
        for j in range(na + 1):
            a = lerp(-1, 1, j / na) * w
            lift = 0.055 * (1 - abs(lerp(-1, 1, j / na)) ** 3) - 0.05 * (abs(lerp(-1, 1, j / na)) ** 6) + 0.03 * noise.noise(Vector((x * 3, a * 3, seed)))
            verts.append((x, thick * 0.66 + math.cos(a) * (r + lift), math.sin(a) * (r + lift)))
    faces(bm, verts, [(i * (na + 1) + j, i * (na + 1) + j + 1, (i + 1) * (na + 1) + j + 1, (i + 1) * (na + 1) + j) for i in range(nx) for j in range(na)])
    bm.normal_update()
    if sum(f.normal.y for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return bm


def standing_stone(name, seed, h=2.6):
    """One of the centaurs' stones, with a star chart cut in it."""
    r = Rand(seed)
    p = Piece(name, smooth=36)
    rings = []
    for y, w, d in ((-0.4, 0.62, 0.36), (0.3, 0.60, 0.34), (h * 0.5, 0.52, 0.30), (h * 0.85, 0.44, 0.25), (h, 0.26, 0.15)):
        rings.append([(math.cos(TAU * i / 9) * w * r(0.88, 1.08), y + r(-0.05, 0.05), math.sin(TAU * i / 9) * d * r(0.9, 1.05)) for i in range(9)])
    bm = fix_normals(loft(rings))
    subdivide(bm, 1)
    displace(bm, lambda co, n: 0.05 * noise.noise(co * 2.2 + Vector((seed, 0, 0))))
    p.add(bm, "#7f7c88:rock")
    if not is_far():
        for i in range(7):
            x, y = r(-0.26, 0.26), h * r(0.3, 0.8)
            p.add(ball(0.030, 0.030, 0.012, 6, 4), "#cfe6ff:plain+glow", move(x, y, 0.300 - 0.05 * y / h - 0.35 * x * x))
    return p


def web(name, seed, r0=1.6, spokes=13, turns=9):
    """An orb web between two trees (it hangs in the plane z = 0, around 0)."""
    r = Rand(seed)
    p = Piece(name, on=None, smooth=80)
    THREAD = "#c9d0dc:plain"
    n = 9 if is_far() else spokes
    ends = []
    for i in range(n):
        a = TAU * (i + r(-0.2, 0.2)) / n
        k = r0 * r(0.85, 1.35)
        ends.append((a, k))
    w = 0.010 if is_far() else 0.0042
    at = lambda a, k, sag=0.0: Vector((math.cos(a) * k, math.sin(a) * k - sag, 0.05 * math.sin(a * 2 + seed)))
    for a, k in ends:
        p.add(tube([at(a, 0), at(a, k)], w, 3, caps=False), THREAD)
    for t in range(1, (4 if is_far() else turns) + 1):
        for i in range(n):
            if r() < 0.07:
                continue  # (torn)
            (a, k), (b_, m) = ends[i], ends[(i + 1) % n]
            if i == n - 1:
                b_ += TAU
            f0, f1 = (t + i / n) / (turns + 1.4) if not is_far() else t / 5, (t + (i + 1) / n) / (turns + 1.4) if not is_far() else t / 5
            q0, q1 = at(a, k * f0), at(b_, m * f1)
            mid = q0.lerp(q1, 0.5) * 0.965 + Vector((0, -0.02 * f0 * r0, 0))
            p.add(tube([q0, mid, q1], w * 0.8, 3, caps=False), THREAD)
    return p


def drape(name, seed, w=3.0, h=2.4):
    """Old cobweb hanging in sheets from a bough (from y = 0 down)."""
    r = Rand(seed)
    p = Piece(name, on=None, smooth=80)
    for k in range(5):
        x = lerp(-w / 2, w / 2, (k + 0.5) / 5) + r(-0.2, 0.2)
        l, ww = h * r(0.4, 1.0), r(0.25, 0.6)
        rows = 4 if is_far() else 8
        verts, polys = [], []
        for j in range(rows + 1):
            t = j / rows
            half = ww * (1 - t) ** 0.7 * 0.5 + 0.012
            z = 0.12 * math.sin(t * 5 + k)
            verts += [(x - half, -l * t, z), (x + half * r(0.7, 1.0), -l * t, z + 0.04)]
        polys = [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(rows)]
        polys += [q[::-1] for q in polys]
        bm = new()
        faces(bm, verts + verts, polys[:rows] + [tuple(i + len(verts) for i in q) for q in polys[rows:]])
        p.add(bm, "#b9c0cc:cloth")
    return p


def cocoon(name, seed, h=1.7, k=1.0):
    """Somebody's dinner, wrapped up and hung from y = 0."""
    p = Piece(name, on=None, smooth=70)
    p.add(tube([(0, 0, 0), (0.01, -0.7, 0)], 0.012, 5, caps=False), "#c9d0dc:plain")
    bm = lathe([(0.0, -0.62), (0.10 * k, -0.68), (0.20 * k, -0.86), (0.27 * k, -1.15), (0.25 * k, -1.5), (0.16 * k, -0.7 - h * 0.75), (0.0, -0.75 - h * 0.78)][::-1], 14)
    subdivide(bm, 1)
    displace(bm, lambda co, n: 0.045 * noise.noise(co * 4 + Vector((seed, 0, 0))) + 0.012 * math.sin(co.y * 46 + math.atan2(co.z, co.x) * 2))
    p.add(fix_normals(bm), "#d4d8de:cloth")
    return p


def eggs(name, seed, n=11):
    """A clutch of eggs in silk."""
    r = Rand(seed)
    p = Piece(name, smooth=70)
    for i in range(n):
        a, k = i * 2.4, 0.16 * math.sqrt(i)
        s = r(0.16, 0.25)
        p.add(ball(s * 0.86, s * 1.1, s * 0.86, 12, 8), "#dcdccb:plain", move(math.cos(a) * k, s * 0.85 + 0.12 * (i < 3), math.sin(a) * k) @ rot("Z", r(-20, 20)))
    bm = lathe([(1.0, 0.0), (0.75, 0.06), (0.5, 0.16), (0.0, 0.10)], 16, cap=False)
    displace(bm, lambda co, nn: 0.06 * noise.noise(co * 3 + Vector((seed, 0, 0))))
    p.add(bm, "#b9c0cc:cloth")
    return p


def shroom(name, seed):
    """A clump of toadstools that shine in the dark."""
    r = Rand(seed)
    p = Piece(name, smooth=60)
    for i in range(6):
        a, k = i * 2.4, 0.09 * math.sqrt(i) * 1.6
        h, w = r(0.12, 0.34), r(0.06, 0.13)
        at = move(math.cos(a) * k, 0, math.sin(a) * k) @ rot("X", r(-12, 12)) @ rot("Z", r(-12, 12))
        p.add(lathe([(0.020, -0.02), (0.014, h * 0.6), (0.016, h)], 7, cap=False), "#9fc8c0:plain", at)
        p.add(lathe([(0.012, h - 0.012), (w * 0.9, h - 0.018), (w, h + 0.004), (w * 0.72, h + w * 0.45), (0, h + w * 0.62)], 11, cap=False), "accent:plain+glow", at)
    return p


def make():
    yield unicorn(), 0.3, 28
    yield deer(True), 0.3, 28
    yield deer(False), 0.3, 28
    yield thestral(), 0.3, 28
    yield hippogriff(), 0.3, 28
    yield centaur(False), 0.3, 28
    yield centaur(True), 0.3, 28
    yield spider(), 0.25, 28
    yield grawp(), 0.7, 28
    for i, (h, k, s) in enumerate(((13.5, 0.62, 4.6), (15.5, 0.72, 5.0), (12.0, 0.55, 4.2))):
        yield old_tree(f"oldTree{i + 1}", 201 + i * 7, h, k, s), 1.6, 14
    for i in range(2):
        yield fir(f"fir{i + 1}", 231 + i * 5, (17.0, 14.5)[i]), 1.4, 14
    for i, (h, k) in enumerate(((8.5, 0.42), (6.2, 0.34), (10.5, 0.50))):
        yield snag(f"snag{i + 1}", 241 + i * 5, h, k), 1.0, 14
    yield log("log1", 261), 0.6, 20
    yield log("log2", 267, 4.2, 0.30), 0.6, 20
    yield standing_stone("starStone1", 271), 0.7, 20
    yield standing_stone("starStone2", 277, 2.0), 0.7, 20
    for i in range(2):
        yield web(f"web{i + 1}", 281 + i * 3, 1.6 + 0.5 * i), 0.1, 0
    yield drape("drape", 291), 0.1, 0
    yield cocoon("cocoon1", 295), 0.3, 16
    yield cocoon("cocoon2", 297, 2.3, 1.35), 0.3, 16
    yield eggs("eggs", 301), 0.4, 20
    yield shroom("glowcaps", 305), 0.2, 16


if __name__ == "__main__":
    pack.build(make, sys.argv[-1])
