import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ARM_COLOR, DRIVER_BUILDERS } from "./drivers";
import { Sculpt, taper } from "./sculpt";
import { toonMat, addOutline, look } from "./toon";
import { paintById, type CarId, type DriverId, type PaintId } from "./garage";

/**
 * Procedural cars + drivers. Every car points toward +z.
 * buildVehicle() returns a "rig" the game animates (wheels, ears, flames...).
 */

/** Per-car animation memory (see rigAnim.ts). */
export interface RigAnim {
  prevSpeed: number;
  pitch: number;
  steer: number;
  drift: number;
  squash: number;
  kick: number;
  cheer: number;
  dizzy: number;
  wasAir: boolean;
  wasDizzy: boolean;
  wasNitro: boolean;
  driverY: number;
  seed: number;
  sad: number;
  look: number;
  roll: number; // head tilt, on a spring so it swings past and settles
  rollV: number;
}

export interface CarRig {
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheels: THREE.Object3D[];
  wobble: THREE.Object3D[]; // ears / crests / antennas that flap with speed
  driver: THREE.Group; // the driver (head), for leaning and bouncing
  steering: THREE.Object3D; // the steering wheel
  hands: THREE.Object3D[]; // [left, right] gloves
  arms: THREE.Mesh[]; // shoulder to glove, stretched every frame
  eyes: THREE.Object3D[]; // for blinking
  driverId: DriverId;
  stars: THREE.Group; // dizzy stars that circle the head after a hit
  anim: RigAnim;
  flames: THREE.Object3D;
  shield: THREE.Mesh;
  length: number;
}

const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => toonMat({ color, ...extra });

function mesh(geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], shadow = true) {
  const me = new THREE.Mesh(geo, m as any);
  me.castShadow = shadow;
  me.receiveShadow = shadow;
  return me;
}

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Palette {
  main: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  light: THREE.MeshStandardMaterial;
  tail: THREE.MeshStandardMaterial;
}

function palette(paintId: PaintId): Palette {
  const p = paintById(paintId);
  return {
    main: mat(p.main, { roughness: 0.35, metalness: 0.3 }),
    accent: mat(p.accent, { roughness: 0.4, metalness: 0.2 }),
    trim: mat(p.trim, { roughness: 0.5 }),
    dark: mat("#0E1B24", { roughness: 0.6 }),
    glass: mat("#9fd8f0", { roughness: 0.1, metalness: 0.6, transparent: true, opacity: 0.75 }),
    chrome: mat("#dddddd", { roughness: 0.2, metalness: 0.9 }),
    light: mat("#fff6c8", { emissive: "#fff2a0", emissiveIntensity: 1.2 }),
    tail: mat("#ff3344", { emissive: "#ff1122", emissiveIntensity: 0.8 }),
  };
}

function numberPlate(n: string) {
  const tex = canvasTex(128, 128, (ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0E1B24";
    ctx.font = "bold 70px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(n, 64, 70);
  });
  return mat("#ffffff", { map: tex });
}

interface BodyResult {
  group: THREE.Group;
  mount: THREE.Vector3; // where the driver's head sits
  wheels: [number, number][]; // x,z of each wheel (first two = front)
  wheelR: number;
  length: number;
}

