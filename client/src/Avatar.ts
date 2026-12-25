// What players (and bots, and academy students) look like: a low-poly
// person with jointed arms and legs, a face drawn on a small canvas, a
// hairstyle, an outfit in their robe color, a wizard hat, and a floating
// name tag. All of it comes from their Wardrobe choices (Look).
//
// The group's origin is the capsule center, matching the networked
// position; the feet are 0.9 m below it.
//
// Game-dev note on the skeleton: each limb is a chain of groups ("joints").
// A leg is a hip joint holding the thigh and a knee joint, which holds the
// shin and foot. Rotating the hip swings the whole leg; rotating the knee
// bends only the lower part. This file builds the person around the joints
// (motion/rig.ts); motion/avatarMotion.ts moves them.

import { HOUSES } from "../../shared/src/houses.ts";
import * as THREE from "three";
import { PLAYER_HALF_HEIGHT, PLAYER_RADIUS } from "../../shared/src/constants.ts";
import type { WeaponId } from "../../shared/src/classes.ts";
import { type Accessory, type Face, type Feature, HAIR_COLOR_VALUES, type Hair, type Outfit, SKIN_COLORS } from "../../shared/src/appearance.ts";
import { DEFAULT_LOOK, type Hat, type Look, ROBE_COLORS } from "../../shared/src/unlocks.ts";
import { bowDraw, type Dangle, type Extras, type Ground, Motion, type Moves } from "./motion/avatarMotion.ts";
import { FOREARM, HEAD_Y, type Joints, makeJoints, SHOULDER_Y, SOLE, UPPER_ARM } from "./motion/rig.ts";
import { Skirt } from "./motion/skirt.ts";
import { disposeWeapon, makeWeapon, setBowDraw } from "./royale/WeaponModels.ts";

const TOP = PLAYER_HALF_HEIGHT + PLAYER_RADIUS; // top of the capsule (0.9)
const FEET = -TOP;
const HEAD_R = 0.15;

// Spread hues out using the golden angle so neighbouring ids look different.
export function playerColor(id: number): THREE.Color {
  return new THREE.Color().setHSL(((id * 137.508) % 360) / 360, 0.55, 0.55);
}

function flat(color: THREE.ColorRepresentation): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, flatShading: true });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, shadow = false): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}

// Admins get a gold tag with a star, so everyone knows who they are.
function makeNameTag(rawName: string, admin = false, color?: string): THREE.Sprite {
  const name = admin ? `★ ${rawName}` : rawName;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = "bold 40px system-ui, sans-serif";
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(name).width) + 32;
  canvas.width = width;
  canvas.height = 64;
  ctx.font = font; // resizing the canvas resets the context
  ctx.fillStyle = admin ? "rgba(120, 90, 10, 0.85)" : color ? "rgba(40, 24, 70, 0.8)" : "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 64, 16);
  ctx.fill();
  ctx.fillStyle = admin ? "#ffe58a" : (color ?? "#ffffff");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // fillText draws plain text, so a name can never inject HTML.
  ctx.fillText(name, width / 2, 34);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }));
  sprite.scale.set((width / 64) * 0.35, 0.35, 1);
  sprite.position.y = TOP + 0.95;
  return sprite;
}

// ---- The face: drawn on a canvas wrapped around the head ----

// A sphere's texture wraps around it; u = 0.75 is its -Z side, the front.
const FACE_X = 192;
const FACE_Y = 62;

