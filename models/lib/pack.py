# Turns Pieces (shapes.py) into triangles the game can load.
#
# A pack file is gzip'd: "WAK2", the header's length, a JSON header, then for
# each model its corners and triangles as whole numbers. They're written in an
# order, and as differences, that gzip can make small (see _diff). The reader
# is client/src/graphics/models.ts.

import gzip
import hashlib
import json
import math
import os
import pickle
import struct
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import shapes

VERSION = 5  # raise this when the code below changes what comes out
FAR_SHARE = 0.22  # the distant version has at most about this much of the triangles
CACHE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".cache")


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _clean(piece):
    """Drops faces nobody can see (against the floor or wall), makes triangles."""
    bm = piece.bm
    bm.normal_update()
    gone = []
    for f in bm.faces:
        if "ground" in piece.on and f.normal.y < -0.95 and max(v.co.y for v in f.verts) < 0.004:
            gone.append(f)
        elif "wall" in piece.on and f.normal.z < -0.95 and max(v.co.z for v in f.verts) < 0.004:
            gone.append(f)
        elif "ceiling" in piece.on and f.normal.y > 0.95 and min(v.co.y for v in f.verts) > -0.004:
            gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    # Project the pattern onto shapes that didn't lay their own, from
    # whichever side each face mostly looks at.
    uv = bm.loops.layers.uv["uv"]
    own = bm.faces.layers.int["own"]
    for f in bm.faces:
        if f[own]:
            continue
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        up = piece.mats[f.material_index].split("+")[0].split(":")[1] in ("grain", "bark", "wood")
        for loop in f.loops:
            c = loop.vert.co
            if ay > ax and ay > az:
                a, b = c.x, c.z
                if up and _long(f, 2):
                    a, b = b, a
            else:
                a, b = (c.z, c.y) if ax > az else (c.x, c.y)
                if up and _long(f, 1):  # wood grain runs along the longer side
                    a, b = b, a
            loop[uv].uv = (a, b)
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY", ngon_method="BEAUTY")
    dead = [f for f in bm.faces if f.calc_area() < 1e-9]
    bmesh.ops.delete(bm, geom=dead, context="FACES")


def _lamps(piece):
    """Where light comes out: the middle of each pane of glass, which way it
    looks, and its size. Panes side by side share a lamp."""
    bm = piece.bm
    bm.normal_update()
    found = []
    for f in bm.faces:
        pattern = piece.mats[f.material_index].split("+")[0].split(":")[1]
        if pattern not in ("glass", "stained", "rose"):
            continue
        area, c, n = f.calc_area(), f.calc_center_median(), f.normal.copy()
        if area < 0.35:
            continue
        for g in found:
            if g[1].dot(n) > 0.95 and (g[0] - c).length < 3.4:
                g[0] = (g[0] * g[2] + c * area) / (g[2] + area)
                g[2] += area
                break
        else:
            found.append([c.copy(), n, area])
    return [[round(float(v), 2) for v in (*c, *n, area)] for c, n, area in found]


def _long(f, axis):
    lo = [min(v.co[a] for v in f.verts) for a in range(3)]
    hi = [max(v.co[a] for v in f.verts) for a in range(3)]
    span = [hi[a] - lo[a] for a in range(3)]
    return span[axis] >= max(span) - 1e-6


def _apply(obj):
    deps = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
    old = obj.data
    obj.modifiers.clear()
    obj.data = mesh
    bpy.data.meshes.remove(old)


def _directions(n):
    """n directions spread over a dome, more of them toward its top."""
    out = []
    for i in range(n):
        u = (i + 0.5) / n
        a = i * 2.399963
        r = math.sqrt(u)
        out.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    return out


