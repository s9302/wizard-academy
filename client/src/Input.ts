// Keyboard state and mouse look. Mouse look uses the browser's Pointer Lock
// API: after a click, the cursor is hidden and we get raw mouse movement.

import { controls } from "./controls.ts";
import { WheelSteps } from "./wheel.ts";

const MOUSE_SENSITIVITY = 0.0022; // radians per pixel, at mouse speed 1
const MAX_PITCH = Math.PI / 2 - 0.01; // just short of straight up/down
const DOUBLE_TAP_MS = 300; // two W presses this close together start a run
// Some browsers now and then report one huge mouse jump out of nowhere, and
// the view whips around. No hand turns the view this far (radians) between two
// events a few milliseconds apart, so that one is dropped.
const GLITCH_TURN = 0.55;
const GLITCH_MS = 40;

// Typing in a box or dragging a slider isn't playing.
const inField = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;

// Caps Lock is a switch on a Mac: a press that turns it on is only a keydown,
// one that turns it off only a keyup. Elsewhere every press is both.
const MAC = /Mac/.test(navigator.platform);

export class Input {
  yaw = 0; // left/right look, radians
  pitch = 0; // up/down look, radians
  private keys = new Set<string>();
  private jumpQueued = false;
  private restartQueued = false;
  private clickQueued = false;
  private rightClickQueued = false;
  private maneuverQueued = false;
  private interactQueued = false;
  private flyQueued = false;
  private emotesQueued = false;
  private numberQueued: number | null = null;
  choosing = false; // there's a list to choose from (emotes, charms): numbers pick one
  private wheelSteps = new WheelSteps();
  private stepsQueued = 0;
  private handQueued: "main" | "backup" | "toggle" | null = null;
  private lastWheel = 0;
  private element: HTMLElement;
  private lastTurn = 0; // how far the last mouse event turned the view, and when
  private lastTurnAt = -Infinity;
  private mouseHeld = false;
  private rightHeld = false;
  private zoomedIn = false; // Caps Lock: aiming until you press it again
  slower = 1; // looking through a scope: the mouse turns you this much less
  private lastForwardTap = -Infinity;
  private sprintTap = false; // W was double-tapped and is still held

