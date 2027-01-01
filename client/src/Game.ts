// Ties everything together: rendering, physics, input, and networking.
//
// Game-dev note on the loop: physics runs at a fixed 60 steps per second no
// matter how fast the screen refreshes, so jumps are the same height on a 60 Hz
// laptop and a 144 Hz monitor. Each frame we run however many fixed steps fit
// into the elapsed time (the "accumulator"), then draw the camera part-way
// between the last two steps so motion still looks smooth.

import { BROOM_MODES, flightRoom } from "../../shared/src/flight.ts";
import { PACE_SPEED, type PlayerPace } from "../../shared/src/paces.ts";
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { CROUCH_DROP, EYE_HEIGHT, GRAVITY, NET_INTERVAL_MS, TAG_RANGE } from "../../shared/src/constants.ts";
import { controls, setControls } from "./controls.ts";
import { LEVELS } from "../../shared/src/levels/index.ts";
import type { Box, Level } from "../../shared/src/levels/types.ts";
import { inZone } from "../../shared/src/levels/types.ts";
import { levelInfo } from "../../shared/src/progression.ts";
import type { BotLevel, CharmedMsg, MoveMsg, ServerMsg, SkyTime, Vec3 } from "../../shared/src/protocol.ts";
import { HUB_ROOM, type RoomInfo } from "../../shared/src/rooms.ts";
import { ChaseHud } from "./ChaseHud.ts";
import { type Dot, Minimap } from "./Minimap.ts";
import { roomChoice, roomSwitch } from "./ui/PausePages.ts";
import { Ditchquid } from "./ditchquid/Ditchquid.ts";
import { Pickups } from "./royale/Pickups.ts";
import { POWERUPS, type PowerupKind } from "../../shared/src/combat.ts";
import type { Input } from "./Input.ts";
import { fetchLevel, levelHere } from "./levels/mapFiles.ts";
import { forgetMapsBut } from "../../shared/src/levels/solidMap.ts";
import { buildLevel, type CheckpointMarkers } from "./levels/buildLevel.ts";
import { SPELLS } from "../../shared/src/combat.ts";
import { chapterForTrial } from "../../shared/src/story.ts";
import { unlocksAtLevel, unlocksFor } from "../../shared/src/unlocks.ts";
import { DRAGON, GLIDE } from "../../shared/src/abilities.ts";
import { HubPanel, type PanelProfile } from "./hub/HubPanel.ts";
import { Portals } from "./levels/Portals.ts";
import { StoryCard } from "./StoryCard.ts";
import { addDecor, type Decor, onGrass } from "./levels/Decor.ts";
import { addOutskirts } from "./levels/outskirts.ts";
import { levelParts } from "./levels/parts.ts";
import { Governor } from "./graphics/Governor.ts";
import { blessing, blink, launch } from "./graphics/effects.ts";
import { LightPool, lights } from "./graphics/lightPool.ts";
import { pullChain } from "./graphics/chain.ts";
import { magicTime } from "./graphics/magic.ts";
import { Crowd, hideMeshes, Occlusion } from "./graphics/occlusion.ts";
import { discard, keepShaders, openScreen } from "./graphics/screen.ts";
import { setStill, shadowsMoved } from "./graphics/shadowCache.ts";
import { softenShadow } from "./graphics/softShadows.ts";
import { StaticBatch } from "./graphics/staticBatch.ts";
import { codMapGone, lookAgain, setMapLook } from "./graphics/realLook.ts";
import { CodLook } from "./looks/CodLook.ts";
import { underfoot } from "./looks/impacts.ts";
import type { Stuff } from "./looks/ground.ts";
import { isModern, lighterLook, type MapLook, setLighterLook } from "./looks/mapLook.ts";
import { levelMaterial } from "./graphics/surface.ts";
import { forgetLooks } from "./graphics/textures.ts";
import { installWorldLight, worldLight } from "./graphics/worldLight.ts";
import { fancy, quality, resolution, showFps, ultra } from "./quality.ts";
import { Particles, particles } from "./graphics/Particles.ts";
import { addProps } from "./levels/Props.ts";
import { addFeatures, type Features } from "./levels/Features.ts";
import { Courage, type CourageEvents } from "./levels/Courage.ts";
import { CourageLooks } from "./levels/courageLooks.ts";
import { Doors } from "./levels/Doors.ts";
import { Stone, type StoneEvents } from "./levels/Stone.ts";
import { StoneLooks } from "./levels/stoneLooks.ts";
import { Vault } from "./levels/Vault.ts";
import { LAST_STAGE, VAULT_ROOMS } from "../../shared/src/levels/vaultRules.ts";
import { MovingParts } from "./levels/doorLooks.ts";
import { MovingStairs } from "./levels/MovingStairs.ts";
import { Lake } from "./levels/Lake.ts";
import { Mere } from "./levels/Mere.ts";
import { bubbles, splash, stroke } from "./levels/waterFx.ts";
import { Serpent } from "./levels/Serpent.ts";
import { type HouseId, HOUSES } from "../../shared/src/houses.ts";
import { SortingHat } from "./levels/SortingHat.ts";
import { Willow } from "./levels/Willow.ts";
import { Hearts } from "./hub/Hearts.ts";
import { Quests } from "./hub/Quests.ts";
import { UNLOCKS } from "../../shared/src/unlocks.ts";
import { SecretsFound } from "./hub/secrets.ts";
import { Wilds } from "./hub/Wilds.ts";
import { Forest } from "./levels/Forest.ts";
import { Trial } from "./trials/Trial.ts";
import { Npcs } from "./npcs/Npcs.ts";
import { Sky } from "./Sky.ts";
import { heldHour } from "./dayCycle.ts";
import { Net } from "./Net.ts";
import { ParkourHud } from "./ParkourHud.ts";
import { PlayerController } from "./PlayerController.ts";
import { RemotePlayers } from "./RemotePlayers.ts";
import type { Gunfight, GunInput } from "./guns/Gunfight.ts";
import { Royale } from "./royale/Royale.ts";
import { dressFor, Viewmodel } from "./royale/Viewmodel.ts";
import { BOSSES } from "../../shared/src/bosses.ts";
import { BossView } from "./bosses/BossView.ts";
import { CtfView } from "./ctf/CtfView.ts";
import { ServerClock } from "./ServerClock.ts";
import { broomModel, createAvatar, feelAvatar, wandTip } from "./Avatar.ts";
import type { Ground } from "./motion/avatarMotion.ts";
import { CHARM_GAP_MS, CHARM_INFO, CHARM_PACE, CHARM_RANGE, HOUSE_CHARMS, LION_PACE, SKYWING, UPDRAFT } from "../../shared/src/charms.ts";
import { EMOTE_GAP_MS, type EmoteId } from "../../shared/src/emotes.ts";
import { type Charmable, Charms } from "./hub/Charms.ts";
import { CharmList } from "./ui/charmList.ts";
import type { Feeling } from "./motion/face.ts";
import { EmoteList } from "./ui/emoteList.ts";
import { View } from "./View.ts";
import { type Look, lookOf } from "../../shared/src/unlocks.ts";
import { Fires } from "./audio/Fires.ts";
import { RUBBLE } from "./audio/recorded.ts";
import { type SampleId, sound } from "./audio/Sound.ts";
import { type Heard, voices } from "./audio/voice.ts";
import { shouted, VERDICT } from "../../shared/src/sorting.ts";
import { HAT } from "../../shared/src/voices.ts";
import { moodFor } from "./audio/tracks.ts";

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.1; // after a long pause, don't try to catch up seconds of physics
const RESPAWN_RETRY_MS = 1000;
const FEED_MESSAGE_MS = 6000;
// The sun's shadow camera covers this many meters around the player.
const SHADOW_RANGE = 40;
const SUN_DISTANCE = 45; // the shadow-casting light sits this far toward the sun (unless the level says)
const MIRROR_EVERY = 20; // seconds between two looks at the sky for Ultra's reflections, where time passes
const SUN_STEP = 3; // meters you walk before the shadow map is moved after you

// The keys, per mode: [key, what it does]. The line at the bottom left shows
// only the few you'd want to be told about right now; the pause panel has all.
type Keys = [key: string, does: string][];
const WALK: Keys = [["WASD", "move"], ["Shift", "run"], ["Space", "jump"], ["C", "crouch"]];
const FLY: Keys = [["WASD", "fly where you look"], ["Space", "up"], ["C", "down"], ["Shift", "fast"], ["Q", "roll"]];
const FIGHT: Keys = [["Click", "attack (hold to keep going)"], ["Scroll", "or 1/2: swap hands"], ["E, R", "abilities"], ["Right click", "Fireball"], ["F", "use powerup"]];
const KEYS: Record<string, Keys> = {
  hub: [["E", "talk, open, use"], ["Scroll", "or 1-9: choose a charm"], ["0", "your house's own"], ["Click", "cast it"], ["Right click", "cast it on yourself"], ["B", "broom"]],
  parkour: [["R", "restart run"]],
  tag: [["Click", "tag"], ["R", "respawn"], ["F", "use powerup"]],
  infection: [["Click", "curse"], ["R", "respawn"], ["F", "use powerup"]],
  royale: FIGHT,
  boss: FIGHT,
  horde: FIGHT,
  ctf: FIGHT,
  ditchquid: [["Click", "throw (or jinx without the ball)"]],
  guns: [["Click", "shoot"], ["Caps Lock", "hold to zoom"], ["Right click", "or hold this to zoom"], ["R", "reload"], ["Scroll", "or 1/2: swap guns"], ["F", "take the gun on the ground"], ["G", "grenade"], ["E", "your class's special"], ["T", "or middle click: knife"], ["Tab", "score"]],
};
const HINTS: Record<string, Keys> = {
  hub: [["Shift", "run"], ["E", "use"], ["B", "broom"], ["G", "emotes"]],
  parkour: [["Shift", "run"], ["R", "restart"]],
  tag: [["Click", "tag"], ["R", "respawn"]],
  infection: [["Click", "curse"], ["R", "respawn"]],
  guns: [["Caps Lock", "hold to zoom"], ["R", "reload"], ["G", "grenade"], ["E", "special"], ["T", "knife"], ["Tab", "score"]],
  ditchquid: [["Look", "to steer"], ["Space", "up"], ["C", "down"], ["Click", "throw or jinx"]],
};
const BROOM_HINTS: Keys = [["Space", "up"], ["C", "down"], ["Shift", "fast"], ["Q", "roll"], ["B", "get off"]];
const SWIM_HINTS: Keys = [["W", "swim where you look"], ["Space", "up, climb out"], ["C", "down"], ["Shift", "fast"]];
const STATION_REACH = 2.2; // meters, to use a hub station
const FLINCHED = ["You flinched. The serpent has all night.", "It saw that.", "So close to a statue, and yet. Try again.", "The serpent sighs, as far as stone can."];
// Gryffindor's test: you fell in, or stopped in front of a wall of flame.
const FELL = [
  "The fire throws you back. Falling isn't leaping: it knows the difference.",
  "Singed, but whole. The steps are there: they only show themselves to someone who's nearly on them.",
  "Back you go. Hardly anyone is brave on their first try.",
  "The lion yawns. Try again.",
];
const BITTEN = ["All three heads agree about you. Out!", "He throws you across the room. Somebody left a harp by the door...", "Stand near the door, play him something, and don't stop to admire him."];
const BLOWN = ["You stopped. The fire didn't.", "The flames only bow to someone who keeps walking.", "Don't think about it. Walk."];
const THUMPED = ["The willow thumps you.", "Thump! The willow doesn't like visitors.", "The willow sends you off its lawn."];
const CLICK_KEEPS_MS = 220; // a click just before you can attack again still counts
const four = <T extends string>(n: T) => [`${n}0`, `${n}1`, `${n}2`, `${n}3`] as const;
const STEPS_ON: Record<Stuff, readonly SampleId[]> = {
  stone: four("stepStone"), plaster: four("stepStone"), brick: four("stepStone"), glass: four("stepGravel"), gravel: four("stepGravel"),
  wood: four("stepWood"), metal: four("stepMetal"), dirt: four("stepSand"), sand: four("stepSand"), snow: four("stepSnow"), grass: four("stepGrass"), cloth: four("stepGrass"),
};
const STEPS = ["stepStone0", "stepStone1", "stepStone2", "stepStone3"] as const;
const GRASS_STEPS = ["stepGrass0", "stepGrass1", "stepGrass2", "stepGrass3"] as const;

export type GameOptions = {
  name: string;
  profile: PanelProfile; // XP, best times and loadout: unlocks, signs, spells
  room: RoomInfo;
  level: Level;
  from?: string; // the room we just came from (the hub puts us at its portal)
  onDisconnect: (reason: string, kicked: boolean) => void;
  onPortal: (roomId: string) => void; // walked into a portal in the hub
  onProfile: (profile: PanelProfile) => void; // XP, a best time or the loadout changed
};

