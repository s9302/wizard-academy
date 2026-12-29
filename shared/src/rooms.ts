// Every room players can join. A room is a level plus a game mode; several
// rooms could share a level (tag and infection each have their own now). You
// arrive in the hub and walk through its portals to reach the others.

export type RoomMode = "hub" | "free" | "parkour" | "tag" | "infection" | "royale" | "boss" | "ctf" | "horde" | "ditchquid" | "guns";

export type RoomInfo = {
  id: string;
  name: string;
  levelId: string; // key in shared/src/levels
  mode: RoomMode;
  requires?: string; // an unlock (unlocks.ts) you need to get in
};

export const HUB_ROOM = "hub";

export const ROOMS: RoomInfo[] = [
  { id: HUB_ROOM, name: "The Academy", levelId: "academy", mode: "hub" },
  { id: "trial1", name: "Trial I: The Floating Steps", levelId: "trial1", mode: "parkour" },
  { id: "trial2", name: "Trial II: The Spiral Spire", levelId: "trial2", mode: "parkour" },
  { id: "trial3", name: "Trial III: The Shattered Bridge", levelId: "trial3", mode: "parkour" },
  { id: "trial4", name: "Trial IV: The Storm Gate", levelId: "trial4", mode: "parkour" },
  { id: "trial5", name: "Trial V: The Hollow Stair", levelId: "trial5", mode: "parkour" },
  { id: "trial6", name: "Trial VI: The Eye of the Storm", levelId: "trial6", mode: "parkour" },
  { id: "trial7", name: "Trial VII: The Tyrant's Crown", levelId: "trial7", mode: "boss" },
  { id: "trial8", name: "Trial VIII: The Frozen Summit", levelId: "trial8", mode: "boss" },
  { id: "trial9", name: "Trial IX: The Hollow Throne", levelId: "trial9", mode: "boss" },
  { id: "chamber", name: "The Chamber of Secrets", levelId: "chamber", mode: "boss", requires: "area:chamber" }, // (hidden: academyBaths.ts)
  { id: "vault", name: "The Warden's Vault", levelId: "vault", mode: "boss" }, // (the hard way under the trapdoor: academyUnder.ts)
  { id: "tag", name: "Tag: The Clocktower Gardens", levelId: "clocktower", mode: "tag" },
  { id: "infection", name: "Infection: The Moonlit Graveyard", levelId: "graveyard", mode: "infection" },
  { id: "royale", name: "Battle Royale: Last Wizard Standing", levelId: "arena", mode: "royale" },
  { id: "guns", name: "Gunfight: Call of Duty", levelId: "arena", mode: "guns" }, // (the server moves you on to its own map: GunRoom.ts)
  { id: "ctf", name: "Capture the Flag: Twin Keeps", levelId: "ctf", mode: "ctf" },
  { id: "horde", name: "Horde: Endless Waves", levelId: "arena", mode: "horde" },
  { id: "ditchquid", name: "Ditchquid: The Academy Pitch", levelId: "ditchfield", mode: "ditchquid" },
];

export function findRoom(id: string): RoomInfo | undefined {
  return ROOMS.find((room) => room.id === id);
}