function faceTexture(skin: string, face: Face, features: Feature[], acc: Accessory, hair: string): THREE.CanvasTexture {
  const has = (f: Feature) => features.includes(f);
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = skin;
  g.fillRect(0, 0, 256, 128);
  const x = FACE_X;
  const y = FACE_Y;
  // Cheeks.
  g.fillStyle = has("blush") ? "rgba(235, 90, 100, 0.5)" : "rgba(230, 110, 110, 0.22)";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(x + s * 22, y + 14, 8, 5, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Eyes.
  const eye = (ex: number, closed: boolean, wide: boolean) => {
    if (closed) {
      g.strokeStyle = "#2a1c18";
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(ex, y + 1, 5, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
      return;
    }
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.ellipse(ex, y, 5.5, wide ? 6.5 : face === "fierce" ? 3.8 : 5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#3a2a20";
    g.beginPath();
    g.arc(ex, y + 0.5, 3.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.fillRect(ex + 0.5, y - 2, 1.6, 1.6);
  };
  eye(x - 15, face === "sleepy", face === "surprised");
  eye(x + 15, face === "wink" || face === "sleepy", face === "surprised");
  // Brows (in hair color). Fierce: thick, slanting hard down toward the
  // nose, with heavy lids under them; surprised: raised high.
  g.strokeStyle = hair;
  for (const s of [-1, 1]) {
    const bx = x + s * 15;
    const inner = bx - s * 7; // the end toward the nose
    const outer = bx + s * 7;
    g.lineWidth = face === "fierce" ? 4.5 : 3;
    g.beginPath();
    if (face === "fierce") {
      g.moveTo(outer, y - 13);
      g.lineTo(inner, y - 5);
    } else {
      const by = y - (face === "surprised" ? 14 : face === "sleepy" ? 7 : 9);
      g.moveTo(outer, by + (face === "calm" || face === "sleepy" ? 0 : 1));
      g.quadraticCurveTo(bx, by - (face === "surprised" ? 3 : 1.5), inner, by);
    }
    g.stroke();
    if (face === "fierce") {
      // A lid line along the top of the eye, following the brow's slant.
      g.strokeStyle = "#2a1c18";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(bx + s * 6, y - 3.5);
      g.lineTo(bx - s * 6, y - 1);
      g.stroke();
      g.strokeStyle = hair;
    }
  }
  // Nose: a soft shadow.
  g.fillStyle = "rgba(120, 60, 40, 0.25)";
  g.beginPath();
  g.ellipse(x, y + 12, 3, 2, 0, 0, Math.PI * 2);
  g.fill();
  // Mouth.
  g.strokeStyle = "#7a2f2a";
  g.fillStyle = "#7a2f2a";
  g.lineWidth = 2.5;
  const my = y + 24;
  g.beginPath();
  switch (face) {
    case "grin":
      g.moveTo(x - 11, my - 2);
      g.quadraticCurveTo(x, my + 12, x + 11, my - 2);
      g.closePath();
      g.fill();
      g.fillStyle = "#ffffff";
      g.fillRect(x - 8, my - 2, 16, 3);
      break;
    case "surprised":
      g.ellipse(x, my + 2, 4, 5.5, 0, 0, Math.PI * 2);
      g.fill();
      break;
    case "fierce": {
      // Gritted teeth, corners pulled down.
      g.beginPath();
      g.moveTo(x - 10, my + 3);
      g.lineTo(x - 7, my - 1);
      g.lineTo(x + 7, my - 1);
      g.lineTo(x + 10, my + 3);
      g.lineTo(x + 7, my + 4);
      g.lineTo(x - 7, my + 4);
      g.closePath();
      g.fill();
      g.fillStyle = "#f4f0e6";
      g.fillRect(x - 6.5, my, 13, 3);
      g.strokeStyle = "#7a2f2a";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - 6.5, my + 1.5);
      g.lineTo(x + 6.5, my + 1.5);
      for (const tx of [-3, 0, 3]) {
        g.moveTo(x + tx, my);
        g.lineTo(x + tx, my + 3);
      }
      g.stroke();
      break;
    }
    case "smirk":
      g.moveTo(x - 7, my + 1);
      g.quadraticCurveTo(x + 3, my + 3, x + 9, my - 4);
      g.stroke();
      break;
    case "calm":
    case "sleepy":
      g.moveTo(x - 7, my + 1);
      g.lineTo(x + 7, my + 1);
      g.stroke();
      break;
    default:
      g.arc(x, my - 4, 9, Math.PI * 0.2, Math.PI * 0.8);
      g.stroke();
  }
  // ---- Features (any number) ----
  if (has("freckles")) {
    g.fillStyle = "rgba(140, 70, 40, 0.55)";
    for (let i = 0; i < 14; i++) {
      const s = i % 2 ? 1 : -1;
      g.beginPath();
      g.arc(x + s * (16 + ((i * 7) % 11)), y + 9 + ((i * 5) % 9), 1.1, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (has("mole")) {
    g.fillStyle = "#3a2216";
    g.beginPath();
    g.arc(x + 13, my - 4, 1.6, 0, Math.PI * 2);
    g.fill();
  }
  if (has("scar")) {
    // Down through the left eyebrow.
    g.strokeStyle = "rgba(150, 60, 60, 0.75)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x - 20, y - 16);
    g.lineTo(x - 11, y + 10);
    g.stroke();
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.moveTo(x - 19 + k * 3.5, y - 9 + k * 7);
      g.lineTo(x - 13 + k * 3.5, y - 11 + k * 7);
      g.stroke();
    }
  }
  if (has("stubble") && !has("beard")) {
    g.fillStyle = hair;
    g.globalAlpha = 0.45;
    for (let i = 0; i < 70; i++) {
      const a = Math.PI * (0.1 + 0.8 * ((i * 37) % 70) / 70);
      const r = 22 + ((i * 13) % 9);
      g.fillRect(x + Math.cos(a) * r - 0.6, y + 8 + Math.sin(a) * r * 0.9 - 0.6, 1.3, 1.3);
    }
    g.globalAlpha = 1;
  }
  if (has("beard")) {
    g.fillStyle = hair;
    g.beginPath();
    g.moveTo(x - 30, y + 6);
    g.quadraticCurveTo(x - 26, y + 50, x, y + 54);
    g.quadraticCurveTo(x + 26, y + 50, x + 30, y + 6);
    g.quadraticCurveTo(x + 18, y + 18, x + 10, y + 18);
    g.lineTo(x - 10, y + 18);
    g.quadraticCurveTo(x - 18, y + 18, x - 30, y + 6);
    g.fill();
    // The mouth shows through.
    g.fillStyle = "#7a2f2a";
    g.fillRect(x - 6, my - 1, 12, 3);
  }
  if (has("mustache")) {
    g.fillStyle = hair;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(x, my - 6);
      g.quadraticCurveTo(x + s * 8, my - 10, x + s * 15, my - 2);
      g.quadraticCurveTo(x + s * 8, my - 4, x, my - 2);
      g.fill();
    }
  }

  // ---- The accessory (one) ----
  const frames = (color: string, width: number, shape: "rect" | "round", fill?: string) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    for (const s of [-1, 1]) {
      g.beginPath();
      if (shape === "round") g.arc(x + s * 15, y, 9, 0, Math.PI * 2);
      else g.roundRect(x + s * 15 - 10, y - 7, 20, 14, 3);
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      }
      g.stroke();
    }
    g.beginPath();
    g.moveTo(x - 5, y - 1);
    g.lineTo(x + 5, y - 1);
    g.stroke();
    // Arms back to the ears.
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + s * 25, y - 1);
      g.lineTo(x + s * 46, y - 3);
      g.stroke();
    }
  };
  switch (acc) {
    case "spectacles":
      frames("#2a2a30", 2, "rect");
      break;
    case "round":
      frames("#c9a227", 2, "round");
      break;
    case "sunglasses":
      frames("#111114", 2.5, "rect", "rgba(15, 15, 22, 0.92)");
      break;
    case "goggles":
      frames("#6b4a30", 4, "round", "rgba(120, 200, 230, 0.45)");
      break;
    case "monocle":
      g.strokeStyle = "#c9a227";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x + 15, y, 9, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(x + 22, y + 6);
      g.quadraticCurveTo(x + 26, y + 30, x + 18, y + 50);
      g.stroke();
      break;
    case "eyepatch":
      g.fillStyle = "#141216";
      g.beginPath();
      g.ellipse(x - 15, y + 1, 9, 8, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#141216";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - 60, y - 14);
      g.lineTo(x + 50, y - 20);
      g.stroke();
      break;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- Hair ----

// Returns what swings when they move (a ponytail).
function addHair(head: THREE.Group, style: Hair, color: string): THREE.Object3D | null {
  if (style === "bald") return null;
  const m = flat(color);
  const cap = (back = 0.25, extent = 0.55) => {
    const g = new THREE.SphereGeometry(HEAD_R + 0.014, 14, 8, 0, Math.PI * 2, 0, Math.PI * extent);
    const capMesh = mesh(g, m, 0, 0.005, 0.01, true);
    capMesh.rotation.x = back; // further down the back than the front
    head.add(capMesh);
  };
  switch (style) {
    case "short":
      cap(0.35, 0.5);
      break;
    case "long": {
      cap(0.35, 0.55);
      const back = mesh(new THREE.BoxGeometry(0.3, 0.42, 0.08), m, 0, -0.16, 0.11, true);
      head.add(back);
      for (const s of [-1, 1]) head.add(mesh(new THREE.BoxGeometry(0.06, 0.3, 0.12), m, s * 0.14, -0.1, 0.02));
      break;
    }
    case "ponytail": {
      cap(0.35, 0.52);
      head.add(mesh(new THREE.SphereGeometry(0.04, 6, 4), m, 0, 0.02, 0.16));
      const swing = new THREE.Group();
      swing.position.set(0, 0.03, 0.17);
      swing.add(mesh(new THREE.CylinderGeometry(0.045, 0.02, 0.32, 6), m, 0, -0.16, 0, true));
      head.add(swing);
      return swing;
    }
    case "bun":
      cap(0.35, 0.52);
      head.add(mesh(new THREE.SphereGeometry(0.075, 8, 6), m, 0, 0.13, 0.1, true));
      break;
    case "spiky":
      cap(0.3, 0.45);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const spike = mesh(new THREE.ConeGeometry(0.04, 0.14, 4), m, Math.cos(a) * 0.08, 0.14, Math.sin(a) * 0.08 + 0.02, true);
        spike.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
        head.add(spike);
      }
      break;
    case "curly":
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const up = i % 2 ? 0.1 : 0.04;
        const r = i % 2 ? 0.1 : 0.14;
        head.add(mesh(new THREE.IcosahedronGeometry(0.055, 0), m, Math.cos(a) * r, up + 0.03, Math.sin(a) * r + 0.03, true));
      }
      head.add(mesh(new THREE.IcosahedronGeometry(0.08, 0), m, 0, 0.14, 0.02, true));
      break;
    case "braids":
      cap(0.35, 0.52);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) head.add(mesh(new THREE.SphereGeometry(0.035, 6, 4), m, s * 0.12, -0.08 - i * 0.07, -0.02 + i * 0.01));
      }
      break;
    case "mohawk":
      for (let i = 0; i < 6; i++) {
        head.add(mesh(new THREE.BoxGeometry(0.04, 0.09 + (i % 2) * 0.02, 0.05), m, 0, 0.14 - Math.abs(i - 2.5) * 0.015, -0.11 + i * 0.045, true));
      }
      break;
  }
  return null;
}

// ---- Outfits ----

type Clothes = { main: THREE.MeshLambertMaterial; trim: THREE.MeshLambertMaterial; pants: THREE.MeshLambertMaterial; boots: THREE.MeshLambertMaterial; sleeve: THREE.MeshLambertMaterial; skin: THREE.MeshLambertMaterial };

