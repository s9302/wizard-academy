# The Sorting Hat and its stool, in the Great Hall
# (client/src/levels/SortingHat.ts makes it talk). Run by build.sh.
#
# The hat is in two pieces, torn apart above the brim: the tear is its mouth.
# The upper piece swings open on a hinge at the back. For both, y = 0 is the
# seat of the stool, and it looks toward +z.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from architecture import GOLD, OAK
from furniture import turned
from lib import pack
from lib.body import curve, grid
from lib.shapes import *
from mathutils import Vector, noise

FELT, PATCH, THREAD, DARK = "#5b4128:cloth", "#6f5230:cloth", "#c9a86a:plain", "#0d0806:plain"
R = 0.17  # the ring of the head it's made for

# Its crown: how far up -> sideways, height, back, radius. It has slumped.
CROWN = curve([
    (0.0, 0, 0.07, 0, 0.176), (0.12, 0, 0.135, -0.002, 0.172), (0.3, 0.0, 0.235, -0.01, 0.146), (0.46, 0.006, 0.325, -0.012, 0.112),
    (0.6, 0.02, 0.405, -0.03, 0.084), (0.72, 0.045, 0.462, -0.066, 0.063), (0.84, 0.085, 0.482, -0.118, 0.043), (0.93, 0.118, 0.458, -0.155, 0.026), (1.0, 0.14, 0.415, -0.172, 0.004),
])


def bump(x, y, x0, y0, wide, high):
    return math.exp(-(((x - x0) / wide) ** 2) - ((y - y0) / high) ** 2)


def lip(a):
    """How high the tear is, this way round (0: the front)."""
    a = math.atan2(math.sin(a), math.cos(a))
    front = max(0.0, math.cos(a))
    return 0.07 + 0.022 * front**3 * math.cos(a * 3.4) + 0.004 * math.sin(a * 9)


def crown(u, v, out=0.0):
    a = u * TAU
    s, c = math.sin(a), math.cos(a)
    x, y, z, r = CROWN(v)
    b, t = Vector(CROWN(max(0, v - 0.02))[:3]), Vector(CROWN(min(1, v + 0.02))[:3])
    t = (t - b).normalized()
    side = (Vector((1, 0, 0)) - t * t.x).normalized()
    fwd = side.cross(t)
    # Folds all round, deeper toward the tip.
    r += 0.012 * smooth(v * 4) * min(1, r / 0.06) * (0.7 * math.sin(v * 30 + 1.4 * math.sin(a + 1)) + 0.9 * noise.noise(Vector((s * 1.7, v * 7, c * 1.7))))
    p = Vector((x, y, z)) + side * (s * r) + fwd * (c * r)
    if v < 0.25:
        p.y += (lip(a) - 0.07) * (1 - v / 0.25)
    # The face, pressed into the front of it.
    if c > 0:
        k = 0.0
        for e in (-1, 1):
            k += 0.036 * bump(p.x, p.y, e * 0.06, 0.262 - 0.0, 0.052, 0.017)  # brows
            k -= 0.030 * bump(p.x, p.y, e * 0.058, 0.222, 0.036, 0.017)  # eyes
            k += 0.020 * bump(p.x, p.y, e * 0.088, 0.17, 0.034, 0.024)  # cheeks
        k += 0.030 * bump(p.x, p.y, 0, 0.188, 0.021, 0.036)  # a nose, of sorts
        k -= 0.012 * bump(p.x, p.y, 0, 0.262, 0.014, 0.03)
        k += 0.015 * bump(p.x, p.y, 0, 0.115, 0.08, 0.012)  # the upper lip
        p += Vector((s * 0.4, 0, 1)).normalized() * (k * smooth(c * 2.5))
    return p + (side * s + fwd * c) * out