function bodyRally7(c: Palette): BodyResult {
  // the classic kart: pointed nose, side pods, engine and two big exhausts behind the seat
  const s = new Sculpt(0.35), R = 0.43;
  s.put(c.main, hull([[-0.95, 0.3], [-0.95, 0.5], [0.4, 0.5], [0.5, 0.92], [1.1, 0.8], [1.95, 0.46], [1.95, 0.3]], 0.95));
  s.put(c.accent, hull([[0.52, 0.86], [0.52, 0.95], [1.12, 0.83], [1.99, 0.48], [1.99, 0.4]], 0.3)); // stripe
  s.box("#2a2d36", [0, 0.27, -0.1], [1.5, 0.08, 2.6]);
  s.put(c.trim, new RoundedBoxGeometry(1.75, 0.13, 0.42, 2, 0.05), [0, 0.33, 2.02]);
  for (const x of [1, -1]) {
    s.put(c.main, new RoundedBoxGeometry(0.42, 0.42, 1.35, 2, 0.14), [x * 0.72, 0.48, -0.02]).put(c.accent, new RoundedBoxGeometry(0.44, 0.08, 1.0, 2, 0.03), [x * 0.72, 0.36, -0.02]);
    s.put(numberPlate("7"), new THREE.CircleGeometry(0.19, 24), [x * 0.935, 0.5, 0.02], [0, (x * Math.PI) / 2, 0]);
    s.put(c.trim, new RoundedBoxGeometry(0.06, 0.32, 0.46, 2, 0.025), [x * 0.88, 0.42, 2.02]);
    s.put(c.chrome, taper([[x * 0.28, 0.6, -1.15], [x * 0.5, 0.72, -1.4], [x * 0.55, 0.98, -1.8]], (t) => 0.085 + t * 0.045, 12, 14)).put("#15171c", new THREE.CylinderGeometry(0.105, 0.105, 0.03, 16), [x * 0.552, 0.985, -1.812], [-0.86, 0, 0]);
    s.box(c.trim, [x * 0.5, 1.0, -1.35], [0.05, 0.62, 0.12], [-0.15, 0, 0]);
  }
  lamps(s, c, 0.33, 0.7, 1.45, 0.09);
  s.put("#2b2e36", new RoundedBoxGeometry(0.8, 0.42, 0.62, 2, 0.06), [0, 0.56, -1.28]).put(c.chrome, new THREE.CylinderGeometry(0.13, 0.16, 0.2, 16), [0, 0.86, -1.25]).box(c.tail, [0, 0.55, -1.61], [0.5, 0.09, 0.03]);
  s.put(c.accent, new RoundedBoxGeometry(1.5, 0.08, 0.42, 2, 0.035), [0, 1.33, -1.42], [-0.12, 0, 0]);
  s.put("#3a2a22", new RoundedBoxGeometry(0.72, 0.78, 0.16, 2, 0.07), [0, 0.82, -0.78], [-0.16, 0, 0]).put("#3a2a22", new RoundedBoxGeometry(0.7, 0.16, 0.6, 2, 0.06), [0, 0.56, -0.45]);
  for (const z of [1.2, -1.2]) s.put(c.dark, new THREE.CylinderGeometry(0.06, 0.06, 1.7, 8), [0, R, z], [0, 0, Math.PI / 2]);
  return { group: s.build(), mount: new THREE.Vector3(0, 1.16, -0.4), wheels: [[0.88, 1.2], [-0.88, 1.2], [0.92, -1.2], [-0.92, -1.2]], wheelR: R, length: 3.7 };
}

/** What every open car has: painted sides around the cockpit, dark wheel arches, a seat and a low windscreen. */
function cockpit(s: Sculpt, c: Palette, o: { w: number; from: number; to: number; floor: number; belt: number; arches: number[]; wheelR: number }) {
  const len = o.to - o.from, mid = (o.from + o.to) / 2, h = o.belt - o.floor;
  for (const x of [1, -1]) s.put(c.main, new RoundedBoxGeometry(0.11, h + 0.1, len + 0.2, 2, 0.045), [x * (o.w / 2 - 0.055), o.floor + h / 2, mid]);
  s.box("#2a2d36", [0, o.floor + 0.02, mid], [o.w - 0.2, 0.05, len]);
  s.put("#3a2a22", new RoundedBoxGeometry(o.w * 0.5, 0.75, 0.17, 2, 0.07), [0, o.floor + 0.36, o.from + 0.2], [-0.12, 0, 0]);
  s.put("#3a2a22", new RoundedBoxGeometry(o.w * 0.5, 0.16, 0.6, 2, 0.06), [0, o.floor + 0.1, o.from + 0.45]);
  for (const z of o.arches) s.put("#16181d", new THREE.CylinderGeometry(o.wheelR + 0.075, o.wheelR + 0.075, o.w + 0.015, 22), [0, o.wheelR, z], [0, 0, Math.PI / 2]);
  const glass = s.mat("#bfe9fb", { roughness: 0.08, transparent: true, opacity: 0.4 }), z = o.to - 0.02;
  s.box(glass, [0, o.belt + 0.13, z - 0.04], [o.w - 0.3, 0.24, 0.02], [-0.35, 0, 0]).box(c.chrome, [0, o.belt + 0.255, z - 0.085], [o.w - 0.24, 0.03, 0.035]);
  for (const x of [1, -1]) s.box(c.chrome, [x * (o.w / 2 - 0.13), o.belt + 0.12, z - 0.04], [0.03, 0.27, 0.035], [-0.35, 0, 0]);
}

