// Page setup: logging in, the room picker, pointer lock, and starting the game.

import RAPIER from "@dimforge/rapier3d-compat";
import { LEVELS } from "../../shared/src/levels/index.ts";
import { levelInfo } from "../../shared/src/progression.ts";
import { findRoom, HUB_ROOM, ROOMS, type RoomInfo } from "../../shared/src/rooms.ts";
import { CHAPTERS, chaptersDone } from "../../shared/src/story.ts";
import type { QuestLog } from "../../shared/src/quests.ts";
import { type Loadout, UNLOCKS, unlocksFor } from "../../shared/src/unlocks.ts";
import { Game } from "./Game.ts";
import { graphicsCard, softwareDrawn } from "./graphics/Governor.ts";
import { QUALITIES, QUALITY_NAMES, quality, RESOLUTION_NAMES, RESOLUTIONS, resolution, setQuality, setResolution, setShowFps, showFps } from "./quality.ts";
import { loadArenas, loadModels } from "./graphics/models.ts";
import { worldLight } from "./graphics/worldLight.ts";
import { COD_LOOK_NAMES, codLook, setCodLook } from "./graphics/realLook.ts";
import { initTextures, setTextureSet, TEXTURE_SET_NAMES, textureSet } from "./graphics/textures.ts";
import { Input } from "./Input.ts";
import { formatTime } from "./ParkourHud.ts";
import { sound } from "./audio/Sound.ts";
import { setupControlsPanel } from "./ui/controlsPanel.ts";
import "./style.css";

type Profile = { username: string; xp: number; bestTimes: Record<string, number>; loadout: Loadout; isAdmin: boolean; quests: QuestLog };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const container = $("game");
const overlay = $("overlay");
const authForm = $<HTMLFormElement>("auth-form");
const usernameInput = $<HTMLInputElement>("username");
const passwordInput = $<HTMLInputElement>("password");
const loginButton = $<HTMLButtonElement>("login-button");
const registerButton = $<HTMLButtonElement>("register-button");
const profileBox = $("profile");
const joinForm = $<HTMLFormElement>("join-form");
const enterButton = joinForm.querySelector<HTMLButtonElement>("button[type=submit]")!;
const logoutButton = $<HTMLButtonElement>("logout-button");
const message = $("overlay-message");
const resumeHint = $("resume-hint");
const exitButton = $<HTMLButtonElement>("exit-button");
const wardrobeButton = $<HTMLButtonElement>("wardrobe-button");
const fade = $("fade");
const hud = $("hud");

let profile: Profile | null = null;

// ---- Accounts ----

async function api(path: string, body?: object): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    // empty or non-JSON reply
  }
  return { status: res.status, data };
}

function showLoggedOut(error = ""): void {
  profile = null;
  authForm.hidden = false;
  profileBox.hidden = true;
  joinForm.hidden = true;
  message.textContent = error;
  usernameInput.focus();
}

function showProfile(p: Profile): void {
  profile = p;
  authForm.hidden = true;
  passwordInput.value = "";
  message.textContent = "";
  profileBox.hidden = false;
  joinForm.hidden = false;

  const info = levelInfo(p.xp);
  $("profile-name").textContent = p.isAdmin ? `${p.username} \u00b7 Admin` : `${p.username} · Level ${info.level}`;
  $("profile-xp-fill").style.width = `${(100 * info.intoLevel) / info.forNext}%`;
  $("profile-xp-text").textContent = `${info.intoLevel} / ${info.forNext} XP to level ${info.level + 1}`;

  // Story progress and the next thing to unlock.
  const done = chaptersDone(p.bestTimes).length;
  const unlocked = unlocksFor(p);
  const next = UNLOCKS.filter((u) => "level" in u.requires && !unlocked.has(u.id))[0];
  $("profile-story").textContent =
    `Chapters: ${done} of ${CHAPTERS.length}` + (next && "level" in next.requires ? ` \u00b7 Next: ${next.name} at level ${next.requires.level}` : "");

  const times = $("profile-times");
  times.replaceChildren();
  for (const room of ROOMS.filter((r) => r.mode === "parkour")) {
    const row = document.createElement("div");
    const best = p.bestTimes[room.id];
    row.textContent = `${room.name.split(":")[0]}: ${best ? formatTime(best) : "not cleared yet"}`;
    times.appendChild(row);
  }
}

