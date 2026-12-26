# The Warden's Vault: the Hollow Magister and the hearts of the briar (both on
# joints: client motion/fliers.ts and motion/statues.ts), and the doors between
# its rooms. Run by build.sh.
# (Where it all goes: shared/src/levels/vault.ts and vaultRules.ts.)

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import pack
from lib.body import grid
from lib.clay import *
from lib.shapes import *
from monsters import SIDES, claw, flame, gem, hoop, on_arm, shroud, skirts, sleeve, veil

BRASS, OLD, COPPER = "#e0a544:metal", "#8a5a2a:metal", "#4c9a86:metal"
EMBER, GREEN, HOT = "#ff7a2a:plain+glow", "#35e070:plain+glow", "#e2ffc0:plain+glow"


# The Magister's mask breaks into these (degrees, from +y toward +x): in the order they fall. A cheek,
# the brow, the mouth, one eye; the other eye and the nose hold out longest.
SHARDS = [(208, 252), (-22, 50), (124, 208), (50, 124), (252, 338)]
JAG = [0, 9, -7, 11, -4, 8, -10, 5] # the edges aren't straight


def shard(a):
    return next(i for i, (lo, hi) in enumerate(SHARDS) if (a - lo) % 360 < hi - lo)


def broken(face, i):
    """The part of the mask (a lathe) that's in this piece."""
    bm = face.copy()
    def where(q):
        c = q.calc_center_median()
        far = math.hypot(c.x, c.z)
        return shard(math.degrees(math.atan2(c.x, c.z)) - JAG[int(far * 25) % len(JAG)])
    bmesh.ops.delete(bm, geom=[q for q in bm.faces if where(q) != i], context="FACES")
    return bm