def _shade(mesh, normals, piece, distance, rays):
    """How open each corner is to the sky (ambient occlusion): looks around
    from it in many directions for anything within `distance` meters."""
    verts = [v.co.copy() for v in mesh.vertices]
    tris = [tuple(p.vertices) for p in mesh.polygons]
    lo = Vector([min(v[i] for v in verts) for i in range(3)])
    hi = Vector([max(v[i] for v in verts) for i in range(3)])
    far = 4 * distance + 2
    x0, x1, y0, y1, z0, z1 = lo.x - far, hi.x + far, lo.y - far, hi.y + far, lo.z - far, hi.z + far

    def quad(*pts):
        i = len(verts)
        verts.extend(Vector(p) for p in pts)
        tris.extend([(i, i + 1, i + 2), (i, i + 2, i + 3)])

    if "ground" in piece.on:
        quad((x0, -0.002, z1), (x1, -0.002, z1), (x1, -0.002, z0), (x0, -0.002, z0))
    if "ceiling" in piece.on:
        quad((x0, 0.002, z0), (x1, 0.002, z0), (x1, 0.002, z1), (x0, 0.002, z1))
    if "wall" in piece.on:
        quad((x0, y0, -0.002), (x1, y0, -0.002), (x1, y1, -0.002), (x0, y1, -0.002))
    for bm in piece.block:
        i = len(verts)
        bm.verts.index_update()
        verts.extend(v.co.copy() for v in bm.verts)
        for f in bm.faces:
            vs = [i + v.index for v in f.verts]
            tris.extend((vs[0], vs[k], vs[k + 1]) for k in range(1, len(vs) - 1))
    cast = BVHTree.FromPolygons(verts, tris, all_triangles=True).ray_cast
    dome = _directions(rays)
    out = np.empty(len(mesh.loops), np.float32)
    known = {}
    for i, loop in enumerate(mesh.loops):
        n = Vector(normals[i])
        key = (loop.vertex_index, round(n.x, 2), round(n.y, 2), round(n.z, 2))
        got = known.get(key)
        if got is None:
            n = n.normalized()
            t = n.orthogonal().normalized()
            spin = (loop.vertex_index * 0.7548776) % 1 * math.tau
            t = t * math.cos(spin) + n.cross(t) * math.sin(spin)
            b = n.cross(t)
            o = mesh.vertices[loop.vertex_index].co + n * 0.006
            shut = buried = 0.0
            for dx, dy, dz in dome:
                d = t * dx + b * dy + n * dz
                _, hn, _, dist = cast(o, d, distance)
                if dist is not None:
                    if hn.dot(d) > 0.02:
                        buried += 1  # looking at something's inside
                    else:
                        shut += 1 - (dist / distance) ** 2
            seen = rays - buried
            got = 0.62 if seen < rays * 0.35 else 1 - shut / seen
            known[key] = got
        out[i] = got
    return out


def _numbers(mesh):
    """A mesh's plain numbers: corners' positions, triangles, uv, materials."""
    co = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", co)
    vi = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", vi)
    uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers["uv"].data.foreach_get("uv", uv)
    fm = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get("material_index", fm)
    return co, vi, uv, fm


def _joints(mesh):
    """Where along which chain of joints each vertex is (body.py)."""
    out = []
    for name in ("chain", "along"):
        a = np.zeros(len(mesh.vertices), np.float32)
        if name in mesh.attributes:
            mesh.attributes[name].data.foreach_get("value", a)
        out.append(a)
    return out


def _key(piece, mesh, distance, rays):
    """Changes whenever the finished model would (so unchanged models needn't
    be finished again: working out their shading is the slow part)."""
    h = hashlib.sha1(repr((VERSION, piece.name, piece.mats, piece.on, piece.smooth, piece.tri, distance, rays, sorted(piece.extra.items()), *([piece.details] if piece.details else []))).encode())
    for a in _numbers(mesh):
        h.update(a.tobytes())
    if "tint" in mesh.attributes:
        t = np.empty(len(mesh.vertices), np.float32)
        mesh.attributes["tint"].data.foreach_get("value", t)
        h.update(t.tobytes())
    if piece.skin:
        for a in _joints(mesh):
            h.update(a.tobytes())
    h.update(getattr(piece, "stamp", "").encode())
    if piece.moves:
        h.update(repr((piece.moves.stamp, piece.moves.shapes)).encode())
    h.update(repr([(mat, [tuple(round(c, 3) for c in aim(Vector(p))) for p in ((0, 1, 0), (1, 2, 0), (-1, 3, 1), (0.3, 5, -1))]) for mat, aim in piece.round.items()]).encode())
    for bm in piece.block:
        h.update(repr([tuple(round(c, 4) for c in v.co) for v in bm.verts]).encode())
    return os.path.join(CACHE, h.hexdigest()[:20] + ".pickle")


