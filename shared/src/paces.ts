// How fast everyone runs in a room (the Esc panel's Settings page): a setting of
// the room, like the bots. Normal is how it always was. The server lets people
// go this much faster than normal (MoveCheck.roomMul); slower players are not
// checked any tighter.
export const PLAYER_PACES = ["slow", "normal", "fast", "veryfast"] as const;
export type PlayerPace = (typeof PLAYER_PACES)[number];

export const PACE_SPEED: Record<PlayerPace, number> = { slow: 0.8, normal: 1, fast: 1.25, veryfast: 1.5 };

export const PACE_NAMES: Record<PlayerPace, string> = { slow: "Slow", normal: "Normal", fast: "Fast", veryfast: "Very fast" };