  constructor(element: HTMLElement) {
    this.element = element;
    window.addEventListener("keydown", (e) => {
      if (inField(e)) return;
      if (e.code === "CapsLock" && !e.repeat) this.switchZoom();
      if (e.code === "Space" && !e.repeat) this.jumpQueued = true;
      if (e.code === "KeyR" && !e.repeat && this.locked) this.restartQueued = true;
      if (e.code === "KeyQ" && !e.repeat && this.locked) this.maneuverQueued = true;
      if (e.code === "KeyE" && !e.repeat && this.locked) this.interactQueued = true;
      if (e.code === "KeyF" && !e.repeat && this.locked) this.flyQueued = true;
      if (e.code === "KeyV" && !e.repeat && this.locked) this.viewQueued = true;
      if (e.code === "KeyX" && !e.repeat && this.locked) this.shoulderQueued = true;
      if (e.code === "KeyB" && !e.repeat && this.locked) this.broomQueued = true;
      // Double-tap W (or Up): run until you let go of it.
      if ((e.code === "KeyW" || e.code === "ArrowUp") && !e.repeat) {
        const now = performance.now();
        this.sprintTap = now - this.lastForwardTap < DOUBLE_TAP_MS;
        this.lastForwardTap = now;
      }
      if (e.code === "KeyT" && !e.repeat && this.locked) this.knifeQueued = true;
      if (e.code === "Tab" && this.locked) e.preventDefault(); // (the score, not the next button)
      if (e.code === "KeyG" && !e.repeat && this.locked) this.emotesQueued = true;
      if (this.choosing && this.locked && /^(Digit|Numpad)[0-9]$/.test(e.code)) {
        this.numberQueued = Number(e.code.slice(-1));
        return;
      }
      if (e.code === "Digit1" && this.locked) this.handQueued = "main";
      if (e.code === "Digit2" && this.locked) this.handQueued = "backup";
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (MAC && e.code === "CapsLock" && !inField(e)) this.switchZoom();
      if ((e.code === "KeyW" || e.code === "ArrowUp") && !this.down("KeyW", "ArrowUp")) this.sprintTap = false;
    });
    // Forget held keys when the window loses focus, or the player keeps walking.
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.sprintTap = false;
      this.mouseHeld = this.rightHeld = this.zoomedIn = false;
    });
    // Back in the game: a slider you just used in the pause panel would
    // otherwise still react to the arrow keys.
    document.addEventListener("pointerlockchange", () => {
      this.mouseHeld = this.rightHeld = this.zoomedIn = false;
      this.lastTurnAt = -Infinity;
      if (this.locked && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });

    document.addEventListener("mousedown", (e) => {
      if (e.button === 0 && this.locked) this.clickQueued = this.mouseHeld = true;
      if (e.button === 2 && this.locked) this.rightClickQueued = this.rightHeld = true;
      if (e.button === 1 && this.locked) {
        this.knifeQueued = true;
        e.preventDefault(); // (not the browser's scrolling)
      }
    });
    document.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.mouseHeld = false;
      if (e.button === 2) this.rightHeld = this.zoomedIn = false;
    });
    // Right-click is a spell while playing, not the browser menu.
    document.addEventListener("contextmenu", (e) => {
      if (this.locked) e.preventDefault();
    });

    // The mouse wheel chooses a charm (in the academy), swaps hands (in the
    // arena) or moves the third-person camera in and out. Trackpads send a stream of wheel events per gesture,
    // so at most one swap every 350 ms.
    document.addEventListener("wheel", (e) => {
      if (!this.locked || Math.abs(e.deltaY) < 1) return;
      this.stepsQueued += this.wheelSteps.step(e);
      const notches = e.deltaMode === 0 ? e.deltaY / 100 : e.deltaY / 3;
      this.zoomQueued += Math.max(-2, Math.min(2, notches));
      if (e.timeStamp - this.lastWheel < 350) return;
      this.lastWheel = e.timeStamp;
      this.handQueued = "toggle";
    });

    document.addEventListener("mousemove", (e) => {
      if (!this.locked) return;
      const turn = (MOUSE_SENSITIVITY * controls.mouse) / this.slower;
      const size = (Math.abs(e.movementX) + Math.abs(e.movementY)) * turn;
      const glitch = size > GLITCH_TURN && size > this.lastTurn * 8 && e.timeStamp - this.lastTurnAt < GLITCH_MS;
      this.lastTurnAt = e.timeStamp;
      if (glitch) return;
      this.lastTurn = size;
      this.yaw -= e.movementX * turn;
      this.pitch -= e.movementY * turn * (controls.invert ? -1 : 1);
      this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch));
    });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.element;
  }

  lock(): void {
    // Some browsers return a promise that rejects if called too soon after Esc.
    Promise.resolve(this.element.requestPointerLock()).catch(() => {});
  }

  private down(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  // -1..1 on each axis, relative to where the player is looking.
  get forward(): number {
    return (this.down("KeyW", "ArrowUp") ? 1 : 0) - (this.down("KeyS", "ArrowDown") ? 1 : 0);
  }

  get strafe(): number {
    return (this.down("KeyD", "ArrowRight") ? 1 : 0) - (this.down("KeyA", "ArrowLeft") ? 1 : 0);
  }

  // Run: hold Shift, or tap W twice quickly and keep holding it.
  get running(): boolean {
    return this.down("ShiftLeft", "ShiftRight") || (this.sprintTap && this.down("KeyW", "ArrowUp"));
  }

  // Returns true once per left click while playing (tag someone).
  consumeClick(): boolean {
    const queued = this.clickQueued;
    this.clickQueued = false;
    return queued;
  }

  // The left button is down: weapons go on attacking as soon as they're ready.
  get attacking(): boolean {
    return this.mouseHeld && this.locked;
  }

  // Caps Lock is switched on, or the right button is down (the gun arena: aiming).
  get aiming(): boolean {
    return (this.zoomedIn || this.rightHeld) && this.locked;
  }
  private switchZoom(): void {
    this.zoomedIn = this.locked && !this.zoomedIn;
  }
  // (Knocked out: you come back with your gun down.)
  zoomOut(): void {
    this.zoomedIn = false;
  }
  // Tab is down (the gun arena: the score).
  get score(): boolean {
    return this.down("Tab");
  }
  private knifeQueued = false;
  // Returns true once per T or middle click (the gun arena: the knife).
  consumeKnife(): boolean {
    const queued = this.knifeQueued;
    this.knifeQueued = false;
    return queued;
  }
  // The view jumps (a gun going off), radians.
  jolt(pitch: number, yaw: number): void {
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch + pitch));
    this.yaw += yaw;
  }

  // Returns true once per right click while playing (battle royale: fireball).
  consumeRightClick(): boolean {
    const queued = this.rightClickQueued;
    this.rightClickQueued = false;
    return queued;
  }

  // Returns true once per Q press (Blink Dash or broom roll).
  consumeManeuver(): boolean {
    const queued = this.maneuverQueued;
    this.maneuverQueued = false;
    return queued;
  }

  // Admin flying: up and down while held.
  get ascend(): boolean {
    return this.down("Space");
  }

  get descend(): boolean {
    return this.down("KeyC");
  }

  // Crouch while C is held (the same key dives when flying).
  get crouch(): boolean {
    return this.down("KeyC");
  }

  // Battle royale: which hand to switch to, once per press.
  consumeHand(): "main" | "backup" | "toggle" | null {
    const queued = this.handQueued;
    this.handQueued = null;
    return queued;
  }

  // Returns true once per G press (the list of emotes).
  consumeEmotes(): boolean {
    const queued = this.emotesQueued;
    this.emotesQueued = false;
    return queued;
  }

  // The number picked from a list (1..9), or null.
  consumeNumber(): number | null {
    const queued = this.numberQueued;
    this.numberQueued = null;
    return queued;
  }

  // How many steps the mouse wheel moved along a list (toward you: forward).
  consumeSteps(): number {
    const queued = this.stepsQueued;
    this.stepsQueued = 0;
    return queued;
  }

  private viewQueued = false;
  // Returns true once per V press (first / third person).
  consumeView(): boolean {
    const queued = this.viewQueued;
    this.viewQueued = false;
    return queued;
  }

  private shoulderQueued = false;
  // Returns true once per X press (third person: look over the other shoulder).
  consumeShoulder(): boolean {
    const queued = this.shoulderQueued;
    this.shoulderQueued = false;
    return queued;
  }

  private zoomQueued = 0;
  // How far the mouse wheel turned, in notches (toward you: farther back).
  consumeZoom(): number {
    const queued = this.zoomQueued;
    this.zoomQueued = 0;
    return queued;
  }

  // Returns true once per B press (get on or off a broom).
  broomQueued = false;
  consumeBroom(): boolean {
    const queued = this.broomQueued;
    this.broomQueued = false;
    return queued;
  }

  // Returns true once per F press (admins: toggle flying).
  consumeFly(): boolean {
    const queued = this.flyQueued;
    this.flyQueued = false;
    return queued;
  }

  // Returns true once per E press (use a station in the hub).
  consumeInteract(): boolean {
    const queued = this.interactQueued;
    this.interactQueued = false;
    return queued;
  }

  // Returns true once per R press (parkour: restart the run).
  consumeRestart(): boolean {
    const queued = this.restartQueued;
    this.restartQueued = false;
    return queued;
  }

  // Returns true once per Space press.
  consumeJump(): boolean {
    const queued = this.jumpQueued;
    this.jumpQueued = false;
    return queued;
  }
}