def _details(obj, area):
    """Marks what may be simplified: not the small things (up to so many square
    meters) laid on bigger ones, or they'd sink into them. Gives how many
    triangles that keeps as they are."""
    mesh = obj.data
    group = list(range(len(mesh.vertices)))

    def root(i):
        while group[i] != i:
            group[i] = group[group[i]]
            i = group[i]
        return i

    for e in mesh.edges:
        a, b = (root(v) for v in e.vertices)
        group[a] = b
    size, count = {}, {}
    for p in mesh.polygons:
        r = root(p.vertices[0])
        size[r] = size.get(r, 0) + p.area
        count[r] = count.get(r, 0) + 1
    free = obj.vertex_groups.new(name="free")
    free.add([i for i in range(len(group)) if size.get(root(i), 9) > area], 1.0, "REPLACE")
    return sum(n for r, n in count.items() if size[r] <= area)


def arrays(piece, distance=0.8, rays=40, most=None):
    """The finished model: numbers per corner and triangles. most: simplify it
    to about this many triangles."""
    lamps = _lamps(piece)
    _clean(piece)
    if piece.laid is not None:
        uv = piece.bm.loops.layers.uv["uv"]
        for f in piece.bm.faces:
            if piece.mats[f.material_index].split("+")[0].split(":")[1] not in piece.laid:
                for loop in f.loops:
                    loop[uv].uv = (0, 0)
    if most and len(piece.bm.faces) > most * 1.2:
        piece.tri = most
    obj = piece.object()
    cached = _key(piece, obj.data, distance, rays)
    if os.path.exists(cached):
        m = obj.data
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(m)
        os.utime(cached)
        with open(cached, "rb") as f:
            return pickle.load(f)
    if piece.tri and len(obj.data.polygons) > piece.tri:
        d = obj.modifiers.new("fewer", "DECIMATE")
        d.ratio = piece.tri / len(obj.data.polygons)
        if piece.details and most is None:
            kept = _details(obj, piece.details)
            d.vertex_group = "free"
            if kept > piece.tri * 0.6:
                print(f"  {piece.name}: {kept} of its {piece.tri} triangles are details")
        d.use_collapse_triangulate = True
        _apply(obj)
    obj.data.shade_smooth()
    obj.data.set_sharp_from_angle(angle=math.radians(piece.smooth))
    w = obj.modifiers.new("normals", "WEIGHTED_NORMAL")
    w.keep_sharp = True
    w.weight = 80
    _apply(obj)
    mesh = obj.data
    n = len(mesh.loops)
    vi = np.empty(n, np.int32)
    mesh.loops.foreach_get("vertex_index", vi)
    co = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", co)
    pos = co.reshape(-1, 3)[vi]
    nor = np.empty(n * 3, np.float32)
    mesh.corner_normals.foreach_get("vector", nor)
    nor = nor.reshape(-1, 3)
    fm = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get("material_index", fm)
    part = np.repeat(fm, 3)
    # Leaves shade as one soft ball, not as hundreds of flat bits.
    for mat, aim in piece.round.items():
        if mat not in piece.mats:
            continue  # (left out from afar)
        k = piece.mats.index(mat)
        known = {}
        for i in np.nonzero(part == k)[0]:
            v = int(vi[i])
            if v not in known:
                known[v] = aim(Vector(pos[i])).normalized()
            nor[i] = known[v]
    if piece.face:
        nor = piece.face(pos, nor, _joints(mesh)[0][vi])
    open_ = _shade(mesh, nor, piece, distance, rays) if rays else np.ones(n, np.float32)
    uv = np.empty(n * 2, np.float32)
    mesh.uv_layers["uv"].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    tone = np.ones(n, np.float32)
    if "tint" in mesh.attributes:  # painted on by the model's own script
        t = np.empty(len(mesh.vertices), np.float32)
        mesh.attributes["tint"].data.foreach_get("value", t)
        tone = 1 + t[vi]
    chain, along = (a[vi] for a in _joints(mesh))
    joints = [np.round(chain[:, None] * 100), np.round(along[:, None] * 100)] if piece.skin else []
    # Corners that are the same share one vertex. Shading is averaged over
    # each, so it blends smoothly.
    key = np.concatenate([np.round(pos * 4000), np.round(nor * 40), np.round(uv * 500), np.round(tone[:, None] * 100), part[:, None], *joints], axis=1).astype(np.int64)
    _, first, inv, count = np.unique(key, axis=0, return_index=True, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    ao = np.bincount(inv, weights=open_) / count
    out = {"pos": pos[first], "nor": nor[first], "uv": uv[first], "ao": ao, "tone": tone[first], "part": part[first], "idx": inv.reshape(-1, 3), "mats": piece.mats, "name": piece.name, "lamps": lamps, "extra": piece.extra}
    keys = ["pos", "nor", "uv", "ao", "tone", "part"]
    if piece.skin:
        out["bones"], out["weights"] = piece.skin(piece, out["pos"], chain[first], along[first])
        keys += ["bones", "weights"]
    if piece.moves:
        # How a face moves: for each corner and each shape, how far it goes and
        # how much it turns (the game mixes them: graphics/faceMoves.ts).
        places, by = piece.moves(out["pos"], [piece.mats[k] for k in out["part"]])
        out["pos"] = np.array([tuple(p) for p in places], np.float32)
        out["moves"] = np.array([[(*moved, *turned) for moved, turned in shapes] for shapes in by], np.float32)
        out["shapes"] = piece.moves.shapes
        keys.append("moves")
    # A better order for the graphics card: vertices as the triangles use them.
    order = np.argsort(out["part"][out["idx"][:, 0]], kind="stable")
    out["idx"] = out["idx"][order]
    seen, remap = np.unique(out["idx"].reshape(-1), return_index=True)
    rank = seen[np.argsort(remap)]
    back = np.empty(len(first), np.int64)
    back[rank] = np.arange(len(rank))
    for k in keys:
        out[k] = out[k][rank]
    out["idx"] = back[out["idx"]]
    m = obj.data
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(m)
    os.makedirs(CACHE, exist_ok=True)
    with open(cached, "wb") as f:
        pickle.dump(out, f)
    return out


def _strips(idx, n, cache=16):
    """The triangles in an order in which each is next to the last few. The
    graphics card remembers the corners it has just worked out, so it has half
    the work, and the file gets smaller. (The "Tipsify" way: Sander, Nehab and
    Barczak, 2007.)"""
    tris = idx.tolist()
    at = [[] for _ in range(n)]
    for t, tri in enumerate(tris):
        for v in tri:
            at[v].append(t)
    live = [len(a) for a in at]
    stamp = [0] * n
    now = cache + 1
    done = [False] * len(tris)
    out, dead = [], []
    v = next((i for i in range(n) if live[i]), -1)
    cursor = 0
    while v >= 0:
        ring = []
        for t in at[v]:
            if done[t]:
                continue
            done[t] = True
            out.append(t)
            for u in tris[t]:
                dead.append(u)
                ring.append(u)
                live[u] -= 1
                if now - stamp[u] > cache:
                    stamp[u] = now
                    now += 1
        best, most = -1, -1
        for u in ring:
            if live[u] > 0:
                old = now - stamp[u]
                k = old if old + 2 * live[u] <= cache else 0
                if k > most:
                    best, most = u, k
        while best < 0 and dead:
            u = dead.pop()
            if live[u] > 0:
                best = u
        while best < 0 and cursor < n:
            if live[cursor] > 0:
                best = cursor
            cursor += 1
        v = best
    return idx[out]


def _ordered(m):
    """The same model, its triangles in a better order (each material by
    itself) and its corners in the order they use them."""
    n = len(m["pos"])
    part = m["part"][m["idx"][:, 0]]
    idx = np.concatenate([_strips(m["idx"][part == k], n) for k in np.unique(part)])
    seen, first = np.unique(idx.reshape(-1), return_index=True)
    rank = seen[np.argsort(first)]
    back = np.empty(n, np.int64)
    back[rank] = np.arange(len(rank))
    out = dict(m, idx=back[idx])
    for k in ("pos", "nor", "uv", "ao", "tone", "part", "bones", "weights", "moves"):
        if k in m:
            out[k] = m[k][rank]
    return out


def _bytes(z, size):
    """Whole numbers, all their low bytes first, then their high ones."""
    return b"".join(((z >> (8 * i)) & 255).astype(np.uint8).tobytes() for i in range(size))


def _diff(a, size):
    """Each column of numbers as steps from one row to the next: neighbors are
    alike, so most are close to 0 (-1 is written as 1, 1 as 2, -2 as 3...)."""
    a = a.reshape(len(a), -1).astype(np.int64)
    d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64))
    half = 1 << (8 * size - 1)
    d = (d + half) % (2 * half) - half
    return _bytes(np.where(d >= 0, d * 2, -d * 2 - 1).T.reshape(-1), size)


