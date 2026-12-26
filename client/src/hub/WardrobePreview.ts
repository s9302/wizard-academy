// The Wardrobe's pictures: your wizard on a little turntable (drag to turn,
// scroll to come closer), and a small picture of every choice, all drawn by
// one renderer. The camera goes to whatever is being changed.

import * as THREE from "three";
import type { Look } from "../../../shared/src/unlocks.ts";
import { animateAvatar, createAvatar, disposeAvatar, setAvatarBroom, setAvatarLook } from "../Avatar.ts";
import { worldLight } from "../graphics/worldLight.ts";

export type Framing = "body" | "face" | "broom";
// y: what's in the middle; tall, wide: how much has to fit in the picture (m);
// turn: how far they're turned at first.
const VIEWS: Record<Framing, { y: number; tall: number; wide: number; turn: number }> = {
  body: { y: 0.08, tall: 2.5, wide: 1.35, turn: 0.4 },
  face: { y: 0.71, tall: 0.62, wide: 0.5, turn: 0.3 },
  broom: { y: -0.05, tall: 2.2, wide: 2.9, turn: 1.15 },
};
// The small pictures: of what, and from which side.
const THUMBS: Record<Framing | "head" | "hair", { y: number; tall: number; turn: number }> = {
  body: { y: 0.0, tall: 1.95, turn: 0.4 },
  face: { y: 0.685, tall: 0.43, turn: 0.3 },
  head: { y: 0.74, tall: 0.86, turn: 0.5 },
  hair: { y: 0.72, tall: 0.64, turn: 0.5 },
  broom: { y: -0.16, tall: 1.3, turn: 1.25 },
};
export type Thumb = { canvas: HTMLCanvasElement; look: Look; of: keyof typeof THUMBS };

const FOV = 24;
const distance = (tall: number) => tall / 2 / Math.tan((FOV * Math.PI) / 360);
const KEPT = 400; // pictures