def magister():
    """A scholar's robe, a sun of brass for a face, and nobody behind it: only
    a cold green fire. The mask is in five pieces (SHARDS), which fall off one
    by one: client bosses/Mask.ts. Heights are from his middle, 2.9 m up; he looks toward -z."""
    b = Beast("magister", [
        ("body", None, 0, 0, 0),
        ("chest", "body", 0, 0.5, 0),
        ("head", "chest", 0, 1.15, 0),
        ("fire", "head", 0, 0.37, -0.10),
        ("mask", "head", 0, 0.42, -0.30),
        *[(f"shard{i}", "mask", math.sin(math.radians(a + b) / 2) * 0.2, math.cos(math.radians(a + b) / 2) * 0.2, -0.05) for i, (a, b) in enumerate(SHARDS)],
        ("ring", "chest", 0, 1.55, 0.12),
        *[row for n, s in SIDES for row in (
            (f"arm{n}", "chest", s * 0.66, 0.72, 0),
            (f"elbow{n}", f"arm{n}", 0, -0.72, 0),
            (f"hand{n}", f"elbow{n}", 0, -0.72, 0),
        )],
    ], smooth=62)
    b.small = 0.05
    b.extra["big"] = 3.0
    b.extra["edge"] = "#35e070"
    ROBE, INNER, CLOTH, INSIDE = "#6a2620:shroud", "#2c1210:shroud", "#7a2c22>#241012:cloth", "#120808:cloth"
    worn = lambda p: 0.2 + 0.4 * bumps(p, 0.14, 6)
    way = lambda p: np.arctan2(p[:, 0], p[:, 2])
    # A tall, narrow coat with a deep hood.
    c = Clay(0.024)
    c.ball((0, 2.06, 0.06), (0.43, 0.52, 0.45), "head", 0.10)
    c.rod([(0, 1.62, 0.10, 0.31), (0, 1.36, 0.07, 0.36)], "chest", 0.12)
    c.rod([(0, 1.30, 0.05, 0.27), (0.36, 1.28, 0.02, 0.24), (0.64, 1.22, 0.0, 0.20)], "chest", 0.13)
    c.rod([(0, 1.2, 0.02, 0.38), (0, 0.5, 0.0, 0.34), (0, 0.0, 0.0, 0.36)], "chest", 0.12)
    c.ball((0, 2.04, -0.40), (0.33, 0.42, 0.55), None, 0.04, dig=True)
    b.clay(c, CLOTH, 2600, move=lambda p, n: 0.018 * step(1.6, 0.9, p[:, 1]) * np.sin(way(p) * 12 + 2.5 * bumps(p, 0.45, 2)) + 0.02 * bumps(p * np.array([1.0, 0.45, 1.0], np.float32), 0.16, 3),
           blend=lambda p, n: np.clip(0.2 + 0.5 * rough(p, 0.35, 1) + 0.4 * step(0.8, 0.2, p[:, 1]), 0, 1),
           tone=lambda p, n: -0.95 * step(1.0, 0.84, np.sqrt((p[:, 0] / 0.33) ** 2 + ((p[:, 1] - 2.04) / 0.42) ** 2)) * step(-0.30, -0.2, p[:, 2]))
    # What's in the hood: a fire, bigger than you'd see past the mask.
    flame(b, "fire", (0, 2.02, -0.10), 0.17, "#f0ffd8", "#2fe06a", 9, 3, rise=0.9, twist=0.25)
    # The mask: a sun, a calm face, closed eyes.
    o = b.at["mask"]
    front = move(o.x, o.y, o.z - 0.02) @ rot("X", -90)  # (a lathe's top looks forward)
    face = lathe([(0.0, 0.10), (0.06, 0.099), (0.12, 0.095), (0.17, 0.08), (0.22, 0.06), (0.255, 0.032), (0.29, 0.0), (0.33, 0.012), (0.35, 0.0), (0.33, -0.02), (0.27, -0.03), (0.13, 0.02), (0.0, 0.05)], 30, cap=False)
    for i in range(len(SHARDS)):
        b.put_on(f"shard{i}", broken(face, i), BRASS, front, wear=worn)
    # (x, y: from its middle.)
    on = lambda x, y: f"shard{shard(math.degrees(math.atan2(x, y)))}"
    for i in range(16):
        a = TAU * i / 16
        long, w = (0.34, 0.052) if i % 2 == 0 else (0.20, 0.036)
        ray = prism([(-w, 0), (w, 0), (w * 0.55, long * 0.55), (0, long), (-w * 0.55, long * 0.55)], -0.014, 0.014, bevel=0.006)
        b.put_on(on(-math.sin(a), math.cos(a)), ray, BRASS if i % 2 == 0 else OLD, move(o.x, o.y, o.z - 0.02) @ rot("Z", math.degrees(a)) @ move(0, 0.325, 0), wear=worn)
    f = lambda x, y, d: (o.x + x, o.y + y, o.z - 0.02 - d)
    b.put_on("shard4", spike([(*f(0, 0.06, 0.092), 0.012), (*f(0, -0.02, 0.112), 0.022), (*f(0, -0.065, 0.118), 0.026), (*f(0, -0.085, 0.09), 0)], 7, rows=5), BRASS, wear=0.15)
    for s in (1, -1):
        b.put_on(on(s, 0.3), tube([f(s * 0.045, 0.085, 0.092), f(s * 0.09, 0.105, 0.084), f(s * 0.15, 0.085, 0.066)], 0.011, 5), OLD, wear=0.3)
        b.put_on(on(s, 0.3), tube([f(s * 0.045, 0.045, 0.094), f(s * 0.09, 0.028, 0.088), f(s * 0.145, 0.045, 0.07)], 0.013, 5), HOT)
    b.put_on("shard2", tube([f(-0.07, -0.135, 0.078), f(0, -0.125, 0.092), f(0.07, -0.135, 0.078)], 0.012, 5), HOT)
    # Where it will break, the light comes through already.
    for i, (a, _) in enumerate(SHARDS):
        line = [(math.sin(t) * q, math.cos(t) * q) for q in (0.07, 0.11, 0.15, 0.19, 0.23) for t in (math.radians(a + JAG[int(q * 25) % len(JAG)]),)]
        b.put_on(f"shard{i}", tube([f(x, y, 0.095 - 0.7 * (x * x + y * y)) for x, y in line], 0.006, 4), GREEN)
    # A collar of brass leaves, and a chain of office.
    for i in range(13):
        a = lerp(-2.2, 2.2, i / 12)
        x, z = math.sin(a) * 0.42, 0.08 + math.cos(a) * 0.34
        up = 0.52 + 0.20 * math.cos(a * 0.8)
        b.put_on("chest", spike([(x * 0.86, 1.40, z * 0.9, 0.055), (x * 1.18, 1.40 + up * 0.5, z * 1.15, 0.075), (x * 1.36, 1.40 + up, z * 1.32, 0)], 5, 0.35, rows=5), BRASS if i % 2 else OLD, wear=worn)
    chain = [Vector((math.sin(a) * 0.44, 1.18 - 0.42 * max(0.0, -math.cos(a)) ** 1.5, 0.03 + math.cos(a) * 0.375 - 0.05 * max(0.0, -math.cos(a)))) for a in (TAU * i / 28 for i in range(29))]
    b.put_on("chest", tube(chain, 0.026, 5), BRASS, wear=worn)
    b.put_on("chest", hoop(0, 0.13, 0.024, n=20), BRASS, move(0, 0.66, -0.44) @ rot("X", 82), wear=0.2)
    gem(b, "chest", (0, 0.66, -0.45), 0.062, GREEN, 1.0, 8, rot("X", 90))
    for y in (0.36, 0.14):
        b.put_on("chest", ball(0.036, seg=9, rings=6), BRASS, move(0, y, -0.375), wear=0.2)
    # Sleeves, and hands of soot with embers in them.
    for n, s in SIDES:
        b.hang(shroud(30, 11, sleeve(s, 0.66, 1.26, 0.74, 1.22, 0.205, 0.34, 0.80, seed=s + 1), (0.0, 0.7)), ROBE, on_arm(n, 1.22, 0.72))
        b.put_on(f"arm{n}", lathe([(0.27, -0.10), (0.285, -0.08), (0.25, 0.05), (0.15, 0.13), (0.0, 0.16)], 18, sz=0.92, cap=False), OLD, move(s * 0.68, 1.27, 0) @ rot("Z", -s * 18), wear=worn)
        b.put_on(f"arm{n}", hoop(-0.09, 0.282, 0.02, 1.0, 0.92, 22), BRASS, move(s * 0.68, 1.27, 0) @ rot("Z", -s * 18), wear=0.2)
    h = b.at["handR"]
    claw(b, (h.x, h.y + 0.05, h.z), "#4a3a38>#1a1012:hide", "#0e0808:plain", 3.3, curl=(0.16, 0.3, 0.32), spread=1.2, long=1.45, thin=0.72, nails=0.03, tris=900, blend=lambda p, n: np.clip(0.35 + 0.5 * rough(p, 0.12, 4), 0, 1))
    for n, s in SIDES:
        x, y, z = b.at[f"hand{n}"]
        flame(b, f"hand{n}", (x - s * 0.15, y - 0.30, z - 0.06), 0.095, "#f0ffd8", "#2fe06a", 7, 6 + s, rise=0.9, twist=0.3)
    # The robe below: the outer one, its hem burnt; the inner one dark.
    b.put_on("body", hoop(0.10, 0.375, 0.035, n=26), BRASS, wear=worn)
    how = veil(b, 0.20, 3.0, 0.38, 1.05)
    b.hang(shroud(64, 14, skirts(0.20, 2.75, 0.38, 1.12, 10, 0.11, 0.9), (0.0, 0.93)), ROBE, how)
    b.hang(shroud(42, 11, skirts(0.18, 2.95, 0.31, 0.84, 8, 0.09, 2.2), (0.0, 0.95)), INNER, how)
    # A band of brass down his front, with the hours on it.
    down = skirts(0.10, 2.2, 0.42, 1.10, 0, 0.0, 0.0)
    for x0, x1, off, mat in ((0.17, -0.17, 0.05, "#2c1210:cloth"), (0.17, 0.135, 0.058, BRASS), (-0.135, -0.17, 0.058, BRASS)):
        def at(u, v, x0=x0, x1=x1, off=off):
            p = Vector(down(0.5, v))
            x = lerp(x0, x1, u) * (0.8 + 0.4 * v)
            return (x, p.y, p.z - off - 0.012 * math.sin(v * 9))
        bm = grid(4 if off < 0.055 else 1, 5 if is_far() else 14, at, False)
        bm.normal_update()
        if sum(q.normal.z for q in bm.faces) > 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        b.hang(bm, mat, how, wear=0.2)
    if not is_far():
        for i in range(6):
            p = Vector(down(0.5, 0.12 + 0.15 * i))
            for k in range(i % 3 + 1):
                x = (k - (i % 3) / 2) * 0.07
                b.hang(tube([(x, p.y + 0.06, p.z - 0.085), (x, p.y - 0.06, p.z - 0.105)], 0.011, 4), GREEN, how)
    # Splinters of brass that circle his head: a sundial, in pieces.
    o = b.at["ring"]
    for i in range(7):
        a = TAU * i / 7
        at = move(math.cos(a) * 1.05, o.y, math.sin(a) * 1.05) @ rot("Y", -math.degrees(a)) @ rot("Z", 12 + 9 * (i % 3))
        b.put_on("ring", prism([(-0.07, -0.16), (0.08, -0.10), (0.02, 0.26 + 0.05 * (i % 2))], -0.016, 0.016, bevel=0.005), BRASS if i % 2 else OLD, at, wear=worn)
        b.put_on("ring", tube([(math.cos(a) * 1.02, o.y - 0.06, math.sin(a) * 1.02), (math.cos(a) * 1.02, o.y + 0.12, math.sin(a) * 1.02)], 0.012, 4), GREEN)
    return b


