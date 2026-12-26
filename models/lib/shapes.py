# Building blocks for the game's models, for Blender's Python (see README.md).
#
# Everything is in the game's own space: meters, y up, and a model's front
# faces +z. A Piece collects shapes made of named materials ("trim:rock",
# meaning the level's trim color drawn with the rough stone pattern), then
# pack.py turns it into triangles.

import math

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

TAU = math.pi * 2


def rot(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def move(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def scale(x, y=None, z=None):
    y = x if y is None else y
    z = x if z is None else z
    return Matrix.Diagonal((x, y, z, 1))


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


class Rand:
    """Repeatable random numbers, so a rebuild gives the same models."""

    def __init__(self, seed):
        self.s = seed * 7919 + 17

    def __call__(self, a=0.0, b=1.0):
        self.s = (self.s * 16807) % 2147483647
        return a + (b - a) * (self.s / 2147483647)


# ---- Levels of detail ----

FAR = False


def far(on):
    """While on, every shape comes out simpler: the version of a model that's
    drawn from a distance (pack.py makes both)."""
    global FAR
    FAR = on


def is_far():
    return FAR


def fewer(n, least=3):
    """How many steps to make a curve of, instead of n."""
    return max(min(n, least), round(n * 0.4)) if FAR else n


def simplify(pts, tol, closed=False):
    """Leaves out points that hardly change a line's shape."""
    pts = list(pts)
    if len(pts) < 4:
        return pts
    if closed:
        # Split where it's widest, so both halves have fixed ends.
        a = max(range(len(pts)), key=lambda i: (Vector(pts[i]) - Vector(pts[0])).length)
        one, two = simplify(pts[: a + 1], tol), simplify(pts[a:] + pts[:1], tol)
        out = one[:-1] + two[:-1]
        return out if len(out) >= 3 else pts
    keep = {0, len(pts) - 1}
    todo = [(0, len(pts) - 1)]
    while todo:
        i, j = todo.pop()
        if j - i < 2:
            continue
        a, b = Vector(pts[i]), Vector(pts[j])
        d = b - a
        worst, at = 0.0, None
        for k in range(i + 1, j):
            v = Vector(pts[k]) - a
            off = (v - d * (max(0.0, min(1.0, v.dot(d) / d.length_squared)) if d.length_squared > 0 else 0)).length
            if off > worst:
                worst, at = off, k
        if worst > tol:
            keep.add(at)
            todo += [(i, at), (at, j)]
    return [pts[i] for i in sorted(keep)]


ROUGH = 0.03  # meters a far shape may be off


# ---- Meshes ----


def new():
    """An empty mesh. uv: meters along the surface; own: 1 where a shape laid
    its own uv (curved walls, roofs), 0 where pack.py should project it; tint:
    lighter (above 0) or darker; chain and along: the joints that move it
    (body.py)."""
    bm = bmesh.new()
    bm.loops.layers.uv.new("uv")
    bm.faces.layers.int.new("own")
    for name in ("tint", "chain", "along"):
        bm.verts.layers.float.new(name)
    return bm


def faces(bm, verts, polys, uvs=None):
    """Adds vertices and polygons; uvs: one (u, v) per corner per polygon."""
    uv = bm.loops.layers.uv["uv"]
    own = bm.faces.layers.int["own"]
    vs = [bm.verts.new(v) for v in verts]
    out = []
    for i, p in enumerate(polys):
        ring = [vs[k] for k in p]
        if len(set(ring)) < 3:
            continue
        try:
            f = bm.faces.new(ring)
        except ValueError:
            continue  # the same face twice
        if uvs is not None:
            f[own] = 1
            for loop, c in zip(f.loops, uvs[i]):
                loop[uv].uv = c
        out.append(f)
    return out


def chamfer(bm, width, segments=1, angle=30):
    """Takes the sharpness off edges (stone and wood never have razor edges)."""
    if width <= 0 or FAR:
        return bm
    edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > math.radians(angle)]
    if edges:
        bmesh.ops.bevel(bm, geom=edges, offset=width, segments=segments, profile=0.5, affect="EDGES", clamp_overlap=True)
    return bm


def box(x0, x1, y0, y1, z0, z1, bevel=0.0):
    bm = new()
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    faces(bm, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    return chamfer(bm, bevel)


def cube(w, h, d, bevel=0.0):
    """A block standing on y = 0, centered."""
    return box(-w / 2, w / 2, 0, h, -d / 2, d / 2, bevel)


def _area(poly):
    return 0.5 * sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))


