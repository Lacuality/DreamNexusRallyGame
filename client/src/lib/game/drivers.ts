import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { seeded, tex } from "./caribe";
import { Sculpt, taper } from "./sculpt";
import { toonMat } from "./toon";
import type { DriverId } from "./garage";

/**
 * The drivers, head to waist, looking down +z. The neck is at y = 0; the kart adds the suit, arms and gloves.
 * You race behind them, so every one of them must also be recognisable from the back.
 */
interface DriverResult {
  group: THREE.Group;
  wobble: THREE.Object3D[]; // ears / crests that flap with speed
}
type V3 = [number, number, number];

/** Cartoon eyes. `out` turns them to the sides, for animals with eyes on the side of the head. */
function eyes(g: THREE.Group, x: number, y: number, z: number, r: number, iris: string, out = 0.16) {
  // the front of the ball is a quarter of the way round the picture
  const map = tex(512, 256, (c) => {
    const disc = (color: string, rad: number, dx = 0, dy = 0) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(128 + dx, 128 + dy, rad, 0, 7);
      c.fill();
    };
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 512, 256);
    disc("#17110d", 58);
    disc(iris, 50);
    disc("#0b0908", 33);
    disc("#ffffff", 15, -17, -20);
    disc("#ffffff", 7, 17, 17);
  });
  const m = toonMat({ color: "#ffffff", map, roughness: 0.15 });
  for (const side of [1, -1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m);
    e.name = "eye";
    e.position.set(side * x, y, z);
    e.rotation.y = side * out;
    g.add(e);
  }
}

/** A part that flaps on its own, hinged at `at`. */
function flap(g: THREE.Group, at: V3, draw: (s: Sculpt) => void, rotZ = 0) {
  const s = new Sculpt();
  draw(s);
  const p = s.build();
  p.position.set(...at);
  p.rotation.z = rotZ;
  g.add(p);
  return p;
}

const smile = (w: number, y: number, z: number, drop = 0.045) =>
  taper([[-w, y, z - w * 0.45], [-w * 0.5, y - drop * 0.8, z], [0, y - drop, z + 0.012], [w * 0.5, y - drop * 0.8, z], [w, y, z - w * 0.45]], () => 0.011, 16, 6);

function pixel(): DriverResult {
  const s = new Sculpt(), g = new THREE.Group(), fur = "#fbf8f4", pink = "#ff9db4";
  s.ball(fur, [0, 0.31, 0], [0.35, 0.33, 0.33], undefined, 22).pair(fur, [0.13, 0.19, 0.24], [0.14, 0.11, 0.12]);
  s.ball(pink, [0, 0.27, 0.355], [0.045, 0.034, 0.03]).box("#ffffff", [0, 0.125, 0.33], [0.075, 0.07, 0.02]);
  s.pair("#ffc9d5", [0.24, 0.24, 0.22], [0.06, 0.045, 0.03], [0, 0.6, 0]);
  // racing goggles pushed up on the forehead
  s.put("#12222e", new THREE.TorusGeometry(0.335, 0.032, 8, 32), [0, 0.47, -0.02], [Math.PI / 2 - 0.35, 0, 0]);
  s.pair("#12222e", [0.13, 0.555, 0.22], [0.125, 0.09, 0.06], [-0.6, 0.35, 0]);
  s.pair(s.mat("#35c3f3", { roughness: 0.1, emissive: "#0c4a66", emissiveIntensity: 0.4 }), [0.135, 0.572, 0.25], [0.098, 0.066, 0.05], [-0.6, 0.35, 0]);
  s.ball(fur, [0, -0.38, -0.3], [0.11, 0.11, 0.11]);
  s.build(g);
  eyes(g, 0.135, 0.36, 0.255, 0.088, "#2a86c8");
  const wobble = [1, -1].map((x) =>
    flap(g, [x * 0.13, 0.57, -0.06], (e) => {
      e.put(fur, taper([[0, 0, 0], [x * 0.03, 0.28, 0], [x * 0.09, 0.62, -0.05]], (t) => 0.055 + Math.sin(t * Math.PI * 0.86 + 0.25) * 0.055, 14, 12).scale(1, 1, 0.6));
      e.ball(fur, [x * 0.09, 0.615, -0.03], [0.07, 0.05, 0.04]);
      e.put(pink, taper([[0, 0.08, 0.035], [x * 0.03, 0.3, 0.04], [x * 0.08, 0.55, 0.005]], (t) => 0.02 + Math.sin(t * Math.PI) * 0.04, 12, 10));
    }, -x * 0.1),
  );
  return { group: g, wobble };
}