/** The outline of a car seen from the side ([z, y] points), as wide as the car, with soft edges. */
function hull(outline: [number, number][], w: number) {
  const b = 0.05;
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: w - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2 }).translate(0, 0, -w / 2 + b).rotateY(-Math.PI / 2);
}
/** A pair of round headlights. */
function lamps(s: Sculpt, c: Palette, x: number, y: number, z: number, r: number) {
  for (const k of [1, -1]) {
    s.put(c.chrome, new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.07, 18), [k * x, y, z], [Math.PI / 2, 0, 0]);
    s.put(c.light, new THREE.CylinderGeometry(r, r, 0.09, 18), [k * x, y, z], [Math.PI / 2, 0, 0]);
  }
}

function bodyCuatro(c: Palette): BodyResult {
  // the Renault 4, "el amigo fiel": short flat bonnet, round eyes, upright tail, and the family's luggage
  const s = new Sculpt(0.4), w = 1.6, R = 0.36;
  s.put(c.main, hull([[-1.65, 0.36], [-1.68, 1.0], [-1.6, 1.12], [-0.9, 1.12], [-0.88, 0.5], [0.55, 0.5], [0.6, 1.1], [1.45, 1.0], [1.6, 0.9], [1.62, 0.36]], w));
  cockpit(s, c, { w, from: -0.9, to: 0.62, floor: 0.55, belt: 1.08, arches: [1.08, -1.1], wheelR: R });
  s.put(c.dark, new RoundedBoxGeometry(1.24, 0.3, 0.07, 2, 0.03), [0, 0.8, 1.66]);
  for (let i = 0; i < 4; i++) s.box(c.chrome, [0, 0.7 + i * 0.065, 1.7], [0.62, 0.018, 0.02]);
  lamps(s, c, 0.47, 0.8, 1.69, 0.12);
  for (const x of [1, -1]) s.box(c.tail, [x * 0.64, 0.82, -1.735], [0.14, 0.26, 0.04]).box(c.accent, [x * (w / 2 + 0.006), 0.66, 0], [0.02, 0.07, 1.4]);
  for (const z of [1.7, -1.74]) s.put(c.chrome, new RoundedBoxGeometry(w + 0.06, 0.11, 0.12, 2, 0.05), [0, 0.42, z]);
  s.box("#ffd23f", [0, 0.58, -1.745], [0.42, 0.16, 0.03]);
  // rolled-up canvas roof, a suitcase and a mochila
  s.put("#e8dcc0", new THREE.CapsuleGeometry(0.1, w - 0.45, 6, 12), [0, 1.2, -0.92], [0, 0, Math.PI / 2]);
  s.put("#b5472f", new RoundedBoxGeometry(0.66, 0.24, 0.42, 2, 0.05), [0.28, 1.27, -1.3]).box("#f3dcae", [0.28, 1.27, -1.3], [0.07, 0.25, 0.43]);
  s.ball("#24a0ce", [-0.38, 1.27, -1.3], [0.22, 0.18, 0.2]).ball("#ffd23f", [-0.38, 1.27, -1.3], [0.225, 0.05, 0.205]);
  return { group: s.build(), mount: new THREE.Vector3(0, 1.24, -0.28), wheels: [[0.72, 1.08], [-0.72, 1.08], [0.72, -1.1], [-0.72, -1.1]], wheelR: R, length: 3.4 };
}