def briar():
    """A heart of the plant: a stalk out of a knot of thorns, and a bud with
    something glowing in it. Heights are from its middle, 1.05 m up."""
    LOW = -1.05
    b = Beast("briar", [
        ("body", None, 0, 0, 0),
        ("stalk", "body", 0, LOW + 0.15, 0),
        ("head", "stalk", 0, 1.05, 0),
        *[(f"petal{i}", "head", math.sin(TAU * i / 5) * 0.16, 0.06, math.cos(TAU * i / 5) * 0.16) for i in range(5)],
        *[(f"vine{i}", "body", math.sin(TAU * i / 6 + 0.4) * 0.42, LOW + 0.08, math.cos(TAU * i / 6 + 0.4) * 0.42) for i in range(6)],
    ], smooth=60)
    b.small = 0.05
    GREEN, DARK, THORN = "#4f7a3a>#22381f:hide", "#2c4a26:hide", "#d8c48a:bone"
    mix = lambda p: np.clip(0.4 + 0.6 * bumps(p, 0.2, 4), 0, 1)

    def thorns(joint, path, r, every=2, seed=1):
        for i in range(1, len(path) - 1, every):
            p, q = Vector(path[i]), Vector(path[i + 1])
            along = (q - p).normalized()
            a = i * 2.4 + seed
            side = along.cross(Vector((math.sin(a), math.cos(a), 0.3))).normalized()
            k = r if not callable(r) else r(i / len(path))
            b.put_on(joint, spike([(*(p + side * k * 0.6), k * 0.55), (*(p + side * (k + 0.05) + along * 0.02), k * 0.32), (*(p + side * (k + 0.13) + along * 0.05), 0)], 5, rows=3), THORN)

    # The knot it grows from.
    c = Clay(0.03)
    c.ball((0, LOW + 0.05, 0), (0.55, 0.24, 0.55), "body", 0.12)
    c.ball((0.15, LOW + 0.2, 0.08), (0.3, 0.2, 0.3), "body", 0.1)
    b.clay(c, GREEN, 900, move=lambda p, n: 0.05 * bumps(p, 0.2, 3), blend=lambda p, n: mix(p))
    # Two stems wound round each other.
    for j in (0, 1):
        path = [(math.sin(t * 7 + j * math.pi) * 0.085 * (1 - 0.3 * t), LOW + 0.1 + 1.12 * t, math.cos(t * 7 + j * math.pi) * 0.085) for t in (i / 14 for i in range(15))]
        b.put_on("stalk", tube(path, [0.085 - 0.03 * i / 14 for i in range(15)], 8), GREEN if j else DARK, wear=mix)
        thorns("stalk", path, 0.06, 3, j)
    # The bud: a hot heart, and five leaves shut over it.
    y0 = LOW + 1.2
    b.put_on("head", ball(0.2, 0.24, 0.2, 14, 10), "#c8ff6a:plain+glow", move(0, y0 + 0.28, 0))
    b.put_on("head", ball(0.26, 0.14, 0.26, 14, 8), GREEN, move(0, y0 + 0.08, 0), wear=mix)
    for i in range(5):
        a = TAU * i / 5
        turn = move(0, y0, 0) @ rot("Y", math.degrees(a))

        def leaf(u, v, out=0.0):
            w = 0.26 * math.sin(math.pi * min(1.0, 0.12 + 0.88 * v)) ** 0.8 * (1 - 0.35 * v)
            x = (u - 0.5) * 2 * w
            z = 0.12 + 0.24 * math.sin(math.pi * (0.1 + 0.85 * v)) - 1.1 * x * x + out
            return (x, 0.04 + 0.72 * v, z)

        for out, mat in ((0.0, "#8a2c4a:hide"), (0.03, GREEN)):
            bm = grid(6, 8, lambda u, v, out=out: leaf(u, v, out), False)
            bm.normal_update()
            want = 1 if out else -1
            if sum(q.normal.z for q in bm.faces) * want < 0:
                bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
            b.put_on(f"petal{i}", bm, mat, turn, wear=mix)
        for v in (0.35, 0.65):
            x, y, z = leaf(0.5, v, 0.03)
            b.put_on(f"petal{i}", spike([(x, y, z, 0.03), (x, y + 0.02, z + 0.07, 0.016), (x, y + 0.05, z + 0.15, 0)], 5, rows=3), THORN, turn)
    # Runners over the floor, tips in the air.
    for i in range(6):
        a = TAU * i / 6 + 0.4
        path = []
        for j in range(13):
            t = j / 12
            r = 0.3 + 1.25 * t
            w = a + 0.35 * math.sin(t * 5 + i)
            path.append((math.sin(w) * r, LOW + 0.07 + 0.16 * abs(math.sin(t * 6 + i)) + 0.5 * max(0, t - 0.65) ** 1.3, math.cos(w) * r))
        b.put_on(f"vine{i}", tube(path, [0.085 * (1 - 0.8 * j / 12) for j in range(13)], 7), DARK if i % 2 else GREEN, wear=mix)
        thorns(f"vine{i}", path, 0.045, 2, i)
    return b