async function submitCredentials(path: "/api/login" | "/api/register"): Promise<void> {
  if (!authForm.reportValidity()) return;
  loginButton.disabled = registerButton.disabled = true;
  try {
    const { status, data } = await api(path, { username: usernameInput.value.trim(), password: passwordInput.value });
    if (status === 200 || status === 201) showProfile(data as unknown as Profile);
    else message.textContent = String(data.error ?? "Something went wrong.");
  } catch {
    message.textContent = "Couldn't reach the server.";
  } finally {
    loginButton.disabled = registerButton.disabled = false;
  }
}

authForm.addEventListener("submit", (e) => {
  e.preventDefault();
  submitCredentials("/api/login");
});
registerButton.addEventListener("click", () => {
  passwordInput.autocomplete = "new-password";
  submitCredentials("/api/register");
});
logoutButton.addEventListener("click", async () => {
  await api("/api/logout", {}).catch(() => {});
  showLoggedOut();
});

// Logged in already (cookie from a previous visit)?
api("/api/me")
  .then(({ status, data }) => (status === 200 ? showProfile(data as unknown as Profile) : showLoggedOut()))
  .catch(() => showLoggedOut("Couldn't reach the server."));

// The Enter button stays disabled until this script has loaded; otherwise a
// quick click would submit the form as a plain page reload.
enterButton.disabled = false;
enterButton.textContent = "Enter the Academy";

// ---- Sound ----

// Browsers allow sound only after the player clicks or types something.
for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, () => sound.unlock(), { capture: true });
// Every button in the menus and panels clicks.
document.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest("button")) sound.play("click", { volume: 0.5 });
}, { capture: true });
sound.music("academy"); // starts with the first click
const musicSlider = $<HTMLInputElement>("music-volume");
const sfxSlider = $<HTMLInputElement>("sfx-volume");
musicSlider.value = String(Math.round(sound.musicVolume * 100));
const voiceSlider = $<HTMLInputElement>("voice-volume");
sfxSlider.value = String(Math.round(sound.sfxVolume * 100));
musicSlider.addEventListener("input", () => sound.setMusicVolume(Number(musicSlider.value) / 100));
sfxSlider.addEventListener("input", () => sound.setSfxVolume(Number(sfxSlider.value) / 100));
voiceSlider.value = String(Math.round(sound.voiceVolume * 100));
voiceSlider.addEventListener("input", () => sound.setVoiceVolume(Number(voiceSlider.value) / 100));

// ---- Playing ----

const input = new Input(container);
let game: Game | null = null;
let current: RoomInfo | null = null;
let switching = false;
let rapierReady: Promise<void> | null = null;
loadModels() // starts right away; the Enter button waits for it
  .then(loadArenas) // (and the first portal for these)
  .catch(() => {});
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Dev server only (stripped from production builds): lets browser tests
// reach the running game, e.g. to put the player next to a portal.
if (import.meta.env.DEV) Object.assign(window, { wa: { get game() { return game; }, sound, worldLight } });

// Show the pause panel whenever the mouse is released (Esc), hide it when
// captured. Not while a hub station's window is open: that freed the mouse.
document.addEventListener("pointerlockchange", () => {
  if (!game) return;
  overlay.hidden = input.locked || game.panelOpen;
});

// Esc with a station's window open: close it, and show the pause panel.
document.addEventListener("keydown", (e) => {
  if (e.code !== "Escape" || !game?.panelOpen) return;
  game.closePanel();
  overlay.hidden = false;
});

overlay.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest("button, select, input, label, #audio-controls")) return;
  if (game) input.lock();
});

// Latest XP and best times, without touching the menu.
async function fetchProfile(): Promise<void> {
  try {
    const { status, data } = await api("/api/me");
    if (status === 200) profile = data as unknown as Profile;
  } catch {
    // keep what we had
  }
}

function startGame(room: RoomInfo, from?: string): Game | null {
  const level = LEVELS[room.levelId];
  if (!profile || !level) return null;
  current = room;
  hud.hidden = false;
  exitButton.hidden = false;
  exitButton.textContent = room.id === HUB_ROOM ? "Exit to menu" : "Back to the Academy";
  wardrobeButton.hidden = room.id !== HUB_ROOM;
  game = new Game(container, input, {
    name: profile.username,
    profile: { xp: profile.xp, bestTimes: profile.bestTimes, loadout: profile.loadout, isAdmin: profile.isAdmin, quests: profile.quests },
    room,
    level,
    from,
    onProfile: (p) => {
      if (profile) profile = { ...profile, xp: p.xp, bestTimes: { ...p.bestTimes }, loadout: p.loadout, quests: p.quests };
    },
    onDisconnect: (reason, kicked) => onDrop(reason, kicked),
    onPortal: (roomId) => switchRoom(roomId),
  });
  return game;
}