function chiguiro(): DriverResult {
  // the most relaxed animal in the world: a long, square nose, sleepy eyes, and an orange on its head
  const s = new Sculpt(0.95), g = new THREE.Group(), fur = "#9a6238", dark = "#6d4224", light = "#b67a4a";
  s.ball(fur, [0, 0.35, -0.05], [0.27, 0.27, 0.3]);
  s.put(fur, new RoundedBoxGeometry(0.4, 0.36, 0.46, 3, 0.15), [0, 0.3, 0.2], [0.1, 0, 0]);
  s.put(light, new RoundedBoxGeometry(0.385, 0.3, 0.18, 3, 0.085), [0, 0.265, 0.4], [0.1, 0, 0]);
  s.put("#2c1a10", new RoundedBoxGeometry(0.2, 0.085, 0.07, 3, 0.034), [0, 0.375, 0.475], [-0.2, 0, 0]);
  s.box("#2c1a10", [0, 0.27, 0.492], [0.012, 0.12, 0.012]).put("#2c1a10", smile(0.12, 0.215, 0.49, 0.02));
  s.box("#fff6e2", [0, 0.165, 0.478], [0.075, 0.06, 0.02]);
  s.ball(fur, [0, 0.05, -0.05], [0.25, 0.16, 0.22]);
  s.pair(dark, [0.205, 0.475, 0.105], [0.082, 0.05, 0.085], [0.25, 0.5, -0.12]); // heavy eyelids
  s.ball("#ff8c1a", [0, 0.71, -0.06], [0.115, 0.105, 0.115]).put("#5b3a1c", new THREE.CylinderGeometry(0.01, 0.014, 0.05, 6), [0, 0.825, -0.06]);
  s.ball("#3fa53c", [0.055, 0.84, -0.06], [0.06, 0.012, 0.03], [0, 0.3, 0.35], 10);
  s.build(g);
  eyes(g, 0.195, 0.445, 0.11, 0.07, "#2b1a0f", 0.5);
  const wobble = [1, -1].map((x) => flap(g, [x * 0.19, 0.55, -0.17], (e) => e.ball(dark, [0, 0.05, 0], [0.068, 0.08, 0.035]).ball("#c98d62", [0, 0.05, 0.02], [0.042, 0.052, 0.024]), -x * 0.45));
  return { group: g, wobble };
}

function tucan(): DriverResult {
  const s = new Sculpt(0.6), g = new THREE.Group(), black = "#16181f";
  s.ball(black, [0, 0.34, -0.03], [0.29, 0.31, 0.3], undefined, 22).ball(black, [0, 0.03, -0.06], [0.27, 0.26, 0.24]);
  s.ball("#ffe14d", [0, 0.17, 0.1], [0.235, 0.24, 0.2]).ball("#e4322b", [0, -0.06, 0.12], [0.2, 0.05, 0.15]);
  // the beak: bigger than the head, and every colour
  const beak = (c: string, y: number, r: number, from: number, to: number) => {
    const pts = [0, 0.25, 0.5, 0.75, 1].map((k): V3 => {
      const t = from + (to - from) * k;
      return [0, y - 0.24 * t * t + 0.05 * t, 0.17 + t * 0.7];
    });
    s.put(c, taper(pts, (k) => r * Math.pow(Math.max(0, 1 - Math.pow(from + (to - from) * k, 2.6)), 0.55), 12, 16));
  };
  beak("#a5d63a", 0.39, 0.155, 0, 0.3);
  beak("#ffd21f", 0.39, 0.155, 0.28, 0.62);
  beak("#ff8a1f", 0.39, 0.155, 0.6, 0.88);
  beak("#d92a2a", 0.39, 0.155, 0.86, 1);
  beak("#ff8a1f", 0.315, 0.105, 0, 0.86);
  s.pair("#2fc1ee", [0.165, 0.45, 0.13], [0.115, 0.125, 0.1], [0, 0.4, 0]);
  s.put("#e4322b", taper([[0, -0.3, -0.24], [0, -0.32, -0.42]], () => 0.08, 4, 10)).put(black, taper([[0, -0.3, -0.28], [0, -0.22, -0.5], [0, -0.05, -0.72]], (t) => 0.1 + t * 0.03, 8, 10));
  s.build(g);
  eyes(g, 0.19, 0.46, 0.18, 0.074, "#7a4a12", 0.55);
  const crest = flap(g, [0, 0.6, -0.1], (e) => [-1, 0, 1].forEach((k) => e.put(black, taper([[k * 0.03, 0, 0], [k * 0.07, 0.12, -0.05], [k * 0.12, 0.2, -0.16]], (t) => 0.045 * (1 - t), 8, 8))));
  return { group: g, wobble: [crest] };
}