def ccw(poly):
    return list(poly) if _area(poly) > 0 else list(reversed(poly))


def prism(outline, z0, z1, holes=(), bevel=0.0, back=True):
    """A flat shape (points in x, y) with holes, given thickness along z."""
    if FAR:
        outline = simplify(outline, ROUGH, True)
        holes = [simplify(h, ROUGH, True) for h in holes if max(max(q[i] for q in h) - min(q[i] for q in h) for i in (0, 1)) > 0.35]
    bm = new()
    rings = [ccw(outline)] + [list(reversed(ccw(h))) for h in holes]
    flat = [p for r in rings for p in r]
    tris = tessellate_polygon([[Vector((p[0], p[1], 0)) for p in r] for r in rings])
    n = len(flat)
    verts = [(x, y, z1) for x, y in flat] + [(x, y, z0) for x, y in flat]
    polys = []
    for t in tris:
        a, b, c = (flat[i] for i in t)
        if (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) < 0:
            t = t[::-1]
        polys.append(tuple(t))
        if back:
            polys.append(tuple(i + n for i in reversed(t)))
    start = 0
    for r in rings:
        k = len(r)
        for i in range(k):
            j = (i + 1) % k
            polys.append((start + i, start + i + n, start + j + n, start + j))
        start += k
    faces(bm, verts, polys)
    if bevel:
        # Only the rims (front and holes' edges), not the seams between flat triangles.
        chamfer(bm, bevel, angle=40)
    return bm


def lathe(profile, n=16, arc=TAU, phase=0.0, sx=1.0, sz=1.0, cap=True, vfrom=None, sides=False):
    """Spins a profile of (radius, y) points round the y axis. Its uv: meters
    round the shape, and along the profile (or height, if vfrom='y').
    sides: n flat sides, not a rough circle."""
    if FAR:
        profile = simplify(profile, ROUGH)
        if not sides:
            n = fewer(n, 5)
    bm = new()
    full = abs(arc - TAU) < 1e-6
    steps = n if full else n + 1
    verts, index = [], []
    for r, y in profile:
        row = []
        if r < 1e-6:
            verts.append((0, y, 0))
            row = [len(verts) - 1] * steps
        else:
            for i in range(steps):
                a = phase + arc * i / n
                row.append(len(verts))
                verts.append((math.sin(a) * r * sx, y, math.cos(a) * r * sz))
        index.append(row)
    along = [0.0]
    for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
        along.append(along[-1] + math.hypot(r1 - r0, y1 - y0))
    if vfrom == "y":
        along = [y for _, y in profile]
    around = max(r for r, _ in profile)
    polys, uvs = [], []
    for j in range(len(profile) - 1):
        for i in range(n):
            k = (i + 1) % steps
            quad = [index[j][i], index[j][k], index[j + 1][k], index[j + 1][i]]
            u0, u1 = arc * i / n * around, arc * (i + 1) / n * around
            uv = [(u0, along[j]), (u1, along[j]), (u1, along[j + 1]), (u0, along[j + 1])]
            keep = [q for q in range(4) if quad[q] != quad[q - 1]]
            if len(keep) >= 3:
                polys.append(tuple(quad[q] for q in keep))
                uvs.append([uv[q] for q in keep])
    faces(bm, verts, polys, uvs)
    if cap and full:
        for row, up in ((index[0], False), (index[-1], True)):
            if profile[-1 if up else 0][0] > 1e-6:
                bm.verts.ensure_lookup_table()
                ring = [bm.verts[i] for i in row]
                try:
                    bm.faces.new(ring if up else ring[::-1])
                except ValueError:
                    pass
    return bm


def prismatic(profile, sides=8, **kw):
    """A lathe with few, flat sides (octagonal turrets, spires); radii are to
    the middle of a side, and a side faces +z."""
    k = 1 / math.cos(math.pi / sides)
    return lathe([(r * k, y) for r, y in profile], sides, phase=math.pi / sides, sides=True, **kw)


