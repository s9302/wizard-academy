# Heads: one face, the ways it can move (SHAPES) and the expressions made of
# them (FACES), and the measurements that hair, hats and glasses are fitted to.
#
# The face starts from "GEO-head_stylized" in Blender Studio's Human Base
# Meshes (public domain, CC0), kept in data/head.json: in meters, y up, looking
# toward -z. Here it's grown up a little (it was a child's), and pushed into
# each expression.

import heapq
import json
import math
import os

from mathutils import Vector
from mathutils.bvhtree import BVHTree

from .shapes import faces, lerp, new, smooth

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "head.json")

# From the file's space to the head joint's: its middle.
K = 1.04
MIDDLE = Vector((0, 0.18, -0.02))
EYE = Vector((0.0441, 0.1726, -0.0932))  # (the file's space; the other one mirrored)
EYE_R = 0.0375
CORNER = Vector((0.0307, 0.0854, -0.1398))  # of the mouth


def _grown(p):
    """An older face: longer jaw, lower forehead, smaller ears."""
    p = p.copy()
    s = 1 if p.x >= 0 else -1
    ear = smooth((abs(p.x) - 0.099) / 0.012) * smooth((p.y - 0.085) / 0.02) * smooth((0.225 - p.y) / 0.02)
    root = Vector((s * 0.1, 0.157, -0.012))
    p = p.lerp(root + (p - root) * 0.8, ear)
    if p.y > 0.2:
        p.y = 0.2 + (p.y - 0.2) * 0.9
    low = smooth((0.125 - p.y) / 0.07) * smooth((p.y + 0.02) / 0.05) * smooth((-0.0 - p.z) / 0.06)
    p.x *= 1 + 0.075 * low
    p.y -= 0.009 * smooth((0.105 - p.y) / 0.06) * smooth((-0.02 - p.z) / 0.06)
    # A straighter, narrower nose.
    nose = math.exp(-((p.x / 0.03) ** 4)) * smooth((p.y - 0.102) / 0.012) * smooth((0.165 - p.y) / 0.03) * smooth((-0.148 - p.z) / 0.012)
    p.x *= 1 - 0.14 * nose
    return p


def out(p):
    """The file's space to the head joint's."""
    return (p - MIDDLE) * K


def _near(p, c, r):
    return math.exp(-((p - c).length_squared) / (r * r))


# An expression: how far the corners of the mouth go (out, up), each side; how
# far the jaw drops (open), or only the lips part; how much the cheeks rise,
# each side; and the lids, each side (0 open, 1 closed); brows: raised, tilted
# down toward the nose.
FACES = {
    "smile": dict(corners=((0.005, 0.0065), (0.005, 0.0065)), open=0.0, cheeks=(0.8, 0.8), lids=(0.06, 0.06), brows=((0.001, 0.0), (0.001, 0.0))),
    "grin": dict(corners=((0.010, 0.0095), (0.010, 0.0095)), open=0.0125, cheeks=(1.3, 1.3), lids=(0.14, 0.14), brows=((0.003, 0.0), (0.003, 0.0))),
    "calm": dict(corners=((0.0, 0.0015), (0.0, 0.0015)), open=0.0, cheeks=(0.0, 0.0), lids=(0.12, 0.12), brows=((0.0, 0.0), (0.0, 0.0))),
    "surprised": dict(corners=((-0.0075, 0.0), (-0.0075, 0.0)), open=0.021, cheeks=(0.0, 0.0), lids=(-0.06, -0.06), brows=((0.0095, -0.05), (0.0095, -0.05))),
    "wink": dict(corners=((0.007, 0.0095), (0.005, 0.006)), open=0.0, cheeks=(1.7, 0.7), lids=(1.0, 0.04), brows=((-0.003, 0.06), (0.003, 0.0))),
    "fierce": dict(corners=((0.006, -0.0045), (0.006, -0.0045)), open=0.0, part=0.0095, cheeks=(0.5, 0.5), lids=(0.3, 0.3), brows=((-0.0062, 0.36), (-0.0062, 0.36))),
    "smirk": dict(corners=((0.009, 0.010), (0.0, -0.0005)), open=0.0, cheeks=(1.2, 0.0), lids=(0.24, 0.16), brows=((0.006, -0.04), (-0.002, 0.10))),
    "sleepy": dict(corners=((0.0, 0.0), (0.0, 0.0)), open=0.0, cheeks=(0.0, 0.0), lids=(0.56, 0.56), brows=((-0.001, -0.10), (-0.001, -0.10))),
}
# (The first of each pair is the person's own right, +x.)