function addOutfit(rig: Joints, extras: Extras, outfit: Outfit, c: Clothes): void {
  const { chest, hips } = rig;
  // A long or short skirt from the waist (the robe's hem). It hangs from the
  // hips and moves with the legs.
  const skirt = (mat: THREE.MeshLambertMaterial, length: number, flare: number): Skirt => {
    mat.side = THREE.DoubleSide;
    const s = new Skirt(mat, 0.05, length, flare);
    hips.add(s.mesh);
    extras.skirts.push(s);
    return s;
  };
  // Something that hangs down the back from the shoulders.
  const cape = (m: THREE.Mesh, y: number, z: number, back: number): void => {
    const hang = new THREE.Group();
    hang.position.set(0, y, z);
    m.position.y -= y;
    m.position.z -= z;
    hang.add(m);
    chest.add(hang);
    extras.dangles.push(dangle(hang, -0.03, back, 1.1, 0.5));
  };
  const leather = flat("#3b3442");
  const torsoMat = outfit === "scholar" ? flat("#e9e2d2") : outfit === "cloak" ? flat("#6d6577") : outfit === "monk" ? c.skin : outfit === "rogue" ? leather : c.main;
  const torso = mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.52, 8), torsoMat, 0, 0.22, 0, true);
  torso.scale.z = 0.72;
  chest.add(torso);
  // Belt (a cloth sash for the Monk, a vine for the Druid).
  const beltMat = outfit === "robe" || outfit === "archmage" ? c.trim : outfit === "monk" ? c.main : outfit === "druid" ? flat("#4f8a3a") : flat("#5a3e28");
  hips.add(mesh(new THREE.CylinderGeometry(0.187, 0.194, outfit === "monk" ? 0.09 : 0.055, 14).scale(1, 1, 0.82), beltMat, 0, 0.03, 0));
  switch (outfit) {
    case "robe":
      skirt(c.main, 0.8, 0.14);
      break;
    case "archmage": {
      skirt(c.main, 0.86, 0.2);
      const collar = mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.16, 8, 1, true), c.trim, 0, 0.56, 0.02);
      (collar.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
      chest.add(collar);
      const mantle = mesh(new THREE.BoxGeometry(0.56, 1.25, 0.03), c.main, 0, -0.12, 0.19, true);
      cape(mantle, 0.5, 0.17, 0.5);
      chest.add(mesh(new THREE.OctahedronGeometry(0.04), new THREE.MeshBasicMaterial({ color: "#8fe3ff", toneMapped: false }), 0, 0.36, -0.16));
      break;
    }
    case "tunic":
      skirt(c.main, 0.26, 0.05);
      break;
    case "cloak": {
      skirt(torsoMat, 0.24, 0.04);
      // The cape wraps around the back and sides (a half cylinder, wider at
      // the hem), outside the shirt and skirt so nothing pokes through it.
      // In a cylinder, angle 0 is +z (the back); this spans the back half.
      const capeMat = c.main.clone();
      capeMat.side = THREE.DoubleSide;
      const cloak = mesh(new THREE.CylinderGeometry(0.235, 0.33, 1.14, 14, 1, true, -Math.PI / 2, Math.PI), capeMat, 0, -0.08, 0.01, true);
      cloak.scale.z = 1.05;
      cape(cloak, 0.49, 0.06, 0.5);
      // The hood, folded down around the neck and shoulders.
      const hood = mesh(new THREE.CylinderGeometry(0.15, 0.24, 0.14, 12, 1, true), c.main, 0, 0.53, 0.03, true);
      (hood.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
      hood.scale.z = 0.85;
      chest.add(hood);
      break;
    }
    case "scholar": {
      const vest = mesh(new THREE.CylinderGeometry(0.215, 0.18, 0.44, 8), c.main, 0, 0.2, 0, true);
      vest.scale.z = 0.76;
      chest.add(vest);
      const strap = mesh(new THREE.BoxGeometry(0.05, 0.62, 0.02), flat("#6b4a30"), 0, 0.2, -0.17);
      strap.rotation.z = 0.75;
      chest.add(strap);
      hips.add(mesh(new THREE.BoxGeometry(0.2, 0.18, 0.08), flat("#6b4a30"), -0.2, 0.0, 0.0, true)); // satchel
      break;
    }
    case "monk": {
      // Bare-chested and built: pecs, a six-pack, big shoulders (and, below,
      // biceps); a cloth sash with a tail, loose trousers, hand wraps.
      const skin = c.skin;
      const shade = c.skin.clone();
      shade.color.multiplyScalar(0.78); // the grooves between the muscles
      const surf = (y: number) => -(0.17 + ((y + 0.04) / 0.52) * 0.04) * 0.72; // the torso's front at height y
      // Pecs, with a groove down the middle.
      for (const sx of [-1, 1]) {
        const pec = mesh(new THREE.BoxGeometry(0.15, 0.1, 0.05), skin, sx * 0.078, 0.37, surf(0.37) + 0.005, true);
        pec.rotation.y = sx * 0.18;
        chest.add(pec);
      }
      chest.add(mesh(new THREE.BoxGeometry(0.012, 0.1, 0.02), shade, 0, 0.37, surf(0.37) - 0.012));
      // The six-pack: a darker plate behind, three rows of two blocks.
      chest.add(mesh(new THREE.BoxGeometry(0.15, 0.21, 0.02), shade, 0, 0.18, surf(0.18) - 0.004));
      for (let row = 0; row < 3; row++) {
        const y = 0.255 - row * 0.068;
        for (const sx of [-1, 1]) chest.add(mesh(new THREE.BoxGeometry(0.062, 0.056, 0.035), skin, sx * 0.037, y, surf(y) - 0.012, true));
      }
      // Obliques, a little V toward the sash.
      for (const sx of [-1, 1]) {
        const ob = mesh(new THREE.BoxGeometry(0.03, 0.16, 0.03), shade, sx * 0.095, 0.12, surf(0.12) + 0.004);
        ob.rotation.z = sx * 0.35;
        chest.add(ob);
      }
      // Big shoulders and traps.
      for (const sx of [-1, 1]) {
        const delt = mesh(new THREE.SphereGeometry(0.085, 8, 6), skin, sx * 0.25, SHOULDER_Y - 0.01, 0, true);
        delt.scale.set(1, 0.9, 1.05);
        chest.add(delt);
        const trap = mesh(new THREE.BoxGeometry(0.1, 0.05, 0.12), skin, sx * 0.1, 0.5, 0.01);
        trap.rotation.z = -sx * 0.4;
        chest.add(trap);
      }
      // The sash's tail, hanging at the left hip.
      const tail = new THREE.Group();
      tail.position.set(-0.13, 0.03, -0.1);
      tail.add(mesh(new THREE.BoxGeometry(0.06, 0.28, 0.02), c.main, 0, -0.14, 0, true));
      hips.add(tail);
      extras.dangles.push(dangle(tail, 0.1, 0.5, 0.9, 0.3));
      c.pants = c.main.clone();
      c.pants.color.multiplyScalar(0.75);
      c.sleeve = skin;
      c.boots = flat("#8a6a4a"); // sandals
      break;
    }
    case "druid": {
      // A long robe in your color under a mantle of leaves, leaves on the
      // hem, and a hood of bark-brown cloth folded at the neck.
      const robe = skirt(c.main, 0.78, 0.16);
      const leafA = flat("#4f9a4a");
      const leafB = flat("#3a7a36");
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const leaf = mesh(new THREE.ConeGeometry(0.06, 0.2, 4), i % 2 ? leafA : leafB, Math.sin(a) * 0.24, 0.42, Math.cos(a) * 0.19, true);
        leaf.rotation.set(Math.cos(a) * 2.6, 0, -Math.sin(a) * 2.6); // pointing down and out
        leaf.scale.z = 0.4;
        chest.add(leaf);
      }
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const leaf = mesh(new THREE.ConeGeometry(0.05, 0.14, 4), i % 3 ? leafB : leafA);
        leaf.rotation.set(Math.PI + Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4);
        leaf.scale.z = 0.4;
        robe.pin(leaf, a, 1);
      }
      const hood = mesh(new THREE.CylinderGeometry(0.15, 0.23, 0.12, 12, 1, true), flat("#6b4a30"), 0, 0.53, 0.03, true);
      (hood.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
      hood.scale.z = 0.85;
      chest.add(hood);
      // A wooden toggle and an acorn charm on the vine belt.
      chest.add(mesh(new THREE.BoxGeometry(0.06, 0.03, 0.03), flat("#8a6a4a"), 0, 0.5, -0.13));
      hips.add(mesh(new THREE.SphereGeometry(0.03, 6, 4), flat("#a8744f"), 0.09, 0, -0.15));
      break;
    }
    case "rogue": {
      // Dark leathers: a short split skirt, a strap across the chest with
      // throwing knives, a pauldron on one shoulder, the hood (your color)
      // down around the neck, and tall boots.
      skirt(leather, 0.26, 0.05);
      const strap = mesh(new THREE.BoxGeometry(0.05, 0.64, 0.02), flat("#241f2a"), 0, 0.2, -0.155);
      strap.rotation.z = -0.7;
      chest.add(strap);
      const steel = flat("#c9cdd6");
      for (let i = 0; i < 3; i++) {
        const knife = mesh(new THREE.BoxGeometry(0.025, 0.09, 0.012), steel, 0.04 - i * 0.07, 0.18 + i * 0.08, -0.172);
        knife.rotation.z = -0.7;
        chest.add(knife);
      }
      const pad = mesh(new THREE.SphereGeometry(0.1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), flat("#2a2430"), 0.26, SHOULDER_Y + 0.02, 0, true);
      pad.scale.set(1.1, 0.8, 1);
      chest.add(pad);
      const hood = mesh(new THREE.CylinderGeometry(0.15, 0.24, 0.15, 12, 1, true), c.main, 0, 0.53, 0.03, true);
      (hood.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
      hood.scale.z = 0.85;
      chest.add(hood);
      hips.add(mesh(new THREE.BoxGeometry(0.16, 0.12, 0.06), flat("#4a3a2a"), 0.1, -0.02, 0.17, true)); // a pouch at the back
      c.sleeve = leather;
      c.pants = flat("#2e2934");
      c.boots = flat("#241f2a");
      break;
    }
    case "battlemage": {
      skirt(c.main, 0.34, 0.08);
      const steel = flat("#b9bfcc");
      chest.add(mesh(new THREE.BoxGeometry(0.3, 0.3, 0.06), steel, 0, 0.27, -0.13, true)); // breastplate
      for (const s of [-1, 1]) {
        const pad = mesh(new THREE.SphereGeometry(0.1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), steel, s * 0.26, SHOULDER_Y + 0.02, 0, true);
        pad.scale.set(1.1, 0.8, 1);
        chest.add(pad);
      }
      c.boots = steel;
      break;
    }
  }
  // The seat of the trousers (what shows when they bend).
  const seat = mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.14, 8), c.pants, 0, -0.04, 0, true);
  seat.scale.z = 0.75;
  hips.add(seat);
  // Arms: sleeves in the outfit color (rolled up for a tunic), with a ball at
  // each joint so a bent arm has an elbow instead of a gap.
  for (const [shoulder, elbow, hand] of [[rig.armL, rig.elbowL, rig.handL], [rig.armR, rig.elbowR, rig.handR]]) {
    const thick = outfit === "monk" ? 0.12 : 0.1;
    const upper = outfit === "scholar" ? torsoMat : c.sleeve;
    const forearm = outfit === "tunic" || outfit === "scholar" ? c.skin : c.sleeve;
    shoulder.add(mesh(new THREE.BoxGeometry(thick, UPPER_ARM, thick), upper, 0, -UPPER_ARM / 2, 0, true));
    shoulder.add(mesh(new THREE.SphereGeometry(thick * 0.66, 10, 8), upper));
    elbow.add(mesh(new THREE.SphereGeometry(thick * 0.62, 10, 8), upper));
    elbow.add(mesh(new THREE.BoxGeometry(outfit === "monk" ? 0.105 : 0.09, 0.27, outfit === "monk" ? 0.105 : 0.09), forearm, 0, -0.13, 0, true));
    if (outfit === "monk") {
      // Biceps and forearm muscle, and cloth wraps at the wrists.
      const bicep = mesh(new THREE.SphereGeometry(0.068, 8, 6), c.skin, 0, -0.14, -0.035, true);
      bicep.scale.set(1, 1.5, 1);
      shoulder.add(bicep);
      const fore = mesh(new THREE.SphereGeometry(0.06, 8, 6), c.skin, 0, -0.07, -0.02);
      fore.scale.set(1, 1.4, 1);
      elbow.add(fore);
      elbow.add(mesh(new THREE.BoxGeometry(0.115, 0.08, 0.115), flat("#e8e0cc"), 0, -0.24, 0));
    }
    if (outfit === "rogue") elbow.add(mesh(new THREE.BoxGeometry(0.105, 0.12, 0.105), flat("#5a4636"), 0, -0.2, 0)); // bracers
    if (outfit === "robe" || outfit === "archmage") {
      const cuff = mesh(new THREE.CylinderGeometry(0.052, 0.078, 0.13, 8, 1, true), c.trim, 0, -0.235, 0);
      (cuff.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
      elbow.add(cuff);
    }
    hand.add(mesh(new THREE.SphereGeometry(0.055, 8, 6), c.skin));
  }
  // Legs: trousers and boots.
  for (const [hip, knee, ankle] of [[rig.legL, rig.kneeL, rig.footL], [rig.legR, rig.kneeR, rig.footR]]) {
    const shin = outfit === "tunic" || outfit === "battlemage" || outfit === "rogue" ? c.boots : c.pants;
    const wide = outfit === "monk" ? 0.15 : 0.12;
    hip.add(mesh(new THREE.BoxGeometry(0.13, 0.43, 0.14), c.pants, 0, -0.215, 0, true));
    if (outfit === "monk") hip.add(mesh(new THREE.BoxGeometry(0.16, 0.36, 0.17), c.pants, 0, -0.2, 0, true)); // loose
    knee.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), c.pants));
    knee.add(mesh(new THREE.BoxGeometry(wide, 0.38, wide + 0.01), shin, 0, -0.2, 0, true));
    ankle.add(mesh(new THREE.BoxGeometry(0.13, SOLE, 0.15), c.boots, 0, -SOLE / 2, 0.015, true));
    ankle.add(mesh(new THREE.BoxGeometry(0.125, 0.06, 0.13), c.boots, 0, -SOLE + 0.03, -0.12, true)); // toes
  }
}