def loft(rings, closed=True, caps=True, uvs=True):
    """Skins a surface over rings of points (each the same number of them)."""
    bm = new()
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    polys, uv = [], []
    girth = [0.0]
    big = max(rings, key=lambda r: sum((Vector(a) - Vector(b)).length for a, b in zip(r, r[1:])))
    for a, b in zip(big, big[1:] + big[:1]):
        girth.append(girth[-1] + (Vector(a) - Vector(b)).length)
    v = [0.0]
    for r0, r1 in zip(rings, rings[1:]):
        v.append(v[-1] + sum((Vector(a) - Vector(b)).length for a, b in zip(r0, r1)) / n)
    for j in range(len(rings) - 1):
        for i in range(n if closed else n - 1):
            k = (i + 1) % n
            polys.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
            uv.append([(girth[i], v[j]), (girth[i + 1], v[j]), (girth[i + 1], v[j + 1]), (girth[i], v[j + 1])])
    if closed and caps:
        polys.append(tuple(reversed(range(n))))
        polys.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
        uv += [[(verts[i][0], verts[i][2]) for i in polys[-2]], [(verts[i][0], verts[i][2]) for i in polys[-1]]]
    faces(bm, verts, polys, uv if uvs else None)
    return bm


def tube(path, radius, n=8, caps=True, flat=1.0):
    """A pipe along a path of points; radius: a number, or one per point."""
    pts = [Vector(p) for p in path]
    radii = list(radius) if isinstance(radius, (list, tuple)) else [radius] * len(pts)
    if FAR:
        n = 3 if n <= 5 else 4
        kept = {tuple(p) for p in simplify([tuple(p) for p in pts], ROUGH * 1.5)}
        pick = [i for i, p in enumerate(pts) if tuple(p) in kept]
        pts, radii = [pts[i] for i in pick], [radii[i] for i in pick]
    rings = []
    t0 = (pts[1] - pts[0]).normalized()
    side = t0.cross(Vector((0, 0, 1)))
    if side.length < 0.1:
        side = t0.cross(Vector((1, 0, 0)))
    side.normalize()
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = (side - t * side.dot(t)).normalized()
        up = t.cross(side)
        rings.append([tuple(p + (side * math.cos(a) + up * (math.sin(a) * flat)) * max(radii[i], 1e-4)) for a in (TAU * k / n for k in range(n))])
    return loft(rings, caps=caps)


def sweep(profile, path, closed=False, up=(0, 0, 1), caps=True, uv_shift=0.0):
    """Runs a molding's cross-section along a path, mitered at the corners.

    profile: (out, high) points; `up` is the way "high" points; "out" is to the
    path's right seen from up's tip (outward for a path going clockwise)."""
    up = Vector(up).normalized()
    if FAR:
        profile = simplify(profile, ROUGH)
        path = simplify([tuple(p) for p in path], ROUGH * 1.5, closed)
    pts = [Vector(p) for p in path]
    n = len(pts)
    rings = []
    for i in range(n):
        a = pts[i] - pts[i - 1] if (i > 0 or closed) else pts[1] - pts[0]
        b = pts[(i + 1) % n] - pts[i] if (i < n - 1 or closed) else a
        if i == 0 and not closed:
            a = b
        ra, rb = a.cross(up).normalized(), b.cross(up).normalized()
        r = ra + rb
        r = r.normalized() if r.length > 1e-6 else ra
        k = 1 / max(0.35, r.dot(ra))
        rings.append([tuple(pts[i] + r * (o * k) + up * h) for o, h in profile])
    if closed:
        rings.append(rings[0])
    bm = new()
    m = len(profile)
    verts = [p for r in rings for p in r]
    along = [uv_shift]
    for r0, r1 in zip(rings, rings[1:]):
        along.append(along[-1] + sum((Vector(a) - Vector(b)).length for a, b in zip(r0, r1)) / m)
    across = [0.0]
    for p, q in zip(profile, profile[1:]):
        across.append(across[-1] + math.hypot(q[0] - p[0], q[1] - p[1]))
    polys, uvs = [], []
    for j in range(len(rings) - 1):
        for i in range(m - 1):
            polys.append((j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i))
            uvs.append([(along[j], across[i]), (along[j], across[i + 1]), (along[j + 1], across[i + 1]), (along[j + 1], across[i])])
    faces(bm, verts, polys, uvs)
    if caps and not closed:
        bm.verts.ensure_lookup_table()
        for start, flip in ((0, True), ((len(rings) - 1) * m, False)):
            ring = [bm.verts[start + i] for i in range(m)]
            if len({tuple(round(c, 5) for c in v.co) for v in ring}) >= 3:
                try:
                    bm.faces.new(ring[::-1] if flip else ring)
                except ValueError:
                    pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    fix_normals(bm)
    return bm