function rana(): DriverResult {
  // golden poison frog: all mouth and eyes
  const s = new Sculpt(0.28), g = new THREE.Group(), gold = s.mat("#ffc400", { emissive: "#a86a00", emissiveIntensity: 0.25 }), pale = "#ffe88a";
  s.ball(gold, [0, 0.27, -0.02], [0.4, 0.235, 0.34], undefined, 26).ball(pale, [0, 0.165, 0.03], [0.375, 0.15, 0.315], undefined, 24);
  s.ball(gold, [0, 0.02, -0.06], [0.27, 0.2, 0.22]).ball(pale, [0, 0.03, 0.08], [0.2, 0.13, 0.15]);
  s.pair(gold, [0.215, 0.44, 0.06], [0.15, 0.15, 0.14]);
  // the grin follows the face all the way round
  const lip: V3[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14 - 0.5) * 2.7;
    lip.push([Math.sin(a) * 0.392, 0.205 + Math.pow(Math.abs(a) / 1.35, 2.2) * 0.06, Math.cos(a) * 0.335 + 0.012]);
  }
  s.put("#3a2205", taper(lip, () => 0.013, 40, 6));
  s.pair("#3a2205", [0.04, 0.33, 0.305], [0.014, 0.01, 0.01], undefined, 8).pair("#ff9b57", [0.29, 0.25, 0.2], [0.055, 0.035, 0.03], [0, 0.95, 0]);
  s.pair("#2a1a08", [0.13, 0.47, -0.16], [0.05, 0.02, 0.06], [-0.5, 0, -0.4], 10).ball("#2a1a08", [0, 0.44, -0.24], [0.05, 0.05, 0.025], [0.7, 0, 0], 10);
  s.build(g);
  eyes(g, 0.225, 0.465, 0.115, 0.115, "#d1361f");
  return { group: g, wobble: [] };
}

function oso(): DriverResult {
  // spectacled bear: the cream rings that give it its name run down to the chest
  const s = new Sculpt(0.95), g = new THREE.Group(), fur = "#2b2422", cream = "#f3dcae";
  s.ball(fur, [0, 0.33, -0.02], [0.36, 0.33, 0.32], undefined, 22).pair(fur, [0.22, 0.2, 0.05], [0.16, 0.15, 0.18]);
  s.pair(cream, [0.145, 0.41, 0.185], [0.135, 0.145, 0.13], [0, 0.25, 0.25]).pair(cream, [0.17, 0.25, 0.21], [0.075, 0.11, 0.08], [0, 0.3, 0.4]);
  s.ball(cream, [0, 0.235, 0.29], [0.155, 0.125, 0.16]).ball(cream, [0, 0.02, 0.13], [0.17, 0.14, 0.13]);
  s.ball("#120d0c", [0, 0.305, 0.425], [0.066, 0.046, 0.045]).box("#120d0c", [0, 0.24, 0.447], [0.012, 0.08, 0.012]).put("#120d0c", smile(0.075, 0.215, 0.425));
  s.pair(fur, [0.13, 0.555, 0.2], [0.075, 0.02, 0.03], [0.4, 0, -0.18], 10);
  s.build(g);
  eyes(g, 0.135, 0.415, 0.262, 0.072, "#6b3d17");
  const wobble = [1, -1].map((x) => flap(g, [x * 0.25, 0.56, -0.06], (e) => e.ball(fur, [0, 0.03, 0], [0.115, 0.115, 0.07]).ball("#8a6a50", [0, 0.03, 0.045], [0.068, 0.068, 0.035]), -x * 0.3));
  return { group: g, wobble };
}