# What a face can do, each one as far as it goes at 1. The game mixes any
# amounts of these, a different one on each side if it likes.
SHAPES = {
    "out": dict(corners=((0.01, 0.0), (0.01, 0.0))),
    "up": dict(corners=((0.0, 0.01), (0.0, 0.01))),
    "open": dict(open=0.02),
    "part": dict(part=0.01),  # the lips only: teeth
    "cheek": dict(cheeks=(1.0, 1.0)),
    "brow": dict(brows=((0.01, 0.0), (0.01, 0.0))),
    "tilt": dict(brows=((0.0, 0.36), (0.0, 0.36))),
    "pucker": dict(pucker=1.0),  # oo
    "press": dict(press=1.0),  # m, b, p: lips rolled in
    "tuck": dict(tuck=1.0),  # f, v: the lower lip under the teeth
}
STILL = dict(corners=((0.0, 0.0), (0.0, 0.0)), open=0.0, part=0.0, cheeks=(0.0, 0.0), brows=((0.0, 0.0), (0.0, 0.0)), pucker=0.0, press=0.0, tuck=0.0)
# The head is stored with its mouth a little open. (Shut, the lips touch, and
# making it of fewer triangles would sew them together.)
BIND = dict(STILL, open=0.012)


def amounts(how):
    """An expression as how much of each shape it has: right, left, right..."""
    how = dict(STILL, **how)
    out = []
    for name in SHAPES:
        for s in (0, 1):
            out.append({
                "out": how["corners"][s][0] / 0.01, "up": how["corners"][s][1] / 0.01, "open": how["open"] / 0.02, "part": how["part"] / 0.01,
                "cheek": how["cheeks"][s], "brow": how["brows"][s][0] / 0.01, "tilt": how["brows"][s][1] / 0.36,
                "pucker": how["pucker"], "press": how["press"], "tuck": how["tuck"],
            }[name])
    return [round(v, 3) for v in out]


def _moved(p, grown, lip, how):
    """p: where a corner was in the file, which says how much it moves; lip:
    see _lips."""
    q = grown.copy()
    for (away, up), cheek, s in zip(how["corners"], how["cheeks"], (1, -1)):
        c = Vector((s * CORNER.x, CORNER.y, CORNER.z))
        w = _near(p, c, 0.021)
        q += Vector((s * away, up, 0.35 * away)) * w
        # Between the corner and the middle the lip curves along.
        c = Vector((s * 0.018, CORNER.y, -0.156))
        q += Vector((0, up * 0.35, 0)) * _near(p, c, 0.017) * (1 - w)
        c = Vector((s * 0.058, 0.117, -0.128))
        q += Vector((s * 0.0015, 0.0045, -0.0035)) * cheek * _near(p, c, 0.026)
    which, far = lip
    side = max(0.0, 1 - (p.x / (CORNER.x * 1.02)) ** 2) ** 0.6
    if how["open"]:
        # The lower lip drops, and the jaw with it; the upper one rises a little.
        if which < 0:
            jaw = 0.62 * smooth((0.088 - p.y) / 0.03) * smooth((-0.04 - p.z) / 0.06) * smooth((p.y + 0.02) / 0.03) * max(0.0, 1 - (p.x / 0.115) ** 2)
            q.y -= how["open"] * max(-which * side * (1 - smooth((far - 0.012) / 0.03)), jaw * smooth(far / 0.02))
        else:
            q.y += how["open"] * 0.3 * which * side * (1 - smooth(far / 0.026))
    if how["part"]:
        q.y += how["part"] * (0.42 if which > 0 else 0.62) * which * side * (1 - smooth(far / 0.026))
    if how["pucker"]:
        # The corners come in, and the lips push forward.
        for s in (1, -1):
            q.x -= s * 0.0115 * how["pucker"] * _near(p, Vector((s * CORNER.x, CORNER.y, CORNER.z)), 0.022)
        ring = math.exp(-((p.x / 0.027) ** 2) - ((p.y - CORNER.y) / 0.017) ** 2) * smooth((-0.115 - p.z) / 0.02)
        q.z -= 0.0075 * how["pucker"] * ring
    if how["press"]:
        k = how["press"] * side * (1 - smooth(far / 0.013)) * smooth((-0.12 - p.z) / 0.02)
        q += Vector((0, -0.0022 * which, 0.0042)) * k
    if how["tuck"] and which < 0:
        k = how["tuck"] * side * (1 - smooth(far / 0.018)) * smooth((-0.12 - p.z) / 0.02)
        q += Vector((0, 0.0045, 0.0060)) * k
    return q