def fix_normals(bm):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def ball(rx, ry=None, rz=None, seg=14, rings=8):
    """A smooth ball (or egg)."""
    ry = rx if ry is None else ry
    rz = rx if rz is None else rz
    if FAR:
        seg, rings = fewer(seg, 5), max(3, round(rings * 0.5))
    return lathe([(math.sin(math.pi * i / rings), -math.cos(math.pi * i / rings) * ry) for i in range(rings + 1)], seg, sx=rx, sz=rz, cap=False, sides=True)


def subdivide(bm, cuts=1, smoothness=0.0):
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True, smooth=smoothness)
    return bm


def displace(bm, fn):
    """Moves every vertex: fn(Vector, normal) -> offset along the normal, or a Vector."""
    bm.normal_update()
    for v, d in [(v, fn(v.co, v.normal)) for v in bm.verts]:
        v.co += d if isinstance(d, Vector) else v.normal * d
    return bm


def turn_uv(bm):
    """Swaps u and v (wood grain and bark run along u)."""
    uv = bm.loops.layers.uv["uv"]
    for f in bm.faces:
        for loop in f.loops:
            a, b = loop[uv].uv
            loop[uv].uv = (b, a)
    return bm


def tint(bm, fn):
    """Paints every corner lighter or darker: a number, or fn(Vector)."""
    layer = bm.verts.layers.float["tint"]
    for v in bm.verts:
        v[layer] = fn(v.co) if callable(fn) else fn
    return bm


def transform(bm, m):
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    if m.determinant() < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return bm


# ---- 2D shapes: gothic arches and tracery ----


def arc(cx, cy, r, a0, a1, n):
    """Points on a circle from a0 to a1 (degrees, counterclockwise from +x)."""
    n = fewer(n, 1 if abs(a1 - a0) <= 90 else 3)
    return [(cx + r * math.cos(math.radians(lerp(a0, a1, i / n))), cy + r * math.sin(math.radians(lerp(a0, a1, i / n)))) for i in range(n + 1)]


def pointed(w, spring, n=8, sharp=1.0, y0=0.0, cx=0.0, close=True):
    """A gothic arch's outline: up the left side, over the point, down the
    right. sharp = 1: equilateral (its height above the spring is .87 w);
    bigger is steeper, 0.5 is round. close=False leaves out the straight legs."""
    n = fewer(n, 3)
    r = w * sharp
    left_c, right_c = w / 2 - r, r - w / 2  # each arc's center, on the spring line
    top = math.degrees(math.acos(max(-1.0, min(1.0, (r - w / 2) / r))))
    left = [(cx + right_c - r * math.cos(math.radians(t)), spring + r * math.sin(math.radians(t))) for t in (top * i / n for i in range(n + 1))]
    right = [(2 * cx - x, y) for x, y in reversed(left[:-1])]
    pts = left + right
    return ([(cx - w / 2, y0)] + pts + [(cx + w / 2, y0)]) if close else pts


def arch_top(w, spring, sharp=1.0):
    r = w * sharp
    return spring + math.sqrt(max(0.0, r * r - (r - w / 2) ** 2))


def circle(cx, cy, r, n=20, phase=0.0):
    n = fewer(n, 6)
    return [(cx + r * math.cos(phase + TAU * i / n), cy + r * math.sin(phase + TAU * i / n)) for i in range(n)]


def foil(cx, cy, r, lobes=4, n=6, phase=0.0, deep=0.52):
    """A quatrefoil (or trefoil, cinquefoil...) opening that fits in radius r."""
    n = fewer(n, 2)
    lr = r * math.sin(math.pi / lobes) / (1 + math.sin(math.pi / lobes)) * (1.0 + 0.25 * deep)
    d = r - lr
    half = math.pi / lobes + math.asin(min(1, d * math.sin(math.pi / lobes) / lr)) if lr < d * 1.0001 else math.pi * 0.75
    half = min(half, math.pi * 0.92)
    pts = []
    for k in range(lobes):
        a = phase + TAU * k / lobes
        x, y = cx + d * math.cos(a), cy + d * math.sin(a)
        for i in range(n + 1):
            t = a - half + 2 * half * i / n
            pts.append((x + lr * math.cos(t), y + lr * math.sin(t)))
    return pts


