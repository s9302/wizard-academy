// The castle's secrets: the list on the Prowler's Map (by the fountain), and
// the pair of Vanishing Cabinets. The passages themselves are in
// academyCellars.ts, academyStairs.ts and academyBaths.ts.

import type { Vec3 } from "../protocol.ts";
import { CIDER, KITCHEN, LIBRARY_SHAFT, TAPESTRY_SHAFT, TUNNEL, WILLOW } from "./academyCellars.ts";
import { HOLLOW_ZONE } from "./academyForest.ts";
import { DROWNED_ZONE } from "./academyMere.ts";
import { CELLAR, HALL, L1, L2, L3, RANGE } from "./academyPlan.ts";
import { CHAMBER_ZONE } from "./academyBaths.ts";
import { SHACK_ZONES } from "./academyShack.ts";
import { STONE_ZONE } from "./ordeal.ts";
import type { Furnisher } from "./furnish.ts";
import type { Mason, Rect } from "./mason.ts";
import type { Secret, Teleporter, Zone } from "./types.ts";

// The room behind the wall on the second floor of the East Range.
export const NOWHERE: Rect = [RANGE.x0 + 0.6, RANGE.x1 - 0.8, RANGE.z0 + 0.8, -55.6];

// Two tall black cabinets with their doors ajar. Step into one, and you step
// out of the other: up in the Room That Isn't There, and down in the cider
// cellar. (at: the middle of its foot; it faces (sin yaw, cos yaw).)
type Cabinet = { at: Vec3; yaw: number };
export const CABINETS: [Cabinet, Cabinet] = [
  { at: [NOWHERE[0] + 0.7, L2, -62.4], yaw: Math.PI / 2 },
  { at: [-35.3, CELLAR, CIDER[2] + 0.7], yaw: 0 },
];

export function cabinets(m: Mason, kit: Furnisher): Teleporter[] {
  return CABINETS.map(({ at: [x, y, z], yaw }, i) => {
    const [s, c] = [Math.round(Math.sin(yaw)), Math.round(Math.cos(yaw))];
    kit.in("cabinet", x, y, z, yaw);
    // Solid at the back, the sides and the top; open in front.
    const block = (across: number, out: number, high: number, w: number, h: number, d: number) =>
      kit.solid([x + across * c + out * s, y + high, z - across * s + out * c], [c ? w : d, h, c ? d : w]);
    block(0, -0.55, 1.5, 1.9, 3, 0.12);
    for (const side of [-1, 1]) block(side * 0.92, 0, 1.5, 0.1, 3, 1.2);
    block(0, 0, 2.75, 1.9, 0.5, 1.2);
    // The other one: you come out of it, facing the room.
    const to = CABINETS[1 - i];
    const [ts, tc] = [Math.sin(to.yaw), Math.cos(to.yaw)];
    m.box(x - 0.8, x + 0.8, y, y + 0.02, z - 0.5, z + 0.5, "#3a3548");
    return {
      pos: [x - 0.28 * s, y, z - 0.28 * c],
      to: [to.at[0] + ts * 1.9, to.at[1] + 1, to.at[2] + tc * 1.9],
      yaw: to.yaw + Math.PI, // (a player's yaw is the way they look, the other way round from a prop's)
      hidden: true,
    };
  });
}

const zone = ([x0, x1, z0, z1]: Rect, y0: number, y1: number): Zone => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
const W = WILLOW;

export const secrets: Secret[] = [
  {
    id: "library",
    name: "The Restricted Stair",
    hint: "One bookcase on the library's west wall is only there for show. Look for the crooked book.",
    zones: [zone(LIBRARY_SHAFT, CELLAR, L1 + 3)],
  },
  {
    id: "kitchens",
    name: "The Kitchens",
    hint: "Down in the larder corridor hangs a bowl of fruit. The pear is terribly ticklish.",
    zones: [zone(KITCHEN, CELLAR, CELLAR + 5)],
  },
  {
    id: "tapestry",
    name: "The Headmaster's Shortcut",
    hint: "Ever notice how the teachers reach the high table before anyone else? Walk where the wall is woven.",
    zones: [zone(TAPESTRY_SHAFT, CELLAR, HALL.daisHigh + 3)],
  },
  {
    id: "tunnel",
    name: "The Tunnel",
    hint: "One of the great barrels in the cider cellar sounds hollow. Knock.",
    zones: [zone(TUNNEL[0], CELLAR, CELLAR + 3)],
  },
  {
    id: "willow",
    name: "The Hollow Willow",
    hint: "The Thumping Willow on the west lawn isn't as solid as it looks. Mind the branches, press the knot.",
    zones: [{ min: [W.x - 1.4, -1.5, W.z - 1.4], max: [W.x + 1.4, 4, W.z + 1.4] }],
  },
  {
    id: "shack",
    name: "The Shrieking Shack",
    hint: "The house on the hill has no door that opens. But the willow was planted for a reason: from the foot of its ladder, take the other tunnel.",
    zones: SHACK_ZONES,
  },
  {
    id: "nowhere",
    name: "The Room That Isn't There",
    hint: "On the second floor of the east range there's a wall with nothing behind it. Walk past it three times, really needing something.",
    zones: [zone(NOWHERE, L2, L3)],
  },
  {
    id: "cabinets",
    name: "The Vanishing Cabinets",
    hint: "Two black cabinets, one in a room that isn't there and one among the barrels. Step into either.",
    zones: CABINETS.map(({ at: [x, y, z] }) => ({ min: [x - 0.75, y - 0.2, z - 0.75], max: [x + 0.75, y + 3, z + 0.75] })),
  },
  {
    id: "chamber",
    name: "The Chamber of Secrets",
    hint: "On the second floor of the Schoolroom Wing there's a bathroom that has been out of order for fifty years. One of its taps has never worked. Look closely at it, and whisper.",
    zones: [CHAMBER_ZONE],
  },
  {
    id: "drowned",
    name: "The Drowned Circle",
    hint: "The Listening Stones in the wood have sisters. They stand where it's quieter still: north-east of the boathouse, a long breath down.",
    zones: [DROWNED_ZONE],
  },
  {
    id: "hollow",
    name: "The Hollow",
    hint: "In the Forbidden Forest, all the spiders go the same way. Follow them, past the centaurs, and don't stop to be polite until you're talking to the big one.",
    zones: [HOLLOW_ZONE],
  },
  {
    id: "stone",
    name: "Through the Trapdoor",
    hint: "The last door on the Cloister's upper floor is out of bounds, to everyone who does not wish to die a most painful death. What's behind it does like music.",
    zones: [STONE_ZONE],
  },
];
