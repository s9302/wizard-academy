// Background music, per mood: Spencer's own tracks (public/audio/music),
// calm ones for the Academy, the trials and the arena lobby, battle ones for
// fights and chases. A mood plays its tracks in turn from a random one.

export type MusicMood = "academy" | "trials" | "chase" | "arenaLobby" | "arenaBattle";

const M = "/audio/music/";

// (22 tracks: castle1.mp3 .. castle22.mp3)
const CALM = Array.from({ length: 22 }, (_, i) => `${M}castle${i + 1}.mp3`);

// Recordings much quieter or louder than the rest: how much to turn them up or
// down. (Measured: most calm tracks are around -22 dB.)
export const TRACK_GAIN: Record<string, number> = {
  [M + "castle6.mp3"]: 2.5, // -32 dB
  [M + "castle16.mp3"]: 0.6, // -14 dB
  [M + "castle22.mp3"]: 8, // -43 dB
};

const BATTLE = [
  M + "battle1.mp3",
  M + "battle2.mp3",
  M + "battle3.mp3",
  M + "battle4.mp3",
  M + "battle5.mp3",
  M + "battle6.mp3",
  M + "battle7.mp3",
  M + "battle8.mp3",
  M + "battle9.mp3",
  M + "battle10.mp3",
  M + "battle11.mp3",
  M + "battle12.mp3",
  M + "battle13.mp3",
];

export const MUSIC: Record<MusicMood, string[]> = {
  academy: CALM,
  trials: CALM,
  chase: BATTLE,
  arenaLobby: CALM,
  arenaBattle: BATTLE,
};

// The mood for a room's mode.
export function moodFor(mode: string): MusicMood {
  if (mode === "hub") return "academy";
  if (mode === "parkour") return "trials";
  if (mode === "royale" || mode === "guns") return "arenaLobby";
  if (mode === "boss" || mode === "ctf" || mode === "horde") return "arenaBattle";
  return "chase";
}
