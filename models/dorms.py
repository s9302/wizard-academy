# The dormitories: a room for the boys and one for the girls, hung high up on
# the sides of Gryffindor's and Ravenclaw's towers, and Hufflepuff's tower with
# the floor that was built on top of it. Run by build.sh.
#
# The sizes come from shared/src/levels/academyDorms.ts (WING). A wing's front is
# +z; z = 0 is the wall it hangs on, y = 0 its floor.

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import architecture as arch
from architecture import GOLD, OAK, TRIM, WALL, slope_uv, vane, window
from academy import BLUE, corbelled
from liondor import RED, recolor
from lib import pack
from lib.shapes import *

HALF, DEEP, CUT = 5.0, 9.6, 2.4  # half as wide, how far out, its front corners cut off by this much
TOP = 5.3  # where the walls end
MID = 4.6  # the roof's point: this far out


def outline(out=0.0, back=0.0):
    """The walls seen from above, from the left end round the front to the
    right one. out: this far outside them."""
    c = out * math.tan(math.pi / 8)
    h, d = HALF + out, DEEP + out
    return [(-h, back), (-h, DEEP - CUT + c), (-HALF + CUT - c, d), (HALF - CUT + c, d), (h, DEEP - CUT + c), (h, back)]


def course(p, y, profile, mat=TRIM, back=0.0):
    """A molding round its three sides and two corners. profile: (out, up)."""
    rings = [[(x, y + u, z) for x, z in outline(o, back)] for o, u in profile]
    p.add(fix_normals(loft([list(r) for r in zip(*rings)])), mat)


def dorm_wing(name, roof, high, trim, back, ribs):
    """back: how far the walls run back past z = 0 (a round tower curves away).
    ribs: the brackets under it, (x, z, how far down)."""
    p = Piece(name, on=None, smooth=32)
    ring = outline(0, back)
    p.block.append(loft([[(x, y, z) for x, z in ring] for y in (-0.6, TOP)]))
    course(p, -0.7, [(-0.05, -0.12), (0.18, -0.02), (0.26, 0.12), (0.26, 0.34), (0.05, 0.62), (-0.05, 0.62)], back=back)
    course(p, 0.78, [(-0.05, -0.1), (0.1, -0.02), (0.1, 0.06), (-0.05, 0.14)], back=back)
    course(p, TOP - 0.75, [(-0.05, -0.1), (0.12, 0), (0.12, 0.12), (-0.05, 0.24)], back=back)
    # What carries it: great curved brackets, and joists between them.
    for x, z, h in ribs:
        p.add(corbelled(0.62, h, 6.6 - z), TRIM, move(x, -0.6, z))
        p.add(corbelled(0.86, 0.9, 0.9), TRIM, move(x, -h + 0.5, z))
    for z in (1.2, 3.0, 4.8, 6.6, 8.2):
        w = HALF - 0.25 if z < DEEP - CUT else HALF - 0.25 - (z - DEEP + CUT)
        p.add(box(-w, w, -0.86, -0.58, z - 0.14, z + 0.14, 0.03), OAK)
    # Shafts up its corners, with a knob under the roof.
    for x, z in outline(0.02)[1:5]:
        p.add(prismatic([(0.17, -0.5), (0.17, TOP - 0.7)], 8, cap=False), TRIM, move(x, 0, z))
        p.add(prismatic([(0.0, -1.75), (0.09, -1.6), (0.07, -1.4), (0.2, -0.95), (0.27, -0.6), (0.27, -0.45), (0.17, -0.25)], 8, cap=False), TRIM, move(x, 0, z))
        p.add(prismatic([(0.17, TOP - 0.8), (0.27, TOP - 0.62), (0.27, TOP - 0.45), (0.17, TOP - 0.3)], 8, cap=False), TRIM, move(x, 0, z))
    # Windows in the sides (the front's three are the level's own: you see
    # through those).
    pair = window("w", 1.3, 2.2, 2, frame=0.75)
    for a in (-90, 90):
        for z in (2.2, 5.2):
            s = -1 if a < 0 else 1
            p.put(pair, move(s * HALF, 1.25, z) @ rot("Y", a))
    # Little brackets under the eaves.
    pts = outline(0)
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        long = math.hypot(x1 - x0, z1 - z0)
        n = max(3, round(long / 0.85))
        a = math.degrees(math.atan2(-(z1 - z0), x1 - x0))
        p.add(arch.corbel(0.2, 0.42, 0.42), TRIM, *[move(lerp(x0, x1, (i + 0.5) / n), TOP - 0.02, lerp(z0, z1, (i + 0.5) / n)) @ rot("Y", a) for i in range(n)])
    course(p, TOP, [(-0.4, -0.04), (0.42, -0.04), (0.5, 0.06), (0.5, 0.18), (-0.4, 0.22)], back=back)
    # The roof: steep, kicking out at its foot, trimmed along its corners.
    prof = [(0.62, 0.1), (0.6, 0.24), (0.12, 0.95)]
    rings = [[(x, TOP + y, z) for x, z in outline(o, -max(o, 0) * 0.2)] for o, y in prof]
    base = outline(0.12)
    for k, t in ((0.8, 0.2), (0.6, 0.4), (0.4, 0.61), (0.2, 0.82), (0.008, 1.0)):
        rings.append([(x * k, TOP + 0.95 + (high - 0.95) * t, MID + (z - MID) * k) for x, z in base])
    p.add(slope_uv(fix_normals(loft(rings))), roof)
    for i in range(6):
        p.add(tube([(r[i][0], r[i][1] + 0.03, r[i][2]) for r in rings[1:-1]] + [(0, TOP + high, MID)], 0.075, 5), trim)
    d = recolor(arch.dormer(w=1.3, wall=1.4, deep=2.6), roof=roof)
    p.put(d, move(0, TOP + 1.25, DEEP - 0.55))
    s = recolor(arch.dormer(w=0.95, wall=1.0, deep=2.2), roof=roof)
    for a in (-90, 90):
        p.put(s, move(math.copysign(HALF - 0.55, a), TOP + 1.35, MID) @ rot("Y", a))
    p.put(vane(2.0, "accent:plain"), move(0, TOP + high - 0.2, MID) @ scale(1.2))
    # The room.
    p.hollow((-HALF + 0.5, 0, 0.3), (HALF - 0.5, TOP - 0.7, DEEP - CUT))
    p.hollow((-HALF + CUT, 0, 0.3), (HALF - CUT, TOP - 0.7, DEEP - 0.5))
    return p


def build():
    """Everything in dorms.pack: (piece, how far shade reaches, rays)."""
    return [
        (dorm_wing("lionDorm", RED, 9.5, GOLD, 0.0, [(x, -0.05, 6.4) for x in (-4.45, -2.4, 2.4, 4.45)]), 1.0, 28),
        (dorm_wing("ravenDorm", BLUE, 11.0, "#8a5a2e:metal", -1.9, [(s * x, z, 6.4) for x, z in ((4.45, -1.35), (2.3, -0.4)) for s in (-1, 1)]), 1.0, 28),
        (arch.house_tower("badgerTower", more=4.6), 1.0, 28),
    ]


if __name__ == "__main__":
    pack.build(build, sys.argv[-1])