const dangle = (o: THREE.Object3D, rest: number, back: number, most: number, loose: number): Dangle => ({ o, rest, back, most, loose, x: rest, vx: 0, z: 0, vz: 0 });

// ---- Status (tag / infection) ----

export type AvatarStatus = "runner" | "it" | "cursed";

const STATUS_LOOK = {
  it: { aura: new THREE.Color("#ff4a3d"), hat: new THREE.Color("#d8332a") },
  cursed: { aura: new THREE.Color("#8cff5a"), hat: new THREE.Color("#24361c") },
};
const CURSED_BODY = new THREE.Color("#3c5a2e");

// The parts other functions change, kept on the group's userData.
type Fell = { at: THREE.Vector3; yaw: number; speed: number; last: number }; // (speed: falling, m/s)

type AvatarParts = {
  rig: Joints;
  extras: Extras;
  motion: Motion;
  fellFrom: THREE.Quaternion[]; // the pose they died in: every joint, then the body's position
  fell: Fell | null; // and where
  bodyMat: THREE.MeshLambertMaterial; // the outfit's main color
  allMats: THREE.MeshLambertMaterial[]; // flashed red when hit
  hatMats: THREE.MeshLambertMaterial[]; // recolored for "It" and the cursed
  hatColor: THREE.Color; // the hat's own color
  hat: THREE.Group;
  status: AvatarStatus;
  aura: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  baseColor: THREE.Color;
};