# ---- The doors: 3.2 m wide and 3.8 m high, their middle at x = 0 ----


def thorn_wall():
    """Shut: a hedge nobody gets through."""
    p = Piece("vaultThorns", smooth=55)
    rng = np.random.default_rng(5)
    p.add(box(-1.6, 1.6, 0, 3.8, -0.05, 0.05), "#16220f:plain")
    for i in range(24):
        up = i % 2 == 0
        a = (rng.uniform(-1.7, 1.7), -0.1, rng.uniform(-0.16, 0.16)) if up else (-1.75, rng.uniform(0, 3.8), rng.uniform(-0.16, 0.16))
        z = (Vector((rng.uniform(-1.7, 1.7), 3.9, 0)) if up else Vector((1.75, rng.uniform(0, 3.8), 0)))
        n = 13
        path = []
        for j in range(n):
            t = j / (n - 1)
            q = Vector(a).lerp(z, t)
            path.append((q.x + 0.22 * math.sin(t * 7 + i), q.y + 0.18 * math.sin(t * 6 + 2 * i) * (0 if up else 1), a[2] + 0.16 * math.sin(t * 9 + i)))
        r = rng.uniform(0.045, 0.1)
        p.add(tube(path, r, 7), ["#3f6530:bark", "#2c4a26:bark", "#54402a:bark"][i % 3])
        for j in range(1, n - 1):
            q = Vector(path[j])
            for s in (-1, 1):
                d = Vector((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), s)).normalized()
                p.add(spike([(*q, r * 0.6), (*(q + d * (r + 0.05)), r * 0.35), (*(q + d * (r + 0.16)), 0)], 4, rows=2), "#d8c48a:bone+fine")
    for i in range(16):
        x, y = rng.uniform(-1.4, 1.4), rng.uniform(0.3, 3.5)
        for s in (-1, 1):
            p.add(ball(0.055, seg=8, rings=6), "#ff5a7a:plain+glow", move(x, y, s * rng.uniform(0.18, 0.26)))
    return p