def outward(bm, middle):
    bm.normal_update()
    if sum((f.calc_center_median() - middle(f.calc_center_median())).dot(f.normal) * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return bm


def axis(p):
    return min((Vector(CROWN(i / 12)[:3]) for i in range(13)), key=lambda q: (q - p).length)


def hat_top(name="sortingHatTop"):
    p = Piece(name, on=None, smooth=60)
    p.small = 0.03
    p.add(outward(grid(fewer(64), fewer(56), crown), axis), FELT)
    # Inside its mouth: dark.
    p.add(outward(grid(fewer(24), 4, lambda u, v: Vector((math.sin(u * TAU) * R * (1 - v), lip(u * TAU) * (1 - v) + v * 0.075 + 0.03 * smooth(v * 2), math.cos(u * TAU) * R * (1 - v)))), lambda q: q + Vector((0, 1, 0))), DARK)
    # Its eyes: slits in the shade of the brows.
    for e in (-1, 1):
        at = min((crown(i / 120 - 0.25, 0.2 + j / 200) for i in range(61) for j in range(40)), key=lambda q: abs(q.x - e * 0.058) + abs(q.y - 0.223) + (0 if q.z > 0 else 9))
        p.add(ball(0.031, 0.0085, 0.012, 14, 8), DARK, move(at.x, at.y, at.z - 0.001) @ rot("Y", e * 22) @ rot("Z", e * 13))
    # A patch, sewn on in a hurry; and stitches up a seam.
    def on(u, v, out=0.003):
        return crown(u, v, out)
    patch = lambda u, v: on(lerp(0.17, 0.27, u) + 0.008 * math.sin(v * 5), lerp(0.36, 0.52, v) + 0.012 * math.sin(u * 4), 0.004)
    p.add(outward(grid(8, 8, patch), axis), PATCH)
    for i in range(7):
        k = (i + 0.5) / 7
        for a, b in ((on(0.163, 0.36 + 0.16 * k, 0.006), on(0.18, 0.365 + 0.16 * k, 0.008)), (on(0.262, 0.36 + 0.16 * k, 0.008), on(0.281, 0.365 + 0.16 * k, 0.006))):
            p.add(tube([tuple(a), tuple(b)], 0.0022, 4), THREAD + "+fine")
    for i in range(11):
        v = 0.12 + i * 0.05
        p.add(tube([tuple(on(0.79, v, 0.004)), tuple(on(0.803, v + 0.008, 0.007)), tuple(on(0.816, v + 0.004, 0.004))], 0.0022, 4), THREAD + "+fine")
    return p


def hat_brim(name="sortingHatBrim"):
    p = Piece(name, on=None, smooth=60)
    p.small = 0.03

    def edge(a, t, up):
        r = lerp(R, 0.35 + 0.012 * math.sin(a * 5 + 2), t)
        h = 0.03 - 0.030 * t**1.5 + t * (0.020 * math.sin(a * 3 + 0.6) + 0.011 * math.sin(a * 7)) + 0.03 * abs(math.sin(a)) ** 3 * t**2
        return Vector((math.sin(a) * r, max(h, 0.004) + up, math.cos(a) * r * 0.96))

    bm = grid(fewer(64), 14, lambda u, v: edge(u * TAU, v * 2, 0.006) if v <= 0.5 else edge(u * TAU, 2 - v * 2, -0.003))
    p.add(outward(bm, lambda q: Vector((q.x, 0.02, q.z))), FELT)
    p.add(tube([tuple(edge(TAU * i / 64, 1, 0.002)) for i in range(65)], 0.006, 5, caps=False), PATCH)

    def ring(u, v):  # from the brim up to the tear: the lower lip, rolled over
        a = u * TAU
        front = max(0.0, math.cos(a)) ** 2
        r = R + 0.012 * front * math.sin(v * math.pi) + 0.004
        return Vector((math.sin(a) * r, lerp(0.028, lip(a) + 0.002, v), math.cos(a) * r))

    p.add(outward(grid(fewer(64), 5, ring), lambda q: Vector((0, q.y, 0))), FELT)
    p.add(tube([tuple(ring(i / 48, 1)) for i in range(49)], 0.007, 6, caps=False), FELT)
    p.add(outward(grid(fewer(24), 3, lambda u, v: Vector((math.sin(u * TAU) * R * (1 - v), lerp(lip(u * TAU), 0.045, smooth(v * 2)), math.cos(u * TAU) * R * (1 - v)))), lambda q: q - Vector((0, 1, 0))), DARK)
    return p


STOOL = 0.8  # high (academyHallRooms.ts)


def stool(name="sortingStool"):
    """Three legs, and a seat worn smooth by a thousand years of first-years."""
    p = Piece(name, smooth=45)
    p.add(lathe([(0.0, STOOL - 0.05), (0.19, STOOL - 0.05), (0.215, STOOL - 0.035), (0.215, STOOL - 0.012), (0.2, STOOL), (0.0, STOOL - 0.008)], 28, cap=False), OAK)
    leg = [(0.018, 0), (0.026, 0.05), (0.02, 0.09), (0.028, 0.24), (0.034, 0.27), (0.022, 0.3), (0.03, 0.58), (0.024, STOOL - 0.03)]
    feet = []
    for i in range(3):
        a = TAU * i / 3 + math.pi / 3
        p.add(turned(leg, 9), OAK, rot("Y", math.degrees(a)) @ move(0, 0, 0.225) @ rot("X", -9.5))
        feet.append((math.sin(a) * 0.187, 0.225, math.cos(a) * 0.187))
    for i in range(3):
        p.add(tube([feet[i], feet[(i + 1) % 3]], 0.012, 7), OAK)
    p.add(lathe([(0.2165, STOOL - 0.033), (0.219, STOOL - 0.028), (0.219, STOOL - 0.02), (0.2165, STOOL - 0.015)], 28, cap=False), GOLD + "+fine")
    return p


def build():
    """Everything in sorting.pack: (piece, how far shade reaches, rays)."""
    return [(hat_top(), 0.12, 32), (hat_brim(), 0.12, 32), (stool(), 0.15, 24)]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
