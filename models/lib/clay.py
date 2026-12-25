# Sculpting in clay, for bodies without a flat side on them: beasts, demons,
# bones, boulders.
#
# A Clay is made of lumps (balls, rods, rounded blocks, stones), each on one
# joint of the creature's skeleton. Neighbors flow into each other, and lumps
# can be dug out too (eye sockets, a mouth). Together they're one number for
# every point in space: how far it is from the surface, below 0 inside. That's
# worked out on a fine grid, the skin is drawn where the number is 0 (by
# Blender's openvdb), and then simplified: many triangles where it curves, few
# where it doesn't.
#
# The lumps also say how the skin bends: every corner goes with the joints
# whose lumps are nearest to it.
#
# Points are numpy arrays here (n rows of x, y, z), so all of them are worked
# out at once.

import hashlib
import math

import bmesh
import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

from . import shapes
from .body import cut as cut_along
from .shapes import TAU, Piece, faces, new

SOFT = -1  # (in a corner's "chain": it goes with several joints; else that one's number)


def _v(p):
    return np.array(tuple(p), np.float32)


def _len(q):
    return np.sqrt(np.einsum("ij,ij->i", q, q))


def other(name):
    """The joint on the other side: armR -> armL."""
    return name[:-1] + "L" if name.endswith("R") else name


# ---- Bumps ----

_WAYS = np.array([(1, 1, 0), (-1, 1, 0), (1, -1, 0), (-1, -1, 0), (1, 0, 1), (-1, 0, 1), (1, 0, -1), (-1, 0, -1), (0, 1, 1), (0, -1, 1), (0, 1, -1), (0, -1, -1)], np.float32)


def _hash(i, seed):
    h = (i[..., 0] * 73856093) ^ (i[..., 1] * 19349663) ^ (i[..., 2] * 83492791) ^ (seed * 2654435761)
    h = (h ^ (h >> 13)) * 1274126177
    return (h ^ (h >> 16)) & 0x7FFFFFFF


def bumps(p, size, seed=0):
    """Smooth random hills, `size` meters across: -1..1."""
    p = np.asarray(p, np.float32) / size
    cell = np.floor(p).astype(np.int64)
    f = p - cell
    u = f * f * f * (f * (f * 6 - 15) + 10)
    out = np.zeros(len(p), np.float32)
    for k in range(8):
        c = np.array([k & 1, (k >> 1) & 1, (k >> 2) & 1])
        g = _WAYS[_hash(cell + c, seed) % 12]
        w = np.prod(np.where(c, u, 1 - u), axis=1)
        out += w * np.einsum("ij,ij->i", g, f - c)
    return np.clip(out * 1.4, -1, 1)


def rough(p, size, seed=0, times=3):
    """Hills with smaller hills on them."""
    out, k = 0, 1.0
    for i in range(times):
        out = out + bumps(p, size * 0.5**i, seed + i * 31) * k
        k *= 0.5
    return out / 1.6