def bird_gate():
    """Copper, gone green, with a brass bird over a keyhole; the same on both sides."""
    p = Piece("vaultBirdGate", smooth=45)
    p.add(box(-1.6, 1.6, 0, 3.8, -0.1, 0.1, 0.02), COPPER)
    for s in (-1, 1):
        turn = rot("Y", 0 if s > 0 else 180)
        for x0, x1, y0, y1 in ((-1.55, 1.55, 0.05, 0.25), (-1.55, 1.55, 3.55, 3.75), (-1.55, -1.35, 0.25, 3.55), (1.35, 1.55, 0.25, 3.55)):
            p.add(box(x0, x1, y0, y1, 0.1, 0.16, 0.02), OLD, turn)
        for x in (-1.45, 1.45):
            for i in range(6):
                p.add(ball(0.045, 0.045, 0.03, 8, 5), BRASS, turn @ move(x, 0.4 + 0.6 * i, 0.165))
        # The bird: body, tail, and two wings of long feathers.
        p.add(ball(0.17, 0.36, 0.09, 14, 9), BRASS, turn @ move(0, 2.45, 0.15))
        p.add(ball(0.12, 0.13, 0.09, 12, 8), BRASS, turn @ move(0, 2.86, 0.17))
        p.add(prism([(0, -0.03), (0.17, 0.0), (0, 0.045)], 0, 0.05, bevel=0.01), OLD, turn @ move(0.08, 2.87, 0.16))
        p.add(ball(0.022, seg=7, rings=5), "#7dffb0:plain+glow", turn @ move(0.045, 2.9, 0.25))
        feather = lambda l: [(-0.05, 0), (0.05, 0), (0.065, l * 0.7), (0, l), (-0.065, l * 0.7)]
        for m in (-1, 1):
            for i in range(7):
                p.add(prism(feather(0.95 - 0.07 * i), 0, 0.03, bevel=0.008), BRASS if i % 2 else OLD, turn @ move(m * 0.1, 2.58 - 0.05 * i, 0.12 + 0.006 * i) @ rot("Z", -m * (52 + 13 * i)))
        for i in (-1, 0, 1):
            p.add(prism(feather(0.55), 0, 0.03, bevel=0.008), OLD, turn @ move(i * 0.05, 2.2, 0.12) @ rot("Z", 180 + 14 * i))
        # The keyhole.
        p.add(transform(lathe([(0.0, 0.03), (0.2, 0.03), (0.24, 0.0)], 20, cap=False), rot("X", 90)), BRASS, turn @ move(0, 1.25, 0.1))
        p.add(prism([(-0.035, -0.13), (0.035, -0.13), (0.02, 0.02), (0.055, 0.06), (0.03, 0.11), (-0.03, 0.11), (-0.055, 0.06), (-0.02, 0.02)], 0, 0.012), "#0a0c0c:plain", turn @ move(0, 1.25, 0.128))
    return p