// Walk through a portal (or come back to the hub): fade out, leave this room,
// join the next, fade back in once the server has welcomed us.
async function switchRoom(roomId: string): Promise<void> {
  const room = findRoom(roomId);
  if (!room || !game || !current || switching) return;
  switching = true;
  const from = current.id;
  const portal = LEVELS[current.levelId]?.portals?.find((x) => x.room === roomId);
  fade.style.background = portal?.color ?? "#b48cff";
  sound.fx("portal", { volume: 0.7 });
  fade.classList.add("show");
  if (roomId !== HUB_ROOM) {
    try {
      await loadArenas(); // (long done, unless you ran)
    } catch {
      switching = false;
      await backToMenu("Couldn't load what's behind that portal. Check your connection and try again.");
      return;
    }
  }
  await Promise.all([sleep(250), (game as Game | null)?.dispose()]);
  game = null;
  if (room.id === HUB_ROOM) await fetchProfile(); // fresh XP and best times for the signs
  const next = startGame(room, from);
  if (next) await Promise.race([next.ready, sleep(8000)]);
  fade.classList.remove("show");
  // The mouse may have been captured (or released) while no game was running.
  if (game) overlay.hidden = input.locked;
  switching = false;
}

// The connection dropped. Unless the server kicked us on purpose, try to
// rejoin the same room a few times (wifi blips, server updates) before
// giving up and going back to the menu.
const MAX_RECONNECTS = 5;
let reconnects = 0;
async function onDrop(reason: string, kicked: boolean): Promise<void> {
  const room = current;
  if (kicked || !room || reconnects >= MAX_RECONNECTS) {
    const gaveUp = !kicked && reconnects >= MAX_RECONNECTS;
    reconnects = 0;
    await backToMenu(gaveUp ? `${reason} (gave up reconnecting)` : reason);
    return;
  }
  reconnects += 1;
  const attempt = reconnects;
  const leaving = game;
  game = null;
  await leaving?.dispose();
  hud.hidden = true;
  overlay.hidden = false;
  resumeHint.hidden = true;
  message.textContent = `Connection lost. Reconnecting (try ${attempt} of ${MAX_RECONNECTS})...`;
  await sleep(500 * 2 ** (attempt - 1)); // 0.5 s, 1 s, 2 s, 4 s, 8 s
  if (current !== room || game) return; // they left in the meantime
  const next = startGame(room);
  if (!next) return;
  await next.ready;
  if ((game as Game | null) === next && next.connected) {
    reconnects = 0;
    message.textContent = "";
    resumeHint.hidden = false;
    overlay.hidden = input.locked;
  }
}

// Leave the game and go back to the profile screen. Used by Exit (in the hub)
// and when the connection drops (then with the reason why).
async function backToMenu(reason = ""): Promise<void> {
  const leaving = game;
  game = null;
  current = null;
  await leaving?.dispose();
  document.exitPointerLock();
  fade.classList.remove("show");
  hud.hidden = true;
  exitButton.hidden = true;
  wardrobeButton.hidden = true;
  sound.music("academy");
  resumeHint.hidden = true;
  overlay.hidden = false;
  try {
    // Fresh profile: XP and best times may have changed while playing.
    const { status, data } = await api("/api/me");
    if (status === 200) showProfile(data as unknown as Profile);
    else showLoggedOut();
  } catch {
    // Server unreachable; keep the old profile so they can try again.
    if (profile) showProfile(profile);
  }
  message.textContent = reason;
}

// Graphics quality: remembered in this browser, used from the next room on.
const qualityButton = $<HTMLButtonElement>("quality-button");
const showQuality = (note = "") => (qualityButton.textContent = `Graphics: ${QUALITY_NAMES[quality()]}${note}`);
showQuality();
qualityButton.title = "Low: fastest. High: detailed surfaces, clouds, grass. Ultra: textured relief and shine, glow, soft shadows, ambient occlusion (needs a good graphics card).";
qualityButton.addEventListener("click", (e) => {
  e.stopPropagation();
  setQuality(QUALITIES[(QUALITIES.indexOf(quality()) + 1) % QUALITIES.length]);
  showQuality(game ? " (from the next room)" : "");
});

