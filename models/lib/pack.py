# Turns Pieces (shapes.py) into triangles the game can load.
#
# A pack file is gzip'd: "WAK1", the header's length, a JSON header, then for
# each model its corners and triangles as plain numbers. The reader is
# client/src/graphics/models.ts.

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


def _key(piece, mesh, distance, rays):
    """Changes whenever the finished model would (so unchanged models needn't
    be finished again: working out their shading is the slow part)."""
    h = hashlib.sha1(repr((VERSION, piece.name, piece.mats, piece.on, piece.smooth, piece.tri, distance, rays, sorted(piece.extra.items()))).encode())
    for a in _numbers(mesh):
        h.update(a.tobytes())
    if "tint" in mesh.attributes:
        t = np.empty(len(mesh.vertices), np.float32)
        mesh.attributes["tint"].data.foreach_get("value", t)
        h.update(t.tobytes())
    h.update(repr([(mat, [tuple(round(c, 3) for c in aim(Vector(p))) for p in ((0, 1, 0), (1, 2, 0), (-1, 3, 1), (0.3, 5, -1))]) for mat, aim in piece.round.items()]).encode())
    for bm in piece.block:
        h.update(repr([tuple(round(c, 4) for c in v.co) for v in bm.verts]).encode())
    return os.path.join(CACHE, h.hexdigest()[:20] + ".pickle")


def arrays(piece, distance=0.8, rays=40, most=None):
    """The finished model: numbers per corner and triangles. most: simplify it
    to about this many triangles."""
    lamps = _lamps(piece)
    _clean(piece)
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
    open_ = _shade(mesh, nor, piece, distance, rays) if rays else np.ones(n, np.float32)
    uv = np.empty(n * 2, np.float32)
    mesh.uv_layers["uv"].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    tone = np.ones(n, np.float32)
    if "tint" in mesh.attributes:  # painted on by the model's own script
        t = np.empty(len(mesh.vertices), np.float32)
        mesh.attributes["tint"].data.foreach_get("value", t)
        tone = 1 + t[vi]
    # Corners that are the same share one vertex. Shading is averaged over
    # each, so it blends smoothly.
    key = np.concatenate([np.round(pos * 4000), np.round(nor * 40), np.round(uv * 500), np.round(tone[:, None] * 100), part[:, None]], axis=1).astype(np.int64)
    _, first, inv, count = np.unique(key, axis=0, return_index=True, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    ao = np.bincount(inv, weights=open_) / count
    out = {"pos": pos[first], "nor": nor[first], "uv": uv[first], "ao": ao, "tone": tone[first], "part": part[first], "idx": inv.reshape(-1, 3), "mats": piece.mats, "name": piece.name, "lamps": lamps, "extra": piece.extra}
    # A better order for the graphics card: vertices as the triangles use them.
    order = np.argsort(out["part"][out["idx"][:, 0]], kind="stable")
    out["idx"] = out["idx"][order]
    seen, remap = np.unique(out["idx"].reshape(-1), return_index=True)
    rank = seen[np.argsort(remap)]
    back = np.empty(len(first), np.int64)
    back[rank] = np.arange(len(rank))
    for k in ("pos", "nor", "uv", "ao", "tone", "part"):
        out[k] = out[k][rank]
    out["idx"] = back[out["idx"]]
    m = obj.data
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(m)
    os.makedirs(CACHE, exist_ok=True)
    with open(cached, "wb") as f:
        pickle.dump(out, f)
    return out


def write(path, models, extra=None):
    """models: what arrays() gave. Whole numbers only: positions as 16 bits
    within the model's bounds, directions as 8, uv in 1/256 m or so."""
    head = {"models": {}}
    if extra:
        head.update(extra)
    blob = bytearray()

    def put(a):
        while len(blob) % 4:
            blob.append(0)
        at = len(blob)
        blob.extend(a.tobytes())
        return at

    for m in models:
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
            "pos": put(np.round((m["pos"] - lo) / span * 65535).astype("<u2")),
            "nor": put(np.round(np.clip(m["nor"], -1, 1) * 127).astype("i1")),
            "tex": put(np.round(m["uv"] / k * 32767).astype("<i2")),
            "sur": put(np.stack([np.round(np.clip(m["ao"], 0, 1) * 255), np.round(np.clip(m["tone"], 0, 2) * 127.5), m["part"]], axis=1).astype("u1")),
            "idx": put(m["idx"].astype("<u2")),
        }
    js = json.dumps(head, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    raw = b"WAK1" + struct.pack("<I", len(js)) + js + bytes(blob)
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


def build(make, path):
    """Makes every piece `make` lists and writes them to one pack: each as it
    is up close, and a simpler one for the distance."""
    t = time.time()
    reset()
    near = {piece.name: arrays(piece, distance, rays) for piece, distance, rays in make()}
    shapes.far(True)
    done = list(near.values()) + [m for m in (distant(*args, near[args[0].name]) for args in make()) if m]
    shapes.far(False)
    write(path, done)
    print(f"  {time.time() - t:.0f} s")