/** Jaguar fur: rosettes, broken rings with a dot inside. */
const rosettes = (seed: number, face: boolean) =>
  tex(512, 256, (c) => {
    const rnd = seeded(seed);
    c.fillStyle = "#f0a736";
    c.fillRect(0, 0, 512, 256);
    c.lineCap = "round";
    for (let row = 0; row < 5; row++)
      for (let k = 0; k < 11; k++) {
        const x = (k + (row % 2) / 2 + (rnd() - 0.5) * 0.3) * 46.5, y = 34 + row * 44 + (rnd() - 0.5) * 12, r = 12 + rnd() * 4;
        if (face && Math.hypot(x - 128, (y - 140) * 1.1) < 74) continue; // a clean face
        c.strokeStyle = "#3a200c";
        c.lineWidth = 8;
        for (let q = 0; q < 3; q++) {
          c.beginPath();
          c.arc(x, y, r, q * 2.1, q * 2.1 + 1.5 + rnd() * 0.4);
          c.stroke();
        }
        c.fillStyle = "#b86a1c";
        c.beginPath();
        c.arc(x, y, 6, 0, 7);
        c.fill();
      }
  });

function jaguar(): DriverResult {
  const s = new Sculpt(0.9), g = new THREE.Group(), gold = "#f0a736", white = "#fff3dd", dark = "#2b1708";
  s.ball(s.mat("#ffffff", { map: rosettes(5, true) }), [0, 0.32, -0.02], [0.345, 0.31, 0.32], undefined, 28).pair(gold, [0.2, 0.2, 0.12], [0.13, 0.11, 0.12]);
  s.ball(gold, [0, 0.33, 0.24], [0.085, 0.13, 0.12], [-0.5, 0, 0]);
  s.pair(white, [0.075, 0.2, 0.3], [0.1, 0.082, 0.1]).ball(white, [0, 0.12, 0.25], [0.1, 0.06, 0.1]).pair(white, [0.15, 0.475, 0.235], [0.06, 0.03, 0.03], [0, 0.4, -0.3], 10);
  s.ball("#d8606e", [0, 0.272, 0.375], [0.052, 0.034, 0.034]).box(dark, [0, 0.215, 0.39], [0.011, 0.08, 0.012]).put(dark, smile(0.085, 0.185, 0.385, 0.03));
  [0.105, 0.14].forEach((x, i) => s.pair(dark, [x, 0.215 - i * 0.035, 0.378 - i * 0.012], [0.009, 0.009, 0.009], undefined, 6));
  for (const x of [0.05, -0.05]) s.put(white, new THREE.ConeGeometry(0.017, 0.05, 6), [x, 0.13, 0.375], [Math.PI, 0, 0]);
  s.pair(dark, [0.075, 0.37, 0.265], [0.015, 0.06, 0.02], [0, 0, 0.5], 8);
  s.ball(white, [0, 0.0, 0.1], [0.17, 0.13, 0.13]);
  s.put(s.mat("#ffffff", { map: rosettes(9, false) }), taper([[0.05, -0.38, -0.28], [0.12, -0.3, -0.5], [0.3, 0.02, -0.6], [0.42, 0.3, -0.5]], () => 0.062, 18, 10)).ball(dark, [0.42, 0.31, -0.5], [0.075, 0.09, 0.075]);
  s.build(g);
  eyes(g, 0.145, 0.375, 0.235, 0.08, "#8fc03a");
  // the backs of a jaguar's ears are black with a white spot
  const wobble = [1, -1].map((x) => flap(g, [x * 0.225, 0.55, -0.06], (e) => e.ball(dark, [0, 0.05, 0], [0.095, 0.105, 0.045]).ball("#ffd9b0", [0, 0.045, 0.03], [0.062, 0.072, 0.03]).ball(white, [0, 0.06, -0.035], [0.035, 0.03, 0.02], undefined, 8), -x * 0.35));
  return { group: g, wobble };
}