const round = (n: number) => Math.round(n * 1000) / 1000;
// Yaw keeps growing as you spin; send it as an angle in -PI..PI.
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(75, 1, 0.1, 500);
  private reflection: THREE.WebGLRenderTarget | null = null; // the sky, for Ultra's shiny surfaces
  private sun = new THREE.DirectionalLight("#fff4d6", 2.2);
  private sky!: Sky;
  private cod!: CodLook; // how the picture is finished, and the Call of Duty maps' other looks
  private particleSystem: Particles;
  private lightPool: LightPool;
  private governor = new Governor(() => this.resize());
  private fpsEl: HTMLElement;
  private fpsClock = 0;
  private fpsFrames = 0;
  private compiled: Promise<unknown> = Promise.resolve();
  private props: { update(time: number, dt: number, camera: THREE.Camera): void } | null = null;
  private fires: Fires | null = null; // (you hear them)
  private flames: { update(time: number): void } | null = null;
  private still: StaticBatch | null = null; // the level's solid parts
  private occlusion: Occlusion;
  private crowd: Crowd;
  private decor: Decor | null = null;
  private features: Features | null = null;
  // The academy's: flights of stairs that swing round, doors with a secret,
  // a tree that hits.
  private stairs: MovingStairs | null = null;
  private hat: SortingHat | null = null;
  private willow: Willow | null = null;
  private haunted: Level["haunted"] | null = null;
  private forest: Forest | null = null;
  private wilds: Wilds | null = null; // its animals
  private courage: Courage | null = null; // Gryffindor's test
  private courageLooks: CourageLooks | null = null;
  private stone: Stone | null = null; // what's under the trapdoor
  private stoneLooks: StoneLooks | null = null;
  private vault: Vault | null = null; // the Warden's Vault: doors, birds, vials
  private tries = { fell: 0, blown: 0, bitten: 0, held: 0 };
  private doors: Doors | null = null;
  private serpent: Serpent | null = null; // the one over Slytherin's door,
  private mere: Mere | null = null; // the lake you can swim in
  private lake: Lake | null = null; // and what's outside their windows
  private secrets: SecretsFound | null = null;
  private trial: Trial | null = null;
  private bossView: BossView | null = null; // Trial VII
  private ctfView: CtfView | null = null; // capture the flag
  private myTeam: 0 | 1 | null = null;
  private npcs: Npcs | null = null;
  private quests: Quests | null = null; // errands for them
  private hearts: Hearts | null = null; // and those you're sweet on
  private talkHint: HTMLElement | null = null;
  private view!: View; // your eyes, or the camera behind your shoulder (V) and your own body
  private invertUntil = 0; // Inversion: the camera rolled upside down until then
  private giantUntil = 0; // your own Giant Form
  private charms: Charms | null = null;
  private ownHands: Viewmodel | null = null; // in first person (a battle has its own: Royale.ts)
  private spinUntil = 0; // caught in a tornado: the view turns on its own
  private clickedAt = -Infinity;
  private sunOffset = new THREE.Vector3();
  private world!: RAPIER.World;
  // Everything that belongs to the current level (blocks, sky, grass), so
  // the battle royale can swap arenas without rebuilding the whole game.
  private levelRoot = new THREE.Group();
  private hemi = new THREE.HemisphereLight("#dfe9ff", "#4d6b3c", 1.6);
  private player!: PlayerController;
  private clock = new ServerClock();
  private remotes: RemotePlayers;
  private markers!: CheckpointMarkers;
  private parkour: ParkourHud | null = null;
  private chase: ChaseHud | null = null;
  private dq: Ditchquid | null = null;
  // Tag and infection's powerups (the arena's are in Royale).
  private chasePickups: Pickups | null = null;
  private chaseHeld: PowerupKind | null = null;
  private portals: Portals | null = null;
  private royale: Royale | null = null;
  private profile: PanelProfile;
  private onProfile: (profile: PanelProfile) => void;
  private hubPanel: HubPanel | null = null;
  private stationHint: HTMLElement | null = null;
  private story: StoryCard | null = null;
  private perkEl: HTMLElement | null = null;
  private onPortal: (roomId: string) => void;
  private resolveReady!: () => void;
  // Resolves once the server has welcomed us into the room and there's a
  // picture to show (or it hung up).
  readonly ready = new Promise<void>((resolve) => (this.resolveReady = resolve));
  private net: Net;
  private input: Input;
  private level: Level;
  private room: RoomInfo;
  private myId = -1;
  private statusEl: HTMLElement;
  private crosshairEl: HTMLElement;
  private feedEl: HTMLElement;
  private name: string;
  private xp: number;
  private levelUpTimer: number | undefined;
  private onResize = () => this.resize();
  // Elements a mode HUD added to #hud; removed again in dispose().
  private hudBaseline: Set<Element>;

  private running = false;
  private disposed = false;
  private lastFrame = 0;
  private accumulator = 0;
  private sendTimer = 0;
  private statusTimer = 0;
  // Server teleports (respawns, snap-backs) are numbered; we echo the latest
  // number in every move so the server can ignore moves sent before it.
  private teleportCount = 0;
  private respawnRequestedAt: number | null = null;

  constructor(container: HTMLElement, input: Input, options: GameOptions) {
    const { room, level, onDisconnect } = options;
    this.input = input;
    this.name = options.name;
    this.profile = { ...options.profile, bestTimes: { ...options.profile.bestTimes } };
    this.onProfile = options.onProfile;
    this.xp = this.profile.xp;
    this.room = room;
    this.level = level;
    this.onPortal = options.onPortal;
    const hud = document.getElementById("hud")!;
    this.hudBaseline = new Set(hud.children);
    this.statusEl = document.getElementById("status")!;
    this.feedEl = document.getElementById("feed")!;
    this.crosshairEl = document.getElementById("crosshair")!;
    this.showXp();
    sound.music(moodFor(room.mode));

    installWorldLight(); // teaches every material the level's own light
    this.renderer = openScreen();
    container.appendChild(this.renderer.domElement);
    this.fpsEl = document.createElement("div");
    this.fpsEl.id = "fps";
    hud.appendChild(this.fpsEl);
    this.particleSystem = new Particles(this.scene);
    particles.set(this.particleSystem);
    this.lightPool = new LightPool(this.scene);
    lights.set(this.lightPool);
    this.occlusion = new Occlusion(this.renderer, this.scene);
    this.crowd = new Crowd(this.occlusion, [this.scene, this.levelRoot]);

    this.camera.rotation.order = "YXZ"; // yaw first, then pitch: standard FPS camera
    this.setupScene();
    this.cod = new CodLook({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      sun: this.sun,
      hemi: this.hemi,
      changed: () => {
        this.resize();
        this.mirrorSky();
        this.sunAt = null;
      },
    });

    this.loadLevel(level);
    this.view = new View(this.scene, this.camera);
    this.remotes = new RemotePlayers(this.scene, this.clock);
    if (room.mode === "parkour" && level.course) {
      this.parkour = new ParkourHud(hud, this.clock, level.course.checkpoints.length, room.name);
      if (chapterForTrial(room.id)) this.story = new StoryCard(hud);
    } else if (room.mode === "tag" || room.mode === "infection") {
      this.chase = new ChaseHud(hud, this.clock, room.mode, room.name, (action) => this.net.send({ t: "bots", action }), {
        onMap: (map) => this.net.send({ t: "chaseMap", map }),
        onUnstuck: () => this.net.send({ t: "unstuck" }),
        onGrapple: (on) => this.net.send({ t: "chaseSetting", grapple: on }),
        onPowerups: (on) => this.net.send({ t: "chaseSetting", powerups: on }),
        switches: this.switches,
      });
      this.chasePickups = new Pickups(this.scene);
    } else if (room.mode === "ditchquid") {
      this.dq = new Ditchquid(this.scene, hud, this.clock, level, room.name, this.remotes, {
        send: (msg) => this.net.send(msg),
        myId: () => this.myId,
        slow: (seconds, factor) => this.player.slow(seconds, factor),
        feed: (text) => this.addFeed(text),
      });
      this.player.setBroom(true); // everyone's on a broom, all match
    } else if (room.mode === "royale" || room.mode === "boss" || room.mode === "ctf" || room.mode === "horde" || room.mode === "guns") {
      const send = (msg: Parameters<Net["send"]>[0]) => this.net.send(msg);
      const slowFactor = SPELLS.frost.slowFactor!;
      this.scene.add(this.camera); // the weapon in view is a child of the camera
      this.royale = new Royale(this.scene, this.camera, hud, this.clock, level, room.name, this.remotes, this.profile.loadout.primary, this.profile.loadout.cls, {
        send,
        myId: () => this.myId,
        horde: room.mode === "horde",
        guns:
          room.mode === "guns"
            ? {
                onKick: (pitch, yaw) => this.input.jolt(pitch, yaw),
                nameOf: (id) => (id === this.myId ? this.name : (this.remotes.nameOf(id) ?? null)),
              }
            : undefined,
        switches: room.mode === "royale" || room.mode === "guns" ? this.switches : undefined,
        onSlowed: (ms) => this.player.slow(ms / 1000, slowFactor),
        onSpeed: (m) => (this.player.speedMul = m),
        feed: (text) => this.addFeed(text),
        onConjure: (id, box) => this.addConjured(id, box),
        onUnconjure: (id) => this.removeConjured(id),
        onCharge: (dir, speed, seconds) => this.offBroom().dash(dir.x, dir.z, speed, seconds),
        onKnock: (v, seconds) => this.offBroom("Knocked off your broom! B gets you back on.").knock(v[0], v[1], v[2], seconds),
        onGlide: (seconds) => this.offBroom().glide(seconds, GLIDE.lift, GLIDE.fall, GLIDE.speed),
        onSoar: (seconds) => this.offBroom().soar(seconds, DRAGON.climb, DRAGON.speed),
        onFreeze: (seconds) => this.offBroom("Frozen, and off your broom!").freeze(seconds),
        onInvert: (ms) => (this.invertUntil = performance.now() + ms),
        onGiant: (ms) => (this.giantUntil = performance.now() + ms),
        onSpin: (ms) => (this.spinUntil = performance.now() + ms),
        onMultiJump: (seconds, jumps) => this.player.multiJump(seconds, jumps),
        self: this.view,
        selfClone: () => createAvatar(this.myId, this.name, lookOf(this.profile.loadout), this.profile.isAdmin),
        unlocked: () => unlocksFor(this.profile),
        onArena: (id) => {
          const next = LEVELS[id];
          if (next) void this.goTo(next);
        },
        // Fetch the map that's winning the vote, so it's here when the round starts.
        onLikely: (options, votes) => {
          const top = [...options].sort((a, b) => (votes[b] ?? 0) - (votes[a] ?? 0))[0];
          if (top && votes[top]) fetchLevel(LEVELS[top]).catch(() => {}); // (goTo tries again)
        },
      });
    }
    if (BROOM_MODES.includes(room.mode)) this.minimap = new Minimap(hud);
    setMapLook("storybook"); // (until this room says otherwise)
    // Capture the flag: the arena's combat, plus the flags.
    if (room.mode === "ctf" && level.ctf) {
      this.ctfView = new CtfView(this.scene, hud, level.ctf.flags, {
        whereIs: (id) => (id === this.myId ? { at: this.view.at, yaw: this.view.heading, size: 1 } : this.remotes.whereIs(id)),
        myTeam: () => this.myTeam,
        myId: () => this.myId,
      });
    }
    // A boss fight: the arena's combat, plus the boss.
    if (room.mode === "boss" && level.bossFight) {
      this.bossView = new BossView(this.scene, hud, this.clock, level.bossFight.boss, level.bossFight.home, level.bossFight.pipes);
      if (this.royale) this.royale.hud.bossHint = BOSSES[level.bossFight.boss].hint ?? this.royale.hud.bossHint;
      if (chapterForTrial(room.id)) this.story = new StoryCard(hud);
    }
    if (room.mode === "parkour" && level.course?.tasks?.length) {
      this.trial = new Trial(this.scene, hud, this.clock, level, { send: (msg) => this.net.send(msg), feed: (text) => this.addFeed(text) });
    }
    if (level.peopled || level.props?.some((p) => p.kind === "npc" || p.kind === "student")) this.npcs = new Npcs(this.scene, level);
    if (this.forest && room.mode === "hub") {
      this.wilds = new Wilds(this.scene, this.world, this.forest);
      if (this.npcs) this.npcs.others = this.wilds.speakers;
    }
    if (room.mode === "hub" && this.npcs) {
      const { npcs } = this;
      this.quests = new Quests(this.scene, hud, {
        send: (msg) => this.net.send(msg),
        who: (id) => npcs.residents?.people.find((p) => p.id === id) ?? npcs.others.find((p) => p.voice === id) ?? null,
        feed: (text) => this.addFeed(text),
      });
      this.hearts = new Hearts(this.scene, {
        send: (msg) => this.net.send(msg),
        who: (id) => npcs.residents?.people.find((p) => p.id === id) ?? null,
        feed: (text) => this.addFeed(text),
      });
      npcs.errands = (who, asleep) => [...(this.quests?.choices(who, asleep) ?? []), ...(this.hearts?.choices(who, asleep) ?? [])];
      npcs.greets = (who) => this.hearts?.greets(who) ?? null;
    }
    if (room.mode === "hub") this.remotes.holding = "wand"; // (nobody walks around the castle without one)
    if (!this.royale) {
      this.scene.add(this.camera); // your hands are children of the camera
      this.ownHands = new Viewmodel(this.camera);
    }
    if (room.mode === "hub") this.charms = new Charms(this.scene, (on) => this.charmable(on), {
        people: (at, reach, high) => (this.npcs?.residents?.near(at, reach, high) ?? []).map((id) => this.charmable(id)).filter((p) => p !== null),
        floor: (at) => {
          const down = this.world.castRay(new RAPIER.Ray(at, { x: 0, y: -1, z: 0 }), 2.2, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC);
          return down ? at.y - down.timeOfImpact : null;
        },
      });
    if (level.stations) {
      this.hubPanel = new HubPanel(
        this.profile,
        (loadout) => this.net.send({ t: "loadout", ...loadout }),
        () => this.input.lock(),
        () => this.myId,
        () => this.name,
        () => this.secrets,
        {
          // (You're wearing it: its voice is in your ear.)
          says: (...what) =>
            voices.tell(
              what.map(([who, line]) => ({
                who,
                line,
                starts: (heard) => {
                  if (who !== HAT) return;
                  this.hat?.say(line, performance.now(), heard?.ms);
                  if (!heard) sound.fx("mumble", { at: this.hat?.at ?? null, volume: 0.6 });
                },
              })),
            ),
          send: (answers) => this.net.send({ t: "sort", answers }),
        },
      );
      this.stationHint = document.createElement("div");
      this.stationHint.id = "station-hint";
      hud.appendChild(this.stationHint);
    }
    this.perkEl = document.createElement("div");
    this.perkEl.id = "perk-hud";
    hud.appendChild(this.perkEl);
    this.applyPerks();

    this.resize();
    window.addEventListener("resize", this.onResize);
    // Build the shaders in the background while we wait for the server, so
    // the first frames don't stutter.
    this.compiled = this.cod.compile();

    this.net = new Net({
      onMessage: (msg) => this.onServerMessage(msg),
      onClose: (reason, kicked) => {
        this.running = false;
        this.remotes.clear();
        this.resolveReady(); // nobody is waiting for a welcome that won't come
        onDisconnect(reason, kicked);
      },
    });
    this.net.opened().then(
      () => this.net.send({ t: "hello", room: room.id, from: options.from }),
      () => {}, // onClose already reports the failure
    );
  }

  // The map picked for the next round, so it's here when the round starts. (Not
  // right away: someone may be clicking through the list.)
  private aheadTimer: number | undefined;
  private fetchAhead(next: Level | undefined): void {
    window.clearTimeout(this.aheadTimer);
    if (!next || levelHere(next)) return;
    this.aheadTimer = window.setTimeout(() => {
      if (!this.disposed) fetchLevel(next).catch(() => {}); // (goTo tries again)
    }, 1500);
  }

  // Switch to another map. Some come in a file of their own: until that's here
  // you stand still, out of the world, wherever the server has put you.
  private awaited: Level | null = null;
  private async goTo(next: Level): Promise<void> {
    this.awaited = null;
    if (next === this.level) return;
    if (!levelHere(next)) {
      this.awaited = next;
      this.addFeed(`Loading ${next.name}...`);
      for (let tries = 1; ; tries++) {
        try {
          await fetchLevel(next);
          break;
        } catch (e) {
          console.warn(e);
          if (tries === 5) this.addFeed("That map won't load. Check your connection.");
          await new Promise((done) => setTimeout(done, Math.min(8000, 1000 * tries)));
        }
        if (this.disposed || this.awaited !== next) return;
      }
      if (this.disposed || this.awaited !== next) return;
      this.awaited = null;
    }
    this.loadLevel(next);
    forgetMapsBut(next.pack);
  }

  // Build (or rebuild, for a new arena) the level: blocks and colliders,
  // grass, the sky. The player keeps their place, perks and speed.
  private loadLevel(level: Level): void {
    this.level = level;
    codMapGone();
    discard(this.levelRoot);
    this.levelRoot.clear();
    this.lightPool.clear(); // the old level's torches
    worldLight.begin();
    this.conjured?.clear(); // they were in the old world
    const old = this.player as PlayerController | undefined;
    this.world?.free();
    this.world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    // The player's own world: barriers they've opened are left out.
    const unlocked = unlocksFor(this.profile);
    const parts = levelParts(level.id);
    this.markers = buildLevel(this.levelRoot, this.world, level, parts, unlocked);
    this.decor = fancy() ? addDecor(this.levelRoot, level) : null;
    this.sky = new Sky(this.levelRoot, this.scene, level, fancy(), this.worldTime(), BROOM_MODES.includes(this.room.mode) ? heldHour(this.skyTime) : undefined);
    const country = addOutskirts(this.levelRoot, level, this.sky);
    this.mirrorSky();
    this.sun.shadow.camera.far = (level.shadowReach ?? SUN_DISTANCE) + 75;
    this.sun.shadow.camera.updateProjectionMatrix();
    this.skylight();
    this.features = addFeatures(this.levelRoot, level, parts);
    this.props = addProps(this.levelRoot, level, parts, { sunDir: this.sky.sunDirection, sky: this.sky.horizon, daylight: this.sky.daylight });
    const moving = new MovingParts(this.levelRoot, level.id);
    this.stairs = level.movingStairs ? new MovingStairs(this.world, level.movingStairs, this.clock.now(), moving.flight) : null;
    if (this.stairs) this.stairs.onStart = (at) => sound.fx("rumble", { at, volume: 0.5, rate: 0.7 });
    this.doors = level.doors ? new Doors(this.world, level.doors, moving.door) : null;
    if (this.doors) this.doors.onMove = (d) => (d.sound === "stone" ? sound.fx("rumble", { at: d.pos, volume: 0.7 }) : sound.play("wood0", { at: d.pos, volume: 0.7, rate: 0.55 }));
    this.serpent = level.vigil ? this.wakeSerpent(new Serpent(level.vigil, moving.serpent)) : null;
    this.hat = level.sorting ? new SortingHat(level.sorting, moving.hat()) : null;
    if (this.hat) this.levelRoot.add(this.hat.root);
    this.lake = level.lake ? new Lake(level.lake, this.sky.daylight) : null;
    if (this.lake) this.levelRoot.add(this.lake.root, this.lake.light);
    this.mere = level.mere ? new Mere(this.levelRoot, level, country, this.sky.daylight, moving.boat) : null;
    this.willow = level.willow ? this.plantWillow(new Willow(level.willow, moving.whips)) : null;
    this.courage = level.courage ? new Courage(this.world, level.courage, this.testEvents) : null;
    this.courageLooks = this.courage ? new CourageLooks(this.levelRoot, level.id, this.courage) : null;
    this.stone = level.ordeal ? new Stone(this.world, level.ordeal, this.stoneEvents) : null;
    this.stoneLooks = this.stone ? new StoneLooks(this.levelRoot, this.stone, moving.piece) : null;
    this.vault = level.vault ? new Vault(this.levelRoot, this.world, document.getElementById("hud")!, moving.piece, (msg) => this.net.send(msg)) : null;
    this.haunted = level.haunted ?? null;
    this.secrets = level.secrets ? new SecretsFound(level.secrets) : null;
    this.portals = level.portals ? new Portals(this.levelRoot, level.portals, this.profile.bestTimes, parts.still) : null;
    // Everything's been added: turn it into meshes, and work out its light.
    const solid = levelMaterial(parts.still.photos);
    parts.still.build(this.levelRoot, solid);
    this.forest = level.wood ? new Forest(this.levelRoot, level, solid, this.sky.daylight) : null;
    setStill([...parts.still.meshes, ...(this.forest?.shades ?? [])]);
    this.crowd.clear();
    this.occlusion.clear();
    for (const { near, far, box } of parts.still.cells) {
      this.occlusion.watch(box, (on) => {
        if (near) hideMeshes(near, on);
        if (far) hideMeshes(far, on);
      });
    }
    for (const it of [this.serpent, this.lake, this.hat]) if (it) this.occlusion.watch(it.box, (on) => hideMeshes(it.root, on));
    const { mere } = this;
    if (mere?.def.boats.length) this.occlusion.watch(mere.box, (on) => hideMeshes(mere.root, on));
    const whips = this.willow?.mesh;
    if (whips) this.occlusion.watch(this.willow!.box, (on) => hideMeshes(whips, on));
    parts.glow.build(this.levelRoot);
    parts.clear.build(this.levelRoot, this.sky.sunDirection, this.sky.horizon);
    parts.flames.build(this.levelRoot);
    this.flames = parts.flames;
    this.fires = new Fires(parts.flames.fires());
    this.still = parts.still;
    worldLight.bake(
      level,
      this.sky.light,
      (box) => !!box.gate && unlocked.has(box.gate),
      this.sky.moves,
    );
    this.cod.setLevel(level.boxes[0]?.solid ?? null, level.id, this.sky, this.levelRoot);
    this.sunAt = null;
    this.world.step(); // builds the collision lookup structures before the first move
    this.player = new PlayerController(this.world, level.killY);
    this.player.ladders = level.ladders ?? [];
    this.player.jumpPads = level.jumpPads ?? [];
    this.player.mere = level.mere;
    if (BROOM_MODES.includes(this.room.mode)) this.player.sky = flightRoom(level);
    if (old) {
      this.player.perks = old.perks;
      this.player.speedMul = old.speedMul;
      this.player.flying = old.flying;
      this.player.setBroom(old.broom && (this.brooms || this.room.mode === "ditchquid"));
      this.player.teleport(old.position.x, old.position.y, old.position.z);
    }
    if (level.air && this.arenaBrooms) this.player.setBroom(true);
    this.royale?.setLevel(level);
  }

  // What time it is for the sky: the same for everyone. (The server's clock
  // tells the real time; until we've heard from it, ours will do.)
  private worldTime(): number {
    return this.clock.ready ? this.clock.now() : Date.now();
  }

  // The light from the sun (or moon), and from the whole sky (blue-ish from
  // above, earthy from below).
  private skylight(): void {
    const { light, sunDirection } = this.sky;
    this.sun.color.copy(light.sun);
    this.sun.intensity = light.sunIntensity;
    this.hemi.color.copy(light.hemi);
    this.hemi.groundColor.copy(light.ground);
    this.hemi.intensity = light.hemiIntensity;
    this.sunOffset.copy(sunDirection).multiplyScalar(this.level.shadowReach ?? SUN_DISTANCE);
  }

  // Ultra: what shiny surfaces mirror.
  private mirrorMaker: THREE.PMREMGenerator | null = null;
  private mirrorIn = 0;
  private mirrorSky(): void {
    if (!ultra() && !isModern()) {
      this.scene.environment = null;
      return;
    }
    this.mirrorIn = MIRROR_EVERY;
    const old = this.reflection;
    this.mirrorMaker ??= new THREE.PMREMGenerator(this.renderer);
    this.reflection = this.sky.reflection(this.mirrorMaker);
    this.scene.environment = this.reflection.texture;
    this.scene.environmentIntensity = 0.6;
    old?.dispose();
  }

  // Time passes: the sky changes, and all light with it.
  private passTime(dt: number): void {
    this.sky.update(this.camera, dt, this.worldTime());
    if (!this.sky.moves) return;
    this.skylight();
    if (this.sky.turned) this.sunTurned = true;
    worldLight.follow(this.sky.light, dt, this.sky.jumped);
    this.mirrorIn = this.sky.jumped ? 0 : this.mirrorIn - dt;
    if (this.mirrorIn <= 0) this.mirrorSky();
  }

  // ---- Conjured walls and pillars (battle royale) ----

  private conjured = new Map<number, { mesh: THREE.Group; collider: RAPIER.Collider; box: Box; born: number }>();

  private addConjured(id: number, box: Box): void {
    this.removeConjured(id);
    const mesh = new THREE.Group();
    const block = new StaticBatch(this.level.id);
    block.boxes([box], [box]);
    block.build(mesh, levelMaterial());
    this.levelRoot.add(mesh);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(box.size[0] / 2, box.size[1] / 2, box.size[2] / 2)
        .setTranslation(...box.pos)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
    );
    this.conjured.set(id, { mesh, collider, box, born: performance.now() });
    sound.fx("rumble", { at: box.pos });
    sound.play(RUBBLE, { at: box.pos });
    this.royale?.setBoxes([...this.level.boxes, ...[...this.conjured.values()].map((c) => c.box)]);
  }

  private removeConjured(id: number): void {
    const c = this.conjured.get(id);
    if (!c) return;
    this.conjured.delete(id);
    this.levelRoot.remove(c.mesh);
    for (const m of c.mesh.children as THREE.Mesh[]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.world.removeCollider(c.collider, false);
    this.royale?.setBoxes([...this.level.boxes, ...[...this.conjured.values()].map((x) => x.box)]);
  }

  // Walls rise out of the ground over a quarter second.
  private animateConjured(): void {
    const now = performance.now();
    for (const c of this.conjured.values()) {
      const k = Math.min(1, (now - c.born) / 250);
      const foot = c.box.pos[1] - c.box.size[1] / 2;
      c.mesh.scale.y = Math.max(0.05, k);
      c.mesh.position.y = foot * (1 - c.mesh.scale.y);
    }
  }

  private setupScene(): void {
    this.scene.add(this.levelRoot, this.hemi);

    // The sun follows the player (see frame()), so shadows work anywhere on
    // a long course without needing a huge, blurry shadow map.
    this.sun.castShadow = true;
    const size = ultra() ? 4096 : quality() === "high" ? 2048 : 1024;
    this.sun.shadow.mapSize.set(size, size);
    const s = this.sun.shadow.camera;
    s.left = -SHADOW_RANGE;
    s.right = SHADOW_RANGE;
    s.top = SHADOW_RANGE;
    s.bottom = -SHADOW_RANGE;
    s.far = 120;
    if (ultra()) softenShadow(this.sun.shadow);
    this.scene.add(this.sun, this.sun.target);
  }

  // The sun's shadow map covers an area around you and has to come along when
  // you walk. It moves a few meters at a time, and only in whole pixels of
  // itself, so shadow edges don't crawl. What stands still is only drawn into
  // it then (shadowCache.ts); what moves, every frame (every other on Low).
  private sunAt: THREE.Vector3 | null = null;
  private sunTurned = false; // the light comes from somewhere else than last frame
  private shadowTurn = 0;
  private moveSun(pos: THREE.Vector3): void {
    const t = this.sun.target.position;
    const moved = !this.sunAt || this.sunTurned || this.sunAt.distanceTo(pos) > SUN_STEP;
    if (moved) {
      this.sunTurned = false;
      this.sunAt = pos.clone();
      shadowsMoved();
      t.copy(pos);
      const texel = (SHADOW_RANGE * 2) / this.sun.shadow.mapSize.x;
      const right = new THREE.Vector3(0, 1, 0).cross(this.sunOffset).normalize();
      const up = this.sunOffset.clone().cross(right).normalize();
      for (const axis of [right, up]) {
        const d = t.dot(axis);
        t.addScaledVector(axis, Math.round(d / texel) * texel - d);
      }
      this.sun.position.copy(t).add(this.sunOffset);
    }
    this.shadowTurn = (this.shadowTurn + 1) % (fancy() ? 1 : 2);
    this.renderer.shadowMap.needsUpdate = moved || this.shadowTurn === 0;
  }

  // How many pixels to draw per CSS pixel. Low draws at 1 (much less work on
  // high-DPI screens); Ultra caps at 1.5 because its extra passes cost per
  // pixel. On top of that, the resolution setting.
  private pixelRatio(): number {
    const dpr = window.devicePixelRatio;
    const full = quality() === "high" ? Math.min(dpr, 2) : ultra() ? Math.min(dpr, 1.5) : 1;
    const r = resolution();
    return full * (r === "auto" ? this.governor.scale : Number(r) / 100);
  }

  // Fit the window (or a new resolution).
  resize(): void {
    this.cod.resize(window.innerWidth, window.innerHeight, this.pixelRatio());
  }

  // The frames-per-second counter, when it's on.
  private countFrame(dt: number): void {
    this.fpsEl.hidden = !showFps();
    if (!showFps()) return;
    this.fpsClock += dt;
    this.fpsFrames++;
    if (this.fpsClock < 0.5) return;
    const share = Math.round((this.pixelRatio() / window.devicePixelRatio) * 100);
    this.fpsEl.textContent = `${Math.round(this.fpsFrames / this.fpsClock)} fps \u00b7 ${share}%`;
    this.fpsClock = this.fpsFrames = 0;
  }

  private onServerMessage(msg: ServerMsg): void {
    if (this.disposed) return; // still in flight when we left
    if (this.bossView?.onMessage(msg)) return;
    if (msg.t === "vault") {
      this.vault?.hear(msg);
      if (this.royale) {
        this.royale.hud.bossHint = VAULT_ROOMS[msg.stage] && msg.stage < LAST_STAGE ? VAULT_ROOMS[msg.stage].name : (BOSSES.magister.hint ?? "");
        this.royale.hud.startText = "Into the vault!";
        this.royale.hud.downText = msg.stage < LAST_STAGE ? "You're down! Back in a moment" : "You're down! Back if everybody falls";
      }
      return;
    }
    if (this.ctfView?.onMessage(msg)) return;
    if (this.dq?.onMessage(msg)) return;
    if (msg.t === "teams") this.myTeam = msg.teams ? (msg.teams[0].includes(this.myId) ? 0 : msg.teams[1].includes(this.myId) ? 1 : null) : null;
    if (msg.t === "round" && msg.state === "playing") this.story?.hideSoon(); // Trial VII's fight begins
    if (this.royale?.onMessage(msg)) return;
    if (this.trial?.onMessage(msg, this.myId)) return;
    switch (msg.t) {
      case "welcome":
        this.myId = msg.id;
        this.royale?.setLook(msg.id, lookOf(this.profile.loadout));
        this.dressHands(msg.id, lookOf(this.profile.loadout));
        this.clock.note(msg.time);
        this.teleportCount = 0;
        this.player.teleport(...msg.spawn);
        this.input.yaw = msg.yaw ?? this.level.spawnYaw ?? 0;
        this.input.pitch = 0;
        this.view.dress(createAvatar(this.myId, this.name, lookOf(this.profile.loadout), this.profile.isAdmin, { nameTag: false }));
        this.view.teleported(this.input.yaw);
        this.cod.cut();
        this.royale?.guns?.welcome();
        this.input.slower = 1; // (the same input for every room: nothing left over from the last one)
        this.input.consumeKnife();
        if (this.story) this.story.intro(chapterForTrial(this.room.id)!);
        for (const info of msg.players) {
          this.remotes.add(info, msg.time);
          this.royale?.onRemoteAdded(info.id);
        }
        this.start();
        break;
      case "join":
        this.clock.note(msg.time);
        this.remotes.add(msg.player, msg.time);
        this.royale?.onRemoteAdded(msg.player.id);
        break;
      case "moved":
        this.clock.note(msg.time);
        this.remotes.push(msg.id, msg.p, msg.ry, msg.time, {
          crouch: !!msg.c, broom: !!msg.b, air: !!msg.a, ladder: !!msg.l, pitch: msg.rx ?? 0, size: msg.s,
          maneuver: msg.maneuver && { kind: msg.maneuver.kind, start: msg.time - msg.maneuver.ms },
        });
        break;
      case "emoted":
        this.remotes.emote(msg.id, msg.e);
        break;
      case "charmed":
        if (msg.by && msg.by !== this.myId) this.remotes.swing(msg.by);
        this.charms?.hear(msg);
        this.charmNews(msg);
        break;
      case "leave":
        this.charms?.free(msg.id);
        this.remotes.remove(msg.id);
        break;
      case "teleport":
        this.teleportCount = msg.tp;
        this.courage?.letGo();
        this.player.teleport(...msg.p);
        if (this.level.air && this.arenaBrooms) this.player.setBroom(true); // (every life starts on one)
        if (msg.yaw !== undefined) {
          this.input.yaw = msg.yaw;
          this.view.teleported(msg.yaw);
          this.cod.cut();
        }
        this.respawnRequestedAt = null;
        break;
      case "warp":
        // A teleporter: a flash where they left and where they arrive.
        for (const at of [msg.from, msg.to]) {
          blink(at, "#c8ecff", "#1f8fff", "#142a3c");
          sound.fx("portal", { at: msg.id === this.myId ? null : at, volume: 0.6 });
        }
        break;
      case "announce":
        this.addFeed(msg.text);
        break;
      case "runStart":
        sound.fx("go", { volume: 0.6 });
        this.parkour?.runStart(msg.time);
        this.story?.hideSoon();
        break;
      case "checkpoint":
        if (msg.reached > 0) sound.fx("checkpoint");
        this.parkour?.checkpoint(msg.reached, msg.split);
        this.markers.setReached(msg.reached);
        break;
      case "finish": {
        this.showExitPortal();
        this.parkour?.finish(msg.time, msg.best, msg.newBest);
        sound.fx(msg.newBest ? "victory" : "finish");
        this.view.feel("joy", 3500);
        this.profile.bestTimes[this.room.id] = msg.best;
        this.onProfile(this.profile);
        const chapter = chapterForTrial(this.room.id);
        if (msg.firstClear && chapter) this.story?.outro(chapter);
        break;
      }
      case "runReset":
        this.trial?.reset();
        this.parkour?.reset();
        this.markers.setReached(0);
        break;
      case "leaderboard":
        this.parkour?.leaderboard(msg.entries, this.name);
        break;
      case "round":
        if (this.chase && msg.state === "playing") sound.fx("go", { volume: 0.7 });
        if (this.chase && msg.state === "ended") sound.play("bell", { volume: 0.6 });
        this.chase?.round(msg.state, msg.endsAt);
        break;
      case "arena": {
        // Tag and infection switch maps between rounds (the arena's own
        // switches go through Royale).
        const next = LEVELS[msg.levelId];
        if (next) void this.goTo(next);
        break;
      }
      case "chaseMaps":
        this.chase?.maps(msg.maps, msg.current, msg.next);
        this.fetchAhead(LEVELS[msg.next]);
        break;
      case "chaseSettings":
        this.chase?.setGrapple(msg.grapple);
        this.chase?.setPowerups(msg.powerups);
        break;
      case "mapLook":
        this.mapLookChoice.set(msg.look);
        setMapLook(msg.look);
        break;
      case "skyTime":
        this.skyTime = msg.time;
        this.skyTimeChoice.set(msg.time);
        this.sky.pinned = heldHour(msg.time); // (the light follows by itself: passTime)
        break;
      case "botLevel":
        this.botLevelChoice.set(msg.level);
        break;
      case "pace":
        this.paceChoice.set(msg.pace);
        this.player.roomPace = PACE_SPEED[msg.pace];
        break;
      case "minimap":
        this.minimapSwitch.set(msg.on);
        this.minimap?.show(msg.on);
        break;
      case "brooms":
        this.setBrooms(msg.on);
        break;
      case "pickups":
        this.chasePickups?.set(msg.items);
        break;
      case "held":
        if (msg.kind) sound.play("pickup", { volume: 0.7, rate: 1.3 });
        this.chaseHeld = msg.kind;
        this.chase?.powerup(msg.kind);
        break;
      case "knock":
        // Pulled by a grapple (the arena's knocks go through Royale).
        this.offBroom("Pulled off your broom! B gets you back on.").knock(msg.v[0], msg.v[1], msg.v[2], msg.s);
        break;
      case "effect":
        if (msg.kind === "chain" && msg.from && msg.to) this.drawChain(msg.from, msg.to, msg.ms, msg.id === this.myId);
        else this.chasePowerupEffect(msg.id, msg.kind, msg.ms);
        break;
      case "chasers":
        if (msg.ids.includes(this.myId) && !this.chase?.isChaser) sound.fx("sting");
        this.remotes.setChasers(msg.ids, this.room.mode === "tag" ? "it" : "cursed");
        this.view.setStatus(!msg.ids.includes(this.myId) ? "runner" : this.room.mode === "tag" ? "it" : "cursed");
        this.chaserIds = msg.ids;
        this.chase?.chasers(msg.ids, this.myId, this.remotes.count + 1);
        break;
      case "tagged": {
        // The "chasers" and "announce" messages that follow carry the news.
        const at = msg.victim === this.myId ? null : this.remotes.positionOf(msg.victim);
        sound.play(["punch0", "punch1", "punch2"], { at, volume: 0.9 });
        this.feel(msg.by, "joy", 1600);
        this.feel(msg.victim, "shock", 1200);
        break;
      }
      case "xp":
        this.onXp(msg.amount, msg.reason, msg.total);
        break;
      case "botCount":
        this.chase?.botCount(msg.count, msg.max);
        break;
      case "roundResult":
        this.chase?.result(msg.title, msg.lines);
        break;
      case "roomCounts":
        this.portals?.setCounts(msg.counts);
        break;
      case "look":
        this.remotes.setLook(msg.id, msg.look);
        break;
      case "door": {
        const door = this.doors?.set(msg.id, msg.until);
        // (Whoever is still thinking about its riddle needn't any more.)
        if (door) this.hubPanel?.solved(msg.id, msg.by === this.myId);
        break;
      }
      case "vigil":
        this.serpent?.hear(msg, this.clock.now());
        if (msg.by === this.myId) this.addFeed(msg.until ? "The stone serpent has noticed you. Don't move." : FLINCHED[Math.floor(Math.random() * FLINCHED.length)]);
        break;
      case "sorted": {
        const h = HOUSES[msg.house];
        const mine = msg.id === this.myId;
        const who = mine ? "you" : this.remotes.nameOf(msg.id);
        this.hat?.shout(performance.now());
        const loud = { who: HAT, line: shouted(msg.house), at: this.hat?.at ?? null, range: 60, starts: (heard: Heard | null) => sound.fx("shout", { at: this.hat?.at ?? null, volume: heard ? 0.3 : 1 }) };
        const then = { who: HAT, line: VERDICT[msg.house], starts: (heard: Heard | null) => heard && this.hat?.say(VERDICT[msg.house], performance.now(), heard.ms) };
        if (mine) voices.tell([loud, then]);
        else if (!voices.talking) voices.tell([loud]);
        else loud.starts(null);
        sound.fx("levelUp", { at: mine ? null : (this.hat?.at ?? null), volume: 0.6 });
        if (this.hat) particles.emit({ at: [this.hat.at[0], this.hat.at[1] + 0.6, this.hat.at[2]], kind: "leaf", color: h.color, color2: h.trim, count: 70, spread: 0.3, speed: 2.4, up: 3.6, gravity: 2.4, drag: 1.1, wander: 1.2, swirl: 1.5, spin: 4, size: 0.09, life: 3, solid: 1, lit: 0.6 });
        this.addFeed(`The Sorting Hat shouts: ${h.name.toUpperCase()}!${who ? ` (${who})` : ""}`);
        if (mine) this.hubPanel?.sorted(msg.house);
        break;
      }
      case "sweethearts":
        this.hearts?.hear(msg.log);
        if (msg.news) this.hearts?.news(msg.news.who, msg.news.did);
        if (msg.news?.did === "together" || msg.news?.did === "again") this.view.feel("joy", 2500);
        this.hubPanel?.heartsAre(msg.log);
        break;
      case "quests": {
        const before = unlocksFor(this.profile);
        this.profile.quests = msg.log;
        this.onProfile(this.profile);
        this.quests?.hear(msg.log);
        if (msg.news) this.quests?.news(msg.news.id, msg.news.did);
        if (msg.news?.did === "finish") {
          this.view.feel("joy", 2500);
          const now = unlocksFor(this.profile);
          for (const u of UNLOCKS) if (now.has(u.id) && !before.has(u.id)) this.addFeed(`Unlocked: ${u.name}! It's in the Wardrobe.`);
        }
        this.hubPanel?.update(this.profile);
        break;
      }
      case "leap":
        // (You hear it from inside, all round you.)
        this.courageLooks?.roar();
        sound.fx("roar", { at: msg.id === this.myId || !this.courage ? null : this.courage.def.up, volume: 1 });
        break;
      case "wilds":
        this.wilds?.hear(msg);
        break;
      case "stung":
        this.addFeed(this.wilds?.news(msg) ?? "");
        if (msg.n < 0) break;
        this.view.feel("hurt", 900);
        sound.play("punchHeavy0", { volume: 0.7, rate: msg.n ? 1.3 : 0.8 });
        if (msg.n) this.player.slow(1.2, 0.65);
        break;
      case "whip":
        this.willow?.strike(msg, this.clock.now());
        break;
      case "riddle":
        this.hubPanel?.riddle(msg, (answer) => this.net.send({ t: "useDoor", id: msg.id, answer }));
        sound.play(msg.wrong ? "bell" : "bookOpen", { volume: msg.wrong ? 0.35 : 0.7 });
        document.exitPointerLock(); // free the mouse, to type
        break;
      case "bounce":
        sound.play("softHeavy");
        sound.play("punchHeavy0", { volume: 0.7 });
        this.player.bounce();
        break;
      case "loadoutSaved":
        {
          const { t: _t, ...saved } = msg;
          this.profile.loadout = saved;
          this.view.setLook(this.myId, lookOf(saved));
          this.dressHands(this.myId, lookOf(saved));
        }
        this.hubPanel?.update(this.profile);
        this.onProfile(this.profile);
        break;
      case "error":
        console.warn("server:", msg.message);
        break;
    }
  }

  // G: the list of things to do with your whole body; a number does one. In
  // the academy the mouse chooses from it too, and otherwise casts charms.
  private readonly emotes = new EmoteList();
  private emotedAt = 0;
  private updateEmotes(now: number, clicked: boolean, rightClicked: boolean): void {
    const { input, player } = this;
    const castle = this.charms !== null;
    // Choosing what to say: numbers, the wheel and a click are for that.
    if (this.npcs?.choosing) {
      input.consumeEmotes();
      this.npcs.choose(input.consumeNumber(), input.consumeSteps(), clicked);
      input.choosing = true;
      return;
    }
    if (input.consumeEmotes()) this.emotes.toggle(now);
    const n = input.consumeNumber();
    const steps = input.consumeSteps();
    let e: EmoteId | null = null;
    if (this.emotes.open) {
      if (castle) this.emotes.scroll(steps, now);
      e = castle && clicked ? this.emotes.take() : this.emotes.picked(n);
    } else if (castle) {
      if (this.charmList.choose(n, steps, now)) sound.play("click", { volume: 0.25 });
      if (clicked || rightClicked) this.castCharm(rightClicked && !clicked, now);
    }
    const choosing = this.emotes.update(now, input.locked, castle);
    input.choosing = choosing || castle;
    if (castle) this.updateCharmBar(now);
    if (!e || now - this.emotedAt < EMOTE_GAP_MS + 50 || this.view.fallen) return;
    if (player.airborne || player.broom || player.ladder || player.flying || player.crouched) return;
    this.emotedAt = now;
    this.view.emote(e);
    this.net.send({ t: "emote", e });
    this.npcs?.emoted(e, player.position);
  }

  // ---- Charms (in the academy; hub/Charms.ts, ui/charmList.ts) ----

  private readonly charmList = new CharmList();
  private charmedAt = 0;
  private charmLookAt = 0;
  private charmLook: string | null = null; // the name of whoever you're looking at

  // Whoever you're looking at, not through walls.
  private charmTarget(): { name: string; on?: number; npc?: string } | null {
    const { origin, dir } = this.aim();
    const wall = this.world.castRay(new RAPIER.Ray(origin, dir), CHARM_RANGE, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC)?.timeOfImpact ?? CHARM_RANGE;
    const player = this.remotes.whoAlong(origin, dir, wall, 0.2);
    const person = this.npcs?.residents?.whoAlong(origin, dir, wall, 0.2);
    const wild = this.wilds?.whoAlong(origin, dir, wall, 0.15);
    const nearest = Math.min(person?.far ?? Infinity, player?.far ?? Infinity);
    if (wild && wild.far < nearest) return { name: wild.who.name, npc: wild.who.id };
    if (person && (!player || person.far < player.far)) return { name: person.who.name, npc: person.who.id };
    return player ? { name: this.remotes.who(player.id)?.name ?? "them", on: player.id } : null;
  }

  private updateCharmBar(now: number): void {
    // (A few times a second is plenty for a name.)
    if (now - this.charmLookAt > 80) {
      this.charmLookAt = now;
      this.charmLook = CHARM_INFO[this.charmList.chosen].on === "self" ? null : (this.charmTarget()?.name ?? null);
    }
    this.charmList.update(now, this.input.locked, this.charmLook, this.profile.loadout.house);
    // (Told once: whoever was in a house before these came never heard of them.)
    const { house } = this.profile.loadout;
    if (house && this.input.locked && localStorage.getItem("wa.houseCharms") !== house) this.houseCharmNews(house);
    this.crosshairEl.classList.toggle("charm", this.charmLook !== null);
  }

  // Casts the charm you've chosen, on whoever you're looking at or on yourself.
  private castCharm(onMe: boolean, now: number): void {
    if (now - this.charmedAt < CHARM_GAP_MS + 50 || this.player.frozen) return;
    const c = this.charmList.chosen;
    const { on } = CHARM_INFO[c];
    const target = on === "self" || onMe ? null : this.charmTarget();
    if (on !== "self" && (onMe ? on === "others" : !target)) return this.charmList.refuse(now);
    this.charmedAt = now;
    this.charmList.wake(now);
    this.view.swing();
    this.ownHands?.swing();
    this.net.send({ t: "charm", c, ...(target ? { on: target.on, npc: target.npc } : {}) });
  }

  // You're in this house: these are yours now.
  private houseCharmNews(house: HouseId): void {
    localStorage.setItem("wa.houseCharms", house);
    const [a, b] = HOUSE_CHARMS[house].map((c) => CHARM_INFO[c].name);
    this.addFeed(`Only ${HOUSES[house].name} knows these two charms: ${a} and ${b}. Press 0 for them.`);
  }

  // What happened to you, or didn't to them, in words.
  private charmNews(msg: CharmedMsg): void {
    if (!msg.by) return;
    const { name, does } = CHARM_INFO[msg.c];
    const called = (id: number | string) => this.charmable(id)?.name ?? "Someone";
    if (msg.by === this.myId && msg.failed) this.addFeed(msg.failed === "ward" ? `A ward round ${called(msg.on)} stops your ${name}.` : `${called(msg.on)} has only just thawed. Give them a moment.`);
    else if (msg.on === this.myId && msg.by !== this.myId) this.addFeed(msg.failed === "ward" ? `A ward stops ${called(msg.by)}'s ${name}.` : msg.failed ? `${called(msg.by)} tries to freeze you again.` : `${called(msg.by)} casts ${name} on you (${does}).`);
  }

  // You, another player, or one of the castle's people.
  private charmable(on: number | string): Charmable | null {
    if (on === this.myId) return this.charmableSelf;
    if (typeof on === "number") {
      const { remotes } = this;
      const who = remotes.who(on);
      if (!who) return null;
      return {
        name: who.name,
        body: () => remotes.who(on)?.avatar ?? null,
        at: () => who.avatar.position,
        tip: () => wandTip(who.avatar),
        resize: () => {}, // (they say how big they are: there may be no room to grow)
        hold: (ms) => remotes.hold(on, ms),
        float: () => {}, // (their own game moves them)
        shove: () => {},
        disguise: (model) => remotes.disguise(on, model),
        hide: (hidden) => remotes.setVisible(on, !hidden),
        feel: (what, ms) => remotes.feel(on, what, ms),
      };
    }
    const residents = this.npcs?.residents;
    const p = residents?.people.find((x) => x.id === on);
    if (!residents || !p) return this.wilds?.charmable(on) ?? null;
    return {
      name: p.name,
      body: () => p.avatar,
      at: () => p.avatar.position,
      resize: (size) => (p.growth = size),
      hold: (ms) => residents.hold(p, ms, performance.now()),
      float: (ms) => (p.floats = ms > 0),
      shove: (away) => {
        // (Not into a wall.)
        const far = this.world.castRay(new RAPIER.Ray(p.avatar.position, away), 3, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC)?.timeOfImpact ?? 3;
        p.pushing.copy(away).multiplyScalar(Math.max(0, far - 0.5));
      },
      disguise: (model) => residents.disguise(p, model),
      feel: (what, ms) => feelAvatar(p.avatar, what, ms),
    };
  }

  private readonly charmPace = { size: 1, lion: 1 }; // how much faster charms make you
  private readonly charmableSelf: Charmable = {
    name: "you",
    body: () => this.view.self,
    at: () => this.view.middle,
    tip: () => this.ownHands?.tip ?? (this.view.self && wandTip(this.view.self)),
    resize: (size) => {
      this.player.wantedSize = size;
      this.charmPace.size = size < 1 ? CHARM_PACE.dwindle! : size > 1 ? CHARM_PACE.loom! : 1;
      this.player.speedMul = this.charmPace.size * this.charmPace.lion;
    },
    hold: (ms) => {
      this.view.hold(ms);
      if (ms) {
        this.player.setBroom(false);
        this.player.freeze(ms / 1000);
      } else this.player.thaw();
    },
    float: (ms) => {
      if (ms) {
        this.player.setBroom(false);
        this.player.glide(ms / 1000, UPDRAFT.lift, UPDRAFT.fall, 1);
      } else this.player.stopGliding();
    },
    shove: () => this.player.setBroom(false),
    hide: (hidden) => this.view.vanish(hidden),
    quicken: (on) => {
      this.charmPace.lion = on ? LION_PACE : 1;
      this.player.speedMul = this.charmPace.size * this.charmPace.lion;
    },
    soar: (ms) => {
      if (ms) {
        this.player.setBroom(false);
        this.player.glide(ms / 1000, SKYWING.lift, SKYWING.fall, SKYWING.pace);
      } else this.player.stopGliding();
    },
    disguise: (model) => {
      this.view.disguise(model);
      this.view.showMe = model !== null;
    },
    feel: (what, ms) => this.view.feel(what, ms),
  };

  // Something shows on someone's face for a while (yours too, if you can see it).
  private feel(id: number, what: Feeling, ms: number): void {
    if (id === this.myId) this.view.feel(what, ms);
    else this.remotes.feel(id, what, ms);
  }

  // Tag / infection: who would a click tag right now? (null if nobody, or if
  // you're not a chaser in a live round.)
  // A powerup someone used in tag or infection.
  private chaseHasteUntil = 0;
  private chasePowerupEffect(id: number, kind: string, ms: number): void {
    if (!this.chase) return;
    const mine = id === this.myId;
    const at = mine ? null : this.remotes.positionOf(id);
    const color = { haste: "#ffe14a", quadjump: "#dff3ff", stealth: "#9a6cff" }[kind];
    if (!color) return;
    if (kind === "stealth") {
      if (ms > 0) sound.fx("stealth", { at });
      if (mine) {
        this.chase.cloaked(ms > 0);
        this.view.vanish(ms > 0);
        if (ms > 0) this.addFeed("You're invisible! Tagging someone gives you away.");
      } else this.remotes.setVisible(id, ms === 0);
      return;
    }
    sound.fx("blink", { at, rate: kind === "haste" ? 1.5 : 1.1 });
    if (at) blessing(at, "#ffffff", color);
    if (!mine) {
      this.remotes.glow(id, color, ms);
      return;
    }
    this.view.glow(color, ms);
    if (kind === "haste") {
      this.chaseHasteUntil = performance.now() + ms;
      this.player.speedMul = POWERUPS.haste.speed;
      setTimeout(() => {
        if (this.chase && performance.now() >= this.chaseHasteUntil - 20) this.player.speedMul = 1;
      }, ms + 20);
      this.addFeed("Haste! You run faster for a few seconds.");
    } else if (kind === "quadjump") {
      this.player.multiJump(ms / 1000, POWERUPS.quadjump.jumps);
      this.addFeed("Cloud Boots! Jump four times in a row.");
    }
  }

  private tagTarget(): number | null {
    if (!this.chase?.playing || !this.chase.isChaser) return null;
    const skip = this.room.mode === "tag" ? "it" : "cursed";
    return this.remotes.findTarget(this.player.position, this.input.yaw, TAG_RANGE, skip);
  }

  // ---- XP and levels ----

  private showXp(): void {
    const info = levelInfo(this.xp);
    document.getElementById("xp-level")!.textContent = `Lv ${info.level}`;
    document.getElementById("xp-fill")!.style.width = `${(100 * info.intoLevel) / info.forNext}%`;
  }

  private onXp(amount: number, reason: string, total: number): void {
    const before = levelInfo(this.xp).level;
    this.xp = total;
    this.profile.xp = total;
    this.onProfile(this.profile);
    this.showXp();
    this.addFeed(`+${amount} XP \u00b7 ${reason}`);
    sound.play("coins", { volume: 0.6 });
    const after = levelInfo(total).level;
    if (after > before) {
      const unlocked: string[] = [];
      for (let level = before + 1; level <= after; level++) unlocked.push(...unlocksAtLevel(level).map((u) => u.name));
      for (const name of unlocked) this.addFeed(`Unlocked: ${name}!`);
      this.applyPerks();
      this.hubPanel?.update(this.profile);
      const el = document.getElementById("levelup")!;
      el.textContent = `Level up! You're level ${after}${unlocked.length ? ` \u00b7 ${unlocked.join(", ")}` : ""}`;
      el.classList.add("show");
      sound.fx("levelUp");
      window.clearTimeout(this.levelUpTimer);
      this.levelUpTimer = window.setTimeout(() => el.classList.remove("show"), 3500);
    }
  }

  // Brooms: anywhere in the academy, and in tag, infection and the battle
  // royale when somebody has turned them on (B gets on and off).
  private broomsOn = false;
  private get brooms(): boolean {
    return this.room.mode === "hub" || this.arenaBrooms;
  }
  // (Some maps are made for flying: always on, there.)
  private get arenaBrooms(): boolean {
    return this.broomsOn || (!!this.level.air && BROOM_MODES.includes(this.room.mode));
  }

  // The pause panel's switches for that, the minimap and how the Call of Duty maps look: settings of the room, for everyone.
  private readonly broomsSwitch = roomSwitch("brooms-button", "Brooms", "B to get on one and fly", (on) => this.net.send({ t: "brooms", on }));
  private readonly minimapSwitch = roomSwitch("minimap-button", "Minimap", "Shows where everyone is", (on) => this.net.send({ t: "minimap", on }));
  private readonly mapLookChoice = roomChoice<MapLook>("map-look", "Look", "Of the Call of Duty maps", { storybook: "Storybook", realistic: "Realistic", old: "Old-school", modern: "Modern" }, (look) => this.net.send({ t: "mapLook", look }));
  // (Your own, not the room's.)
  private readonly lighterSwitch = this.ownLook();
  private ownLook(): ReturnType<typeof roomSwitch> {
    const s = roomSwitch("lighter-look", "Lighter look", "Only for you: Modern is drawn as Realistic, if it's slow", (on) => {
      setLighterLook(on);
      s.set(on);
      lookAgain();
    });
    s.set(lighterLook());
    return s;
  }
  private readonly skyTimeChoice = roomChoice("sky-time", "Time of day", "On every map", { auto: "Auto", day: "Day", night: "Night" }, (time) => this.net.send({ t: "skyTime", time }));
  private skyTime: SkyTime = "auto";
  private readonly botLevelChoice = roomChoice<BotLevel>("bot-level", "Bots", "How hard they fight", { easy: "Easy", medium: "Medium", hard: "Hard" }, (level) => this.net.send({ t: "botLevel", level }), "medium");
  private readonly paceChoice = roomChoice<PlayerPace>("pace", "Running speed", "How fast everyone runs", { slow: "Slow", normal: "Normal", fast: "Fast", veryfast: "Very fast" }, (pace) => this.net.send({ t: "pace", pace }), "normal");
  private get switches(): HTMLElement[] {
    return [this.skyTimeChoice.box, this.botLevelChoice.box, this.paceChoice.box, this.minimapSwitch.button, this.broomsSwitch.button, this.mapLookChoice.box, this.lighterSwitch.button];
  }
  private minimap: Minimap | null = null;

  // Everyone else, for the minimap: whoever is after you in tag and infection stands out.
  private dots = (): Dot[] => {
    if (this.royale) return this.royale.dots();
    const out: Dot[] = [];
    const it = this.room.mode === "tag" ? "#ff4a3d" : "#8dff4a";
    this.remotes.forEachSeen((id, at) => out.push({ x: at.x, y: at.y, z: at.z, color: this.chaserIds.includes(id) ? it : "#ffffff" }));
    return out;
  };
  private chaserIds: number[] = [];

  private setBrooms(on: boolean): void {
    this.broomsOn = on;
    this.broomsSwitch.set(on);
    if (!this.brooms) this.offBroom();
    this.showKeys();
  }

  // Thrown about, or doing something you can't do on a broom: you're off it.
  private offBroom(why?: string): PlayerController {
    if (this.player.broom && this.room.mode !== "ditchquid") {
      this.player.setBroom(false);
      if (why) this.addFeed(why);
    }
    return this.player;
  }

  // Movement perks from unlocks. Not in the trials, so times stay comparable.
  private applyPerks(): void {
    const unlocked = unlocksFor(this.profile);
    const allowed = this.room.mode !== "parkour";
    this.player.perks = { doubleJump: allowed && unlocked.has("perk:doubleJump"), dash: allowed && unlocked.has("perk:dash") };
    this.showKeys();
    if (this.perkEl) {
      const names = [this.player.perks.doubleJump ? "Double Jump" : "", this.player.perks.dash ? "Q Blink Dash" : ""].filter(Boolean);
      this.perkEl.textContent = names.join(" \u00b7 ");
      this.perkEl.hidden = names.length === 0;
    }
  }

  // The keys that matter now at the bottom left, all of them in the pause panel.
  private keysFor = "";
  private showKeys(): void {
    const { mode } = this.room;
    const { broom, swimming, perks } = this.player;
    this.keysFor = `${broom}${swimming}`;
    const air = mode === "ditchquid" || broom;
    const all: Keys = [
      ...(air ? FLY : WALK),
      ...(KEYS[mode] ?? []),
      ...(this.arenaBrooms ? ([["B", "broom"]] as Keys) : []),
      ...(perks.dash && !air ? ([["Q", "dash"]] as Keys) : []),
      ...(mode === "guns" ? [] : ([["G", "emotes"]] as Keys)),
      ["V", "first or third person"],
      ...(this.profile.isAdmin ? ([["F", "fly (admin)"]] as Keys) : []),
      ...(this.royale || this.charms ? [] : ([["Scroll", "third person: closer or farther"]] as Keys)),
    ];
    const line = (keys: Keys) =>
      keys.flatMap(([key, does]) => {
        const item = document.createElement("span");
        const b = document.createElement("b");
        b.textContent = key;
        item.append(b, ` ${does}`);
        return [item, " "];
      });
    const hints = broom ? [...(mode === "guns" ? ([["Click", "shoot"], ["Caps Lock", "hold to zoom"]] as Keys) : []), ...BROOM_HINTS] : swimming ? SWIM_HINTS : [...(HINTS[mode] ?? []), ...(this.arenaBrooms ? ([["B", "broom"]] as Keys) : [])];
    document.getElementById("help")!.replaceChildren(...line([...hints, ["Esc", "all controls"]]));
    document.getElementById("pause-help")!.replaceChildren(...line(all));
  }

  // Did the server welcome us into the room?
  get connected(): boolean {
    return this.myId > 0;
  }

  // Is a station's window open? (main.ts keeps the pause panel hidden then.)
  get panelOpen(): boolean {
    return this.hubPanel?.isOpen ?? false;
  }

  // The pause panel's "Customize your wizard" (hub only).
  openWardrobe(): boolean {
    if (!this.hubPanel) return false;
    this.hubPanel.openWardrobe();
    return true;
  }

  // Esc while a station's window is open closes it.
  closePanel(): void {
    this.hubPanel?.close();
  }

  // Hub stations: show "E: Spellbook" when close enough, open on E.
  private vaultDeed(): { label: string; act: () => void } | null {
    if (!this.vault || !this.royale?.hud.canAct) return null;
    return this.vault.prompt(this.player.position.toArray(), this.clock.now() / 1000);
  }

  private updateStations(): void {
    if (this.vault) {
      const deed = this.vaultDeed();
      this.talkHint ??= this.makeHint();
      if (deed) this.talkHint.textContent = `E \u00b7 ${deed.label}`;
      this.talkHint.classList.toggle("show", !!deed);
      return;
    }
    // Something you were asked to find.
    const find = this.hubPanel?.isOpen || this.npcs?.isTalking ? null : (this.quests?.prompt(this.player.position.toArray()) ?? this.hearts?.prompt(this.player.position.toArray()));
    if (find && this.stationHint) {
      this.stationHint.textContent = `E \u00b7 ${find.label}`;
      this.stationHint.classList.add("show");
      if (this.input.consumeInteract()) find.act();
      return;
    }
    // People to talk to come first (in the hub, and in the trials).
    if (this.npcs) {
      const who = this.npcs.nearest(this.player.position);
      if (who || this.npcs.isTalking) {
        this.talkHint ??= this.stationHint ?? this.makeHint();
        this.talkHint.textContent = this.npcs.isTalking ? "" : `E \u00b7 Talk to ${who}`;
        this.talkHint.classList.toggle("show", !this.npcs.isTalking);
        if (!this.royale && this.input.consumeInteract()) this.npcs.interact(this.player.position);
        return;
      }
      if (this.talkHint && !this.hubPanel) this.talkHint.classList.remove("show");
    }
    if (!this.hubPanel || !this.stationHint) return;
    const p = this.player.position;
    // A door with a secret: its eagle, its loose book, its pear.
    const at = this.hubPanel.isOpen ? null : this.doors?.near(p.toArray());
    if (at) {
      this.stationHint.textContent = `E \u00b7 ${at.door.ask[at.side]}`;
      this.stationHint.classList.add("show");
      if (this.input.consumeInteract()) this.net.send({ t: "useDoor", id: at.door.id });
      return;
    }
    // Under the trapdoor: a key to catch, a knight to send, a flask to drink.
    const deed = this.hubPanel.isOpen ? null : this.stone?.prompt(p.toArray());
    if (deed) {
      this.stationHint.textContent = `E \u00b7 ${deed.label}`;
      this.stationHint.classList.add("show");
      if (this.input.consumeInteract()) deed.act();
      return;
    }
    const near = this.level.stations?.find((s) => Math.hypot(s.pos[0] - p.x, s.pos[2] - p.z) < STATION_REACH && Math.abs(p.y - 0.9 - s.pos[1]) < 1.5);
    this.stationHint.textContent = near && !this.hubPanel.isOpen ? `E \u00b7 ${near.label}` : "";
    this.stationHint.classList.toggle("show", !!near && !this.hubPanel.isOpen);
    if (this.input.consumeInteract() && near && !this.hubPanel.isOpen) {
      this.hubPanel.open(near);
      sound.play("bookOpen");
      document.exitPointerLock(); // free the mouse to click in the window
    }
  }

  // What the stone serpent sounds like.
  private wakeSerpent(s: Serpent): Serpent {
    this.levelRoot.add(s.root);
    s.onSound = (what, at) => {
      if (what === "wake") sound.fx("slither", { at, volume: 1 });
      else if (what === "bow") sound.fx("slither", { at, volume: 0.6, rate: 1.3 });
      else if (what === "snap") sound.fx("snap", { at, volume: 1 });
      else sound.fx("hiss", { at, volume: 1, rate: 0.9 });
    };
    return s;
  }

  // What the Thumping Willow sounds like, what it stirs up, and what it does to you.
  private plantWillow(w: Willow): Willow {
    w.onRear = (at) => sound.play("wood0", { at, volume: 0.9, rate: 0.42 });
    w.onSwing = (at) => sound.fx("branch", { at, volume: 1 });
    w.onThump = (at, ground) => {
      sound.fx("thump", { at, volume: 1 });
      const leaves = { kind: "leaf", color: "#6f8f3a", color2: "#a8ad4c", solid: 1, lit: 1, gravity: 2.2, drag: 1.4, wander: 1.2, swirl: 1.5, spin: 3, size: 0.13, life: 2.4 } as const;
      particles.emit({ ...leaves, at: [at[0], at[1] + 0.8, at[2]], count: 26, spread: 1.1, speed: 2.6, up: 2.4 });
      if (!ground) return;
      const y = at[1] + 0.25;
      particles.emit({ at: [at[0], y, at[2]], kind: "smoke", count: 22, color: "#8d7a5c", color2: "#5f5a3c", solid: 1, lit: 1, alpha: 0.5, ring: 0.8, out: 4.2, up: 0.7, gravity: 0.3, drag: 3, size: 0.55, grow: 2.6, spin: 0.6, life: 1.1 });
      particles.emit({ at: [at[0], y, at[2]], kind: "leaf", count: 16, color: "#4a3a26", color2: "#2f4a1e", solid: 1, lit: 1, ring: 0.7, out: 2.6, up: 4.2, gravity: 12, size: 0.12, spin: 6, life: 0.8 }); // turf
    };
    w.onHit = ([x, z]) => {
      const rode = this.player.broom;
      if (rode) this.player.setBroom(false);
      this.player.knock(x * 9.5, 6.4, z * 9.5, 0.5);
      this.view.feel("hurt", 900);
      sound.play("punchHeavy0", { volume: 0.9, rate: 0.8 });
      this.addFeed(rode ? "The willow swats you off your broom." : THUMPED[Math.floor(Math.random() * THUMPED.length)]);
    };
    return w;
  }

  // Gryffindor's test of courage: what you hear and read as it goes.
  private testEvents: CourageEvents = {
    caught: (how) => {
      sound.fx("flare", { volume: 1 });
      if (how === "leap") sound.fx("charge", { volume: 0.7, rate: 0.7 });
    },
    landed: (how, first) => {
      sound.play("softHeavy", { volume: 0.6 });
      if (how === "fall") return this.addFeed(FELL[this.tries.fell++ % FELL.length]);
      if (!first) return;
      sound.fx("victory", { volume: 0.7 });
      this.addFeed("You leapt, and the fire carried you up. The lion knows a brave heart: welcome to Gryffindor.");
      this.addFeed("From now on, the little door beside its throat takes you straight up here.");
    },
    blown: () => {
      sound.fx("flare", { volume: 0.8, rate: 1.3 });
      this.addFeed(BLOWN[this.tries.blown++ % BLOWN.length]);
    },
    grounded: () => {
      sound.fx("blink", { rate: 0.8, volume: 0.6 });
      this.addFeed("No broom will fly over this fire.");
    },
  };

  // The dog with three heads, and what he's guarding: what you hear and read.
  private stoneEvents: StoneEvents = {
    woke: () => {
      sound.fx("roar", { at: this.stone!.def.fluffy.pos, volume: 0.6, rate: 1.5 });
      this.addFeed("Three heads. Six eyes. All of them on you. (He's said to like music.)");
    },
    bitten: () => {
      sound.fx("roar", { volume: 0.7, rate: 1.7 });
      sound.play("punchHeavy0", { volume: 0.8, rate: 0.8 });
      this.view.feel("hurt", 900);
      this.addFeed(BITTEN[this.tries.bitten++ % BITTEN.length]);
    },
    held: () => {
      sound.fx("slither", { volume: 0.9 });
      this.addFeed(this.tries.held++ % 2 ? "The more you struggle, the tighter it holds. Stand still." : "The vines wind round your legs, and pull.");
    },
    released: () => {
      sound.fx("slither", { volume: 0.7, rate: 1.4 });
      this.addFeed("It loses interest. The vines slide apart under you.");
    },
    wrongKey: () => {
      sound.play("wood0", { volume: 0.4, rate: 1.9 });
      this.addFeed("A shiny new key. It bites you and flies off. The one you want is big, old, silver, and one blue wing is bent.");
    },
    caught: () => {
      sound.fx("checkpoint", { volume: 0.7 });
      this.addFeed("Got it! The old key flutters in your hand. Quick, the door.");
    },
    locked: () => {
      sound.play("wood0", { volume: 0.7, rate: 0.7 });
      this.addFeed("Locked, and not by a charm. One of all those keys must fit: something old, to go with the handle.");
    },
    unlocked: () => {
      sound.fx("rumble", { volume: 0.6 });
      this.addFeed("The old key turns, and limps away through the air.");
    },
    moved: (at) => sound.fx("rumble", { at, volume: 0.7, rate: 0.8 }),
    taken: (at) => {
      sound.fx("thump", { at, volume: 1 });
      particles.emit({ at: [at[0], at[1] + 1.2, at[2]], kind: "smoke", count: 26, color: "#b8b4c4", color2: "#6a6678", solid: 1, lit: 1, alpha: 0.6, spread: 0.7, speed: 2.6, up: 1.4, gravity: 1.5, drag: 2.4, size: 0.45, grow: 2.2, life: 1.2 });
    },
    lost: () => this.addFeed("That wasn't it. The pieces gather themselves up and go back to their squares. Look at white's king: where can he go?"),
    mate: () => {
      sound.fx("victory", { volume: 0.7 });
      this.addFeed("Checkmate. The white king lays down his crown, and the way on is open.");
    },
    drank: (what) => {
      sound.fx("splash", { volume: 0.5, rate: 1.6 });
      this.addFeed({ on: "Ice runs all through you. For a little while, the black fire can't touch you: go!", back: "It tastes of cold mornings. The purple fire bows, and lets you back.", wine: "Nettle wine. It's quite good. It does nothing.", poison: "Oh. That was one of the three. Everything goes slow, and green." }[what]);
      if (what !== "poison") return;
      this.view.feel("hurt", 2500);
      this.player.slow(6, 0.35);
    },
    burned: () => {
      sound.fx("flare", { volume: 0.8, rate: 1.2 });
      this.view.feel("hurt", 700);
      this.addFeed("The fire throws you back. One of the flasks would let you through.");
    },
    found: (first) => {
      sound.fx(first ? "victory" : "checkpoint", { volume: 0.7 });
      this.addFeed(first ? "In the mirror, you reach into your pocket and wink. Something heavy drops into your real one: the Philosopher's Stone." : "You're in there, winking. The Stone's still in your pocket.");
      if (first) this.addFeed("You didn't want to use it. That's why you could find it. The way out is to your right.");
    },
  };

  // Somewhere you're not supposed to know about? It goes on your map.
  private lookForSecrets(): void {
    const found = this.secrets?.look(this.player.position.toArray());
    if (!this.secrets || !found) return;
    const { have, all } = this.secrets.count;
    sound.fx("checkpoint", { volume: 0.8 });
    this.addFeed(`Secret found: ${found.name} (${have} of ${all})`);
    if (have === all) this.addFeed("You know every secret this castle has. Probably.");
  }

  // The Shrieking Shack: it creaks while you're in it. And at night, or from
  // close by, you sometimes hear why it's called that.
  private hauntIn = 6; // seconds until the next noise
  private haunt(dt: number): void {
    const h = this.haunted;
    if (!h || (this.hauntIn -= dt) > 0) return;
    this.hauntIn = 7 + Math.random() * 13;
    const p = this.player.position;
    const away = Math.hypot(p.x - h.calls[0], p.y - h.calls[1], p.z - h.calls[2]);
    if (inZone(p.toArray(), h.house)) {
      const at: Vec3 = [p.x + (Math.random() - 0.5) * 9, p.y + 2.5 * (Math.random() > 0.5 ? 1 : -1), p.z + (Math.random() - 0.5) * 9];
      if (Math.random() < 0.18) sound.fx("shriek", { at: h.calls, volume: 0.5, rate: 0.8 + Math.random() * 0.3 });
      else sound.fx("creak", { at, volume: 0.8, rate: 0.7 + Math.random() * 0.6 });
    } else if (away < 115 && Math.random() < 0.4 && (away < 40 || this.sky.daylight.value < 0.75)) {
      // (Too far off for the sound's own reach: it comes from that way, and faintly.)
      const k = Math.min(1, 14 / away);
      const at: Vec3 = [p.x + (h.calls[0] - p.x) * k, p.y + (h.calls[1] - p.y) * k, p.z + (h.calls[2] - p.z) * k];
      sound.fx("shriek", { at, volume: 0.45 * (1 - away / 130), rate: 0.8 + Math.random() * 0.3 });
    }
  }

  private makeHint(): HTMLElement {
    const el = document.createElement("div");
    el.id = "station-hint";
    document.getElementById("hud")!.appendChild(el);
    return el;
  }

  // Room-wide messages, bottom right, fading after a few seconds.
  private addFeed(text: string): void {
    const line = document.createElement("div");
    line.textContent = text; // never innerHTML: contains player names
    this.feedEl.appendChild(line);
    while (this.feedEl.childElementCount > 5) this.feedEl.firstElementChild!.remove();
    window.setTimeout(() => line.remove(), FEED_MESSAGE_MS);
  }

  // Leave the room (Exit) and free everything this game created: the socket,
  // what it had on the graphics card, the physics world, and the mode's HUD
  // elements. The page can then start a new Game in another room.
  async dispose(): Promise<void> {
    this.fires?.dispose();
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    const closed = this.net.close();
    window.removeEventListener("resize", this.onResize);
    window.clearTimeout(this.levelUpTimer);

    this.emotes.dispose();
    this.charmList.dispose();
    this.charms?.dispose();
    this.ownHands?.dispose();
    this.wilds?.dispose();
    this.royale?.dispose();
    this.chase?.dispose();
    this.dq?.dispose();
    this.trial?.dispose();
    this.bossView?.dispose();
    this.ctfView?.dispose();
    this.npcs?.dispose();
    this.quests?.dispose();
    this.hearts?.dispose();
    this.story?.dispose();
    this.cod.dispose();
    codMapGone();
    this.reflection?.dispose();
    this.mirrorMaker?.dispose();
    this.particleSystem.dispose();
    this.crowd.clear();
    this.occlusion.dispose();
    this.lightPool.dispose();
    lights.set(null);
    worldLight.dispose();
    particles.set(null);
    this.hubPanel?.dispose();
    this.remotes.clear();
    this.view.dispose();
    discard(this.scene);
    forgetLooks();
    setStill([]);
    this.renderer.domElement.remove(); // (kept for the next room: screen.ts)
    this.world.free();

    const hud = document.getElementById("hud")!;
    for (const child of [...hud.children]) if (!this.hudBaseline.has(child)) child.remove();
    this.feedEl.replaceChildren();
    document.getElementById("pause-help")!.textContent = "";
    this.crosshairEl.classList.remove("target", "hit");
    document.getElementById("levelup")!.classList.remove("show");
    document.getElementById("bot-controls")!.hidden = true;
    document.body.classList.remove("role-it", "role-cursed");
    // Wait for the server to drop us from this room before anyone joins the
    // next one (otherwise it looks like a second tab and kicks this one).
    await closed;
  }

  // A grapple's chain, for a moment (tag and infection; the arena's are Royale's).
  private drawChain(from: Vec3, to: Vec3, ms: number, mine: boolean): void {
    pullChain(this.scene, from, to, ms);
    sound.play("chop", { at: mine ? null : to });
    if (mine) this.addFeed("Grappled!");
  }

  // ---- The way home ----

  // Finished a trial (or beat the Tyrant): a portal back to the Academy
  // appears in the middle of the finish (or on the Tyrant's dais), facing
  // the way you came. You're standing in it, so it works once you've stepped
  // out and back in (Portals only arms after you've been outside).
  private showExitPortal(): void {
    if (this.portals) return;
    const course = this.level.course;
    let pos: Vec3;
    let from: Vec3;
    if (course) {
      const f = course.finish;
      pos = [(f.min[0] + f.max[0]) / 2, f.min[1], (f.min[2] + f.max[2]) / 2];
      from = course.checkpoints.at(-1)?.respawn ?? this.level.spawn;
    } else if (this.level.bossFight) {
      const { home, exit } = this.level.bossFight;
      pos = exit ?? [home[0], home[1] - 3, home[2] + 0.5];
      from = this.level.spawn;
    } else return;
    const dx = from[0] - pos[0];
    const dz = from[2] - pos[2];
    const len = Math.hypot(dx, dz) || 1;
    // A portal's front is (-sin yaw, -cos yaw): point it back toward `from`.
    const yaw = Math.atan2(-dx / len, -dz / len);
    this.portals = new Portals(this.levelRoot, [{ room: HUB_ROOM, pos, yaw, color: "#ffd25a" }], this.profile.bestTimes);
    this.addFeed("A portal home has opened. Walk through it to return to the Academy.");
  }

  // ---- What you see ----

  // V: first or third person. X: the other shoulder. The mouse wheel moves the
  // third-person camera closer or farther (in the arena it swaps hands, in the
  // academy it chooses a charm).
  private changeView(): void {
    if (this.input.consumeView()) {
      setControls({ third: !controls.third });
      this.addFeed(controls.third ? "Third person (V to switch back)" : "First person");
    }
    if (this.input.consumeShoulder() && controls.third) setControls({ shoulder: controls.shoulder === 1 ? -1 : 1 });
    const zoom = this.input.consumeZoom();
    if (zoom && controls.third && !this.royale && !this.charms) setControls({ distance: controls.distance * Math.exp(zoom * 0.13) });
  }

  // The gun arena: what your hands do this frame (on a broom, too).
  private useGuns(guns: Gunfight, dt: number, input: GunInput): void {
    const shots = guns.shots;
    if (!this.royale?.hud.canAct) this.input.zoomOut();
    guns.frame(dt, input, () => this.aim());
    if (guns.shots !== shots) this.clickedAt = -Infinity; // (that click's been used)
    this.input.slower = guns.zoom;
  }

  // The camera, and your own body in third person.
  private updateSelf(dt: number): void {
    const now = performance.now();
    this.view.update(dt, {
      world: this.world,
      player: this.player,
      input: this.input,
      alpha: this.accumulator / FIXED_DT,
      fighting: this.royale !== null,
      weapon: this.royale?.currentWeapon ?? this.remotes.holding,
      upsideDown: now < this.invertUntil,
      giant: now < this.giantUntil,
      zoom: this.royale?.guns?.zoom,
      size: this.player.size,
      ground: this.ground,
    });
    this.royale?.setThirdPerson(this.view.outside);
    this.showHands();
  }

  // Your own hands in first person: on your broomstick, or holding your wand.
  private showHands(): void {
    const hands = this.ownHands;
    if (!hands) return;
    const { broom, ladder, swimming } = this.player;
    const what = broom ? "broom" : ladder || swimming ? null : this.remotes.holding;
    if (what) hands.show(what);
    hands.setVisible(what !== null && !this.view.outside && !this.view.fallen);
    hands.update(this.view.hands);
  }

  private dressHands(id: number, look: Look): void {
    this.ownHands?.setDress(dressFor(id, look));
    this.ownHands?.setOwner(id, broomModel(look));
  }

  // The floor's height under a point (feet stand on it).
  private groundRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  private ground: Ground = (x, y, z, up = 0.6, down = 0.6) => {
    this.groundRay.origin = { x, y: y + up, z };
    const hit = this.world.castRay(this.groundRay, up + down, false, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC);
    return hit ? y + up - hit.timeOfImpact : null;
  };

  // Your eyes above your position (lower while crouching, eased).
  private eyeHeight(): number {
    return EYE_HEIGHT - this.player.crouchBlend * CROUCH_DROP;
  }

  // Where you're aiming from (your eyes), which way, and the point your
  // crosshair is on: the first wall, floor, person or monster along the
  // camera's line (ground-aimed abilities land under it). In third person the
  // camera is behind your shoulder, so the direction is from your eyes to that
  // point.
  private aim(): { origin: THREE.Vector3; dir: THREE.Vector3; at: THREE.Vector3 } {
    const camDir = this.camera.getWorldDirection(new THREE.Vector3());
    const p = this.player.interpolate(this.accumulator / FIXED_DT);
    const origin = new THREE.Vector3(p.x, p.y + this.eyeHeight() + (this.charms ? this.view.raised : 0), p.z);
    // Start level with you: what's between you and the camera doesn't count.
    const from = this.camera.position.clone();
    const aside = from.distanceTo(origin) > 0.4; // (not just the bob of your steps)
    if (aside) from.addScaledVector(camDir, Math.max(0, origin.clone().sub(from).dot(camDir)));
    const range = 120;
    let far = this.world.castRay(new RAPIER.Ray(from, camDir), range, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC)?.timeOfImpact ?? range;
    for (const bodies of [this.remotes, this.royale, this.bossView, this.trial]) far = Math.min(far, bodies?.firstAlong(from, camDir, far) ?? far);
    const at = from.addScaledVector(camDir, far);
    // (Something right in front of you would turn the shot sideways.)
    const dir = aside && far > 0.6 ? at.clone().sub(origin).normalize() : camDir;
    return { origin, dir, at };
  }

  // Where everyone stands, and how dark it is under them (the old look's shadows).
  private feet(): [number, number, number, number, number][] {
    const map = this.level.boxes[0]?.solid;
    const all: [number, number, number, number, number][] = [];
    if (!map) return all;
    const add = (at: THREE.Vector3): void => {
      const y = map.floor(at.x, at.z, at.y);
      if (y !== null) all.push([at.x, y, at.z, 1.15, 0.6 * Math.max(0, 1 - (at.y - 0.9 - y) / 3)]);
    };
    this.remotes.forEachSeen((_, at) => add(at));
    if (this.view.outside) add(this.view.at);
    return all;
  }

  // Footsteps, jumps and landings: only your own (others' would be noise).
  private movementSounds(dt: number): void {
    const e = this.player.events;
    const dir = this.camera.getWorldDirection(this.tmpDir);
    const p = this.view.eye;
    sound.listen(p.x, p.y, p.z, dir.x, dir.y, dir.z);
    if (e.jumped) sound.fx("jump", { volume: 0.6 });
    if (e.dashed) sound.fx("blink", { volume: 0.6 });
    if (e.landed > 6) sound.play("softHeavy", { volume: Math.min(1, e.landed / 18) });
    else if (e.landed > 3) sound.play([...STEPS], { volume: 0.5 });
    if (this.view.stepped) {
      const v = this.player.velocity;
      const f = this.player.position;
      const grassy = onGrass(this.level, f.x, f.y - 0.9, f.z);
      // (The modern look: what's really underfoot.)
      const stuff = isModern() ? underfoot(f.x, f.y - 0.9, f.z) : null;
      sound.play([...(stuff ? STEPS_ON[stuff] : grassy ? GRASS_STEPS : STEPS)], { volume: Math.min(0.42, 0.16 + 0.028 * Math.hypot(v.x, v.z)), rate: stuff ? 0.94 + Math.random() * 0.12 : undefined });
    }
    if (e.padded) {
      sound.fx("charge", { volume: 0.6, rate: 1.4 });
      const p = this.player.position;
      launch([p.x, p.y - 0.85, p.z], "#7dffb0");
    }
    if (this.level.mere && e.splash) splash(this.player.position.x, this.level.mere.y, this.player.position.z, e.splash);
    if (e.stroke) stroke(this.player.position.toArray(), this.player.depth);
    if (e.climbing && Math.random() < dt * 3) sound.play("wood0", { volume: 0.25, rate: 1.3 });
    this.player.events = { jumped: false, dashed: false, landed: 0, walked: 0, padded: false, climbing: false, splash: 0, stroke: false };
  }
  private tmpDir = new THREE.Vector3();

  // The lake: how to swim, the first time you do, and how long you can stay under.
  private toldToSwim = false;
  private breathEl: HTMLElement | null = null;
  private showBreath(): void {
    const { swimming, breath, depth } = this.player;
    if (swimming && !this.toldToSwim) {
      this.toldToSwim = true;
      this.addFeed("Swimming: look down and press W to dive, C to sink, Space to come up. Shift is faster. At the edge, Space climbs out.");
    }
    this.breathEl ??= document.getElementById("breath");
    if (breath >= 1 && !this.breathEl) return;
    if (!this.breathEl) {
      this.breathEl = document.createElement("div");
      this.breathEl.id = "breath";
      this.breathEl.append(document.createElement("i"));
      document.getElementById("hud")!.append(this.breathEl);
    }
    this.breathEl.classList.toggle("on", breath < 1);
    this.breathEl.classList.toggle("low", breath < 0.25);
    (this.breathEl.firstChild as HTMLElement).style.width = `${(breath * 100).toFixed(1)}%`;
    if (depth > 1 && Math.random() < 0.02) bubbles([this.view.eye.x, this.view.eye.y - 0.1, this.view.eye.z], 3);
  }

  private start(): void {
    if (this.running) return;
    this.running = true;
    // Wait for the shaders (but not forever): drawing with one that isn't
    // built yet would freeze the page until it is.
    Promise.race([this.compiled, new Promise((done) => setTimeout(done, 6000))]).finally(() => {
      this.resolveReady();
      if (!this.running) return;
      this.lastFrame = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    });
  }

  private frame(now: number): void {
    if (!this.running) return;
    requestAnimationFrame((t) => this.frame(t));

    // (A browser's time for a frame can be a hair before the last one's. Time
    // never runs backward here: easing things over a negative step blows up.)
    const gap = Math.max(0, now - this.lastFrame);
    const dt = Math.min(gap / 1000, MAX_FRAME_DT);
    this.lastFrame = now;
    if (resolution() === "auto") this.governor.frame(gap);
    this.countFrame(gap / 1000);

    // R: restart a trial run; in the battle royale, E and R are abilities.
    const r = this.input.consumeRestart();
    if (r && this.parkour) this.net.send({ t: "restart" });
    if (r && this.chase) this.net.send({ t: "unstuck" }); // R: respawn (tag and infection)
    // E: the Knight's grapple, when the room has it on (tag and infection).
    if (this.chase && this.input.consumeInteract() && this.chase.grappleOn) {
      const { dir } = this.aim();
      this.net.send({ t: "grapple", d: [dir.x, dir.y, dir.z] });
    }
    if (this.royale && !this.royale.guns) {
      const e = this.input.consumeInteract();
      // (The vault's birds and vials come before what else E does.)
      const deed = this.vaultDeed();
      if (e && deed) deed.act();
      else if (e || r) {
        const { origin, dir, at } = this.aim();
        this.royale.ability(e ? 0 : 1, origin, dir, at);
      }
    }
    if (this.input.consumeBroom() && this.brooms && !this.player.flying && !this.player.frozen && !this.player.soaring && !this.view.fallen) {
      this.player.setBroom(!this.player.broom);
      sound.fx("blink", { rate: this.player.broom ? 1.3 : 0.8, volume: 0.6 });
      this.addFeed(this.player.broom ? "On your broom: look where you want to go." : "Off your broom.");
    }
    // F uses the powerup you're carrying. Admins with empty pockets: F
    // toggles flying (Space up, C down, passes through walls).
    const f = this.input.consumeFly();
    // (In the gun arena it takes the gun at your feet first: see useGuns.)
    if (f && this.royale?.heldPowerup) this.royale.usePowerup();
    else if (f && this.chaseHeld && this.chase?.playing) this.net.send({ t: "usePowerup" });
    else if (f && this.profile.isAdmin && !this.royale?.guns?.canTake) {
      this.player.flying = !this.player.flying;
      this.addFeed(this.player.flying ? "Flying (F to land)" : "Flying off");
    }

    // Tagging: the crosshair turns red when someone is in reach; click to tag.
    const target = this.tagTarget();
    this.crosshairEl.classList.toggle("target", target !== null);
    const clicked = this.input.consumeClick();
    if (clicked) {
      this.clickedAt = now;
      this.view.aimed();
    }
    if (clicked && target !== null) this.net.send({ t: "tag", target });
    // Battle royale: click casts a bolt, right-click a fireball, from your eyes
    // along where you're looking.
    const rightClicked = this.input.consumeRightClick();
    if (this.trial && clicked) {
      const { origin, dir } = this.aim();
      if (this.trial.attack(origin, dir, this.player.position)) this.view.swing();
    }
    if (this.dq && clicked) {
      const { origin, dir } = this.aim();
      if (this.dq.click(origin, dir)) this.view.swing();
    }
    // Clicked a moment too early, or holding the button down: attack as soon
    // as you can again.
    const early = now - this.clickedAt < CLICK_KEEPS_MS;
    const guns = this.royale?.guns;
    if (guns) this.useGuns(guns, dt, { clicked: early, held: this.input.attacking, aim: this.input.aiming, reload: r, nade: this.input.consumeEmotes(), knife: this.input.consumeKnife(), take: f, special: this.input.consumeInteract(), board: this.input.score });
    else if (this.royale && (early || this.input.attacking) && this.royale.ready(!early)) {
      const { origin, dir } = this.aim();
      this.royale.attack("primary", origin, dir);
      this.clickedAt = -Infinity;
    }
    if (this.royale && !guns && rightClicked) {
      const { origin, dir } = this.aim();
      this.royale.attack("fireball", origin, dir);
    }

    // Fell off the level: freeze and ask the server to respawn us (retrying
    // in case the request is lost). The reply is a "teleport" message.
    if (this.player.fellOut) {
      if (this.respawnRequestedAt === null || now - this.respawnRequestedAt > RESPAWN_RETRY_MS) {
        this.net.send({ t: "respawn" });
        this.respawnRequestedAt = now;
      }
    } else {
      // Fixed-step physics.
      this.accumulator += dt;
      let time = this.clock.now() - this.accumulator * 1000;
      while (this.accumulator >= FIXED_DT) {
        time += FIXED_DT * 1000;
        this.stairs?.step(time, this.player);
        this.stone?.step(FIXED_DT, this.player, this.doors?.isCalled(this.stone.def.fluffy.door, this.clock.now()) ?? false, this.charms?.has(this.myId, "glimmer") ?? false);
        if (this.courage?.step(FIXED_DT, this.player)) {
          this.input.consumeJump(); // (the fire has you: no jumping, no dashing)
          this.input.consumeManeuver();
        } else if (!this.awaited) this.player.step(FIXED_DT, this.input);
        this.accumulator -= FIXED_DT;
      }
    }

    // Camera follows the interpolated player position.
    const alpha = this.accumulator / FIXED_DT;
    const pos = this.player.interpolate(alpha);
    if (this.stairs) this.input.yaw += this.stairs.frame(alpha); // (you turn with the flight you're on)
    if (performance.now() < this.spinUntil) this.input.yaw += 9 * dt;
    this.changeView();
    this.updateSelf(dt);
    this.passTime(dt);
    this.mere?.update(this.camera.position, this.scene.fog as THREE.Fog | null);
    this.camera.updateMatrixWorld();
    this.forest?.update(this.camera, this.camera.position, this.scene.fog as THREE.Fog | null, dt);
    this.showBreath();
    this.moveSun(pos);
    worldLight.update(dt);
    magicTime.value = (performance.now() / 1000) % 3600;
    this.movementSounds(dt);

    // Send our position ~20 times a second.
    this.sendTimer += dt * 1000;
    if (this.sendTimer >= NET_INTERVAL_MS) {
      this.sendTimer %= NET_INTERVAL_MS;
      // (What this frame shows, and when: see server/src/MoveTimer.ts.)
      const position: Vec3 = [round(pos.x), round(pos.y + this.player.stepLag(alpha)), round(pos.z)];
      const move: MoveMsg = { t: "move", p: position, ry: round(wrapAngle(this.view.yaw(this.input, this.royale !== null))), tp: this.teleportCount, ct: Math.round(now * 10) / 10 };
      if (this.player.size !== 1) move.s = Math.round(this.player.size * 100) / 100;
      if (this.player.crouched) move.c = true;
      if (this.player.broom) move.b = true;
      if (this.player.airborne) move.a = true;
      if (this.player.ladder) move.l = true;
      const pitch = Math.round(this.input.pitch * 100) / 100;
      if (pitch) move.rx = pitch;
      const maneuver = this.player.maneuver(now);
      if (maneuver) move.maneuver = maneuver;
      this.net.send(move);
    }

    this.remotes.update(this.camera.position, this.ground, this.player.ladders, this.level.mere);
    this.markers.update(now / 1000);
    this.portals?.update(now / 1000);
    this.royale?.update(now / 1000, this.player.position, this.clock.now(), this.view.hands, this.ground);
    this.animateConjured();
    // 1 / 2 / mouse wheel: switch hands (battle royale).
    const hand = this.input.consumeHand();
    if (hand && this.royale) this.royale.switchHand(hand);
    this.updateStations();
    this.updateEmotes(now, clicked, rightClicked);
    if (this.keysFor !== `${this.player.broom}${this.player.swimming}`) this.showKeys(); // (you leave a broom or the water in many ways)
    if (this.perkEl) this.perkEl.classList.toggle("cooling", this.player.dashCooldown > 0);
    if (this.portals) {
      const p = this.player.position;
      const target = this.portals.enteredPortal([p.x, p.y, p.z]);
      if (target) {
        this.running = false; // stop sending moves; main.ts switches rooms
        this.onPortal(target);
        return;
      }
    }
    this.parkour?.update();
    this.chase?.update();
    this.minimap?.update(this.level, this.player.position, this.camera.rotation.y, this.dots, this.royale?.stormCircle(this.clock.now()) ?? null, this.royale?.nextStormCircle(this.clock.now()) ?? null);

    this.statusTimer -= dt;
    if (this.statusTimer <= 0) {
      this.statusTimer = 0.5;
      const total = this.remotes.count + 1;
      // Modes with a center panel already show the room name there.
      const where = this.parkour || this.chase || this.royale ? "" : ` \u00b7 ${this.room.name}`;
      this.statusEl.textContent = `${this.name}${where} \u00b7 ${total} wizard${total === 1 ? "" : "s"} here`;
    }

    this.props?.update(now / 1000, dt, this.camera);
    this.flames?.update(now / 1000);
    this.fires?.update(this.view.eye, now / 1000);
    this.still?.update(this.camera.position);
    this.decor?.update(now / 1000, this.camera, this.player.position);
    this.trial?.update(now / 1000, this.ground);
    this.bossView?.update(this.ground, this.camera);
    this.ctfView?.update(now / 1000, this.ground);
    this.npcs?.update(now / 1000, dt, this.player.position, this.worldTime(), this.ground, this.player.size);
    this.wilds?.update(this.clock.now(), this.player.position, this.camera.position);
    this.charms?.update(dt);
    this.quests?.update(now, this.player.position);
    this.hearts?.update(now, this.player.position);
    this.chasePickups?.update(now / 1000);
    this.dq?.update(now, this.view.outside ? null : this.camera, this.view.at, this.view.heading);
    this.features?.update(now / 1000, dt);
    this.doors?.update(dt, this.clock.now(), this.player.position.toArray(), this.player.size);
    this.serpent?.update(this.clock.now(), dt, this.doors?.isOpen(this.serpent.def.door) ?? false);
    this.hat?.update(now, dt, this.player.position.toArray());
    this.lake?.update(this.clock.now());
    this.willow?.update(this.clock.now(), dt, this.player.flying ? null : this.player.position.toArray(), this.doors?.isCalled(this.willow.tree.door, this.clock.now()) ?? false, this.player.size);
    this.courageLooks?.update(now / 1000, dt, this.camera.position, pos.toArray());
    this.vault?.update(this.clock.now() / 1000, dt, this.camera.position);
    this.stoneLooks?.update(dt, this.camera.position, pos.toArray());
    this.lookForSecrets();
    this.haunt(dt);
    this.particleSystem.update(dt);
    this.camera.updateMatrixWorld();
    this.crowd.update(this.sky.sunDirection);
    this.occlusion.update(this.camera);
    this.lightPool.update(this.camera, dt);
    this.cod.aim = this.royale?.guns?.sights ?? 0;
    this.cod.update(dt, () => this.feet());
    this.cod.render(dt);
    keepShaders();
  }
}
