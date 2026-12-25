// Leaves out what's hidden behind walls: other rooms, the far side of the
// castle, the people in there.
//
// Game-dev note ("occlusion culling"): a graphics card draws everything it's
// handed, even what ends up covered by a wall. But it can be asked a cheap
// question: "would any of this box show?" So we ask that about an invisible box
// around each part of the level, and leave out the parts whose box is covered.
// The answer comes a frame or two later, so hidden things are asked about
// often, and anything seen lately stays. (Bots and the server don't know
// about any of this: it's only about drawing.)

import * as THREE from "three";
import { HIDDEN } from "./layers.ts";

const KEEP_MS = 300; // what was seen this recently still shows
const JUMP = 3; // meters in one frame: you were teleported, so ask everything again
const ROOM = 0.03; // the boxes are this much bigger, so a flat wall can't cover its own box
const FAR = [25, 60]; // meters: beyond the first, hidden things are asked about half as often, beyond the second a third

export type Watched = {
  box: THREE.Box3;
  hide: (on: boolean) => void;
  hidden: boolean;
  shows: boolean; // the last answer
  seen: number;
  inView: boolean;
  query: WebGLQuery;
  asked: boolean; // an answer is on its way
  stale: boolean; // ...to a question from before it came into view: it says nothing
  unsure: boolean; // it shows, but only because we haven't heard yet
  proxy: THREE.Mesh;
};

const cube = new THREE.BoxGeometry(1, 1, 1);
cube.userData.shared = true; // (screen.ts)

// The meshes of anything that can be hidden move to a layer the camera
// doesn't draw. (Not .visible: that says what a thing looks like, like which
// version of a cell to use, and the shadow map still wants to know.)
export function hideMeshes(root: THREE.Object3D, on: boolean): void {
  root.traverse((o) => o.layers.set(on ? HIDDEN : 0));
}

export function isHidden(root: THREE.Object3D): boolean {
  return root.layers.isEnabled(HIDDEN);
}