def ivory_gate():
    """Two halves of ivory, squares cut in them, and a crown where they meet."""
    p = Piece("vaultIvoryGate", smooth=40)
    p.add(box(-1.6, 1.6, 0, 3.8, -0.1, 0.1, 0.02), "#d9ccab:plain")
    for s in (-1, 1):
        turn = rot("Y", 0 if s > 0 else 180)
        for i in range(8):
            for j in range(9):
                if (i + j) % 2:
                    p.add(box(-1.52 + 0.38 * i, -1.52 + 0.38 * (i + 1), 0.19 + 0.38 * j, 0.19 + 0.38 * (j + 1), 0.1, 0.13, 0.012), "#4a3a36:plain", turn)
        p.add(box(-0.02, 0.02, 0, 3.8, 0.1, 0.135), "#0d0b12:plain", turn)
        p.add(transform(lathe([(0, 0.05), (0.42, 0.05), (0.5, 0.0)], 24, cap=False), rot("X", 90)), BRASS, turn @ move(0, 2.1, 0.12))
        p.add(prism([(-0.27, -0.2), (0.27, -0.2), (0.32, 0.18), (0.15, 0.02), (0, 0.27), (-0.15, 0.02), (-0.32, 0.18)], 0, 0.05, bevel=0.012), "#efe2c4:plain", turn @ move(0, 2.08, 0.165))
        for x, y in ((-0.32, 0.2), (0, 0.3), (0.32, 0.2)):
            p.add(ball(0.04, seg=8, rings=6), "#ffb060:plain+glow", turn @ move(x, 2.08 + y, 0.19))
    return p