export function setAvatarStatus(group: THREE.Group, status: AvatarStatus): void {
  const parts = group.userData.parts as AvatarParts;
  parts.status = status;
  if (status === "runner") {
    parts.aura.visible = false;
    parts.bodyMat.color.copy(parts.baseColor);
    for (const m of parts.hatMats) m.color.copy(parts.hatColor);
    return;
  }
  const look = STATUS_LOOK[status];
  parts.aura.visible = true;
  parts.aura.material.color.copy(look.aura);
  for (const m of parts.hatMats) m.color.copy(look.hat);
  if (status === "cursed") parts.bodyMat.color.copy(parts.baseColor).lerp(CURSED_BODY, 0.65);
  else parts.bodyMat.color.copy(parts.baseColor);
}

// ---- Hats (positions are relative to the capsule center; see addHat) ----

const HATS: Record<Hat, { color: string; build: (mat: THREE.MeshLambertMaterial, group: THREE.Group) => THREE.MeshLambertMaterial[] }> = {
  none: { color: "#000000", build: () => [] },
  // The classic: a brim and a straight point.
  classic: { color: "#3b2a6b", build: (mat, g) => cone(mat, g, 0.75) },
  // Towering and crooked: a stack of cones, each leaning further back.
  tall: {
    color: "#1f3a6b",
    build: (mat, g) => {
      const brimMat = mat.clone();
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.035, 14), brimMat);
      brim.position.y = TOP - 0.06;
      g.add(brim);
      let y = TOP - 0.06;
      let z = 0;
      let r = 0.19;
      for (let i = 0; i < 4; i++) {
        const h = 0.34 - i * 0.04;
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, h, 9), mat);
        const lean = 0.25 + i * 0.3;
        seg.position.set(0, y + (h / 2) * Math.cos(lean), z + (h / 2) * Math.sin(lean));
        seg.rotation.x = lean;
        seg.castShadow = true;
        g.add(seg);
        y += h * Math.cos(lean);
        z += h * Math.sin(lean);
        r *= 0.7;
      }
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.06, 9), flat("#c0c8d8"));
      band.position.y = TOP - 0.02;
      g.add(band);
      return [brimMat, mat];
    },
  },
  // A witch's hat: a huge floppy brim, a short point, little gold stars.
  starry: {
    color: "#1f2a6b",
    build: (mat, g) => {
      const brimMat = mat.clone();
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.03, 18), brimMat);
      brim.position.y = TOP - 0.07;
      brim.rotation.x = 0.12; // drooping at the back
      brim.castShadow = true;
      g.add(brim);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.55, 9), mat);
      tip.position.set(0, TOP + 0.2, 0.03);
      tip.rotation.x = -0.25;
      tip.castShadow = true;
      g.add(tip);
      for (const [y, a] of [
        [0.05, 0.4],
        [0.2, 2.3],
        [0.32, 4.1],
        [0.0, 5.3],
      ]) {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), flat("#ffe066"));
        const rr = 0.19 - y * 0.4;
        star.position.set(Math.cos(a) * rr, TOP + y, Math.sin(a) * rr);
        g.add(star);
      }
      return [brimMat, mat];
    },
  },
  // Storm-violet with a lightning bolt badge and a crackling, bent tip.
  storm: {
    color: "#3a2f6b",
    build: (mat, g) => {
      const mats = cone(mat, g, 0.6);
      const bend = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 8), mat);
      bend.position.set(0, TOP + 0.6, 0.12);
      bend.rotation.x = 1.3;
      g.add(bend);
      const glow = new THREE.MeshBasicMaterial({ color: "#8fe3ff", toneMapped: false });
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), glow);
      tip.position.set(0, TOP + 0.62, 0.3);
      g.add(tip);
      // A zigzag bolt on the front.
      const bolt = new THREE.Shape();
      bolt.moveTo(0.02, 0.12);
      bolt.lineTo(-0.04, 0.0);
      bolt.lineTo(0.005, 0.0);
      bolt.lineTo(-0.025, -0.12);
      bolt.lineTo(0.05, 0.03);
      bolt.lineTo(0.0, 0.03);
      bolt.closePath();
      const badge = new THREE.Mesh(new THREE.ShapeGeometry(bolt), glow);
      badge.position.set(0, TOP + 0.12, -0.165);
      badge.rotation.set(-0.27, Math.PI, 0);
      g.add(badge);
      return mats;
    },
  },
  // A tall black top hat with a purple band.
  tophat: {
    color: "#1c1820",
    build: (mat, g) => {
      const brimMat = mat.clone();
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 16), brimMat);
      brim.position.y = TOP - 0.05;
      g.add(brim);
      const crownPart = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.34, 14), mat);
      crownPart.position.y = TOP + 0.12;
      crownPart.castShadow = true;
      g.add(crownPart);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.06, 14), flat("#7a4fd0"));
      band.position.y = TOP - 0.0;
      g.add(band);
      return [brimMat, mat];
    },
  },
  // A soft beret, pulled to one side.
  beret: {
    color: "#8c2a3c",
    build: (mat, g) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 8), mat);
      b.scale.set(1, 0.35, 1);
      b.position.set(0.03, TOP - 0.02, 0.01);
      b.rotation.z = -0.25;
      b.castShadow = true;
      g.add(b);
      const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 5), mat);
      nub.position.set(0.02, TOP + 0.05, 0.01);
      g.add(nub);
      return [mat];
    },
  },
  // A hood up over the head, open at the face, with a point at the back.
  hood: {
    color: "#5a4636",
    build: (mat, g) => {
      const hoodMat = mat.clone();
      hoodMat.side = THREE.DoubleSide;
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10, Math.PI * 1.82, Math.PI * 1.36, 0, Math.PI * 0.66), hoodMat);
      h.position.y = HEAD_Y + 0.01;
      h.scale.set(1, 1.1, 1.05);
      h.castShadow = true;
      g.add(h);
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 6), hoodMat);
      point.position.set(0, HEAD_Y + 0.14, 0.17);
      point.rotation.x = 1.1;
      g.add(point);
      return [hoodMat];
    },
  },
  // A cavalier's cap: a wide brim turned up on one side, and a long feather.
  feathered: {
    color: "#2f6b4a",
    build: (mat, g) => {
      const brimMat = mat.clone();
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.025, 16), brimMat);
      brim.position.y = TOP - 0.05;
      brim.rotation.z = 0.28; // turned up on the left
      g.add(brim);
      const crownPart = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      crownPart.position.y = TOP - 0.05;
      crownPart.scale.y = 0.9;
      crownPart.castShadow = true;
      g.add(crownPart);
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.55, 5), flat("#f2e6c8"));
      feather.position.set(-0.17, TOP + 0.14, 0.12);
      feather.rotation.set(0.6, 0, 0.55);
      g.add(feather);
      return [brimMat, mat];
    },
  },
  // A steel helm with two curved horns.
  horned: {
    color: "#9aa0ae",
    build: (mat, g) => {
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
      helm.position.y = HEAD_Y + 0.0;
      helm.castShadow = true;
      g.add(helm);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.04, 14), flat("#6e6a5a"));
      rim.position.y = HEAD_Y + 0.03;
      g.add(rim);
      const horn = flat("#efe6d2");
      for (const s of [-1, 1]) {
        const base = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 7), horn);
        base.position.set(s * 0.2, HEAD_Y + 0.12, 0);
        base.rotation.z = -s * 1.0;
        g.add(base);
        const tipPart = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 6), horn);
        tipPart.position.set(s * 0.26, HEAD_Y + 0.23, 0);
        tipPart.rotation.z = -s * 0.25;
        g.add(tipPart);
      }
      return [mat];
    },
  },
  // A gold crown: a band and five points.
  crown: { color: "#e8c547", build: (mat, g) => crown(mat, g, 5, 0.12, "#ff5a8a", false) },
  // The Storm Tyrant's: darker gold, seven tall points, a glowing storm gem.
  tyrant: { color: "#b8862a", build: (mat, g) => crown(mat, g, 7, 0.2, "#8fe3ff", true) },
};