def cells(p, size, seed=0):
    """A wall of pebbles, `size` meters each: (how far each point is from the
    nearest edge between two, 0..1; a random number for its pebble, 0..1)."""
    p = np.asarray(p, np.float32) / size
    cell = np.floor(p).astype(np.int64)
    f = p - cell
    best, second = np.full(len(p), 9.0, np.float32), np.full(len(p), 9.0, np.float32)
    which = np.zeros(len(p), np.int64)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = cell + np.array([dx, dy, dz])
                h = _hash(c, seed)
                at = np.stack([(h % 1021) / 1021, (h // 1021 % 1019) / 1019, (h // 1040399 % 1013) / 1013], axis=1)
                d = _len((np.array([dx, dy, dz]) + at - f).astype(np.float32))
                nearer = d < best
                second = np.where(nearer, best, np.minimum(second, d))
                which = np.where(nearer, h, which)
                best = np.minimum(best, d)
    return np.clip(second - best, 0, 1), (which % 997) / 997


def step(a, b, x):
    """0 below a, 1 above b, smoothly in between."""
    t = np.clip((np.asarray(x) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---- Lines ----


def spline(points, each=6):
    """A smooth line through rows of numbers (x, y, z, and any more, such as
    thickness): that many steps between every two."""
    p = np.array(points, np.float64)
    if len(p) < 3:
        return [tuple(p[0] + (p[-1] - p[0]) * i / each) for i in range(each + 1)]
    ends = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for i in range(1, len(p)):
        a, b, c, d = ends[i - 1 : i + 3]
        for k in range(each):
            t = k / each
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - 3 * c + d - a) * t**3)))
    out.append(tuple(p[-1]))
    return out


# ---- Lumps ----


class Lump:
    def __init__(self, f, lo, hi, soft, joint, dig, what):
        self.f, self.lo, self.hi, self.soft, self.joint, self.dig = f, _v(lo), _v(hi), soft, joint, dig
        self.what = what  # (tells it from any other: see Clay.stamp)


class Clay:
    """cell: the grid's (m), about half as big as the finest detail. mirror:
    only the right half (x > middle) is made, and the left one is its mirror
    image."""

    def __init__(self, cell=0.01, mirror=True, middle=0.0):
        self.cell, self.mirror, self.lumps, self.middle = cell, mirror, [], middle

    # soft: how far around it (m) it flows into the rest. joint: what it moves
    # with. dig: takes away instead.
    def _put(self, f, lo, hi, soft, joint, dig, what):
        self.lumps.append(Lump(f, lo, hi, soft, joint, dig, what))
        return self

    def ball(self, at, r, joint=None, soft=0.03, turn=None, dig=False):
        """An egg: r is a number, or (x, y, z) before `turn` turns it."""
        c, r3 = _v(at), _v(r if isinstance(r, (tuple, list)) else (r, r, r))
        m = None if turn is None else np.array(turn.to_3x3(), np.float32)
        same = bool(np.ptp(r3) < 1e-6)

        def f(p):
            q = p - c
            if same:
                return _len(q) - r3[0]
            if m is not None:
                q = q @ m
            k0 = _len(q / r3)
            return k0 * (k0 - 1) / np.maximum(_len(q / (r3 * r3)), 1e-6)

        reach = np.abs(m) @ r3 if m is not None else r3
        return self._put(f, c - reach, c + reach, soft, joint, dig, ("ball", tuple(at), r, m is not None and m.round(4).tolist()))

    def rod(self, points, joint=None, soft=0.03, flat=1.0, side=(1, 0, 0), dig=False):
        """Along a line of (x, y, z, thickness). flat: how thick it is toward
        `side`, compared with the rest."""
        pts = np.array(points, np.float32)
        s = _v(Vector(side).normalized())
        k = 1 / (flat * flat) - 1

        def f(p):
            best = np.full(len(p), 1e9, np.float32)
            for a, b in zip(pts, pts[1:]):
                ab = b[:3] - a[:3]
                q = p - a[:3]
                t = np.clip((q @ ab) / max(float(ab @ ab), 1e-9), 0, 1)
                q = q - t[:, None] * ab
                d = np.einsum("ij,ij->i", q, q)
                if k:
                    d = np.maximum(d + k * (q @ s) ** 2, 0)
                best = np.minimum(best, np.sqrt(d) - (a[3] + (b[3] - a[3]) * t))
            return best

        big = float(pts[:, 3].max()) * max(1.0, flat)
        return self._put(f, pts[:, :3].min(0) - big, pts[:, :3].max(0) + big, soft, joint, dig, ("rod", pts.round(4).tolist(), flat, tuple(side)))

    def block(self, at, size, joint=None, soft=0.03, bevel=0.02, turn=None, dig=False):
        """A box with rounded edges."""
        c, half = _v(at), _v(size) / 2
        m = None if turn is None else np.array(turn.to_3x3(), np.float32)

        def f(p):
            q = p - c
            if m is not None:
                q = q @ m
            q = np.abs(q) - (half - bevel)
            return _len(np.maximum(q, 0)) + np.minimum(q.max(axis=1), 0) - bevel

        reach = np.abs(m) @ half if m is not None else half
        return self._put(f, c - reach, c + reach, soft, joint, dig, ("block", tuple(at), tuple(size), bevel, m is not None and m.round(4).tolist()))

    def stone(self, at, size, seed, joint=None, soft=0.0, sides=16, worn=0.12, boxy=0.5, turn=None):
        """A boulder: flat faces every which way, their edges worn round.
        boxy: 0 an egg .. 1 a block; worn: how round (of its size)."""
        c, half = _v(at), _v(size) / 2
        m = None if turn is None else np.array(turn.to_3x3(), np.float32)
        rng = np.random.default_rng(seed)
        ways = []
        for i in range(sides):
            # Spread evenly, then shaken a little.
            y = 1 - 2 * (i + 0.5) / sides
            a = i * 2.399963 + rng.uniform(-0.35, 0.35)
            r = math.sqrt(1 - y * y)
            w = np.array([r * math.cos(a), y, r * math.sin(a)]) + rng.uniform(-0.22, 0.22, 3)
            w /= np.linalg.norm(w)
            # As far out as an egg of this size reaches there, or on toward a box's corner.
            egg = math.sqrt(((w * half) ** 2).sum())
            corner = (np.abs(w) * half).sum()
            ways.append((w.astype(np.float32), (egg + (corner - egg) * boxy * 0.55) * rng.uniform(0.86, 1.0)))
        k = worn * float(half.min())

        def f(p):
            q = p - c
            if m is not None:
                q = q @ m
            d = np.full(len(p), -1e9, np.float32)
            for w, far in ways:
                e = q @ w - far
                h = np.maximum(k - np.abs(d - e), 0) / k
                d = np.maximum(d, e) + h * h * k * 0.25
            # (And no further than the box they're cut from.)
            b = np.abs(q) - half
            e = _len(np.maximum(b + k, 0)) + np.minimum((b + k).max(axis=1), 0) - k
            h = np.maximum(k - np.abs(d - e), 0) / k
            return np.maximum(d, e) + h * h * k * 0.25

        reach = np.abs(m) @ half if m is not None else half
        return self._put(f, c - reach, c + reach, soft, joint, False, ("stone", tuple(at), tuple(size), seed, sides, worn, boxy, m is not None and m.round(4).tolist()))

    # ---- The skin ----

    def far_from(self, p):
        """How far each point is from the surface (below 0: inside)."""
        p = self._half(np.asarray(p, np.float32))
        d = np.full(len(p), 1e3, np.float32)
        for l in self.lumps:
            d = _join(d, l.f(p), l.soft, l.dig)
        return d

    def _half(self, p):
        if not self.mirror:
            return p
        p = p.copy()
        p[:, 0] = np.abs(p[:, 0] - self.middle) + self.middle
        return p

    def _surface(self):
        """Its corners, their directions, and four-sided faces."""
        c = self.cell
        solid = [l for l in self.lumps if not l.dig]
        lo = np.min([l.lo for l in solid], axis=0) - 4 * c
        hi = np.max([l.hi for l in solid], axis=0) + 4 * c
        if self.mirror:
            lo[0] = self.middle
        n = np.ceil((hi - lo) / c).astype(int) + 1
        axes = [lo[i] + np.arange(n[i], dtype=np.float32) * c for i in range(3)]
        d = np.full(n, 10 * c, np.float32)
        for l in self.lumps:
            reach = l.soft + 3 * c
            a = np.clip(np.floor((l.lo - reach - lo) / c).astype(int), 0, n)
            b = np.clip(np.ceil((l.hi + reach - lo) / c).astype(int) + 1, 0, n)
            if (b <= a).any():
                continue
            at = tuple(slice(a[i], b[i]) for i in range(3))
            p = np.stack(np.meshgrid(*[axes[i][at[i]] for i in range(3)], indexing="ij"), axis=-1).reshape(-1, 3)
            d[at] = _join(d[at].reshape(-1), l.f(p), l.soft, l.dig).reshape(d[at].shape)
        if self.mirror:
            d = np.concatenate([d[:0:-1], d], axis=0)
            lo[0] = self.middle - (n[0] - 1) * c
        grid = openvdb.FloatGrid(10 * c)
        grid.copyFromArray(np.clip(d, -10 * c, 10 * c))
        pts, quads = grid.convertToQuads(isovalue=0.0)
        pts = pts.astype(np.float32) * c + lo
        # (Facing out: a closed shape's volume is above 0 then.)
        a, b, e, g = (pts[quads[:, i]] for i in range(4))
        if np.einsum("ij,ij->i", a, np.cross(b, e)).sum() + np.einsum("ij,ij->i", a, np.cross(e, g)).sum() < 0:
            quads = quads[:, ::-1]
        return pts, quads

    def skin(self, tris, move=None, blend=None, flow=None, tone=None, index=0):
        """Its skin, of about this many triangles. Each of these is worked out
        for all corners (p, n: where they are and which way they face):
        move: how far out it goes there (m); blend: how much of the second
        color it has (0..1, uv's first number); flow: uv's second number;
        tone: lighter (above 0) or darker. index: this clay's number among its
        beast's (Beast.skin)."""
        pts, quads = self._surface()
        mesh = bpy.data.meshes.new("clay")
        mesh.from_pydata(pts, [], quads)
        normals = _normals(mesh)
        if move is not None:
            pts = pts + normals * np.asarray(move(pts, normals), np.float32)[:, None]
            mesh.vertices.foreach_set("co", pts.astype(np.float32).reshape(-1))
            mesh.update()
            normals = _normals(mesh)
        # How it faces everywhere, for the simpler skin to look as round.
        self.pts, self.normals = pts, normals
        tree = KDTree(len(pts))
        for i, p in enumerate(pts.tolist()):
            tree.insert(p, i)
        tree.balance()
        self.tree = tree
        if shapes.is_far():
            tris = max(12, round(tris * 0.2))
        obj = bpy.data.objects.new("clay", mesh)
        bpy.context.scene.collection.objects.link(obj)
        if len(quads) * 2 > tris:
            d = obj.modifiers.new("fewer", "DECIMATE")
            d.ratio = tris / (len(quads) * 2)
            d.use_collapse_triangulate = True
            deps = bpy.context.evaluated_depsgraph_get()
            done = bpy.data.meshes.new_from_object(obj.evaluated_get(deps), depsgraph=deps)
        else:
            done = mesh.copy()
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(mesh)
        bm = new()
        bm.from_mesh(done)
        bpy.data.meshes.remove(done)
        p = np.array([v.co for v in bm.verts], np.float32)
        n = self.facing(p)
        uvs = [np.zeros(len(p)) if f is None else np.asarray(f(p, n)) for f in (blend, flow)]
        uv, own = bm.loops.layers.uv["uv"], bm.faces.layers.int["own"]
        for face in bm.faces:
            face[own] = 1
            for loop in face.loops:
                i = loop.vert.index
                loop[uv].uv = (float(uvs[0][i]), float(uvs[1][i]))
        shade = None if tone is None else np.asarray(tone(p, n))
        chain, tint = bm.verts.layers.float["chain"], bm.verts.layers.float["tint"]
        for i, v in enumerate(bm.verts):
            v[chain] = SOFT - index
            if shade is not None:
                v[tint] = float(shade[i])
        return bm

    def facing(self, p):
        """Which way the finished skin faces near each point."""
        return self.normals[[self.tree.find(q)[1] for q in np.asarray(p, np.float32).tolist()]]

    # ---- How it bends ----

    def weights(self, p, joints, tight=1.0):
        """For each point, how much it goes with each joint (a column for each
        of `joints`): all with the one whose lumps it's in, blending over about
        a third of a limb's thickness into the next one. tight: less than that."""
        out = np.full((len(p), len(joints)), 1e3, np.float32)
        soft = np.full((len(p), len(joints)), 1.0, np.float32)
        for l in self.lumps:
            if l.dig or l.joint is None:
                continue
            thick = float((l.hi - l.lo).min()) / 2
            sides = [(l.joint, p)]
            if self.mirror and other(l.joint) != l.joint:
                sides.append((other(l.joint), p * _v((-1, 1, 1)) + _v((2 * self.middle, 0, 0))))
            for name, q in sides:
                k = joints.index(name)
                # (A lump in the middle is its own mirror image.)
                d = l.f(q if name != l.joint or not self.mirror or other(l.joint) != l.joint else self._half(q))
                near = d < out[:, k]
                soft[near, k] = max(0.006, thick * 0.36 / tight)
                out[:, k] = np.minimum(out[:, k], d)
        best = out.argmin(axis=1)
        least = out[np.arange(len(p)), best]
        blend = np.maximum(soft[np.arange(len(p)), best][:, None], np.where(out < 900, soft, 0))
        w = np.exp(-np.minimum(((out - least[:, None]) / blend), 30) ** 1.5)
        w[out > 900] = 0
        return w

    def stamp(self):
        """Different for every different clay (pack.py's cache)."""
        return repr([(l.what, l.soft, l.joint, l.dig) for l in self.lumps] + [self.cell, self.mirror, self.middle])


def _join(a, b, k, dig):
    """Two shapes in one, flowing into each other over k meters; or b dug out
    of a."""
    if dig:
        b = -b
        if k <= 0:
            return np.maximum(a, b)
        h = np.maximum(k - np.abs(a - b), 0) / k
        return np.maximum(a, b) + h * h * k * 0.25
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def _normals(mesh):
    n = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertex_normals.foreach_get("vector", n)
    return n.reshape(-1, 3)


class Hung:
    """Something that bends by a rule of its own: how(points) -> {joint: how
    much each point goes with it}."""

    tree = None

    def __init__(self, how):
        self.how = how

    def weights(self, p, joints, tight=1.0):
        w = np.zeros((len(p), len(joints)), np.float32)
        for name, share in self.how(np.asarray(p, np.float32)).items():
            w[:, joints.index(name)] += share
        return w


class Inside:
    """The other side of a clay's skin (torn cloth, seen from within)."""

    def __init__(self, clay):
        self.of, self.tree = clay, clay.tree

    def facing(self, p):
        return -self.of.facing(p)

    def weights(self, p, joints, tight=1.0):
        return self.of.weights(p, joints, tight)


# ---- A creature ----


class Beast(Piece):
    """A model on a skeleton of its own. joints: rows of (name, the one it
    hangs from, and where: right, up and back from that one). A last -1 mirrors
    everything on it (a left wing)."""

    small = 0.02

    def __init__(self, name, joints, smooth=60):
        super().__init__(name, on=None, smooth=smooth)
        self.names = [j[0] for j in joints]
        self.at = {}
        for n, parent, x, y, z, *_ in joints:
            self.at[n] = (self.at[parent] if parent else Vector()) + Vector((x, y, z))
        self.extra["joints"] = [[n, parent or "", *(round(float(v), 4) for v in (x, y, z)), *more] for n, parent, x, y, z, *more in joints]
        self.clays = []
        self.skin = lambda piece, pos, chain, along: self._bones(pos, chain)
        self.face = self._face
        self.tight = 1.0

    # Patterns that need the uv a shape was given. (The rest are laid on by
    # where a spot is; their uv's first number says how worn they are.)
    OWN = ("slit", "membrane", "grain", "shroud")

    def put_on(self, joint, bm, mat, *places, wear=None):
        """A stiff piece that moves with one joint (in the creature's own
        space; places: see Piece.add). wear: 0..1, or f(points)."""
        self._mark(bm, self.names.index(joint), mat, wear)
        return self.add(bm, mat, *places)

    def both(self, joint, bm, mat, place=None, wear=None):
        """The same on the right (given) and on the left."""
        place = place or Matrix.Identity(4)
        self.put_on(joint, bm.copy(), mat, place, wear=wear)
        return self.put_on(other(joint), bm, mat, Matrix.Diagonal((-1, 1, 1, 1)) @ place, wear=wear)

    def hang(self, bm, mat, how, wear=None):
        """A piece that bends by its own rule (see Hung)."""
        self.clays.append(Hung(how))
        at = np.array([v.co for v in bm.verts], np.float32)
        self.stamp = getattr(self, "stamp", "") + hashlib.sha1(self.clays[-1].weights(at, self.names).tobytes()).hexdigest()
        self._mark(bm, SOFT - (len(self.clays) - 1), mat, wear)
        return self.add(bm, mat)

    def _mark(self, bm, number, mat, wear):
        layer = bm.verts.layers.float["chain"]
        for v in bm.verts:
            v[layer] = number
        if wear is None and mat.split("+")[0].split(":")[1] in self.OWN:
            return
        uv, own = bm.loops.layers.uv["uv"], bm.faces.layers.int["own"]
        worn = {}
        if callable(wear):
            verts = list(bm.verts)
            worn = dict(zip(verts, np.asarray(wear(np.array([v.co for v in verts], np.float32))).tolist()))
        for f in bm.faces:
            f[own] = 1
            for loop in f.loops:
                loop[uv].uv = (worn[loop.vert] if worn else wear or 0.0, 0.0)

    def clay(self, clay, mat, tris, cut=None, inside=None, drop=None, **how):
        """The skin of a Clay, bending with its joints. how: see Clay.skin.
        cut(p): only where it's above 0 is kept (torn cloth); inside: what
        its other side is made of, where that can be seen then. drop(p, n):
        true where nothing of it can ever be seen (under clothes)."""
        self.clays.append(clay)
        self.stamp = getattr(self, "stamp", "") + clay.stamp()
        bm = clay.skin(tris, index=len(self.clays) - 1, **how)
        if cut is not None:
            bm, rest, _ = cut_along(bm, lambda v: float(cut(np.array([tuple(v)], np.float32))[0]), 8)
            rest.free()
        if drop is not None:
            at = np.array([v.co for v in bm.verts], np.float32)
            bm.verts.index_update()
            hid = np.asarray(drop(at, clay.facing(at)), bool)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(hid[v.index] for v in f.verts)], context="FACES")
        if inside:
            back = bm.copy()
            verts = list(back.verts)
            n = clay.facing(np.array([v.co for v in verts], np.float32))
            self.clays.append(Inside(clay))
            layer = back.verts.layers.float["chain"]
            deep = np.zeros(len(verts)) if cut is None else np.asarray(cut(np.array([v.co for v in verts], np.float32)))
            for v, d in zip(verts, n.tolist()):
                v.co -= Vector(d) * 0.004
                v[layer] = SOFT - (len(self.clays) - 1)
            hid = {v for v, far in zip(verts, deep.tolist()) if far > 0.085}
            bmesh.ops.delete(back, geom=[f for f in back.faces if all(v in hid for v in f.verts)], context="FACES")
            bmesh.ops.reverse_faces(back, faces=back.faces[:])
            self.add(back, inside)
        return self.add(bm, mat)

    def soft(self, bm, mat, clay):
        """Something else that bends the way a clay (that's in here already)
        does, and is lit like it: its fur."""
        layer = bm.verts.layers.float["chain"]
        for v in bm.verts:
            v[layer] = SOFT - self.clays.index(clay)
        return self.add(bm, mat)

    def _bones(self, pos, chain):
        n = len(pos)
        w = np.zeros((n, len(self.names)), np.float32)
        which = np.round(chain).astype(int)
        for i in np.unique(which):
            mine = which == i
            if i >= 0:
                w[mine, i] = 1
            else:
                w[mine] = self.clays[SOFT - i].weights(pos[mine], self.names, self.tight)
        # The four that count most, as whole numbers that add up to 255.
        bones = np.argsort(-w, axis=1)[:, :4]
        if bones.shape[1] < 4:
            bones = np.pad(bones, ((0, 0), (0, 4 - bones.shape[1])))
        top = np.take_along_axis(w, bones, axis=1)
        top[:, len(self.names) :] = 0
        top /= top.sum(axis=1, keepdims=True)
        top[top < 0.02] = 0
        top /= top.sum(axis=1, keepdims=True)
        whole = np.floor(top * 255 + 0.5).astype(np.int32)
        whole[np.arange(n), whole.argmax(axis=1)] += 255 - whole.sum(axis=1)
        bones = np.where(whole == 0, 0, bones)
        return bones.astype(np.uint8), whole.astype(np.uint8)

    def _face(self, pos, nor, chain):
        """Clay shades as round as it was before it was simplified."""
        which = np.round(chain).astype(int)
        for i in np.unique(which):
            if i < 0 and self.clays[SOFT - i].tree is not None:
                mine = which == i
                nor[mine] = self.clays[SOFT - i].facing(pos[mine])
        return nor