function bodyWillys(c: Palette): BodyResult {
  // the coffee farmers' Jeep: slotted grille, square wings, sacks and a bunch of plantain in the back
  const s = new Sculpt(0.45), w = 1.5, R = 0.45;
  s.put(c.main, hull([[-1.65, 0.5], [-1.65, 1.0], [-0.85, 1.0], [-0.83, 0.62], [0.5, 0.62], [0.55, 1.16], [1.55, 1.1], [1.6, 0.5]], w * 0.86));
  cockpit(s, c, { w, from: -0.85, to: 0.55, floor: 0.66, belt: 1.12, arches: [], wheelR: R });
  for (const x of [1, -1]) {
    s.put(c.main, new RoundedBoxGeometry(0.36, 0.08, 1.05, 2, 0.035), [x * 0.8, 1.0, 1.15]).put(c.main, new RoundedBoxGeometry(0.36, 0.3, 0.08, 2, 0.035), [x * 0.8, 0.86, 0.64], [0.35, 0, 0]);
    s.put(c.main, new RoundedBoxGeometry(0.34, 0.5, 1.1, 2, 0.05), [x * 0.7, 1.02, -1.18]).put("#16181d", new THREE.CylinderGeometry(R + 0.07, R + 0.07, 0.36, 22), [x * 0.72, R, -1.15], [0, 0, Math.PI / 2]);
    s.box(c.accent, [x * (w / 2 + 0.004), 0.95, -0.15], [0.02, 0.1, 1.3]).box(c.tail, [x * 0.68, 1.0, -1.74], [0.12, 0.12, 0.04]);
  }
  for (let i = 0; i < 7; i++) s.box("#15171c", [(i - 3) * 0.085, 0.86, 1.655], [0.042, 0.34, 0.03]);
  lamps(s, c, 0.46, 0.9, 1.66, 0.115);
  s.put(c.dark, new RoundedBoxGeometry(1.7, 0.13, 0.14, 2, 0.04), [0, 0.52, 1.78]);
  s.put("#1b1b1f", new THREE.TorusGeometry(0.31, 0.12, 8, 18), [0, 0.98, -1.82]).put(c.accent, new THREE.CylinderGeometry(0.2, 0.2, 0.12, 16), [0, 0.98, -1.82], [Math.PI / 2, 0, 0]);
  s.put(c.trim, taper([[-0.62, 1.05, -0.98], [-0.62, 1.35, -0.98], [-0.53, 1.56, -0.98], [0, 1.62, -0.98], [0.53, 1.56, -0.98], [0.62, 1.35, -0.98], [0.62, 1.05, -0.98]], () => 0.04, 24, 8)); // roll bar
  for (const [x, y, z, r] of [[-0.3, 1.2, -1.3, 0.2], [0.18, 1.2, -1.36, -0.3], [-0.05, 1.42, -1.3, 1.4]]) s.put("#c9a873", new THREE.CapsuleGeometry(0.16, 0.32, 3, 10), [x, y, z], [Math.PI / 2, 0, r]);
  for (let i = 0; i < 9; i++) s.ball("#7fb63a", [0.42 + (i % 3) * 0.07, 1.16 + Math.floor(i / 3) * 0.11, -1.25 - (i % 2) * 0.09], [0.045, 0.13, 0.05], [0.4, 0, ((i % 3) - 1) * 0.35], 8);
  return { group: s.build(), mount: new THREE.Vector3(0, 1.32, -0.3), wheels: [[0.76, 1.12], [-0.76, 1.12], [0.76, -1.15], [-0.76, -1.15]], wheelR: R, length: 3.55 };
}

function bodyTaxi(c: Palette): BodyResult {
  // the little yellow taxi: always yellow, the paint colours the stripe
  const s = new Sculpt(0.3), w = 1.62, R = 0.37, yellow = s.mat("#ffc814"), black = "#23262e";
  s.put(yellow, hull([[-1.72, 0.32], [-1.78, 0.75], [-1.68, 1.0], [-0.9, 1.06], [-0.88, 0.48], [0.6, 0.48], [0.66, 1.04], [1.4, 0.9], [1.76, 0.68], [1.76, 0.32]], w));
  cockpit(s, { ...c, main: yellow }, { w, from: -0.9, to: 0.68, floor: 0.52, belt: 1.02, arches: [1.14, -1.16], wheelR: R });
  const checks = canvasTex(256, 32, (ctx) => {
    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = (i + (i >> 4)) % 2 ? "#15171c" : "#ffffff";
      ctx.fillRect((i % 16) * 16, (i >> 4) * 16, 16, 16);
    }
  });
  for (const x of [1, -1]) {
    s.put(s.mat("#ffffff", { map: checks }), new THREE.PlaneGeometry(1.45, 0.15), [x * (w / 2 + 0.014), 0.84, -0.12], [0, (x * Math.PI) / 2, 0]).box(c.accent, [x * (w / 2 + 0.006), 0.66, -0.02], [0.02, 0.07, 1.35]);
    s.put(c.light, new RoundedBoxGeometry(0.36, 0.17, 0.08, 2, 0.035), [x * 0.54, 0.7, 1.78]).put(c.tail, new RoundedBoxGeometry(0.2, 0.26, 0.06, 2, 0.025), [x * 0.66, 0.82, -1.79], [0.1, 0, 0]);
  }
  s.put(black, new RoundedBoxGeometry(0.6, 0.12, 0.06, 2, 0.025), [0, 0.68, 1.8]);
  for (const z of [1.76, -1.8]) s.put(black, new RoundedBoxGeometry(w + 0.06, 0.17, 0.16, 2, 0.06), [0, 0.4, z]);
  s.box("#ffffff", [0, 0.6, -1.815], [0.42, 0.16, 0.03]);
  const sign = canvasTex(256, 96, (ctx) => {
    ctx.fillStyle = "#fffdf0";
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = "#15171c";
    ctx.font = "bold 70px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TAXI", 128, 52);
  });
  s.box(s.mat("#ffffff", { map: sign, emissive: "#ffffff", emissiveMap: sign, emissiveIntensity: 0.6 }), [0, 1.19, -1.3], [0.68, 0.24, 0.2]);
  return { group: s.build(), mount: new THREE.Vector3(0, 1.2, -0.28), wheels: [[0.74, 1.14], [-0.74, 1.14], [0.74, -1.16], [-0.74, -1.16]], wheelR: R, length: 3.65 };
}