function crown(mat: THREE.MeshLambertMaterial, g: THREE.Group, points: number, height: number, gemColor: string, glow: boolean): THREE.MeshLambertMaterial[] {
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 10, 1, true), mat);
  band.material.side = THREE.DoubleSide;
  band.position.y = TOP - 0.02;
  g.add(band);
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const point = new THREE.Mesh(new THREE.ConeGeometry(0.04, height, 4), mat);
    point.position.set(Math.cos(a) * 0.17, TOP + 0.04 + height / 2, Math.sin(a) * 0.17);
    g.add(point);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(glow ? 0.05 : 0.035), glow ? new THREE.MeshBasicMaterial({ color: gemColor, toneMapped: false }) : flat(gemColor));
  gem.position.set(0, TOP - 0.02, -0.175);
  g.add(gem);
  return [mat];
}

function cone(mat: THREE.MeshLambertMaterial, g: THREE.Group, height: number): THREE.MeshLambertMaterial[] {
  const brimMat = mat.clone();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.035, 14), brimMat);
  brim.position.y = TOP - 0.06;
  brim.castShadow = true;
  g.add(brim);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, height, 9), mat);
  tip.position.y = TOP - 0.06 + height / 2;
  tip.rotation.x = 0.15; // a little floppy tilt, backward
  tip.castShadow = true;
  g.add(tip);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.06, 9), flat("#e8c547"));
  band.position.y = TOP - 0.02;
  g.add(band);
  return [brimMat, mat];
}

function robeColor(id: number, look: Look): THREE.Color {
  return look.robe === "auto" ? playerColor(id) : new THREE.Color(ROBE_COLORS[look.robe]);
}

export type AvatarOptions = { nameTag?: boolean; tagColor?: string };

export function createAvatar(id: number, name: string, look: Look, admin = false, opts: AvatarOptions = {}): THREE.Group {
  const group = new THREE.Group();

  // A glowing shell around the body, shown for "It" and the cursed.
  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(0.75, 12, 8),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.28, depthWrite: false }),
  );
  aura.scale.y = 1.55;
  aura.visible = false;
  group.add(aura);

  if (opts.nameTag !== false) group.add(makeNameTag(name, admin, opts.tagColor));
  const parts: AvatarParts = {
    rig: makeJoints(),
    extras: { gripL: new THREE.Group(), gripR: new THREE.Group(), shield: new THREE.Group(), skirts: [], dangles: [] },
    motion: new Motion(),
    fellFrom: [],
    fell: null,
    bodyMat: flat("#888888"),
    allMats: [],
    hatMats: [],
    hatColor: new THREE.Color(),
    hat: new THREE.Group(),
    aura,
    baseColor: new THREE.Color(),
    status: "runner",
  };
  group.userData.parts = parts;
  setAvatarLook(group, id, look);
  return group;
}

// (Re)build the body for a look: someone used the Wardrobe. Keeps any role
// colors and the weapon in hand.
export function setAvatarLook(group: THREE.Group, id: number, rawLook: Look): void {
  const look = { ...DEFAULT_LOOK, ...rawLook };
  const parts = group.userData.parts as AvatarParts;
  const oldWeapon = group.userData.weapon as WeaponId | null | undefined;
  // Throw away the old body (the hand group goes with it).
  const { gripL, gripR, shield } = parts.extras;
  const hidden = !parts.rig.body.visible;
  group.remove(parts.rig.body);
  disposeTree(parts.rig.body);
  group.userData.weapon = undefined;
  const rig = makeJoints();
  parts.rig = rig;
  rig.body.visible = !hidden; // (still a rock, or a dragon)
  group.userData.joints = rig;
  // What they hold: a grip in each hand, pointing the way a fist holds a
  // stick (straight up when the forearm is level), and a shield's straps.
  parts.extras = { gripL, gripR, shield, skirts: [], dangles: [] };
  for (const g of [gripL, gripR, shield]) g.clear();
  rig.handL.add(gripL);
  rig.handR.add(gripR);
  rig.chest.add(shield);
  group.add(rig.body);

  const skinColor = SKIN_COLORS[look.skin];
  const hairColor = HAIR_COLOR_VALUES[look.hairColor];
  parts.baseColor = robeColor(id, look);
  const main = flat(parts.baseColor);
  const darker = parts.baseColor.clone().multiplyScalar(0.7);
  const clothes: Clothes = {
    main,
    trim: flat("#e8c547"),
    pants: flat(look.outfit === "robe" || look.outfit === "archmage" ? darker : "#4a4252"),
    boots: flat("#4a3226"),
    sleeve: main,
    skin: flat(skinColor),
  };
  parts.bodyMat = main;

  // Head and neck.
  const head = mesh(new THREE.SphereGeometry(HEAD_R, 18, 12), new THREE.MeshLambertMaterial({ map: faceTexture(skinColor, look.face, look.features ?? [], look.acc ?? "none", hairColor) }), 0, 0, 0, true);
  head.scale.set(1, 1.08, 1);
  rig.head.add(head);
  for (const s of [-1, 1]) rig.head.add(mesh(new THREE.SphereGeometry(0.03, 6, 4), clothes.skin, s * HEAD_R, -0.01, 0)); // ears
  rig.chest.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.14, 6), clothes.skin, 0, 0.53, 0));
  if (look.features?.includes("beard")) {
    const beard = mesh(new THREE.ConeGeometry(0.09, 0.16, 6), flat(hairColor), 0, -0.13, -0.08, true);
    beard.rotation.x = Math.PI - 0.3;
    rig.head.add(beard);
  }
  if (look.acc === "earrings") {
    for (const s of [-1, 1]) rig.head.add(mesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: "#ffd25a" }), s * (HEAD_R + 0.01), -0.05, 0));
  }
  const tail = addHair(rig.head, look.hair, hairColor);
  if (tail) parts.extras.dangles.push(dangle(tail, -0.3, 0.7, 1.3, 0.7));
  addOutfit(rig, parts.extras, look.outfit, clothes);
  // A house crest on the left of the chest.
  if (look.house && HOUSES[look.house]) {
    const h = HOUSES[look.house];
    const crest = mesh(new THREE.BoxGeometry(0.09, 0.11, 0.02), flat(h.color), 0.08, 0.32, -0.158);
    crest.add(mesh(new THREE.BoxGeometry(0.05, 0.06, 0.012), flat(h.trim), 0, 0.005, -0.012));
    rig.chest.add(crest);
  }

  // The hat sits on the head (its parts are placed relative to the capsule).
  parts.hat = new THREE.Group();
  parts.hat.position.y = -HEAD_Y;
  rig.head.add(parts.hat);
  const style = HATS[look.hat] ?? HATS.classic;
  parts.hatColor = new THREE.Color(style.color);
  parts.hatMats = style.build(flat(style.color), parts.hat);

  parts.allMats = [];
  rig.body.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshLambertMaterial && !parts.allMats.includes(o.material)) parts.allMats.push(o.material);
  });
  setAvatarStatus(group, parts.status);
  if (oldWeapon) setAvatarWeapon(group, oldWeapon);
  if ((group.userData.opacity ?? 1) < 1) fadeAvatar(group, group.userData.opacity as number);
}

