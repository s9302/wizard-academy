// Things you can do with your whole body, just to be seen doing them (G, then
// a number). The server only passes them on; what they look like is in
// client/src/motion/emotes.ts.

export const EMOTES = ["wave", "bow", "cheer", "laugh", "dance", "yes", "no", "arms", "zombie"] as const; // on 1 to 9
export type EmoteId = (typeof EMOTES)[number];
export const EMOTE_NAMES: Record<EmoteId, string> = { wave: "Wave", bow: "Bow", cheer: "Cheer", laugh: "Laugh", dance: "Dance", yes: "Thumbs up", no: "No", arms: "Cross arms", zombie: "Zombie" };
export const EMOTE_GAP_MS = 500; // at most this often
export const isEmote = (v: unknown): v is EmoteId => (EMOTES as readonly unknown[]).includes(v);
