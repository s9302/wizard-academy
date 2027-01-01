// The old look's picture: drawn at 800 x 600 with no smoothing, put through a
// drab filter (olives, browns and greys), and stretched over as much of the
// window as a 4:3 screen fills. The menus and the text stay sharp.

import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

export const OLD_WIDTH = 800;
export const OLD_HEIGHT = 600;

// Where a 4:3 picture goes in a window.
export function oldFrame(w: number, h: number): { left: number; top: number; width: number; height: number } {
  const k = Math.min(w / OLD_WIDTH, h / OLD_HEIGHT);
  const [width, height] = [Math.round(OLD_WIDTH * k), Math.round(OLD_HEIGHT * k)];
  return { left: Math.round((w - width) / 2), top: Math.round((h - height) / 2), width, height };
}

export class RetroFX {
  private picture = new THREE.WebGLRenderTarget(OLD_WIDTH, OLD_HEIGHT, { type: THREE.HalfFloatType, samples: 0 });
  private quad: FullScreenQuad;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        name: "old look",
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: { uScene: { value: this.picture.texture } },
        vertexShader: "varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform sampler2D uScene;
          void main() {
            vec3 c = max(texture2D(uScene, vUv).rgb, 0.0);
            c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
            float l = dot(c, vec3(0.299, 0.587, 0.114));
            // (Fire, signs and teams keep most of their color: they have to be told apart.)
            float vivid = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
            c = mix(vec3(l) * vec3(1.02, 1.0, 0.91), c, mix(0.6, 0.86, smoothstep(0.25, 0.6, vivid)));
            c = clamp((c - 0.5) * 1.05 + 0.49, 0.0, 1.0);
            // 16-bit color, and the dither that hid it.
            vec2 p = mod(floor(gl_FragCoord.xy), 4.0);
            float b = mod(p.x * 8.0 + p.y * 4.0 + mod(p.x + p.y, 2.0) * 2.0 + mod(floor(p.y * 0.5) + p.x, 2.0), 16.0) / 16.0 - 0.47;
            vec3 steps = vec3(63.0, 63.0, 63.0);
            c = floor(c * steps + 0.5 + b * 0.8) / steps;
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
  }

  setSize(): void {}
  setPixelRatio(): void {}

  async compile(): Promise<void> {
    this.renderer.setRenderTarget(this.picture);
    const done = this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    await done;
  }

  render(): void {
    this.renderer.setRenderTarget(this.picture);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.quad.render(this.renderer);
  }

  dispose(): void {
    this.picture.dispose();
    (this.quad.material as THREE.Material).dispose();
    this.quad.dispose();
  }
}