# ---- Fur ----


def fur(clay, count, lie, long, seed=0, wide=0.3, lift=0.35, where=None, blend=None, bend=0.25):
    """Tufts lying on a clay's skin (after Clay.skin). lie(p, n): the way they
    point; long(p, n): how long they are (m); where(p, n): how thickly they
    grow, 0..1; lift: how far they stand off it; blend(p, n): like the skin's,
    a bit more toward the tips. Each is a bent, three-sided spike."""
    if shapes.is_far():
        count = round(count * 0.25)
    rng = np.random.default_rng(seed)
    p, n = clay.pts, clay.normals
    want = np.ones(len(p)) if where is None else np.clip(where(p, n), 0, 1)
    pick = rng.choice(len(p), size=count, replace=False, p=want / want.sum())
    p, n = p[pick], n[pick]
    way = np.asarray(lie(p, n), np.float32)
    way = way + rng.normal(0, 0.16, way.shape)
    way -= n * np.einsum("ij,ij->i", way, n)[:, None]
    way /= np.maximum(_len(way)[:, None], 1e-6)
    size = np.asarray(long(p, n)) * rng.uniform(0.7, 1.25, len(p))
    if shapes.is_far():
        size = size * 1.5
    mix = np.zeros(len(p)) if blend is None else np.asarray(blend(p, n))
    across = np.cross(n, way)
    bm = new()
    tint, uv, own = bm.verts.layers.float["tint"], bm.loops.layers.uv["uv"], bm.faces.layers.int["own"]
    for i in range(len(p)):
        a, w, u, s = Vector(p[i].tolist()), Vector(way[i].tolist()), Vector(n[i].tolist()), Vector(across[i].tolist())
        l, r = float(size[i]), float(size[i]) * wide * 0.5
        shade = float(rng.uniform(-0.1, 0.1))
        ring = [a - u * (r * 0.5) + s * r, a + u * (r * 0.45) - w * (r * 0.4), a - u * (r * 0.5) - s * r]
        mid = a + w * (l * 0.5) + u * (l * lift * 0.5)
        ring2 = [mid + s * (r * 0.8) - u * (r * 0.3), mid + u * (r * 0.45), mid - s * (r * 0.8) - u * (r * 0.3)]
        tip = a + w * l + u * (l * lift * (1 - bend) + 0.0)
        vs = [bm.verts.new(q) for q in ring + ring2 + [tip]]
        for v, t in zip(vs, (-0.3, -0.24, -0.3, 0.02, 0.04, 0.02, 0.24)):
            v[tint] = t + shade
        m = float(mix[i])
        for tri in ((0, 1, 4), (0, 4, 3), (1, 2, 5), (1, 5, 4), (3, 4, 6), (4, 5, 6)):
            face = bm.faces.new([vs[k] for k in tri])
            face[own] = 1
            for loop in face.loops:
                loop[uv].uv = (m, 0.0)
    return bm