function condor(): DriverResult {
  const s = new Sculpt(0.8), g = new THREE.Group(), black = "#17171c", skin = "#a8574c", white = "#ffffff", ivory = "#f1e3bd";
  s.ball(black, [0, -0.1, -0.05], [0.31, 0.27, 0.26]);
  s.put(skin, taper([[0, 0.0, -0.03], [0, 0.2, -0.03], [0, 0.42, 0.02]], (t) => 0.13 + t * 0.02, 8, 12)).ball(skin, [0, 0.45, 0.02], [0.185, 0.18, 0.22]);
  // the white feather collar
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    s.ball(white, [Math.sin(a) * 0.21, 0.12 + (i % 2) * 0.035, Math.cos(a) * 0.19 - 0.02], [0.1, 0.085, 0.1], undefined, 9);
  }
  // hooked beak
  s.put(ivory, taper([[0, 0.44, 0.17], [0, 0.45, 0.3], [0, 0.41, 0.4], [0, 0.32, 0.425]], (t) => 0.085 * (1 - t * t * 0.85), 12, 12)).ball(ivory, [0, 0.375, 0.24], [0.055, 0.035, 0.1]);
  s.pair("#7a332c", [0.03, 0.47, 0.32], [0.012, 0.01, 0.02], undefined, 6).ball("#8c3b33", [0, 0.31, 0.15], [0.05, 0.09, 0.05]);
  s.pair("#6d2b25", [0.105, 0.555, 0.15], [0.08, 0.025, 0.05], [0.25, 0.5, 0.3], 10); // a stern brow
  s.put(black, taper([[0, -0.32, -0.24], [0, -0.28, -0.45], [0, -0.2, -0.66]], (t) => 0.12 + t * 0.07, 6, 8).scale(1.2, 1, 1));
  s.build(g);
  eyes(g, 0.115, 0.49, 0.155, 0.062, "#c0392b");
  const comb = flap(g, [0, 0.6, 0.1], (e) => e.ball("#7a2a2a", [0, 0.035, 0], [0.032, 0.075, 0.13]).ball("#7a2a2a", [0, 0.07, -0.08], [0.028, 0.05, 0.06]));
  const wings = [-1, 1].map((x) =>
    flap(g, [x * 0.27, 0.0, -0.08], (e) => {
      e.ball(black, [x * 0.24, 0, 0], [0.3, 0.045, 0.16]).ball(white, [x * 0.26, 0.03, 0.01], [0.2, 0.03, 0.085]);
      for (let i = 0; i < 4; i++) e.put(black, taper([[x * 0.4, 0, -0.08 + i * 0.05], [x * (0.62 + i * 0.03), 0.02, -0.16 + i * 0.075]], (t) => 0.035 * (1 - t * 0.6), 4, 6));
    }),
  );
  return { group: g, wobble: [comb, ...wings] };
}

function titi(): DriverResult {
  // cotton-top tamarin: a little face under a huge white mane, a rust-brown back and a very long tail
  const s = new Sculpt(0.95), g = new THREE.Group(), fur = "#3d322c", skin = "#c39a7c", brown = "#93562f", white = "#fffdf6";
  s.ball(fur, [0, 0.33, -0.02], [0.29, 0.285, 0.265]);
  // a monkey's face: a heart shape around the eyes, round muzzle, flat nose, wide smile, ears that stick out
  s.pair(skin, [0.098, 0.385, 0.155], [0.13, 0.135, 0.115], [0, 0.2, 0.15]).ball(skin, [0, 0.23, 0.18], [0.185, 0.13, 0.155]);
  s.pair("#241712", [0.028, 0.29, 0.325], [0.017, 0.012, 0.012], [0, 0, 0.5], 8).ball("#b0856a", [0, 0.315, 0.29], [0.05, 0.04, 0.05]);
  s.put("#4a261b", smile(0.115, 0.215, 0.33, 0.05)).pair("#f08f7c", [0.165, 0.245, 0.25], [0.04, 0.028, 0.02], [0, 0.6, 0], 8);
  s.pair(fur, [0.3, 0.33, -0.03], [0.1, 0.125, 0.05], [0, -0.35, 0]).pair(skin, [0.31, 0.325, 0.0], [0.068, 0.088, 0.045], [0, -0.35, 0]);
  s.pair(fur, [0.1, 0.51, 0.215], [0.07, 0.018, 0.03], [0.3, 0.2, 0.2], 10);
  s.ball(white, [0, 0.0, 0.1], [0.19, 0.15, 0.15]).ball(brown, [0, -0.05, -0.12], [0.28, 0.25, 0.2]);
  s.put(brown, taper([[0, -0.38, -0.26], [-0.1, -0.35, -0.5], [-0.32, -0.05, -0.66], [-0.38, 0.32, -0.56]], (t) => 0.055 + t * 0.01, 20, 9));
  s.put(fur, taper([[-0.38, 0.3, -0.57], [-0.34, 0.5, -0.48], [-0.2, 0.54, -0.42], [-0.15, 0.42, -0.4]], (t) => 0.068 * (1 - t * 0.45), 14, 9));
  s.build(g);
  eyes(g, 0.105, 0.4, 0.222, 0.08, "#7a4a20");
  const mane = flap(g, [0, 0.5, 0.02], (e) => {
    e.ball(white, [0, 0.03, -0.12], [0.235, 0.16, 0.25]).ball(white, [0, -0.14, -0.25], [0.2, 0.22, 0.12]);
    const rnd = seeded(11);
    // tufts fan out from the forehead, over the top and down the neck
    for (let row = 0; row < 6; row++)
      for (let k = -3; k <= 3; k++) {
        const side = (k + (row % 2) * 0.5) * 0.36, back = row * 0.42 - 0.12, len = 0.2 + rnd() * 0.08 + (row < 3 ? 0.07 : 0);
        const dir = new THREE.Vector3(Math.sin(side), Math.cos(side) * Math.cos(back), -Math.cos(side) * Math.sin(back)).normalize();
        const a = new THREE.Vector3(0, -0.03 - row * 0.015, -0.1).addScaledVector(dir, 0.13), b = a.clone().addScaledVector(dir, len);
        const m = a.clone().lerp(b, 0.55);
        b.z -= 0.09;
        b.y -= 0.05;
        e.put(white, taper([a.toArray(), m.toArray(), b.toArray()], (t) => 0.062 * (1 - t * t), 6, 6));
      }
  });
  return { group: g, wobble: [mane] };
}

