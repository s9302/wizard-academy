# Clothes and limbs, and how they follow the skeleton
# (client/src/motion/rig.ts) when it bends.
#
# Everything here stands straight, arms hanging down, looking toward -z, in
# meters from the middle of the body (the feet are 0.9 below it).
#
# Each corner of a mesh knows which joints move it. Rather than choosing by
# hand, a shape is laid along a chain of joints (hips, thigh, shin, foot) and
# every corner gets a place along that chain: 1 goes with the thigh, 2 with the
# shin, 1.5 with both alike, so a sleeve or a trouser leg bends round its elbow
# or knee instead of breaking.

import math

import bmesh
import numpy as np
from mathutils import Matrix, Vector, noise

from .shapes import TAU, faces, fewer, lerp, new, smooth

SHOULDER = Vector((0.205, 0.46, 0))
UPPER_ARM, FOREARM = 0.30, 0.31  # to the elbow, to the palm
HIP = Vector((0.1, -0.02, 0))
THIGH, SHIN, SOLE = 0.43, 0.39, 0.08
HEAD_Y = 0.71

CHAINS = {
    "spine": ("hips", "chest", "head"),
    "armL": ("chest", "armL", "elbowL", "handL"),
    "armR": ("chest", "armR", "elbowR", "handR"),
    "legL": ("hips", "legL", "kneeL", "footL"),
    "legR": ("hips", "legR", "kneeR", "footR"),
    "cape": ("chest", "cape"),
    "tail": ("head", "tail"),
    "braid": ("head", "chest"),
    "sash": ("hips", "sash"),
    "gripR": ("chest", "armR", "elbowR", "gripR"),
    "gripL": ("chest", "armL", "elbowL", "gripL"),
    "skirt": ("hips",),  # (and the cloth's own points: see skirt_bones)
}
NAMES = list(CHAINS)

# The cloth of a skirt or robe hangs from points in rows round the body
# (client/src/motion/skirt.ts moves them).
AROUND, DOWN = 14, 6
WAIST, FLAT = 0.178, 0.82


def weigh(bm, chain, at):
    """Hangs a shape on a chain; at: where along it each corner is (a number,
    or f(point))."""
    which, along = bm.verts.layers.float["chain"], bm.verts.layers.float["along"]
    for v in bm.verts:
        v[which] = NAMES.index(chain)
        v[along] = at(v.co) if callable(at) else at
    return bm


def joints():
    """Every joint a piece may hang from, in order."""
    names = []
    for c in CHAINS.values():
        names += [n for n in c if n not in names]
    return names


def bones_of(piece):
    """...and after those, the points of its own skirt."""
    names = joints()
    if "skirt" in piece.extra:
        names += [f"skirt{i}" for i in range(AROUND * DOWN)]
    return names


def skin(piece, pos, chain, along):
    """Four joints and how much each counts, for corners at pos."""
    names = bones_of(piece)
    n = len(pos)
    bones, weights = np.zeros((n, 4), np.int32), np.zeros((n, 4), np.float32)
    for i in range(n):
        which = NAMES[int(round(float(chain[i])))]
        if which == "skirt":
            got = skirt_bones(piece.extra["skirt"], pos[i], names)
        else:
            c = CHAINS[which]
            t = max(0.0, min(len(c) - 1.0, float(along[i])))
            k = min(len(c) - 2, int(t))
            got = [(names.index(c[k]), 1 - (t - k)), (names.index(c[k + 1]), t - k)]
        for j, (b, w) in enumerate(got):
            bones[i, j], weights[i, j] = b, w
    # Whole numbers that add up to 255.
    whole = np.floor(weights * 255 + 0.5).astype(np.int32)
    whole[np.arange(n), whole.argmax(axis=1)] += 255 - whole.sum(axis=1)
    bones[whole == 0] = 0
    return bones.astype(np.uint8), whole.astype(np.uint8)


def skirt_bones(shape, p, names):
    """shape: (top, length, flare). The four points of the cloth around p."""
    top, length, _ = shape
    first = names.index("skirt0")
    row = (top + HIP.y - float(p[1])) / length * DOWN
    round_ = (math.atan2(FLAT * FLAT * float(p[0]), float(p[2])) / TAU % 1) * AROUND
    c0 = int(round_) % AROUND
    fc = round_ - int(round_)
    row = max(0.0, min(float(DOWN), row))
    r0 = min(DOWN - 1, int(row))
    fr = row - r0
    out = []
    for r, wr in ((r0, 1 - fr), (r0 + 1, fr)):
        if r == 0:
            out.append((names.index("hips"), wr))
            continue
        for c, wc in ((c0, 1 - fc), ((c0 + 1) % AROUND, fc)):
            out.append((first + (r - 1) * AROUND + c, wr * wc))
    return out