def _corners(idx):
    """Triangles as how far back each corner was first used (0: a new one)."""
    flat = idx.reshape(-1).astype(np.int64)
    top = np.maximum.accumulate(np.concatenate([[-1], flat]))[:-1] + 1
    return _bytes(top - flat, 2)


def _moves(m, put):
    """A face's shapes: a byte for each number, against the furthest any goes."""
    if "moves" not in m:
        return {}
    k = float(np.abs(m["moves"][:, :, :3]).max())
    both = np.concatenate([m["moves"][:, :, :3] / k, np.clip(m["moves"][:, :, 3:] / 2, -1, 1)], axis=2)
    return {"shapes": m["shapes"], "far": round(k, 6), "moves": put(_diff(np.round(both * 127), 1))}


def write(path, models, extra=None):
    """models: what arrays() gave. Whole numbers only: positions as 16 bits
    within the model's bounds, directions as 8, uv in 1/256 m or so."""
    head = {"models": {}}
    if extra:
        head.update(extra)
    blob = bytearray()

    def put(data):
        at = len(blob)
        blob.extend(data)
        return at

    for m in map(_ordered, models):
        lo, hi = m["pos"].min(0), m["pos"].max(0)
        span = np.maximum(hi - lo, 1e-6)
        k = max(1e-6, float(np.abs(m["uv"]).max()))
        nv = len(m["pos"])
        assert nv < 65536, (m["name"], nv)
        head["models"][m["name"]] = {
            "n": nv,
            "t": len(m["idx"]),
            "lo": [round(float(v), 5) for v in lo],
            "hi": [round(float(v), 5) for v in hi],
            "uv": round(k, 5),
            "mats": m["mats"],
            **({"lamps": m["lamps"]} if m.get("lamps") else {}),
            **m.get("extra", {}),
            "pos": put(_diff(np.round((m["pos"] - lo) / span * 65535), 2)),
            "nor": put(_diff(np.round(np.clip(m["nor"], -1, 1) * 127), 1)),
            "tex": put(_diff(np.round(m["uv"] / k * 32767), 2)),
            "sur": put(_diff(np.stack([np.round(np.clip(m["ao"], 0, 1) * 255), np.round(np.clip(m["tone"], 0, 2) * 127.5), m["part"]], axis=1), 1)),
            "idx": put(_corners(m["idx"])),
            **_moves(m, put),
            **({"skin": put(_diff(np.concatenate([m["bones"], m["weights"]], axis=1), 1))} if "bones" in m else {}),
        }
    js = json.dumps(head, separators=(",", ":")).encode()
    raw = b"WAK2" + struct.pack("<I", len(js)) + js + bytes(blob)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(gzip.compress(raw, 9, mtime=0))
    print(f"{os.path.basename(path)}: {len(models)} models, {sum(len(m['pos']) for m in models)} corners, {sum(len(m['idx']) for m in models)} triangles, {len(raw) // 1024} KB, {os.path.getsize(path) // 1024} KB zipped")


