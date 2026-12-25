# Hands, posed without a skeleton: each finger is bent along its length like
# a garden hose, so it keeps its thickness at the joints.
#
# The hand itself is "Hand - Stylized" from Blender Studio's Human Base
# Meshes (public domain, CC0), kept in data/hand.json. It's a right hand,
# hanging down: fingers along -z, the thumb toward +x, the palm facing +y,
# the wrist cut at z = 0. posed() gives it back in that same space.

import json
import math
import os

from mathutils import Matrix, Quaternion, Vector

from .shapes import faces, new, smooth

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "hand.json")

# Each finger: how far down it its knuckle, two joints and tip are (-z), where
# its middle line runs at the knuckle and at the tip (x, y), half its thickness.
FINGERS = {
    "index": ((0.113, 0.162, 0.194, 0.224), (0.0315, -0.005), (0.0385, 0.005), 0.0115),
    "middle": ((0.117, 0.170, 0.203, 0.234), (0.0085, -0.009), (0.0120, 0.001), 0.0115),
    "ring": ((0.113, 0.163, 0.195, 0.223), (-0.0135, -0.0075), (-0.0165, 0.000), 0.0110),
    "little": ((0.106, 0.146, 0.171, 0.196), (-0.0340, -0.004), (-0.0410, 0.000), 0.0092),
}
ORDER = ["index", "middle", "ring", "little"]
# The thumb: where its three bones meet, and its tip.
THUMB = [Vector(p) for p in ((0.018, 0.008, -0.036), (0.049, 0.019, -0.083), (0.067, 0.031, -0.117), (0.080, 0.034, -0.145))]
WIDE = 0.0105  # a joint bends over this much of the finger, each way


def _line(name, s):
    """A finger's middle line at rest, s meters down from the wrist."""
    joints, a, b, _ = FINGERS[name]
    t = (s - joints[0]) / (joints[3] - joints[0])
    return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t


def _curl(name, angles, spread):
    """Where that finger's skin goes: f(point) -> point."""
    joints, a, b, _ = FINGERS[name]
    lean = math.atan2(b[1] - a[1], joints[3] - joints[0])
    turns = [math.radians(t) for t in angles]

    def bend(s):
        return sum(t * smooth(((s - j) / WIDE + 1) / 2) for t, j in zip(turns, joints))

    # The bent middle line, in half-millimeter steps.
    step = 0.0005
    start = joints[0] - WIDE
    y, z = _line(name, start)[1], -start
    table = [(y, z)]
    for i in range(int((joints[3] - start + 0.02) / step)):
        t = bend(start + (i + 0.5) * step) + lean
        y += math.sin(t) * step
        z -= math.cos(t) * step
        table.append((y, z))

    def go(p):
        s = -p.z
        if s <= start:
            return p.copy()
        k = min(len(table) - 1.001, (s - start) / step)
        i = int(k)
        cy = table[i][0] + (table[i + 1][0] - table[i][0]) * (k - i)
        cz = table[i][1] + (table[i + 1][1] - table[i][1]) * (k - i)
        t = bend(s)
        n = p.y - _line(name, s)[1]
        return Vector((p.x + math.tan(math.radians(spread)) * max(0.0, s - joints[0]), cy + n * math.cos(t), cz + n * math.sin(t)))

    return go


def _near(p, a, b):
    """How far along a-b the closest point is (0..1), and its distance."""
    d = b - a
    t = max(0.0, min(1.0, (p - a).dot(d) / d.length_squared))
    return t, (p - (a + d * t)).length


def _thumb(to, twist):
    """to: where its joints and tip go."""
    bones = []
    turn = Quaternion()
    for i in range(3):
        was, now = (THUMB[i + 1] - THUMB[i]).normalized(), (to[i + 1] - to[i]).normalized()
        turn = (turn @ was).rotation_difference(now) @ turn
        q = Quaternion(now, math.radians(twist) * (0.35, 0.8, 1.0)[i]) @ turn
        bones.append((q, THUMB[i], to[i]))

    def go(p):
        # Which bone moves it: the last whose joint it's past, blended near the joint.
        best = None
        for i in range(3):
            t, far = _near(p, THUMB[i], THUMB[i + 1])
            if best is None or far < best[2] - 1e-6:
                best = (i, t, far)
        i, t, _ = best
        at = i + t
        out = Vector()
        total = 0.0
        for k, (q, a, b) in enumerate(bones):
            w = max(0.0, 1 - abs(at - (k + 0.5)) / 0.78) ** 1.5
            if w > 0:
                out += (b + q @ (p - a)) * w
                total += w
        return out / total

    return go