def _lips(pts, polys, inside):
    """For every corner, which lip it belongs to (1: the upper one, -1: the
    lower, 0: the corners of the mouth) and how far from its rim it is, along
    the skin: the lips touch, so where a corner is doesn't say."""
    sides = {}
    around = [[] for _ in pts]
    for f in polys:
        within = any(i in inside for i in f)
        for a, b in zip(f, f[1:] + f[:1]):
            sides.setdefault((min(a, b), max(a, b)), []).append(within)
    for a, b in sides:
        d = (pts[a] - pts[b]).length
        around[a].append((b, d))
        around[b].append((a, d))
    rim = {}
    for (a, b), s in sides.items():
        if len(s) == 2 and s[0] != s[1]:
            rim.setdefault(a, []).append(b)
            rim.setdefault(b, []).append(a)
    # Round the rim from one corner of the mouth to the other, both ways.
    left, right = min(rim, key=lambda i: pts[i].x), max(rim, key=lambda i: pts[i].x)
    halves = []
    for at in rim[left]:
        half, last = [], left
        while at != right:
            half.append(at)
            last, at = at, next(i for i in rim[at] if i != last)
        halves.append(half)
    halves.sort(key=lambda h: -sum(pts[i].y for i in h) / len(h))

    def walk(start):
        far = [9.0] * len(pts)
        todo = [(0.0, i) for i in start]
        for i in start:
            far[i] = 0.0
        while todo:
            d, i = heapq.heappop(todo)
            if d > far[i] or d > 0.12:
                continue
            for j, step in around[i]:
                if d + step < far[j]:
                    far[j] = d + step
                    heapq.heappush(todo, (far[j], j))
        return far

    up, low = walk(halves[0]), walk(halves[1])
    return [((l - u) / max(1e-6, l + u), min(u, l)) for u, l in zip(up, low)]


_data = None


def _load():
    global _data
    if _data is None:
        with open(DATA) as f:
            d = json.load(f)
        pts = [Vector(d["v"][i : i + 3]) / 10000 for i in range(0, len(d["v"]), 3)]
        inside = set(d["mouth"])  # (the corners inside it)
        _data = (pts, d["f"], inside, _lips(pts, d["f"], inside))
    return _data


def _faces():
    """The file's faces that show: (skin, inside of the mouth)."""
    pts, polys, inside, _ = _load()
    skin, mouth = [], []
    for f in polys:
        mid = sum((pts[i] for i in f), Vector()) / len(f)
        if any((mid - Vector((s * EYE.x, EYE.y, EYE.z))).length < EYE_R * 0.985 for s in (-1, 1)):
            continue  # behind the eyeball
        if not any(i in inside for i in f):
            skin.append(f)
        elif mid.z < -0.118 and mid.y > 0.045:
            mouth.append(f)  # (further in, nobody can see)
    return skin, mouth


def _posed(how):
    """Where every corner of the file goes in an expression."""
    pts, _, _, lips = _load()
    how = dict(STILL, **how)
    return [out(_moved(p, _grown(p), lip, how)) for p, lip in zip(pts, lips)]


def head(how):
    """The head and neck as (skin, inside of the mouth), and what's under the
    skin left out. uv: where a corner is on the neutral face, seen from the
    front, in meters (the game paints freckles and lips there)."""
    done = _posed(how)
    flat = [out(_grown(p)) for p in _load()[0]]
    parts = []
    for list_ in _faces():
        used = sorted({i for f in list_ for i in f})
        at = {i: k for k, i in enumerate(used)}
        bm = new()
        faces(bm, [done[i] for i in used], [[at[i] for i in f] for f in list_], [[(flat[i].x, flat[i].y) for i in f] for f in list_])
        bm.normal_update()
        parts.append(bm)
    return parts