# ---- Cloth ----


def grid(nu, nv, at, closed=True, size=None):
    """A surface: at(u, v) -> point, u round it (0..1, counterclockwise from
    above), v along it, from its top. size: (round, along) in meters, for the
    pattern on it."""
    bm = new()
    cols = nu if closed else nu + 1
    pts = [Vector(at(i / nu, j / nv)) for j in range(nv + 1) for i in range(cols)]
    if size is None:
        mid = nv // 2
        ring = [pts[mid * cols + i] for i in range(cols)]
        around = sum((a - b).length for a, b in zip(ring, ring[1:] + (ring[:1] if closed else [])))
        size = (around, sum((pts[(j + 1) * cols] - pts[j * cols]).length for j in range(nv)))
    polys, uvs = [], []
    for j in range(nv):
        for i in range(nu):
            k = (i + 1) % cols
            polys.append((j * cols + i, (j + 1) * cols + i, (j + 1) * cols + k, j * cols + k))
            u0, u1, v0, v1 = i / nu * size[0], (i + 1) / nu * size[0], j / nv * size[1], (j + 1) / nv * size[1]
            uvs.append([(u0, v0), (u0, v1), (u1, v1), (u1, v0)])
    faces(bm, pts, polys, uvs)
    return bm


def cut(bm, f, exact=14):
    """Cuts a mesh along the line where f(point) is 0. Gives the part where
    it's above 0, the rest, and the line itself, as runs of (point, normal)."""
    bm.normal_update()
    at = {v: f(v.co) or 1e-9 for v in bm.verts}
    on = set()
    for e in [e for e in bm.edges if (at[e.verts[0]] > 0) != (at[e.verts[1]] > 0)]:
        a, b = e.verts
        lo, hi = 0.0, 1.0
        for _ in range(exact):
            mid = (lo + hi) / 2
            if (f(a.co.lerp(b.co, mid)) > 0) == (at[a] > 0):
                lo = mid
            else:
                hi = mid
        n = a.normal.lerp(b.normal, lo).normalized()
        _, v = bmesh.utils.edge_split(e, a, min(0.98, max(0.02, lo)))
        v.normal = n
        on.add(v)
        at[v] = 0.0
    for face in bm.faces[:]:
        hit = [v for v in face.verts if v in on]
        for a, b in zip(hit[::2], hit[1::2]):
            if not any(b in e.verts for e in a.link_edges):
                bmesh.utils.face_split(face, a, b)
    ways = {v: v.normal.copy() for v in on}
    nexts = {v: [e.other_vert(v) for e in v.link_edges if e.other_vert(v) in on] for v in on}
    lines, left = [], set(on)
    while left:
        v = next((v for v in left if len([o for o in nexts[v] if o in left]) < 2), None) or next(iter(left))
        ends = len([o for o in nexts[v] if o in left]) < 2
        run = [v]
        left.discard(v)
        while True:
            o = next((o for o in nexts[run[-1]] if o in left), None)
            if o is None:
                break
            run.append(o)
            left.discard(o)
        if not ends and len(run) > 2:
            run.append(run[0])
        if len(run) > 1:
            lines.append([(v.co.copy(), ways[v]) for v in run])
    lines.sort(key=len, reverse=True)
    side = {f: sum(at[v] for v in f.verts) > 0 for f in bm.faces}
    bm.faces.index_update()
    keep = [side[f] for f in sorted(bm.faces, key=lambda f: f.index)]
    a, b = bm.copy(), bm
    a.faces.ensure_lookup_table()
    bmesh.ops.delete(a, geom=[f for f, k in zip(a.faces[:], keep) if not k], context="FACES")
    b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[f for f, k in zip(b.faces[:], keep) if k], context="FACES")
    return a, b, lines


def crease(x, y, z, seed=0.0):
    """Thin raised folds where a noise crosses zero, 0..1."""
    n = noise.noise(Vector((x + seed * 7.3, y - seed * 3.1, z + seed * 1.7)))
    return max(0.0, 1 - abs(n) * 2.6) ** 2