def _openness(m):
    """How open to the sky each material is, on average over its surface."""
    p = m["pos"][m["idx"]]
    area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
    ao = m["ao"][m["idx"]].mean(axis=1) * area
    part = m["part"][m["idx"][:, 0]]
    return {mat: ao[part == k].sum() / area[part == k].sum() for k, mat in enumerate(m["mats"]) if area[part == k].sum() > 0}


def distant(piece, distance, rays, near):
    """The simpler version of a model for the distance, called "name~". piece:
    made while shapes.far() is on; near: the model as it is up close."""
    if not piece.bm.faces:
        return None  # nothing of it shows from afar
    # (Leaves are lots of tiny shapes: those can't be merged, and needn't be.)
    most = None if piece.round else max(24, round(len(near["idx"]) * FAR_SHARE))
    m = arrays(piece, distance, max(8, rays // 2), most)
    print(f"  {near['name']}: {len(near['idx'])} triangles, {len(m['idx'])} from afar")
    # Just as light or dark as the near one, so the change doesn't show.
    was, now = _openness(near), _openness(m)
    for k, mat in enumerate(m["mats"]):
        if mat in was and now.get(mat, 0) > 0:
            mine = m["part"] == k
            m["ao"][mine] = np.minimum(1, m["ao"][mine] * was[mat] / now[mat])
    m["name"] += "~"
    m["lamps"] = []
    return m


def build(make, path, extra=None):
    """Makes every piece `make` lists and writes them to one pack: each as it
    is up close, and a simpler one for the distance. extra: more for the
    pack's header."""
    t = time.time()
    reset()
    near = {piece.name: arrays(piece, distance, rays) for piece, distance, rays in make()}
    shapes.far(True)
    done = list(near.values()) + [m for m in (distant(*args, near[args[0].name]) for args in make()) if m]
    shapes.far(False)
    write(path, done, extra)
    print(f"  {time.time() - t:.0f} s")