/** The painted boards of a chiva: bands, diamonds and suns. */
const chivaBoard = (w: number, title?: string) =>
  canvasTex(w, 128, (ctx) => {
    const cols = ["#e23b3b", "#ffd23f", "#1f8fd0", "#3fae5a", "#ff8a1f", "#8a4fc8"];
    ctx.fillStyle = "#e23b3b";
    ctx.fillRect(0, 0, w, 128);
    const band = (y: number, h: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(0, y, w, h);
    };
    band(0, 12, "#ffd23f"), band(12, 10, "#1f5fc0"), band(106, 10, "#1f5fc0"), band(116, 12, "#ffd23f");
    for (let i = 0; i * 64 < w; i++) {
      const x = i * 64 + 32;
      [36, 27, 16, 7].forEach((q, k) => {
        ctx.fillStyle = ["#fff6e0", cols[(i + 2) % 6], "#ffd23f", "#e23b3b"][k];
        ctx.beginPath();
        if (i % 2 || k > 1) ctx.arc(x, 64, q * 0.95, 0, 7);
        else {
          ctx.moveTo(x, 64 - q);
          ctx.lineTo(x + q * 0.85, 64);
          ctx.lineTo(x, 64 + q);
          ctx.lineTo(x - q * 0.85, 64);
        }
        ctx.fill();
      });
    }
    if (title) {
      ctx.fillStyle = "#1f3f9a";
      ctx.fillRect(18, 30, w - 36, 68);
      ctx.fillStyle = "#ffd23f";
      ctx.font = "italic bold 46px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(title, w / 2, 66);
    }
  });