// ---- Battle royale: the weapon in hand ----

// Weapons that come in pairs: one for each hand (the models are drawn side by side).
const PAIRS: Partial<Record<WeaponId, number>> = { daggers: 0.12, fists: 0.13 };

export function setAvatarWeapon(group: THREE.Group, weapon: WeaponId | null): void {
  const { extras } = group.userData.parts as AvatarParts;
  if (group.userData.weapon === weapon) return;
  group.userData.weapon = weapon;
  for (const place of [extras.gripL, extras.gripR, extras.shield]) {
    for (const child of [...place.children]) {
      place.remove(child);
      disposeWeapon(child);
    }
  }
  if (!weapon) return;
  const model = makeWeapon(weapon);
  model.scale.setScalar(0.8);
  const apart = PAIRS[weapon];
  if (apart !== undefined) {
    const left = new THREE.Group();
    left.scale.copy(model.scale);
    for (const o of [...model.children]) {
      if (o.position.x < 0) left.add(o);
      o.position.x -= Math.sign(o.position.x) * apart;
    }
    extras.gripL.add(left);
    extras.gripR.add(model);
  } else if (weapon === "shield") extras.shield.add(model);
  else {
    if (weapon === "staff") model.position.set(0, -0.2, 0); // held above its middle
    extras.gripR.add(model);
  }
  const opacity = group.userData.opacity as number | undefined;
  if (opacity !== undefined && opacity < 1) fadeAvatar(group, opacity);
}

// Show a different body (Dragon Form, Rock Disguise): hides the player's own
// and puts `model` in its place; null brings them back. hideTags: hide the
// name, health bar and team ring too (a rock shouldn't have a name).
export function disguiseAvatar(group: THREE.Group, model: THREE.Object3D | null, hideTags = false): void {
  const parts = group.userData.parts as AvatarParts;
  const old = group.userData.disguise as THREE.Object3D | undefined;
  if (old) {
    group.remove(old);
    disposeTree(old);
  }
  group.userData.disguise = model ?? undefined;
  parts.rig.body.visible = !model;
  parts.hat.visible = !model;
  if (model) group.add(model);
  const hide = !!model && hideTags;
  const wasHidden = !!group.userData.hideTags;
  group.userData.hideTags = hide;
  if (hide === wasHidden) return;
  for (const child of group.children) {
    if (child instanceof THREE.Sprite || child.name === "team-ring") {
      if (hide) {
        child.userData.shownBefore = child.visible;
        child.visible = false;
      } else child.visible = child.userData.shownBefore ?? true;
    }
  }
}

// ---- Dying ----

const BUCKLE_MS = 260; // the knees give,
const DIE_MS = 760; // then over they go
const SINK_START_MS = 1500; // lying there, then sinking away
const SINK_MS = 900;

// Eliminated: crumple and fall, lie there a moment, then sink into the
// ground (Royale hides them after DEATH_SHOW_MS). Someone running forward
// goes down on their face, anyone else onto their back.
export function dieAvatar(group: THREE.Group): void {
  group.userData.diedAt = performance.now();
  const parts = group.userData.parts as AvatarParts | undefined;
  if (!parts) return;
  group.userData.fallsForward = parts.motion.forward > 3;
  // The pose they were in: the fall starts from there.
  parts.fellFrom = Object.values(parts.rig).map((o) => o.quaternion.clone());
  parts.fellFrom.push(new THREE.Quaternion(...parts.rig.body.position.toArray()));
  parts.fell = { at: group.position.clone(), yaw: group.rotation.y, speed: 0, last: group.userData.diedAt as number };
}

// The body stays where it fell, wherever its wizard looks around from now.
// Knocked out in mid-air, it still drops to the ground.
function settle(group: THREE.Group, fell: Fell, now: number, ground: Ground | undefined): void {
  const dt = Math.max(0, Math.min(0.1, (now - fell.last) / 1000));
  fell.last = now;
  const tall = TOP * group.scale.x;
  const floor = ground?.(fell.at.x, fell.at.y - tall, fell.at.z, 0.5, 40) ?? null;
  if (floor !== null && fell.at.y > floor + tall) {
    fell.speed += 20 * dt;
    fell.at.y = Math.max(floor + tall, fell.at.y - fell.speed * dt);
  }
  group.position.copy(fell.at);
  group.rotation.y = fell.yaw;
}

export const isDead = (group: THREE.Group): boolean => group.userData.diedAt !== undefined;

export function reviveAvatar(group: THREE.Group): void {
  if (group.userData.diedAt === undefined) return;
  group.userData.diedAt = undefined;
  const parts = group.userData.parts as AvatarParts | undefined;
  parts?.motion.reset();
}

export const DEATH_SHOW_MS = SINK_START_MS + SINK_MS;

// The fall: the knees buckle, the body tips over about the feet, bounces a
// little, and goes limp.
function animateDeath(rig: Joints, ms: number, forward: boolean, from: THREE.Quaternion[]): void {
  const buckle = ease(Math.min(1, ms / BUCKLE_MS));
  const over = Math.max(0, Math.min(1, (ms - BUCKLE_MS * 0.55) / (DIE_MS - BUCKLE_MS * 0.55)));
  let tip = over * over; // speeds up as it goes
  if (over >= 1) tip = 1 - 0.05 * Math.sin(Math.min(1, (ms - DIE_MS) / 220) * Math.PI);
  const sink = Math.max(0, Math.min(1, (ms - SINK_START_MS) / SINK_MS));
  const way = forward ? -1 : 1;
  const angle = tip * (Math.PI / 2) * 0.97;
  const tall = 0.9 - 0.36 * buckle * (1 - tip); // the middle, above the feet
  rig.body.rotation.set(way * angle, 0, 0.1 * buckle);
  rig.body.position.set(0, Math.max(-0.9 + 0.14, tall * Math.cos(angle) - 0.9 + 0.12 * tip) - sink * 0.6, way * tall * Math.sin(angle));
  const limp = buckle * (1 - 0.7 * tip);
  rig.hips.rotation.set(0, 0, 0);
  rig.chest.rotation.set(-0.5 * limp + 0.1 * tip * way, 0.15 * tip, 0.08 * buckle);
  rig.head.rotation.set(-0.4 * limp + 0.25 * way * tip, 0.35 * tip, 0.12 * tip);
  // Thighs forward and shins back while they fold, straightening out on the
  // ground (nothing may bend down into it).
  const flat = tip * tip * tip;
  for (const [hip, knee, foot, more] of [[rig.legL, rig.kneeL, rig.footL, 1], [rig.legR, rig.kneeR, rig.footR, 0.7]] as const) {
    hip.rotation.set((0.95 * limp * more) * (1 - flat) + (forward ? 0 : 0.16 * more) * flat, 0, (more === 1 ? -0.14 : 0.1) * tip);
    knee.rotation.set(-1.75 * limp * more * (1 - flat) - (forward ? 0.12 : 0.34) * more * flat, 0, 0);
    foot.rotation.set(0.8 * limp * more * (1 - flat) - (forward ? 1.2 : 0.35) * flat, 0, 0);
  }
  // Arms flung out (or reaching to break the fall), then limp at the sides.
  const fling = Math.sin(Math.min(1, over) * Math.PI) * (forward ? 1.3 : 0.8);
  rig.armL.rotation.set(0.25 * limp * (1 - flat) - way * fling, 0, -0.2 * buckle - 0.7 * tip);
  rig.armR.rotation.set(0.15 * limp * (1 - flat) - way * fling, 0, 0.2 * buckle + 1 * tip);
  rig.elbowL.rotation.set(0.6 * limp * (1 - flat) + 0.12 * flat, 0, 0);
  rig.elbowR.rotation.set(0.7 * limp * (1 - flat) + 0.08 * flat, 0, 0);
  const mixed = ease(Math.min(1, ms / 220));
  if (mixed >= 1) return;
  for (const [i, o] of Object.values(rig).entries()) o.quaternion.slerpQuaternions(from[i], tmpQ.copy(o.quaternion), mixed);
  const at = from[from.length - 1];
  rig.body.position.lerp(tmpV.set(at.x, at.y, at.z), 1 - mixed);
}
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();