def curve(points):
    """A smooth line through (at, value...) points: f(at) -> value(s)."""
    points = [p for i, p in enumerate(points) if i == 0 or p[0] > points[i - 1][0] + 1e-9]
    xs = [p[0] for p in points]
    n = len(points[0]) - 1
    slopes = []
    for k in range(1, n + 1):
        ys = [p[k] for p in points]
        d = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(len(xs) - 1)]
        m = [d[0]] + [0.0 if a * b <= 0 else 2 * a * b / (a + b) for a, b in zip(d, d[1:])] + [d[-1]]
        slopes.append((ys, m))

    def f(x):
        x = max(xs[0], min(xs[-1], x))
        i = 0
        while i < len(xs) - 2 and x > xs[i + 1]:
            i += 1
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        a, b, c, e = 2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t, -2 * t**3 + 3 * t**2, t**3 - t**2
        out = [ys[i] * a + m[i] * h * b + ys[i + 1] * c + m[i + 1] * h * e for ys, m in slopes]
        return out[0] if n == 1 else out

    return f


# The body under the clothes: at each height half its width, how deep it is
# in front (-z) and at the back.
TRUNK = curve([
    (-0.16, 0.150, 0.098, 0.112),
    (-0.08, 0.156, 0.100, 0.116),
    (0.0, 0.146, 0.098, 0.100),
    (0.08, 0.144, 0.098, 0.096),
    (0.18, 0.160, 0.108, 0.102),
    (0.28, 0.180, 0.121, 0.111),
    (0.36, 0.193, 0.124, 0.118),
    (0.42, 0.194, 0.112, 0.116),
    (0.46, 0.186, 0.097, 0.107),
    (0.485, 0.164, 0.084, 0.097),
    (0.505, 0.128, 0.074, 0.087),
    (0.525, 0.092, 0.066, 0.077),
    (0.545, 0.071, 0.061, 0.069),
    (0.57, 0.063, 0.060, 0.064),
])


def trunk(u, y, out=0.0):
    """On the body's side: u: 0..1 round it from the back over +x."""
    w, front, back = TRUNK(y)
    a = u * TAU
    s, c = math.sin(a), math.cos(a)
    k = 1 / (abs(s) ** 2.5 + abs(c) ** 2.5) ** 0.4  # rounder than a box, squarer than an egg
    return Vector((s * k * (w + out), y, c * k * ((front if c < 0 else back) + out)))


def bend_spine(p):
    """Clothes over the waist: below it they go with the hips."""
    return smooth((p.y + 0.05) / 0.11)


ARM = curve([(-0.07, 0.35), (0.0, 0.88), (0.05, 1.0), (0.245, 1.02), (0.30, 1.5), (0.355, 1.98), (0.525, 2.02), (0.558, 2.5), (0.592, 3.0)])
LEG = curve([(-0.06, 0.0), (0.0, 0.32), (0.10, 0.92), (0.15, 1.0), (0.365, 1.02), (0.43, 1.5), (0.495, 1.98), (0.775, 2.02), (0.82, 2.55), (0.86, 3.0)])


def along_arm(p):
    return max(1.0, ARM(SHOULDER.y - p.y))


def along_leg(p):
    return LEG(HIP.y - p.y)


def limb(side, root, profile, n=20, rows=30, folds=None, oval=(1.0, 1.0), shift=None):
    """A tube down an arm or leg. profile: (down from the joint, radius)
    points; folds(angle, d) -> how far the cloth stands out there (0 is the
    front, and angles grow toward the outside); shift(d) -> (x, z), the middle's
    way off the bone."""
    r = curve(profile)
    d0, d1 = profile[0][0], profile[-1][0]

    def at(u, v):
        d = lerp(d0, d1, v)
        a = u * TAU
        out = r(d)
        if folds:
            out += folds(math.atan2(math.sin(a) * side, -math.cos(a)), d)
        x, z = shift(d) if shift else (0.0, 0.0)
        return (side * root.x + math.sin(a) * out * oval[0] + side * x, root.y - d, math.cos(a) * out * oval[1] + root.z + z)

    around = TAU * max(p[1] for p in profile)
    return grid(n, rows, at, size=(around, d1 - d0))


def lining(bm, by, cut=1):
    """The inside of an open piece of cloth: the same, a bit smaller, facing in."""
    import bmesh

    inner = bm.copy()
    inner.normal_update()
    for v, n in [(v, v.normal.copy()) for v in inner.verts]:
        v.co -= n * by
    bmesh.ops.reverse_faces(inner, faces=inner.faces[:])
    return inner