function nexi(): DriverResult {
  const s = new Sculpt(0.3), g = new THREE.Group(), shell = "#e9f1f7", grey = "#5c6b7a";
  const cyan = s.mat("#7ff0ff", { emissive: "#2ad4ff", emissiveIntensity: 1.8 });
  s.put(shell, new RoundedBoxGeometry(0.66, 0.52, 0.54, 3, 0.17), [0, 0.35, 0]).put("#0d1626", new RoundedBoxGeometry(0.53, 0.36, 0.1, 3, 0.05), [0, 0.35, 0.242]);
  s.put(cyan, smile(0.085, 0.265, 0.298, 0.035)).put(grey, new THREE.CylinderGeometry(0.11, 0.15, 0.14, 14), [0, 0.04, 0]);
  for (const x of [1, -1]) {
    s.put("#24a0ce", new THREE.CylinderGeometry(0.125, 0.125, 0.07, 18), [x * 0.345, 0.35, 0], [0, 0, Math.PI / 2]);
    s.put("#ff5fa2", new THREE.CylinderGeometry(0.07, 0.07, 0.09, 16), [x * 0.35, 0.35, 0], [0, 0, Math.PI / 2]);
  }
  s.put(cyan, new RoundedBoxGeometry(0.34, 0.05, 0.03, 3, 0.014), [0, 0.42, -0.27]).put(cyan, new RoundedBoxGeometry(0.2, 0.05, 0.03, 3, 0.014), [0, 0.32, -0.27]);
  s.ball(shell, [0, -0.1, -0.04], [0.28, 0.2, 0.22]);
  s.build(g);
  for (const x of [0.13, -0.13]) {
    const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.07, 6, 12), cyan);
    e.name = "eye";
    e.position.set(x, 0.39, 0.292);
    g.add(e);
  }
  const antenna = flap(g, [0, 0.6, -0.02], (e) => e.put(grey, new THREE.CylinderGeometry(0.014, 0.02, 0.2, 8), [0, 0.1, 0]).ball(e.mat("#ff5fa2", { emissive: "#ff2a85", emissiveIntensity: 1.5 }), [0, 0.23, 0], [0.058, 0.058, 0.058]));
  return { group: g, wobble: [antenna] };
}

export const DRIVER_BUILDERS: Record<DriverId, () => DriverResult> = { pixel, chiguiro, tucan, rana, oso, jaguar, condor, titi, nexi };

/** Fur, feathers or skin on the arms. */
export const ARM_COLOR: Record<DriverId, string> = {
  pixel: "#fbf8f4", chiguiro: "#9a6238", tucan: "#16181f", rana: "#ffc400", oso: "#2b2422",
  jaguar: "#f0a736", condor: "#17171c", titi: "#fffdf6", nexi: "#5c6b7a",
};