def strands(clay, count, long, where, seed=0, wide=0.006, start=0.35, steps=5, weight=1.0, way=None, tuck=0.004, blend=0.0, keep=None):
    """Long hair, in strings that hang from a clay's skin and lie on what's
    under them. long: (shortest, longest); where(p, n): how thickly they grow;
    start: how far they stand up first; way(p, n): the way they're combed;
    keep: other clays they don't go through."""
    if shapes.is_far():
        count, steps, wide = round(count * 0.4), 3, wide * 1.7
    rng = np.random.default_rng(seed)
    p, n = clay.pts, clay.normals
    want = np.clip(where(p, n), 0, 1)
    pick = rng.choice(len(p), size=count, replace=False, p=want / want.sum())
    p, n = p[pick].astype(np.float64), n[pick].astype(np.float64)
    size = rng.uniform(long[0], long[1], count) / steps
    d = n * start + (0 if way is None else np.asarray(way(p, n))) + rng.normal(0, 0.12, p.shape)
    rows = [p - n * tuck]
    at = p.copy()
    solid = [clay, *(keep or [])]
    for i in range(steps):
        d = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
        d = d * 1.0 + np.array([0, -0.75 * weight, 0]) + rng.normal(0, 0.09, p.shape)
        d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
        at = at + d * size[:, None]
        # Off whatever is in the way.
        for c in solid:
            for _ in range(2):
                e = 0.004
                far = c.far_from(at)
                grad = np.stack([c.far_from(at + np.eye(3)[a] * e) - c.far_from(at - np.eye(3)[a] * e) for a in range(3)], axis=1) / (2 * e)
                at = at + grad * np.maximum(0.006 - far, 0)[:, None]
        d = at - rows[-1]
        rows.append(at.copy())
    bm = new()
    tint, uv, own = bm.verts.layers.float["tint"], bm.loops.layers.uv["uv"], bm.faces.layers.int["own"]
    for i in range(count):
        line = [Vector(r[i].tolist()) for r in rows]
        out = Vector(n[i].tolist())
        shade, w = float(rng.uniform(-0.16, 0.12)), wide * float(rng.uniform(0.7, 1.4))
        rings = []
        for j, q in enumerate(line[:-1]):
            t = (line[j + 1] - q).normalized()
            s_ = t.cross(out)
            s_ = s_.normalized() if s_.length > 1e-3 else Vector((1, 0, 0))
            u = s_.cross(t).normalized()
            r = w * (0.55 if j == 0 else 1 - 0.75 * (j / (len(line) - 1)) ** 2)
            rings.append([bm.verts.new(q + s_ * r - u * r * 0.25), bm.verts.new(q + u * r * 0.5), bm.verts.new(q - s_ * r - u * r * 0.25)])
            for v in rings[-1]:
                v[tint] = shade - 0.25 * (1 - j / len(line)) + (0.08 if v is rings[-1][1] else 0)
        tip = bm.verts.new(line[-1])
        tip[tint] = shade + 0.1
        polys = [(a[k], a[(k + 1) % 3], b_[(k + 1) % 3], b_[k]) for a, b_ in zip(rings, rings[1:]) for k in range(3)] + [(rings[-1][k], rings[-1][(k + 1) % 3], tip) for k in range(3)]
        for poly in polys:
            f = bm.faces.new(poly)
            f[own] = 1
            for loop in f.loops:
                loop[uv].uv = (blend, 0.0)
    fix = bm
    bmesh.ops.recalc_face_normals(fix, faces=fix.faces[:])
    return fix