def rounded(w, h, r, n=3, x=0.0, y=0.0):
    """A rectangle with rounded corners, centered on (x, y)."""
    pts = []
    for cx, cy, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        pts += arc(x + cx, y + cy, r, a, a + 90, n)
    return pts


# ---- Pieces ----


class Piece:
    """One finished model: shapes with materials. A material is
    "color:pattern", with extras after a "+":
      fine  - small ornament, left out on Low quality
      glow  - shines (lit glass, flames)
    `on`: what it stands on or against, for the shading in its corners:
    "ground" (y = 0), "wall" (z = 0), "ceiling" (y = 0, hanging) or None."""

    def __init__(self, name, on="ground", smooth=32, tri=None):
        self.name = name
        self.on = on if isinstance(on, (list, tuple)) else [on]
        self.smooth = smooth
        self.tri = tri  # at most this many triangles (decimated)
        self.bm = new()
        self.mats = []
        self.block = []  # extra shapes that only cast shade
        self.extra = {}  # anything else the game wants to know
        self.skin = None  # f(piece, places, chain, along) -> joints, weights: it bends (body.py)
        self.details = None  # things this small (m2) aren't simplified with the rest
        self.laid = None  # the only patterns whose uv the game needs (None: all)
        self.round = {}  # material -> f(point): the way it should seem to face (leaves)
        self.face = None  # f(points, normals, chain) -> normals: the same for all corners at once (clay.py)
        self.moves = None  # f(points, materials) -> places, how far each of its shapes moves each corner (a face: people.py)

    def add(self, bm, mat, *places):
        """Adds a shape; places: one or more matrices (default: as it is)."""
        if FAR and not self.shows(bm, mat, places):
            bm.free()
            return self
        if mat not in self.mats:
            self.mats.append(mat)
        slot = self.mats.index(mat)
        for f in bm.faces:
            f.material_index = slot
        mesh = bpy.data.meshes.new("tmp")
        for m in places or (Matrix.Identity(4),):
            copy = bm.copy()
            transform(copy, m)
            copy.to_mesh(mesh)
            copy.free()
            self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
        bm.free()
        return self

    small = 0.2  # from afar, shapes smaller than this are left out (meters)

    def shows(self, bm, mat, places):
        """Whether a shape is worth drawing from a distance."""
        if "+fine" in mat:
            return False
        if "+glow" in mat or not bm.verts:
            return True
        k = max(m.to_scale().length / math.sqrt(3) for m in places) if places else 1
        size = max(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3))
        return size * k > self.small

    def put(self, other, *places):
        """Adds another whole piece (keeps it usable)."""
        remap = []
        for mat in other.mats:
            if mat not in self.mats:
                self.mats.append(mat)
            remap.append(self.mats.index(mat))
        mesh = bpy.data.meshes.new("tmp")
        for m in places or (Matrix.Identity(4),):
            copy = other.bm.copy()
            for f in copy.faces:
                f.material_index = remap[f.material_index]
            transform(copy, m)
            copy.to_mesh(mesh)
            copy.free()
            self.bm.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
        return self

    def hollow(self, lo, hi):
        """Cuts away what's there so far inside a box: a room this is built
        around."""
        bm = self.bm

        def touching():
            for f in bm.faces:
                if all(min(v.co[i] for v in f.verts) < hi[i] - 1e-4 and max(v.co[i] for v in f.verts) > lo[i] + 1e-4 for i in range(3)):
                    yield f

        for axis in range(3):
            for at in (lo[axis], hi[axis]):
                near = list(touching())
                geom = near + list({e for f in near for e in f.edges}) + list({v for f in near for v in f.verts})
                side = [0, 0, 0]
                side[axis] = 1
                bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=[at * s for s in side], plane_no=side)
        gone = [f for f in touching() if all(lo[i] < f.calc_center_median()[i] < hi[i] for i in range(3))]
        bmesh.ops.delete(bm, geom=gone, context="FACES")

    def object(self):
        mesh = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        self.bm.to_mesh(mesh)
        for m in self.mats:
            mesh.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        return obj