def _thumbness(p):
    """How much of a spot belongs to the thumb, 0..1."""
    if p.z < -0.146 and p.x < 0.06:
        return 0.0
    _, tip = _near(p, THUMB[1], THUMB[3])
    _, base = _near(p, THUMB[0], THUMB[1])
    on = 1 - smooth((tip - 0.0165) / 0.010)
    if p.x < 0.047 and p.z < -0.108:
        on = 0.0  # the side of the index finger
    heel = (1 - smooth((base - 0.012) / 0.024)) * smooth((p.y + 0.004) / 0.018)
    # (Its muscle moves less, the closer to the wrist.)
    heel *= smooth((-p.z - 0.022) / 0.045)
    return max(on, heel * 0.9)


def posed(curl, thumb=None, twist=0.0, spread=(0, 0, 0, 0)):
    """The hand as a mesh. curl: for each finger (index first) its three
    joints' angles in degrees; thumb: where its joints and tip go."""
    with open(DATA) as f:
        data = json.load(f)
    pts = [Vector(data["v"][i : i + 3]) / 10000 for i in range(0, len(data["v"]), 3)]
    curls = [_curl(n, a, s) for n, a, s in zip(ORDER, curl, spread)]
    move_thumb = _thumb([Vector(p) for p in thumb], twist) if thumb else None
    out = []
    thumbs = []
    for p in pts:
        # Between two fingers (the web, the palm): a bit of both.
        xs = [_line(n, max(-p.z, FINGERS[n][0][0]))[0] for n in ORDER]
        k = 0
        while k < 3 and p.x < xs[k + 1]:
            k += 1
        if p.x >= xs[0]:
            q = curls[0](p)
        elif k == 3:
            q = curls[3](p)
        else:
            t = (xs[k] - p.x) / (xs[k] - xs[k + 1])
            hard = smooth((-p.z - 0.128) / 0.016)  # past the web it's one or the other
            t += ((1.0 if t > 0.5 else 0.0) - t) * hard
            q = curls[k](p) * (1 - t) + curls[k + 1](p) * t
        w = _thumbness(p)
        if move_thumb and w > 0:
            q = q.lerp(move_thumb(p), w)
        thumbs.append(w)
        out.append(q)
    bm = new()
    # (For clothes: how far down the hand a corner was before, and how much of
    # it belongs to the thumb.)
    rest, thumb_part = bm.verts.layers.float.new("rest"), bm.verts.layers.float.new("thumb")
    faces(bm, out, data["f"])
    bm.verts.ensure_lookup_table()
    for v, p, w in zip(bm.verts, pts, thumbs):
        v[rest], v[thumb_part] = p.z, w
    return bm


def grip(r, at=(0.0, -0.098), tight=0.0015):
    """Fingers closed round a rod of radius r that lies along x, and where its
    middle is (y, z)."""
    cy, cz = 0.0135 + r + at[0], at[1]
    curl = []
    for name in ORDER:
        joints, a, _, half = FINGERS[name]
        y, z, t = a[1], -joints[0], 0.0
        touch = r + half - tight
        angles = []
        for i, most in enumerate((88, 104, 72)):
            long = joints[i + 1] - joints[i]
            best = 0
            for deg in range(0, most + 1):
                u = t + math.radians(deg)
                _, far = _near(Vector((0, cy, cz)), Vector((0, y, z)), Vector((0, y + math.sin(u) * long, z - math.cos(u) * long)))
                if far < touch and deg > 0:
                    break
                best = deg
            t += math.radians(best)
            y += math.sin(t) * long
            z -= math.cos(t) * long
            angles.append(best)
        curl.append(angles)
    return curl, (cy, cz)


def over(at, r):
    """The thumb closed over the fingers, round a rod of radius r at (y, z)."""
    y, z = at
    return [THUMB[0], (0.050, y + r * 0.6 + 0.004, z + 0.028), (0.041, y + r + 0.034, z + 0.004), (0.017, y + r + 0.036, z - 0.018)]


# Hand space to a weapon's: its grip runs up y, the fingers point ahead (-z)
# and the back of a right hand faces +x.
HOLD = Matrix(((0, -1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