function bodyChiva(c: Palette): BodyResult {
  // the party bus of the mountain villages: painted wood, open rows, a full roof; the driver sits up front in the open
  const s = new Sculpt(0.55), w = 1.8, R = 0.46, wood = "#b5743a", dark = "#8a5a2b";
  s.put(c.main, hull([[0.35, 0.5], [0.35, 0.95], [1.55, 0.95], [1.6, 1.4], [2.35, 1.32], [2.5, 1.2], [2.5, 0.5]], w * 0.86));
  cockpit(s, c, { w: w * 0.98, from: 0.42, to: 1.62, floor: 0.92, belt: 1.36, arches: [], wheelR: R });
  s.put(c.chrome, new RoundedBoxGeometry(0.85, 0.5, 0.06, 2, 0.025), [0, 0.92, 2.55]);
  for (let i = 0; i < 6; i++) s.box("#15171c", [0, 0.74 + i * 0.072, 2.585], [0.72, 0.026, 0.02]);
  lamps(s, c, 0.62, 0.95, 2.55, 0.12);
  s.put(c.chrome, new RoundedBoxGeometry(w + 0.1, 0.14, 0.14, 2, 0.05), [0, 0.52, 2.62]);
  const side = s.mat("#ffffff", { map: chivaBoard(512) }), back = s.mat("#ffffff", { map: chivaBoard(256, "La Chiva") });
  s.box(dark, [0, 0.56, -1.05], [w, 0.12, 2.8]);
  for (const x of [1, -1]) {
    s.put(c.main, new RoundedBoxGeometry(0.4, 0.1, 1.15, 2, 0.045), [x * 0.78, R + 0.55, 1.85]);
    s.box(wood, [x * (w / 2 - 0.05), 0.92, -1.05], [0.08, 0.66, 2.8]).put(side, new THREE.PlaneGeometry(2.8, 0.62), [x * (w / 2), 0.92, -1.05], [0, (x * Math.PI) / 2, 0]);
    for (let i = 0; i < 5; i++) s.box(["#ffd23f", "#1f8fd0", "#3fae5a", "#ff8a1f", "#8a4fc8"][i], [x * (w / 2 - 0.05), 1.48, 0.3 - i * 0.675], [0.08, 0.52, 0.08]);
    s.put("#16181d", new THREE.CylinderGeometry(R + 0.07, R + 0.07, 0.34, 22), [x * 0.75, R, -1.5], [0, 0, Math.PI / 2]).box(c.tail, [x * 0.78, 0.62, -2.47], [0.16, 0.12, 0.05]);
  }
  s.box(wood, [0, 0.92, -2.42], [w - 0.02, 0.66, 0.08]).put(back, new THREE.PlaneGeometry(w - 0.04, 0.62), [0, 0.92, -2.465], [0, Math.PI, 0]);
  for (let i = 0; i < 4; i++) s.box(dark, [0, 1.12, -0.1 - i * 0.68], [w - 0.2, 0.09, 0.3]).box(wood, [0, 1.32, -0.26 - i * 0.68], [w - 0.2, 0.34, 0.06]);
  s.put(c.accent, new RoundedBoxGeometry(w + 0.12, 0.1, 2.95, 2, 0.045), [0, 1.78, -1.05]);
  // the roof load: sacks, plantain, a basket with a hen
  for (const [x, z, r] of [[-0.5, -1.9, 0.2], [0.05, -2.0, -0.3], [-0.4, -1.45, 1.2]]) s.put("#c9a873", new THREE.CapsuleGeometry(0.15, 0.32, 3, 10), [x, 1.96, z], [Math.PI / 2, 0, r]);
  for (let i = 0; i < 9; i++) s.ball("#8cc03f", [0.45 + (i % 3) * 0.08, 1.93 + Math.floor(i / 3) * 0.07, -1.35 - (i % 2) * 0.1], [0.05, 0.05, 0.16], [0, ((i % 3) - 1) * 0.3, 0], 8);
  s.put("#a8713a", new THREE.CylinderGeometry(0.2, 0.16, 0.16, 12), [0.58, 1.9, -2.05]).ball("#ffffff", [0.58, 2.03, -2.05], [0.12, 0.11, 0.15]);
  s.ball("#ffffff", [0.58, 2.15, -1.95], [0.06, 0.07, 0.06], undefined, 8).ball("#e23b3b", [0.58, 2.22, -1.95], [0.015, 0.035, 0.04], undefined, 6);
  return { group: s.build(), mount: new THREE.Vector3(0, 1.66, 0.82), wheels: [[0.78, 1.85], [-0.78, 1.85], [0.78, -1.5], [-0.78, -1.5]], wheelR: R, length: 5.1 };
}