export class Occlusion {
  private gl: WebGL2RenderingContext;
  private watched = new Set<Watched>();
  readonly proxies = new THREE.Group();
  private frustum = new THREE.Frustum();
  private view = new THREE.Matrix4();
  private eye = new THREE.Vector3();
  private frame = 0;
  every = { hidden: 2, showing: 10 }; // how often things are asked about, in frames
  private blindSince = 0; // since when nothing in view has shown
  private broken = false;
  private material = new THREE.ShaderMaterial({
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "void main() { gl_FragColor = vec4(0.0); }",
    colorWrite: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true, // (after everything solid, and skipped by Ultra's extra passes)
  });

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.proxies.name = "occlusion";
    this.proxies.matrixAutoUpdate = false;
    scene.add(this.proxies);
  }

  // hide(true) is called when the box can't be seen, hide(false) when it can
  // again. The box may be changed later on (it's not copied).
  watch(box: THREE.Box3, hide: (on: boolean) => void): Watched {
    const proxy = new THREE.Mesh(cube, this.material);
    proxy.matrixAutoUpdate = false;
    proxy.frustumCulled = false; // (update() looks at that)
    proxy.visible = false;
    proxy.renderOrder = -5; // before other see-through things
    const w: Watched = { box, hide, hidden: false, shows: true, seen: performance.now(), inView: false, query: this.gl.createQuery()!, asked: false, stale: false, unsure: true, proxy };
    proxy.onBeforeRender = () => this.gl.beginQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE, w.query);
    proxy.onAfterRender = () => {
      this.gl.endQuery(this.gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
      w.asked = true;
    };
    this.proxies.add(proxy);
    this.watched.add(w);
    return w;
  }

  unwatch(w: Watched): void {
    this.gl.deleteQuery(w.query);
    w.proxy.removeFromParent();
    this.watched.delete(w);
  }

  // Before drawing a frame: takes in the answers so far, hides and shows, and
  // picks the boxes to ask about this time.
  update(camera: THREE.Camera): void {
    if (this.broken) return;
    const now = performance.now();
    this.frame++;
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const jumped = this.eye.distanceTo(camera.position) > JUMP;
    this.eye.copy(camera.position);
    const { gl } = this;
    let i = 0;
    let looking = 0;
    let showing = 0;
    for (const w of this.watched) {
      i++;
      if (w.asked && gl.getQueryParameter(w.query, gl.QUERY_RESULT_AVAILABLE)) {
        w.asked = false;
        if (!w.stale) {
          w.shows = !!gl.getQueryParameter(w.query, gl.QUERY_RESULT);
          w.unsure = false;
          if (w.shows) w.seen = now;
        }
        w.stale = false;
      }
      const inView = this.frustum.intersectsBox(w.box);
      const off = w.box.distanceToPoint(this.eye);
      const close = !(off >= 0.6); // (or its numbers make no sense)
      // Coming into view (or close to it): it shows until we hear otherwise.
      if (jumped || (inView && !w.inView) || close) {
        w.shows = true;
        w.seen = now;
        w.stale = w.asked;
        w.unsure = !close;
      }
      w.inView = inView;
      // (Out of view, a cell isn't drawn anyway. But a person's shadow would be:
      // it's within their box, so nobody sees that either.)
      const show = inView && (w.shows || now - w.seen < KEEP_MS);
      if (show === w.hidden) {
        w.hidden = !show;
        w.hide(w.hidden);
      }
      if (inView) {
        looking++;
        if (w.shows) showing++;
      }
      // Hidden things (and those just come into view) every other frame, the
      // rest now and then. (A far-off roof that turns up a moment late goes
      // unnoticed, and a castle has a lot of those: asking costs time too.)
      const pause = w.unsure ? this.every.hidden : show ? this.every.showing : this.every.hidden * (off > FAR[1] ? 3 : off > FAR[0] ? 2 : 1);
      const ask = inView && !w.asked && (this.frame + i) % pause === 0;
      w.proxy.visible = ask;
      if (ask) {
        const { min, max } = w.box;
        w.proxy.matrix.makeScale(max.x - min.x + 2 * ROOM, max.y - min.y + 2 * ROOM, max.z - min.z + 2 * ROOM).setPosition((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
        w.proxy.matrixWorldNeedsUpdate = true;
      }
    }
    // Everything in view hidden, for seconds? This graphics card's answers
    // can't be right: draw everything from now on.
    if (looking < 3 || showing) this.blindSince = now;
    else if (now - this.blindSince > 2500) {
      console.warn("occlusion: no sensible answers here, switched off");
      this.broken = true;
      this.showAll();
    }
  }

  // A new level: forget the old one's parts.
  clear(): void {
    for (const w of [...this.watched]) this.unwatch(w);
  }

  private showAll(): void {
    for (const w of this.watched) {
      w.proxy.visible = false;
      if (w.hidden) w.hide(false);
      w.hidden = false;
    }
  }

  // For the frame rate counter: how much is left out right now.
  get hiddenCount(): number {
    let n = 0;
    for (const w of this.watched) if (w.hidden && w.inView) n++;
    return n;
  }

  dispose(): void {
    this.clear();
    this.material.dispose();
    this.proxies.removeFromParent();
  }
}

// People and monsters have thousands of corners each, and most of them are in
// some other room. They move, so their boxes go along with them.
type Member = {
  root: THREE.Object3D;
  size: THREE.Box3; // around where they stand
  scale: number; // when that was measured
  box: THREE.Box3; // the same, in the world, and with room for their shadow
  watched: Watched;
};

export class Crowd {
  private members = new Map<THREE.Object3D, Member>();
  private others = new WeakSet<THREE.Object3D>(); // not worth it
  private turn: Member[] = [];
  private nextLook = 0;
  private occlusion: Occlusion;
  private places: THREE.Object3D[];

  // places: what they're added to (looked through twice a second).
  constructor(occlusion: Occlusion, places: THREE.Object3D[]) {
    this.occlusion = occlusion;
    this.places = places;
    this.others.add(occlusion.proxies); // (nobody: hidden, it could never ask again, and everything would be drawn)
  }

  // sun: the direction toward it, to keep whose shadow might show.
  update(sun: THREE.Vector3): void {
    const now = performance.now();
    if (now >= this.nextLook) {
      this.nextLook = now + 500;
      for (const place of this.places) for (const o of place.children) if (o.type === "Group" && !this.members.has(o) && !this.others.has(o)) this.meet(o);
    }
    // People turn into dragons and barrels, and fall over: one of them is
    // measured again each frame.
    if (!this.turn.length) this.turn = [...this.members.values()];
    const next = this.turn.pop();
    if (next?.root.parent) this.measure(next);
    const long = Math.min(3, 1.8 / Math.max(0.2, sun.y));
    for (const m of this.members.values()) {
      if (!m.root.parent) {
        this.occlusion.unwatch(m.watched);
        this.members.delete(m.root);
        continue;
      }
      const grown = m.root.scale.y / m.scale; // (a Knight's Giant Form)
      m.box.min.copy(m.size.min).multiplyScalar(grown).add(m.root.position);
      m.box.max.copy(m.size.max).multiplyScalar(grown).add(m.root.position);
      m.box.min.x -= Math.max(0, sun.x * long);
      m.box.max.x -= Math.min(0, sun.x * long);
      m.box.min.z -= Math.max(0, sun.z * long);
      m.box.max.z -= Math.min(0, sun.z * long);
    }
  }

  private meet(root: THREE.Object3D): void {
    let parts = 0;
    root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) parts += 8; // (a whole body in one, see figure.ts)
      else if ((o as THREE.Mesh).isMesh) parts++;
    });
    const size = new THREE.Box3().setFromObject(root);
    if (parts < 8 || size.isEmpty() || Math.max(size.max.x - size.min.x, size.max.z - size.min.z) > 6) {
      this.others.add(root);
      return;
    }
    const box = new THREE.Box3();
    const m: Member = { root, size, scale: 1, box, watched: this.occlusion.watch(box, (on) => hideMeshes(root, on)) };
    this.measure(m);
    this.members.set(root, m);
  }

  private measure(m: Member): void {
    const { min, max } = m.size.setFromObject(m.root);
    const at = m.root.position;
    // Whichever way they turn, and with room to swing their arms.
    const reach = Math.hypot(Math.max(max.x - at.x, at.x - min.x), Math.max(max.z - at.z, at.z - min.z)) + 0.3;
    min.set(-reach, min.y - at.y - 0.2, -reach);
    max.set(reach, max.y - at.y + 0.6, reach);
    m.scale = m.root.scale.y || 1;
  }

  clear(): void {
    for (const m of this.members.values()) this.occlusion.unwatch(m.watched);
    this.members.clear();
    this.turn = [];
  }
}
