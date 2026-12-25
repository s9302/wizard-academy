# People: heads, hair, hats, clothes and hands, fitted to the skeleton in
# client/src/motion/rig.ts. Run by build.sh.
#
# Everyone looks toward -z here, as in the game. "skin", "hair", "main" (the
# robe's color) and the like are colors the game fills in: see people/look.ts.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import noise

from lib import clothes, hair, hats, head as heads, pack, wardrobe
from lib.body import HEAD_Y, curve, grid, joints, skin, weigh
from lib.clothes import ribbon
from lib.shapes import *

Piece.small = 0.02
FACE = "skin:face"
TEETH = "#f3eee2:plain"
MOUTH = "#571c1c:plain"
LASH = "#2a1a16:plain"
HAIR = "hair:hair"


def on_face(cast, x, y, off=0.0):
    """The skin at (x, y), seen from the front, `off` in front of it."""
    p, n = cast((x, y, -1), (0, 0, 1))
    return p + n * off


def head(face):
    p = Piece(f"head_{face}", on=None, smooth=50, tri=2300)
    how = heads.FACES[face]
    skin, mouth = heads.head(face)
    p.add(skin, FACE)
    if how["open"]:
        p.add(mouth, MOUTH)
        # (Behind the teeth it's dark, whichever way you look in.)
        back = grid(10, 5, lambda u, v: ((u * 2 - 1) * 0.0365, lerp(-0.076, -0.128, v), -0.1330 + 17.0 * ((u * 2 - 1) * 0.0365) ** 2), closed=False)
        p.add(fix_normals_out(back, Vector((0, -0.1, 0.1))), "#2c0d0d:plain")
        # The upper teeth, along the inside of the lip; gritted, the lower ones too.
        for up in (True, False) if face == "fierce" else (True,):
            rows = []
            for i in range(11):
                a = -1 + 2 * i / 10
                x = a * 0.0275
                z = -0.1375 + 0.021 * a * a
                top, low = (-0.0862, -0.0995) if up else (-0.1003, -0.1125)
                rows.append([(x, top, z), (x, low, z - 0.001), (x, low, z + 0.004), (x, top, z + 0.004)])
            p.add(fix_normals(loft(rows)), TEETH)
    else:
        mouth.free()
    cast = heads.surface(face)
    # Brows: tapered toward the temples, thick over the nose.
    for s, (up, tilt) in zip((1, -1), how["brows"]):
        pts = []
        for i in range(8):
            k = i / 7
            x = lerp(0.017, 0.074, k)
            y = 0.0205 + 0.0095 * math.sin(math.pi * min(1, 0.18 + 0.72 * k)) + up + tilt * (x - 0.045)
            q, n = cast((s * x, y, -1), (0, 0, 1))
            pts.append((q - n * 0.0012, n))
        p.add(ribbon(pts, 0.0125, 0.0052, lambda k: (0.62 + 0.38 * smooth(k / 0.25)) * (1 - 0.8 * smooth((k - 0.45) / 0.55))), HAIR)
        # The upper lashes, along the rim of the eye.
        n = 24
        edge = heads.rim(cast, s, n)
        pts = [(edge[i][0] + edge[i][1] * 0.0007, edge[i][1]) for i in range(0, n // 2)]
        p.add(ribbon(pts, 0.0046, 0.0016, lambda k: 1.15 - 0.75 * smooth(k * 1.05)), LASH)
    return p


def eyes():
    """Both eyeballs (only the front shows). uv: which way each spot looks,
    against straight ahead (the game paints the iris where they look)."""
    p = Piece("eyes", on=None, smooth=180)
    for s in (1, -1):
        c = heads.eye(s)
        n, rings = 18, 6
        verts, uvs = [c + Vector((0, 0, -heads.BALL))], [(0.0, 0.0)]
        for j in range(1, rings + 1):
            t = math.radians(62) * j / rings
            for i in range(n):
                a = TAU * i / n
                d = Vector((math.cos(a) * math.sin(t), math.sin(a) * math.sin(t), -math.cos(t)))
                verts.append(c + d * heads.BALL)
                uvs.append((d.x, d.y))
        polys = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
        for j in range(rings - 1):
            for i in range(n):
                k = (i + 1) % n
                o = 1 + j * n
                polys.append((o + i, o + k, o + n + k, o + n + i))
        bm = new()
        faces(bm, verts, polys, [[uvs[i] for i in f] for f in polys])
        p.add(fix_normals_out(bm, c), "#ffffff:eye")
    return p


def fix_normals_out(bm, c):
    """Turns every face to look away from c."""
    bm.normal_update()
    wrong = [f for f in bm.faces if f.normal.dot(f.calc_center_median() - c) < 0]
    bmesh.ops.reverse_faces(bm, faces=wrong)
    bm.normal_update()
    return bm


def lid(side):
    """An upper eyelid, open: a shell round the eyeball, tucked under the brow.
    It shuts by turning about the line through both eyes."""
    p = Piece(f"lid{'R' if side > 0 else 'L'}", on=None, smooth=70)
    c = heads.eye(side)

    def at(phi, up, r):
        f, u = math.radians(phi), math.radians(up)
        return c + Vector((math.cos(f), math.sin(f) * math.sin(u), -math.sin(f) * math.cos(u))) * (heads.BALL * r)

    n = 12
    rows = [(22.0, 1.004), (20.5, 1.022), (24.0, 1.034), (36.0, 1.034), (52.0, 1.03), (70.0, 1.02)]
    skin = loft([[tuple(at(lerp(28, 152, i / n), up, r)) for i in range(n + 1)] for up, r in rows], closed=False)
    p.add(fix_normals_out(skin, c), "skin:plain")
    rows = [(18.6, 1.012), (18.0, 1.03), (20.6, 1.044), (23.4, 1.038)]
    dark = loft([[tuple(at(lerp(32, 148, i / n), up, r)) for i in range(n + 1)] for up, r in rows], closed=False)
    p.add(fix_normals_out(dark, c), LASH)
    return p


def face(name):
    """(For pictures: a whole head, its lids where the expression has them.)"""
    p = head(name)
    p.put(eyes())
    for s, shut in zip((1, -1), heads.FACES[name]["lids"]):
        c = heads.eye(s)
        p.put(lid(s), Matrix.Translation(c) @ Matrix.Rotation(-shut * heads.SHUT, 4, "X") @ Matrix.Translation(-c))
    return p


def person(name="calm", *things):
    """(For pictures: a head with hair, a hat, ...)"""
    p = face(name)
    for t in things:
        p.put(t)
    return p


def whole(dress, name="calm", *things):
    """(For pictures: somebody in that outfit.)"""
    p = getattr(clothes if hasattr(clothes, dress) else wardrobe, dress)()
    for side in (1, -1):
        p.put(clothes.hands("open", side))
    p.put(person(name, *things), move(0, HEAD_Y, 0))
    return p


# ---- The rest ----


def crest():
    """A house's shield, sewn on the chest: it faces +z here."""
    p = Piece("crest", on=None, smooth=40)
    shape = lambda k: [(x * k, y * k) for x, y in ((-0.040, 0.046), (-0.020, 0.043), (0.0, 0.050), (0.020, 0.043), (0.040, 0.046), (0.041, 0.010), (0.035, -0.016), (0.022, -0.037), (0.0, -0.054), (-0.022, -0.037), (-0.035, -0.016), (-0.041, 0.010))][::-1]
    p.add(prism(shape(1.0), 0, 0.005, bevel=0.0018, back=False), "crestTrim:metal")
    p.add(prism(shape(0.82), 0, 0.0068, bevel=0.0012, back=False), "crest:cloth")
    # A star over a chevron.
    star = [(math.sin(TAU * i / 10) * (0.0165 if i % 2 == 0 else 0.007), 0.012 + math.cos(TAU * i / 10) * (0.0165 if i % 2 == 0 else 0.007)) for i in range(10)][::-1]
    p.add(prism(star, 0, 0.0088, bevel=0.0010, back=False), "crestTrim:metal")
    p.add(prism([(-0.024, -0.021), (0.0, -0.008), (0.024, -0.021), (0.022, -0.029), (0.0, -0.017), (-0.022, -0.029)][::-1], 0, 0.0084, bevel=0.0008, back=False), "crestTrim:metal")
    return p


def broom():
    """To fly on: it points ahead (-z), and you sit at the origin."""
    p = Piece("broom", on=None, smooth=50, tri=2600)
    p.small = 0.03
    r = Rand(8)
    path = curve([(0.0, 0.010, 0.030, -1.12), (0.25, -0.006, -0.004, -0.72), (0.5, 0.004, -0.010, -0.25), (0.75, 0.0, 0.004, 0.25), (1.0, 0.0, 0.0, 0.80)])
    pts = [path(i / 40) for i in range(41)]
    rad = [0.0215 + 0.0035 * noise.noise(Vector((0, 0, i * 0.35))) + 0.004 * smooth((i - 34) / 6) - 0.006 * smooth((2 - i) / 2) for i in range(41)]
    stick = tube(pts, rad, 10)
    displace(stick, lambda q, n: 0.0016 * noise.noise(Vector((q.x * 60, q.y * 60, q.z * 5))))
    p.add(stick, "#7a5236:grain")
    for i, z in enumerate((-0.62, 0.12, 0.45)):  # knots where branches were
        x, y, _ = path((z + 1.12) / 1.92)
        a = i * 2.2 + 0.6
        p.add(transform(ball(0.011, 0.008, 0.015, 8, 6), move(x + math.cos(a) * 0.020, y + math.sin(a) * 0.020, z)), "#6a4630:grain")
    # The twigs: a full bundle, tied twice, flaring and drawn in again.
    wide = curve([(0.0, 0.030), (0.10, 0.062), (0.22, 0.082), (0.45, 0.140), (0.68, 0.150), (0.88, 0.105), (1.0, 0.050)])
    core = grid(16, 12, lambda u, v: (math.sin(u * TAU) * wide(v * 0.97) * 0.80, math.cos(u * TAU) * wide(v * 0.97) * 0.68, 0.72 + 0.80 * v), size=(0.6, 0.8))
    p.add(core, "#8a6428:bark")
    for i in range(46):
        a = TAU * i / 46 * 5 + r(-0.1, 0.1)
        deep = r(0.72, 1.06)
        end = r(0.80, 1.06)
        turn = r(-0.35, 0.35)
        line = []
        for k in range(7):
            t = k / 6 * end
            q = wide(min(1, t)) * deep + 0.010 * math.sin(t * 9 + i)
            b = a + turn * t
            line.append(((math.sin(b) * q, math.cos(b) * q * 0.86, 0.72 + 0.80 * t)))
        out = [Vector((x, y, 0.02)).normalized() for x, y, _ in line]
        p.add(ribbon([(Vector(q), n) for q, n in zip(line, out)], r(0.022, 0.034), 0.009, lambda k: 0.8 + 0.2 * smooth(k * 4) - 0.75 * smooth((k - 0.55) / 0.45)), ("#d9b45a:bark", "#c49a44:bark", "#e4c675:bark")[i % 3])
    for z, k in ((0.765, 0.0), (0.875, 0.0)):
        q = wide((z - 0.72) / 0.80) * 1.03
        p.add(transform(lathe([(q - 0.004, -0.020), (q + 0.006, -0.017), (q + 0.0085, 0.0), (q + 0.006, 0.017), (q - 0.004, 0.020)], 18, cap=False), move(0, 0, z) @ rot("X", 90)), "#5a2f22:grain")
        for j in range(5):
            p.add(transform(lathe([(q + 0.007, -0.0022), (q + 0.0105, 0), (q + 0.007, 0.0022)], 18, cap=False), move(0, 0, z - 0.012 + j * 0.006) @ rot("X", 90)), "#8a5a3a:cloth")
    return p


def turning_neck(p):
    """Above the collar it goes with the head, further down with the chest."""
    weigh(p.bm, "spine", lambda q: 1 + smooth((q.y + 0.21) / 0.1))
    p.skin = skin
    return p


def make():
    for piece, distance, rays in everything():
        if piece.name != "broom":  # (that one's drawn like a weapon: graphics/held.ts)
            piece.laid = ("face", "eye", "hair", "stubble")
        yield piece, distance, rays


def everything():
    for name, how in heads.FACES.items():
        p = turning_neck(head(name))
        p.extra["lids"] = list(how["lids"])
        yield p, 0.12, 40
    p = eyes()
    p.extra["eye"] = [round(v, 5) for v in heads.eye(1)]
    p.extra["shut"] = round(heads.SHUT, 4)
    yield p, 0.12, 0
    for side in (1, -1):
        yield lid(side), 0.12, 0
    for dress in clothes.OUTFITS + wardrobe.OUTFITS:
        yield dress(), 0.16, 36
    for side in (1, -1):
        for way in ("open", "grip"):
            yield clothes.hands(way, side), 0.05, 24
    for style in hair.STYLES:
        yield style(), 0.06, 28
    yield hair.beard(), 0.05, 28
    yield hair.mustache(), 0.05, 24
    for thing in hats.HATS:
        yield thing(), 0.12, 30
    for thing in hats.ACCESSORIES:
        yield thing(), 0.04, 0
    yield crest(), 0.02, 0
    yield broom(), 0.10, 30


if __name__ == "__main__":
    pack.build(make, sys.argv[-1], {"joints": joints()})
