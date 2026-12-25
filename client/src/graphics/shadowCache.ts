// The sun's shadow map, with the castle's part of it kept between frames.
//
// Game-dev note: shadows come from a second picture, taken from the sun's
// side: whatever it can't see is in shade. Drawing a whole castle into that
// picture costs nearly as much as drawing it for you, and yet from one frame
// to the next only people and spells have moved. So the things that stand
// still are drawn into it once (and again when the map moves along with you),
// and that copy is kept. Each frame starts from the copy instead of from
// nothing, and only what moves is drawn on top.
//
// three.js has no setting for this. It does ask the renderer to clear the map
// before drawing into it, so that's where the copy goes in.

import * as THREE from "three";

type State = { bindFramebuffer(target: number, buffer: WebGLFramebuffer | null): boolean };
type Insides = { properties: { get(o: object): { __webglFramebuffer?: WebGLFramebuffer } }; state: State };

let still: THREE.Mesh[] = [];
let fresh: THREE.Mesh[] = []; // not on the graphics card yet
let stale = true;

// What stands still in this level. From here on, only this file draws their shadows.
export function setStill(meshes: THREE.Mesh[]): void {
  still = meshes.filter((m) => m.castShadow);
  fresh = [...meshes];
  stale = true;
}

// The map moved: the kept copy is of the wrong place.
export function shadowsMoved(): void {
  stale = true;
}

export function keepStillShadows(renderer: THREE.WebGLRenderer): void {
  const pass = renderer.shadowMap;
  const draw = pass.render as unknown as (lights: THREE.Light[], scene: THREE.Object3D, camera: THREE.Camera) => void;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const { properties, state } = renderer as unknown as Insides;
  const clear = renderer.clear;
  const crowd = new THREE.Object3D(); // stands in for the scene when only still things are drawn
  // The shadow of something you can't see may well be in view: this looks at
  // everything, also what's hidden (occlusion.ts).
  const everyone = new THREE.Camera();
  everyone.layers.enableAll();
  let kept: WebGLFramebuffer | null = null;
  let store: WebGLRenderbuffer | null = null;
  let size = 0;
  let works = true;
  let proven = false;

  // Copies the map's depths to the kept copy, or back.
  const copy = (map: THREE.WebGLRenderTarget, back: boolean) => {
    const theirs = properties.get(map).__webglFramebuffer!;
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, back ? kept : theirs);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, back ? theirs : kept);
    gl.blitFramebuffer(0, 0, map.width, map.height, 0, 0, map.width, map.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    // (The map's colors are never looked at: phones needn't fetch the old ones.)
    if (back) gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, theirs);
  };

  // Somewhere to keep it: depths only, the same size and kind as the map
  // (24 bits, see UnsignedIntType in three's WebGLShadowMap).
  const room = (map: THREE.WebGLRenderTarget): boolean => {
    if (size === map.width) return true;
    if (store) gl.deleteRenderbuffer(store);
    if (kept) gl.deleteFramebuffer(kept);
    store = gl.createRenderbuffer();
    kept = gl.createFramebuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, store);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, map.width, map.height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    state.bindFramebuffer(gl.FRAMEBUFFER, kept);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, store);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    state.bindFramebuffer(gl.FRAMEBUFFER, null);
    size = ok ? map.width : 0;
    return ok;
  };

  const show = (on: boolean) => {
    for (const m of still) m.castShadow = on;
  };

  // three.js hands a mesh to the graphics card the first time it's drawn,
  // which makes for a hitch when you walk up to something. So everything is
  // "drawn" once on arrival, without its triangles, while the screen is dark.
  const send = (lights: THREE.Light[]) => {
    const was = fresh.map((m) => [m.visible, m.castShadow, m.frustumCulled]);
    for (const m of fresh) {
      m.visible = m.castShadow = true;
      m.frustumCulled = false;
      m.geometry.setDrawRange(0, 0);
    }
    crowd.children = fresh;
    draw.call(pass, lights, crowd, everyone);
    fresh.forEach((m, i) => {
      [m.visible, m.castShadow, m.frustumCulled] = was[i];
      m.geometry.setDrawRange(0, Infinity);
    });
    fresh = crowd.children = [];
    pass.needsUpdate = true;
  };

  pass.render = ((lights: THREE.Light[], scene: THREE.Object3D, camera: THREE.Camera) => {
    if (!pass.needsUpdate || !lights.length) return;
    if (fresh.length) send(lights);
    if (!works || lights.length > 1 || !still.length) {
      draw.call(pass, lights, scene, camera);
      return;
    }
    const shadow = (lights[0] as THREE.DirectionalLight).shadow;
    if (stale || !shadow.map || shadow.map.width !== size) {
      crowd.children = still;
      show(true);
      draw.call(pass, lights, crowd, everyone);
      show(false);
      crowd.children = [];
      if (!proven) while (gl.getError()) {} // (older complaints aren't ours)
      if (!shadow.map || !room(shadow.map as THREE.WebGLRenderTarget)) works = false;
      else {
        copy(shadow.map as THREE.WebGLRenderTarget, false);
        // (Asking for errors makes the page wait for the graphics card: once is enough.)
        if (!proven && gl.getError()) works = false;
        proven = true;
      }
      if (!works) {
        // This graphics driver won't: go back to drawing everything.
        console.warn("shadows: can't keep a copy of the map here");
        show(true);
        pass.needsUpdate = true;
        draw.call(pass, lights, scene, camera);
        return;
      }
      stale = false;
      pass.needsUpdate = true;
    }
    renderer.clear = () => copy(shadow.map as THREE.WebGLRenderTarget, true);
    try {
      draw.call(pass, lights, scene, camera);
    } finally {
      renderer.clear = clear;
    }
  }) as unknown as typeof pass.render;
}