class Mover:
    """How far each shape moves any spot on the face, and turns the way it
    faces: read off the nearest spot of the file's own head."""

    def __init__(self, base=BIND):
        skin, mouth = _faces()
        self.lists = [[list(t) for f in fs for t in ([f[0], f[k], f[k + 1]] for k in range(1, len(f) - 1))] for fs in (skin, mouth)]
        self.base = _posed(base)
        self.trees = [BVHTree.FromPolygons(self.base, tris, all_triangles=True) for tris in self.lists]
        rest = self._normals(self.base)
        self.by, self.turn = [], []
        for how in SHAPES.values():
            to = _posed({k: (tuple(tuple(x + y for x, y in zip(a, b)) for a, b in zip(base[k], v)) if k in ("corners", "brows") else tuple(x + y for x, y in zip(base[k], v)) if k == "cheeks" else base[k] + v) for k, v in dict(STILL, **how).items()})
            self.by.append([b - a for a, b in zip(self.base, to)])
            self.turn.append([b - a for a, b in zip(rest, self._normals(to))])

    def _normals(self, pts):
        out_ = [Vector() for _ in pts]
        for tris in self.lists:
            for a, b, c in tris:
                n = (pts[b] - pts[a]).cross(pts[c] - pts[a])
                for i in (a, b, c):
                    out_[i] += n
        return [n.normalized() if n.length_squared > 0 else n for n in out_]

    def at(self, p, inner=False):
        """[(moved, turned) for each shape] at p."""
        k = 1 if inner else 0
        q, _, i, _ = self.trees[k].find_nearest(p)
        t = self.lists[k][i]
        a, b, c = (self.base[j] for j in t)
        w = barycentric(q, a, b, c)
        mix = lambda list_: sum((list_[j] * x for j, x in zip(t, w)), Vector())
        return [(mix(by), mix(turn)) for by, turn in zip(self.by, self.turn)]


def barycentric(p, a, b, c):
    u, v, w = b - a, c - a, p - a
    d00, d01, d11, d20, d21 = u.dot(u), u.dot(v), v.dot(v), w.dot(u), w.dot(v)
    d = d00 * d11 - d01 * d01
    if abs(d) < 1e-18:
        return 1.0, 0.0, 0.0
    y, z = (d11 * d20 - d01 * d21) / d, (d00 * d21 - d01 * d20) / d
    y, z = min(1, max(0, y)), min(1, max(0, z))
    return max(0.0, 1 - y - z), y, z


def surface(face="calm"):
    """For fitting things to the head: cast(from, toward) -> (point, normal)."""
    skin, mouth = head(FACES[face] if isinstance(face, str) else face)
    mouth.free()
    tree = BVHTree.FromBMesh(skin)
    skin.free()

    def cast(a, d):
        p, n, _, _ = tree.ray_cast(Vector(a), Vector(d).normalized())
        return p, n

    return cast


# ---- Eyes ----

BALL = EYE_R * K  # an eyeball's radius
SHUT = math.radians(47)  # how far a lid turns, about the line through both eyes


def eye(side):
    """The middle of an eyeball (side: 1 for +x)."""
    p = out(EYE)
    return Vector((side * p.x, p.y, p.z))


def rim(cast, side, n=24):
    """Round an eye's opening from its outer corner, over the top: where the
    skin begins, and the way it faces (seen from the middle of the eyeball)."""
    c = eye(side)
    found = []
    for i in range(n):
        a = math.tau * i / n
        for k in range(8, 64):
            tilt = math.radians(k)
            d = Vector((side * math.cos(a) * math.sin(tilt), math.sin(a) * math.sin(tilt), -math.cos(tilt)))
            p, _ = cast(c + d * BALL * 0.96, d)
            if p is not None and (p - c).length < BALL * 1.5:
                found.append((p, d))
                break
        else:
            found.append((c + d * BALL, d))
    return found