# ---- Horns, claws, teeth ----


def spike(points, n=6, flat=1.0, rows=5, tone=None):
    """A horn, claw or tooth along a smooth line of (x, y, z, thickness) down
    to a point. tone: how much darker or lighter it gets toward the tip."""
    line = spline(points, 3 if shapes.is_far() else max(1, round(rows / max(1, len(points) - 1))))
    path = [Vector(p[:3]) for p in line]
    radii = [max(p[3], 0.0) for p in line]
    n = shapes.fewer(n, 3)
    t0 = (path[1] - path[0]).normalized()
    side = t0.cross(Vector((0, 0, 1)))
    if side.length < 0.1:
        side = t0.cross(Vector((1, 0, 0)))
    side.normalize()
    bm = new()
    verts, polys, uvs = [], [], []
    along = 0.0
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = (side - t * side.dot(t)).normalized()
        up = t.cross(side)
        if i:
            along += (p - path[i - 1]).length
        if i == len(path) - 1 and radii[i] < 1e-4:
            verts.append(p)
            break
        verts += [p + (side * math.cos(TAU * k / n) + up * (math.sin(TAU * k / n) * flat)) * radii[i] for k in range(n)]
    rings = len(path) if radii[-1] >= 1e-4 else len(path) - 1
    for j in range(rings - 1):
        for k in range(n):
            m = (k + 1) % n
            polys.append((j * n + k, j * n + m, (j + 1) * n + m, (j + 1) * n + k))
    if radii[-1] < 1e-4:
        for k in range(n):
            polys.append(((rings - 1) * n + k, (rings - 1) * n + (k + 1) % n, rings * n))
    else:
        polys.append(tuple(range((rings - 1) * n, rings * n)))
    for poly in polys:
        uvs.append([(0.0, 0.0)] * len(poly))
    faces(bm, verts, polys, uvs)
    if tone is not None:
        layer = bm.verts.layers.float["tint"]
        for i, v in enumerate(bm.verts):
            v[layer] = tone * min(1.0, (i // n) / max(1, rings - 1))
    bm.normal_update()
    # (Facing out.)
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return bm