// How many times a foot has come down (for the sound of it).
export function avatarSteps(group: THREE.Group): number {
  return (group.userData.parts as AvatarParts).motion.steps;
}

// Attack with what's in hand (or cast a spell with none).
export function swingAvatar(group: THREE.Group): void {
  (group.userData.parts as AvatarParts).motion.attack((group.userData.weapon as WeaponId | null | undefined) ?? null, performance.now());
}

const ease = (t: number) => t * t * (3 - 2 * t);

// A broom under someone (made the first time they get on one).
export function setAvatarBroom(group: THREE.Group, on: boolean): void {
  let broom = group.userData.broom as THREE.Group | undefined;
  if (!on && !broom) return;
  if (!broom) {
    broom = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: "#7a5236" });
    const straw = new THREE.MeshLambertMaterial({ color: "#d9b45a" });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2, 6).rotateX(Math.PI / 2), wood);
    stick.position.z = -0.1;
    const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.75, 8).rotateX(-Math.PI / 2), straw);
    bristles.position.z = 1.1;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8).rotateX(Math.PI / 2), wood);
    band.position.z = 0.78;
    for (const m of [stick, bristles, band]) m.castShadow = true;
    broom.add(stick, bristles, band);
    broom.position.y = -0.22; // under the seat (the avatar's origin is its middle)
    group.add(broom);
    group.userData.broom = broom;
  }
  broom.visible = on;
}

// Called every frame, once the group is where it should be. moves: how fast it's
// going and what it's doing (see Moves).
export function animateAvatar(group: THREE.Group, now: number, moves: Moves = {}): void {
  const parts = group.userData.parts as AvatarParts | undefined;
  if (!parts) return;
  const weapon = (group.userData.weapon as WeaponId | null | undefined) ?? null;
  const broom = group.userData.broom as THREE.Group | undefined;
  if (group.userData.diedAt !== undefined) {
    if (broom) broom.visible = false;
    if (parts.fell) settle(group, parts.fell, now, moves.floor);
    animateDeath(parts.rig, now - group.userData.diedAt, !!group.userData.fallsForward, parts.fellFrom);
    parts.motion.limp(parts.rig, parts.extras, now);
    return;
  }
  parts.motion.update(group, parts.rig, parts.extras, now, broom?.visible ? { ...moves, broom: true } : moves, weapon);
  const { body } = parts.rig;
  if (broom?.visible) {
    // Under the seat, tilting with the rider.
    broom.quaternion.copy(body.quaternion);
    broom.position.set(0, -0.2, -0.06).applyQuaternion(body.quaternion).add(body.position);
  }
  if (weapon === "bow") {
    const bow = parts.extras.gripR.children[0];
    const k = parts.motion.attacking(now) ?? 1;
    const lowered = parts.motion.lowered;
    if (bow) setBowDraw(bow, bowDraw(k) * (1 - 0.65 * lowered), k >= 0.36);
  }
}

// A colored glow for a while (a Knight fortifying).
export function glowAvatar(group: THREE.Group, color: string, ms: number): void {
  const parts = group.userData.parts as AvatarParts;
  setEmissive(parts, color);
  window.clearTimeout(group.userData.glowTimer);
  group.userData.glowTimer = window.setTimeout(() => setEmissive(parts, "#000000"), ms);
}

// Frosted (hit by Frost Shard): a pale blue tint for a moment.
export function chillAvatar(group: THREE.Group, ms: number): void {
  const parts = group.userData.parts as AvatarParts;
  setEmissive(parts, "#3a8fb0");
  window.clearTimeout(group.userData.chillTimer);
  group.userData.chillTimer = window.setTimeout(() => setEmissive(parts, "#000000"), ms);
}

// See-through (1: solid again): yourself, while nobody else sees you.
export function fadeAvatar(group: THREE.Group, opacity: number): void {
  const { rig } = group.userData.parts as AvatarParts;
  group.userData.opacity = opacity;
  rig.body.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of [o.material].flat() as THREE.Material[]) {
      if (m.transparent !== opacity < 1) m.needsUpdate = true;
      m.transparent = opacity < 1;
      m.opacity = opacity;
    }
  });
}

function setEmissive(parts: AvatarParts, color: string): void {
  for (const m of parts.allMats) m.emissive.set(color);
}

// ---- Battle royale: a health bar over the head, and a flash when hit ----

const BAR_W = 128;
const BAR_H = 20;

// hp and shield are 0..1 of their maximums. Drawn on a small canvas (it only
// changes when someone is hit, so redrawing is cheap).
export function setAvatarHealth(group: THREE.Group, hp: number, shield: number): void {
  let bar = group.userData.healthBar as THREE.Sprite | undefined;
  if (!bar) {
    const canvas = document.createElement("canvas");
    canvas.width = BAR_W;
    canvas.height = BAR_H;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }));
    bar.scale.set(0.9, (0.9 * BAR_H) / BAR_W, 1);
    bar.position.y = TOP + 1.28;
    group.add(bar);
    group.userData.healthBar = bar;
  }
  const texture = bar.material.map as THREE.CanvasTexture;
  const ctx = (texture.image as HTMLCanvasElement).getContext("2d")!;
  ctx.clearRect(0, 0, BAR_W, BAR_H);
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(0, 0, BAR_W, BAR_H);
  ctx.fillStyle = hp > 0.5 ? "#6ee36e" : hp > 0.25 ? "#ffd04a" : "#ff5a4a";
  ctx.fillRect(3, 3, (BAR_W - 6) * hp, BAR_H - 6);
  if (shield > 0) {
    ctx.fillStyle = "#5ac8ff";
    ctx.fillRect(3, BAR_H - 7, (BAR_W - 6) * shield, 4);
  }
  texture.needsUpdate = true;
  if (group.userData.hideTags) bar.userData.shownBefore = true;
  else bar.visible = true;
}

export function hideAvatarHealth(group: THREE.Group): void {
  const bar = group.userData.healthBar as THREE.Sprite | undefined;
  if (bar) bar.visible = false;
}

// Glow red for a moment (hit by a spell).
export function flashAvatar(group: THREE.Group): void {
  const parts = group.userData.parts as AvatarParts;
  setEmissive(parts, "#ff3030");
  window.clearTimeout(group.userData.flashTimer);
  group.userData.flashTimer = window.setTimeout(() => setEmissive(parts, "#000000"), 140);
  parts.motion.flinch();
}

export function disposeAvatar(group: THREE.Group): void {
  window.clearTimeout(group.userData.flashTimer);
  window.clearTimeout(group.userData.chillTimer);
  window.clearTimeout(group.userData.glowTimer);
  disposeTree(group);
}

function disposeTree(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
      obj.geometry.dispose();
      const material = obj.material as THREE.Material & { map?: THREE.Texture };
      material.map?.dispose();
      material.dispose();
    }
  });
}

// Feet height below the group's origin (for things standing on the ground).
export const AVATAR_FEET = FEET;