export class WardrobePreview {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 30);
  private readonly thumbCamera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 30);
  private readonly avatar: THREE.Group;
  private readonly sitter: THREE.Group; // for the small pictures
  private readonly plinth: THREE.Mesh;
  private readonly id: number;
  private running = true;
  private framing: Framing = "body";
  private spin = VIEWS.body.turn;
  private zoom = 1;
  private readonly at = { y: VIEWS.body.y, tall: VIEWS.body.tall };
  private dragging = false;
  private lastX = 0;
  private touchedAt = 0;
  private last = 0;
  private worn: Look;
  private next: Look | null = null; // (a slider can move more often than we draw)
  private sitting: boolean | null = null; // on a broom
  private sitterClock = 1e6;
  private waiting: Thumb[] = [];
  private readonly drawn = new Map<string, HTMLCanvasElement>();

  constructor(id: number, look: Look) {
    this.id = id;
    this.worn = look;
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-label", "Your wizard. Drag to turn, scroll to zoom.");
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene.add(new THREE.HemisphereLight("#e8e4ff", "#3a3050", 1.7));
    const key = new THREE.DirectionalLight("#fff2dc", 2.2);
    key.position.set(2, 3, -3);
    const rim = new THREE.DirectionalLight("#9f7bff", 1.6);
    rim.position.set(-2, 2, 3);
    this.plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.65, 0.12, 40), new THREE.MeshLambertMaterial({ color: "#57536f" }));
    this.plinth.position.y = -0.96;
    this.avatar = createAvatar(id, "", look, false, { nameTag: false });
    this.sitter = createAvatar(id, "", look, false, { nameTag: false });
    this.sitter.visible = false;
    this.scene.add(key, rim, this.plinth, this.avatar, this.sitter);

    this.canvas.addEventListener("pointerdown", (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.dragging) return;
      this.spin += (e.clientX - this.lastX) * 0.012;
      this.lastX = e.clientX;
      this.touchedAt = performance.now();
    });
    for (const done of ["pointerup", "pointercancel"] as const) this.canvas.addEventListener(done, () => (this.dragging = false));
    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom = Math.max(0.45, Math.min(1.5, this.zoom * Math.exp(e.deltaY * 0.0012)));
      },
      { passive: false },
    );
    requestAnimationFrame((t) => this.frame(t));
  }

  setLook(look: Look): void {
    this.next = look;
  }

  get view(): Framing {
    return this.framing;
  }

  look(at: Framing): void {
    if (at === this.framing) return;
    this.framing = at;
    this.next ??= this.worn;
    this.zoom = 1;
    this.spin = VIEWS[at].turn;
    this.touchedAt = performance.now();
    setAvatarBroom(this.avatar, at === "broom");
  }

  // Draws these when there's time, the first ones first; whatever was still
  // waiting is forgotten.
  picture(thumbs: Thumb[]): void {
    this.waiting = thumbs.filter((t) => {
      const known = this.drawn.get(keyOf(t));
      if (known) copy(known, t.canvas);
      return !known;
    });
  }

  private frame(t: number): void {
    if (!this.running) return;
    requestAnimationFrame((n) => this.frame(n));
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    const [w, h] = [this.canvas.clientWidth, this.canvas.clientHeight];
    if (!w || !h) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) this.renderer.setSize(w, h, false);
    if (this.next) {
      // (Hat off for the face: you couldn't see the brows.)
      this.worn = this.next;
      setAvatarLook(this.avatar, this.id, this.framing === "face" ? { ...this.next, hat: "none" } : this.next);
    }
    this.next = null;
    // All the way round; a face only turns from side to side.
    const idle = !this.dragging && t - this.touchedAt > 2500;
    if (idle && this.framing !== "face") this.spin += dt * 0.3;
    this.avatar.rotation.y = this.spin + (this.framing === "face" && idle ? Math.sin((t - this.touchedAt - 2500) / 2600) * 0.35 : 0);
    animateAvatar(this.avatar, t, { still: true });
    const v = VIEWS[this.framing];
    const k = 1 - Math.exp(-dt * 9);
    this.at.y += (v.y - this.at.y) * k;
    this.at.tall += (Math.max(v.tall, (v.wide * h) / w) * this.zoom - this.at.tall) * k;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, this.at.y + this.at.tall * 0.06, -distance(this.at.tall));
    this.camera.lookAt(0, this.at.y, 0);
    this.plinth.visible = this.framing !== "broom";
    worldLight.without(() => {
      if (!this.dragging) this.thumbs(w, h);
      this.renderer.render(this.scene, this.camera);
    });
  }

  // Some small pictures, in a corner of the canvas before the big one covers it.
  private thumbs(w: number, h: number): void {
    if (!this.waiting.length) return;
    const start = performance.now();
    const r = this.renderer;
    const ratio = r.getPixelRatio();
    this.avatar.visible = this.plinth.visible = false;
    const plinth = this.framing !== "broom";
    this.sitter.visible = true;
    r.setScissorTest(true);
    while (this.waiting.length && performance.now() - start < 10) {
      const thumb = this.waiting.shift()!;
      if (!thumb.canvas.isConnected) continue;
      const { y, tall, turn } = THUMBS[thumb.of];
      const { width, height } = thumb.canvas;
      const fit = Math.min(1, (w * ratio) / width, (h * ratio) / height);
      const [pw, ph] = [Math.floor(width * fit), Math.floor(height * fit)];
      r.setViewport(0, 0, pw / ratio, ph / ratio);
      r.setScissor(0, 0, pw / ratio, ph / ratio);
      this.sitter.rotation.y = turn;
      const flying = thumb.of === "broom";
      if (flying !== this.sitting) {
        // (A few moments, to get on it or off.)
        setAvatarBroom(this.sitter, (this.sitting = flying));
        for (let i = 0; i < 30; i++) this.pose();
        (this.sitter.userData.joints as { body: THREE.Object3D }).body.visible = !flying; // (only the broom)
      }
      setAvatarLook(this.sitter, this.id, thumb.look);
      this.pose(); // (once: a new face doesn't blink in its first moment)
      this.thumbCamera.aspect = width / height;
      this.thumbCamera.updateProjectionMatrix();
      this.thumbCamera.position.set(0, y + tall * 0.05, -distance(tall));
      this.thumbCamera.lookAt(0, y, 0);
      r.render(this.scene, this.thumbCamera);
      const g = thumb.canvas.getContext("2d")!;
      g.clearRect(0, 0, width, height);
      g.drawImage(this.canvas, 0, this.canvas.height - ph, pw, ph, 0, 0, width, height);
      const kept = document.createElement("canvas");
      [kept.width, kept.height] = [width, height];
      copy(thumb.canvas, kept);
      this.drawn.set(keyOf(thumb), kept);
      if (this.drawn.size > KEPT) this.drawn.delete(this.drawn.keys().next().value!);
    }
    r.setScissorTest(false);
    r.setViewport(0, 0, w, h);
    this.sitter.visible = false;
    this.avatar.visible = true;
    this.plinth.visible = plinth;
  }

  private pose(): void {
    animateAvatar(this.sitter, (this.sitterClock += 60), { still: true });
  }

  dispose(): void {
    this.running = false;
    disposeAvatar(this.avatar);
    disposeAvatar(this.sitter);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}

const keyOf = (t: Thumb): string => `${t.of} ${t.canvas.width} ${JSON.stringify(t.look)}`;

function copy(from: HTMLCanvasElement, to: HTMLCanvasElement): void {
  const g = to.getContext("2d")!;
  g.clearRect(0, 0, to.width, to.height);
  g.drawImage(from, 0, 0);
}