function bodyDN(c: Palette): BodyResult {
  // the Dream Nexus prototype: a low wedge with neon edges, covered wheels and two jets
  const s = new Sculpt(0.22), R = 0.41;
  const neon = s.mat("#5fe4ff", { emissive: "#24c4ff", emissiveIntensity: 1.6 }), black = "#171a24";
  s.put(c.main, hull([[-1.95, 0.4], [-1.95, 0.86], [-0.85, 1.0], [-0.8, 0.5], [0.45, 0.5], [0.55, 0.96], [1.2, 0.76], [2.1, 0.44], [2.1, 0.3], [-1.7, 0.3]], 1.05));
  s.put(c.accent, hull([[0.55, 0.92], [0.55, 0.99], [1.22, 0.79], [2.14, 0.46], [2.14, 0.42]], 0.26));
  s.box(black, [0, 0.27, 0], [1.75, 0.08, 3.7]).put(black, new RoundedBoxGeometry(1.95, 0.09, 0.5, 2, 0.04), [0, 0.3, 2.1]).box(neon, [0, 0.35, 2.36], [1.7, 0.035, 0.03]);
  for (const x of [1, -1]) {
    s.put(c.main, new RoundedBoxGeometry(0.3, 0.36, 1.5, 2, 0.1), [x * 0.62, 0.62, -0.1]).box(neon, [x * 0.92, 0.33, 0], [0.04, 0.045, 1.4]).box(neon, [x * 0.785, 0.68, -0.1], [0.02, 0.05, 1.1]);
    for (const z of [1.3, -1.3]) s.put(c.main, new RoundedBoxGeometry(0.42, 0.13, 1.08, 2, 0.06), [x * 0.88, R * 2 + 0.1, z], [z > 0 ? 0.1 : -0.06, 0, 0]);
    s.put(c.light, new RoundedBoxGeometry(0.3, 0.07, 0.06, 2, 0.025), [x * 0.36, 0.6, 1.86], [0.4, 0, x * -0.15]);
    s.put(black, new THREE.CylinderGeometry(0.2, 0.17, 0.3, 20), [x * 0.3, 0.62, -2.0], [Math.PI / 2, 0, 0]).put(neon, new THREE.CylinderGeometry(0.14, 0.14, 0.02, 20), [x * 0.3, 0.62, -2.16], [Math.PI / 2, 0, 0]);
    s.box(black, [x * 0.72, 1.1, -1.8], [0.05, 0.44, 0.3], [-0.2, 0, 0]);
  }
  s.put(c.accent, new RoundedBoxGeometry(1.95, 0.07, 0.42, 2, 0.03), [0, 1.33, -1.88], [-0.1, 0, 0]).box(c.tail, [0, 1.33, -2.1], [1.7, 0.05, 0.03]);
  s.put("#23283a", new RoundedBoxGeometry(0.66, 0.75, 0.16, 2, 0.07), [0, 0.86, -0.72], [-0.16, 0, 0]);
  s.box(s.mat("#5fd8ff", { roughness: 0.08, transparent: true, opacity: 0.45 }), [0, 1.06, 0.55], [0.85, 0.22, 0.02], [-0.6, 0, 0]);
  const logo = canvasTex(128, 64, (ctx) => {
    ctx.fillStyle = "#171a24";
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = "#5fd8ff";
    ctx.font = "bold 46px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("DN", 64, 35);
  });
  const badge = s.mat("#ffffff", { map: logo, emissive: "#ffffff", emissiveMap: logo, emissiveIntensity: 0.9 });
  s.put(badge, new THREE.PlaneGeometry(0.5, 0.25), [0, 0.99, -1.35], [-Math.PI / 2 - 0.1, 0, Math.PI]);
  return { group: s.build(), mount: new THREE.Vector3(0, 1.17, -0.34), wheels: [[0.88, 1.3], [-0.88, 1.3], [0.88, -1.3], [-0.88, -1.3]], wheelR: R, length: 4.2 };
}

const BODIES: Record<CarId, (c: Palette) => BodyResult> = {
  rally7: bodyRally7,
  cuatro: bodyCuatro,
  willys: bodyWillys,
  taxi: bodyTaxi,
  chiva: bodyChiva,
  dn: bodyDN,
};

const armGeo = new THREE.CylinderGeometry(0.065, 0.055, 1, 8);
armGeo.translate(0, 0.5, 0);

/* ---------------- assemble ---------------- */

let blobTex: THREE.Texture | null = null;
/** Round, soft-edged shadow under a kart. */
function softBlob() {
  return (blobTex ??= canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, "#fff");
    g.addColorStop(1, "#000");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }));
}