def vial():
    """A fat little bottle with a wire of brass round its neck (the brew in the
    accent color)."""
    p = Piece("vaultVial", smooth=50)
    p.add(lathe([(0.0, 0.0), (0.09, 0.0), (0.13, 0.04), (0.145, 0.12), (0.11, 0.21), (0.04, 0.27), (0.036, 0.34)], 16, cap=False), "accent:plain+glow")
    p.add(lathe([(0.05, 0.33), (0.056, 0.36), (0.034, 0.37)], 12), "#b8c8c8:metal")
    p.add(lathe([(0.03, 0.36), (0.036, 0.43), (0, 0.44)], 9), "#8a6a45:bark")
    p.add(hoop(0.265, 0.048, 0.008, n=14), BRASS)
    p.add(lathe([(0.15, 0.0), (0.16, 0.012), (0.15, 0.024)], 16, cap=False), BRASS)
    return p


def key():
    """The key a bird carries: as long as a hand, hanging from (0, 0, 0)."""
    p = Piece("vaultKey", on=None, smooth=50)
    p.add(tube([(0, 0, 0), (0.012, -0.05, 0), (0, -0.1, 0)], 0.005, 4), BRASS)
    p.add(tube([(math.sin(TAU * i / 14) * 0.055, -0.155 + math.cos(TAU * i / 14) * 0.055, 0) for i in range(15)], 0.014, 6, caps=False), "#5affa8:plain+glow")
    p.add(tube([(0, -0.21, 0), (0, -0.44, 0)], 0.015, 7), "#5affa8:plain+glow")
    for y in (-0.36, -0.42):
        p.add(box(0, 0.07, y - 0.014, y + 0.014, -0.009, 0.009), "#5affa8:plain+glow")
    return p


def make():
    yield key(), 0.1, 16
    yield magister(), 0.8, 32
    yield briar(), 0.3, 32
    yield thorn_wall(), 0.2, 24
    yield bird_gate(), 0.2, 32
    yield ivory_gate(), 0.2, 32
    yield vial(), 0.1, 24


if __name__ == "__main__":
    pack.build(make, sys.argv[-1])