// Resolution of the 3D picture: automatic, or fixed. Changes at once.
const resolutionButton = $<HTMLButtonElement>("resolution-button");
const showResolution = () => (resolutionButton.textContent = `Resolution: ${RESOLUTION_NAMES[resolution()]}`);
showResolution();
resolutionButton.title = "Auto: draws fewer pixels when your graphics card can't keep up. A lower number is smoother but blurrier.";
resolutionButton.addEventListener("click", (e) => {
  e.stopPropagation();
  setResolution(RESOLUTIONS[(RESOLUTIONS.indexOf(resolution()) + 1) % RESOLUTIONS.length]);
  showResolution();
  game?.resize();
});

const fpsButton = $<HTMLButtonElement>("fps-button");
const showCounter = () => (fpsButton.textContent = `Frame rate counter: ${showFps() ? "On" : "Off"}`);
showCounter();
fpsButton.title = "Shows frames per second and the resolution in use, at the top of the screen. 60 is smooth; below 30 is choppy.";
fpsButton.addEventListener("click", (e) => {
  e.stopPropagation();
  setShowFps(!showFps());
  showCounter();
});

// Which graphics card the browser is using. The usual reason for a slow game
// is a browser that isn't using one at all.
const cardLine = $("graphics-card");
cardLine.textContent = softwareDrawn()
  ? "Your browser isn't using your graphics card, so the game will be slow. In its settings, search for \"graphics acceleration\", turn it on, and restart the browser."
  : graphicsCard() && `Graphics card: ${graphicsCard()}`;
cardLine.classList.toggle("warning", softwareDrawn());

// Texture set: the classic patterns or OpenGameArt textures. Switches at once
// (the textures download the first time).
const texturesButton = $<HTMLButtonElement>("textures-button");
const showTextures = (note = "") => (texturesButton.textContent = `Textures: ${TEXTURE_SET_NAMES[textureSet()]}${note}`);
showTextures();
texturesButton.title = "Classic: the game's own drawn patterns. OpenGameArt: real tiling textures from OpenGameArt.org (CC0).";
texturesButton.addEventListener("click", (e) => {
  e.stopPropagation();
  const next = textureSet() === "oga" ? "classic" : "oga";
  showTextures(next === "oga" ? " (loading...)" : "");
  setTextureSet(next)
    .then(() => showTextures())
    .catch(() => {
      setTextureSet("classic");
      showTextures(" (couldn't load)");
    });
});
initTextures();

// How the Call of Duty maps look: this game's own patterns, or photographs of
// real materials. Switches at once.
const codLookButton = $<HTMLButtonElement>("cod-look-button");
const showCodLook = (note = "") => (codLookButton.textContent = `Call of Duty maps: ${COD_LOOK_NAMES[codLook()]}${note}`);
showCodLook();
codLookButton.title = "How the Call of Duty maps look, just for you. Storybook: like the rest of the game. Realistic: photo textures of real brick, plaster, wood and mud (a download of a few MB the first time).";
codLookButton.addEventListener("click", (e) => {
  e.stopPropagation();
  const next = codLook() === "realistic" ? "storybook" : "realistic";
  const done = setCodLook(next);
  showCodLook(next === "realistic" ? " (loading...)" : "");
  done
    .then(() => showCodLook())
    .catch(() => {
      void setCodLook("storybook");
      showCodLook(" (couldn't load)");
    });
});

setupControlsPanel($("control-settings"));

wardrobeButton.addEventListener("click", (e) => {
  e.stopPropagation();
  if (game?.openWardrobe()) overlay.hidden = true;
});

exitButton.addEventListener("click", () => {
  if (!current || switching) return;
  if (current.id === HUB_ROOM) {
    backToMenu();
  } else {
    input.lock(); // still inside the click, so the browser allows it
    switchRoom(HUB_ROOM);
  }
});

joinForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const hub = findRoom(HUB_ROOM);
  if (!profile || !hub || game || switching) return;
  switching = true;

  // Must be requested right away, while the click still counts as a user action.
  input.lock();
  joinForm.hidden = true;
  profileBox.hidden = true;
  message.textContent = "";
  resumeHint.hidden = false;

  rapierReady ??= RAPIER.init(); // loads the physics engine (WebAssembly) once
  try {
    await Promise.all([rapierReady, loadModels()]);
  } catch {
    switching = false;
    document.exitPointerLock();
    await backToMenu("Couldn't load the game's models. Check your connection and try again.");
    return;
  }
  startGame(hub);
  overlay.hidden = input.locked;
  switching = false;
});