export function buildVehicle(carId: CarId = "rally7", paintId: PaintId = "dn", driverId: DriverId = "pixel"): CarRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const c = palette(paintId);
  const b = (BODIES[carId] ?? bodyRally7)(c);
  body.add(b.group);

  const d = (DRIVER_BUILDERS[driverId] ?? DRIVER_BUILDERS.pixel)();
  d.group.position.copy(b.mount);
  body.add(d.group);
  d.wobble.forEach((w) => (w.userData.baseX = w.rotation.x));

  // white cartoon gloves: on the wheel, in the air, or throwing
  const glove = mat("#ffffff");
  const hands = [1, -1].map((side) => {
    const h = mesh(new THREE.SphereGeometry(0.115, 12, 9), glove, false);
    h.userData.base = new THREE.Vector3(side * 0.25, -0.02, 0.47);
    h.position.copy(h.userData.base);
    d.group.add(h);
    return h as THREE.Object3D;
  });
  // a racing suit in the kart's colour, and arms that reach for the gloves
  const suit = mesh(new THREE.CapsuleGeometry(0.24, 0.16, 4, 12), c.main);
  suit.position.y = -0.24;
  suit.scale.z = 0.8;
  d.group.add(suit);
  const skin = mat(ARM_COLOR[driverId] ?? "#fbfbfb");
  const arms = [1, -1].map((side) => {
    const arm = mesh(armGeo, skin, false);
    arm.position.set(side * 0.22, -0.1, 0.06);
    arm.userData.outline = true; // stretched every frame, an outline would stretch with it
    d.group.add(arm);
    return arm;
  });
  // the steering wheel stays with the car while the driver moves
  const column = new THREE.Group();
  column.position.copy(b.mount).add(new THREE.Vector3(0, -0.06, 0.5));
  column.rotation.x = -0.45;
  const wheel = new Sculpt(0.5).put("#1d1f26", new THREE.TorusGeometry(0.25, 0.032, 6, 18)).box("#1d1f26", [0, 0, 0], [0.46, 0.05, 0.02]);
  const steering = wheel.put(c.accent, new THREE.CylinderGeometry(0.07, 0.07, 0.04, 14), [0, 0, 0], [Math.PI / 2, 0, 0]).build(new THREE.Group(), false);
  column.add(steering);
  body.add(column);
  const eyeList: THREE.Object3D[] = [];
  d.group.traverse((o) => o.name === "eye" && eyeList.push(o));
  // dizzy stars
  const stars = new THREE.Group();
  const starMat = new THREE.MeshBasicMaterial({ color: "#ffd23f" });
  for (let i = 0; i < 3; i++) {
    const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), starMat);
    const a = (i / 3) * Math.PI * 2;
    st.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55);
    st.scale.set(1, 1.5, 1);
    stars.add(st);
  }
  stars.position.y = 1.0;
  stars.visible = false;
  d.group.add(stars);

  // wheels
  const tyre = mat("#1b1b1f", { roughness: 0.9 });
  const rim = c.accent;
  const wheelGeo = new THREE.CylinderGeometry(b.wheelR, b.wheelR, 0.34, 16);
  const rimGeo = new THREE.CylinderGeometry(b.wheelR * 0.57, b.wheelR * 0.57, 0.36, 8);
  const wheels: THREE.Object3D[] = [];
  const frontWheels: THREE.Object3D[] = [];
  b.wheels.forEach(([x, z], i) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, b.wheelR, z);
    const spin = new THREE.Group();
    const w = mesh(wheelGeo, tyre);
    w.rotation.z = Math.PI / 2;
    const r = mesh(rimGeo, rim, false);
    r.rotation.z = Math.PI / 2;
    spin.add(w, r);
    pivot.add(spin);
    root.add(pivot);
    wheels.push(spin);
    if (i < 2) frontWheels.push(pivot);
  });

  // nitro flames
  const flames = new THREE.Group();
  const flameMat = new THREE.MeshBasicMaterial({ color: "#ffb03a", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flameCore = new THREE.MeshBasicMaterial({ color: "#5fd8ff", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  [-0.45, 0.45].forEach((x) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.4, 10), flameMat);
    f.rotation.x = -Math.PI / 2;
    f.position.set(x, 0.42, -b.length / 2 - 0.7);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.8, 8), flameCore);
    core.rotation.x = -Math.PI / 2;
    core.position.set(x, 0.42, -b.length / 2 - 0.4);
    flames.add(f, core);
  });
  flames.visible = false;
  body.add(flames);

  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 24, 16),
    toonMat({ color: "#5fd8ff", emissive: "#24A0CE", emissiveIntensity: 0.6, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
  );
  shield.scale.set(0.85, 0.62, (b.length / 3.9) * 1.05);
  shield.position.y = 0.8;
  shield.visible = false;
  root.add(shield);

  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, b.length + 0.5),
    new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: look.rich ? 0.45 : 0.25, depthWrite: false, alphaMap: look.rich ? softBlob() : null }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  blob.name = "blob";
  root.add(blob);

  addOutline(root, 0.05);
  const anim: RigAnim = {
    prevSpeed: 0, pitch: 0, steer: 0, drift: 0, squash: 0, kick: 0, cheer: 0, dizzy: 0,
    wasAir: false, wasDizzy: false, wasNitro: false, driverY: d.group.position.y, seed: Math.random() * 10,
    sad: 0, look: 0, roll: 0, rollV: 0,
  };
  return { root, body, wheels, frontWheels, wobble: d.wobble, driver: d.group, steering, hands, arms, eyes: eyeList, driverId, stars, anim, flames, shield, length: b.length };
}
