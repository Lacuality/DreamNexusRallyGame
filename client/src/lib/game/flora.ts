import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { add, buildCaribePalm, mat, palmCrown, seeded, tex, tiledRoof } from "./caribe";

/** New-look scenery for the regions beyond Cartagena: páramo, Guatapé, Tatacoa, Cali and Comuna 13. */

/* ---------- shapes shared with the far-off forests in Terrain.tsx ---------- */

/** Fir branches: tiers of drooping, jagged skirts. */
export function firCrown(tiers: number, points: number, radius: number, height: number) {
  const pos: number[] = [];
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers;
    const r = radius * (1 - k * 0.72), y0 = height * k * 0.82, y1 = y0 + (height / tiers) * 1.75;
    const at = (i: number) => {
      const a = ((i + t * 0.7) / (points * 2)) * Math.PI * 2;
      const out = i % 2 ? r * 0.62 : r * (0.92 + 0.12 * Math.sin(i * 5.3 + t));
      return [Math.cos(a) * out, y0 + (i % 2 ? 0.3 : -0.12) * (radius / 2), Math.sin(a) * out];
    };
    for (let i = 0; i < points * 2; i++) pos.push(0, y1, 0, ...at(i + 1), ...at(i));
  }
  return fromPositions(pos);
}

/** A leafy crown: a few lumps lit as one soft ball. */
export function leafyCrown(lumps: number, radius: number, detail = 0, seed = 3) {
  const rnd = seeded(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < lumps; i++) {
    const a = (i / Math.max(1, lumps - 1)) * Math.PI * 2, top = i === 0;
    const g = new THREE.IcosahedronGeometry(radius * (top ? 0.72 : 0.5 + rnd() * 0.16), detail);
    g.rotateY(rnd() * 6).translate(top ? 0 : Math.cos(a) * radius * 0.58, top ? radius * 0.32 : (rnd() - 0.5) * radius * 0.4, top ? 0 : Math.sin(a) * radius * 0.58);
    parts.push(g);
  }
  const g = mergeGeometries(parts)!;
  // normals point out from the middle, so the lumps read as foliage and not as rocks
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), own = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i) + radius * 0.5, p.getZ(i)).normalize().lerp(own.fromBufferAttribute(n, i), 0.35).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** A ribbed cactus column with a round top. */
export function cactusColumn(r: number, h: number, ribs = 8) {
  const pts = [new THREE.Vector2(r * 0.82, 0), new THREE.Vector2(r, h * 0.3), new THREE.Vector2(r, h - r), new THREE.Vector2(r * 0.72, h - r * 0.32), new THREE.Vector2(0.001, h)];
  const g = new THREE.LatheGeometry(pts, ribs * 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 0.86 + 0.14 * Math.cos(a * ribs);
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

function fromPositions(pos: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** Long leaves arching out from one point. `lift` 1 = nearly upright, 0 = flat. */
function blades(n: number, length: number, width: number, lift: number, rnd: () => number) {
  const pos: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const l = length * (0.75 + rnd() * 0.45), up = lift * (0.7 + rnd() * 0.5);
    const c = Math.cos(a), s = Math.sin(a), wx = -s * width, wz = c * width;
    const mx = c * l * 0.55, mz = s * l * 0.55, my = l * up * 0.62;
    const ex = c * l, ez = s * l, ey = l * (up * 0.75 - 0.22);
    pos.push(0, 0, 0, mx + wx, my, mz + wz, mx - wx, my, mz - wz, mx + wx, my, mz + wz, ex, ey, ez, mx - wx, my, mz - wz);
  }
  return fromPositions(pos);
}

/** A lumpy rock. */
function lump(r: number, seed: number, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.16 * Math.sin(x * 2.7 + seed) * Math.cos(z * 3.1 - seed) + 0.1 * Math.sin(y * 4.3 + seed * 2);
    p.setXYZ(i, x * k * sx, Math.max(-r * 0.3, y * k) * sy, z * k * sz);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------- Sabana de Bogotá ---------- */
function buildFir() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.2, 0.32, 1.6, 7), mat("#6b4a30", { roughness: 1 }), 0, 0.8, 0);
  add(g, firCrown(5, 9, 2.1, 5.4), mat("#3d7a45", { roughness: 0.85, flatShading: true, side: THREE.DoubleSide }), 0, 1, 0);
  return g;
}

function buildEspeletia() {
  // frailejón: a trunk wrapped in dry leaves, a silvery rosette and yellow flowers
  const g = new THREE.Group();
  const rnd = seeded(21);
  add(g, new THREE.CylinderGeometry(0.27, 0.2, 1.7, 9), mat("#7d6547", { roughness: 1, flatShading: true }), 0, 0.85, 0);
  for (let i = 0; i < 3; i++) add(g, blades(12, 0.62, 0.09, -0.9, rnd), mat("#9a8058", { side: THREE.DoubleSide, roughness: 1 }), 0, 0.75 + i * 0.42, 0);
  const silver = mat("#bccfa0", { side: THREE.DoubleSide, roughness: 0.8 });
  add(g, blades(18, 1.05, 0.1, 0.35, rnd), silver, 0, 1.75, 0);
  add(g, blades(14, 0.95, 0.09, 1, rnd), silver, 0, 1.85, 0);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    add(g, new THREE.SphereGeometry(0.1, 7, 5), mat("#ffc928", { roughness: 0.6 }), Math.cos(a) * 0.5, 2.65 + (i % 2) * 0.12, Math.sin(a) * 0.5, false);
    const stalk = add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.95, 4), mat("#8fa35c"), Math.cos(a) * 0.28, 2.22, Math.sin(a) * 0.28, false);
    stalk.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
  }
  return g;
}

function buildRock() {
  const g = new THREE.Group();
  const stone = mat("#9a948a", { roughness: 1, flatShading: true });
  add(g, lump(1.3, 1, 1.25, 0.85, 1), stone, 0, 0.55, 0);
  add(g, lump(0.65, 4), stone, 1.35, 0.3, 0.7);
  add(g, lump(0.9, 2, 1.2, 0.35, 1), mat("#7f9a4c", { roughness: 1 }), -0.1, 1.42, 0); // moss on top
  return g;
}

/* ---------- Guatapé ---------- */
const FACADES = ["#fbf4e6", "#ffd45e", "#7cc8d8", "#f4a0a8", "#fbf4e6", "#a8d08a", "#f7b267"];
const TRIMS = ["#1f7fc0", "#d23c3c", "#f0a020", "#2e8b57", "#8a4fc0"];

/** The zócalo: Guatapé's painted relief along the foot of every house. */
function zocaloTexture(variant: number) {
  const base = TRIMS[variant % 5], alt = TRIMS[(variant + 2) % 5];
  return tex(512, 96, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 512, 96);
    c.fillStyle = "#fff3d8";
    c.fillRect(0, 5, 512, 5);
    c.fillRect(0, 86, 512, 5);
    for (let i = 0; i < 6; i++) {
      const x = 43 + i * 85.3, y = 48;
      c.fillStyle = i % 2 ? "#fff3d8" : alt;
      if (variant % 3 === 0) {
        // sunflowers
        for (let k = 0; k < 10; k++) {
          c.beginPath();
          c.ellipse(x + Math.cos(k * 0.63) * 20, y + Math.sin(k * 0.63) * 20, 11, 5, k * 0.63, 0, 7);
          c.fill();
        }
        c.fillStyle = "#6b3a1e";
        c.beginPath();
        c.arc(x, y, 11, 0, 7);
        c.fill();
      } else if (variant % 3 === 1) {
        // diamonds inside diamonds
        for (const [r, col] of [[34, c.fillStyle], [22, base], [12, "#ffd23f"]] as [number, string][]) {
          c.fillStyle = col;
          c.beginPath();
          c.moveTo(x - r, y);
          c.lineTo(x, y - r);
          c.lineTo(x + r, y);
          c.lineTo(x, y + r);
          c.fill();
        }
      } else {
        // suns rising over water
        c.beginPath();
        c.arc(x, y + 14, 24, Math.PI, 0);
        c.fill();
        c.lineWidth = 4;
        c.strokeStyle = c.fillStyle;
        for (let k = 0; k < 5; k++) {
          const a = Math.PI * (1.1 + k * 0.2);
          c.beginPath();
          c.moveTo(x + Math.cos(a) * 28, y + 14 + Math.sin(a) * 28);
          c.lineTo(x + Math.cos(a) * 38, y + 14 + Math.sin(a) * 38);
          c.stroke();
        }
        c.fillRect(x - 34, y + 19, 68, 5);
      }
    }
  });
}

function buildPaisaHouse(variant: number) {
  // +x faces the road
  const g = new THREE.Group();
  const w = 8.6, d = 5, h = variant % 3 ? 5.6 : 3.7;
  const wall = mat(FACADES[variant % 7], { roughness: 0.92 });
  const trim = mat(TRIMS[(variant + 1) % 5], { roughness: 0.5 });
  const trim2 = mat(TRIMS[(variant + 3) % 5], { roughness: 0.5 });
  const dark = mat("#26343c", { roughness: 0.15 });
  const front = d / 2;
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material, shadow = false) => add(g, new THREE.BoxGeometry(sx, sy, sz), m, x, y, z, shadow);
  box(0, h / 2, 0, d, h, w, wall, true);
  box(0, -3, 0, d + 0.1, 6, w + 0.1, mat("#a89c8a", { roughness: 1 }), true); // foundation, seen where the street is steep
  box(0.03, 0.62, 0, d + 0.12, 1.24, w + 0.08, mat("#ffffff", { map: zocaloTexture(variant), roughness: 0.7 }), true);
  tiledRoof(g, 0, h, d, w, wall);
  const opening = (y: number, z: number, oh: number, ow: number, door: boolean) => {
    box(front + 0.06, y, z, 0.14, oh + 0.3, ow + 0.3, trim2);
    box(front + 0.12, y, z, 0.1, oh, ow, door ? trim : dark);
    if (door) box(front + 0.18, y + 0.2, z, 0.04, oh * 0.5, ow * 0.5, trim2);
    else [-1, 1].forEach((s) => box(front + 0.2, y, z + s * (ow / 2 + 0.2), 0.08, oh, 0.4, trim)); // open shutters
  };
  for (let i = 0; i < 3; i++) {
    const z = -2.8 + i * 2.8;
    const door = i === variant % 3;
    opening(door ? 1.25 : 2.2, z, door ? 2.4 : 1.35, 1.1, door);
    if (h > 5) opening(4.4, z, 1.7, 1, false);
  }
  const rnd = seeded(variant * 131 + 7);
  if (h > 5) {
    // balcony full of flower pots
    box(front + 0.55, 3.35, 0, 1.1, 0.14, w - 0.8, trim, true);
    box(front + 1.05, 4.2, 0, 0.09, 0.09, w - 0.8, trim, true);
    for (let i = 0; i <= 14; i++) box(front + 1.05, 3.78, -w / 2 + 0.45 + (i * (w - 0.9)) / 14, 0.07, 0.8, 0.07, i % 2 ? trim : trim2);
  }
  const petals = [mat("#ff3f6e", { flatShading: true }), mat("#ffb020", { flatShading: true }), mat("#4f9a3a", { flatShading: true })];
  for (let i = 0; i < 24; i++) {
    const up = h > 5;
    add(g, new THREE.IcosahedronGeometry(0.12 + rnd() * 0.12, 0), petals[i % 3], up ? front + 1.12 : front + 0.36, (up ? 4.2 : 1.55) + rnd() * 0.24, (rnd() - 0.5) * (w - 1.4), false);
  }
  return g;
}

/* ---------- Tatacoa ---------- */
const STRATA = ["#c4633a", "#dd9a5e", "#b04e36", "#e2ae74", "#9c4630"];

function buildHoodoo() {
  // eroded spires with the desert's stripes of red and cream
  const g = new THREE.Group();
  const rnd = seeded(41);
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  for (let k = 0; k < 4; k++) {
    const h = [6.2, 4.2, 3.2, 2.2][k], r = [1.7, 1.5, 1.8, 1.4][k];
    const pts: THREE.Vector2[] = [];
    const rows = Math.round(h * 2.2);
    for (let i = 0; i <= rows; i++) pts.push(new THREE.Vector2(i === rows ? 0.01 : r * (1 - 0.62 * (i / rows)) * (i % 2 ? 0.88 : 1.04), (i / rows) * h));
    const s = new THREE.LatheGeometry(pts, 9).toNonIndexed();
    const p = s.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 3) {
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      c.set(STRATA[Math.floor(y * 1.1) % 5]);
      for (let v = i; v < i + 3; v++) c.toArray(col, v * 3);
    }
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const m = 1 + 0.2 * Math.sin(a * 3 + k * 2) + 0.08 * Math.sin(p.getY(i) * 3 + a);
      p.setX(i, p.getX(i) * m + [0, 2.3, -2.2, 0.9][k]);
      p.setZ(i, p.getZ(i) * m + [0, 0.8, 0.5, 2 + rnd()][k]);
    }
    s.setAttribute("color", new THREE.BufferAttribute(col, 3));
    s.computeVertexNormals();
    parts.push(s);
  }
  add(g, mergeGeometries(parts)!, mat("#ffffff", { vertexColors: true, roughness: 1, flatShading: true }), 0, -0.2, 0);
  return g;
}

function buildCandelabra() {
  const g = new THREE.Group();
  const green = mat("#5b9148", { roughness: 0.75 });
  const pink = mat("#ff5a9a", { roughness: 0.6 });
  add(g, cactusColumn(0.34, 3.6), green, 0, 0, 0);
  for (const [a, y, len] of [[0.4, 1.1, 1.7], [2.7, 1.5, 1.5], [4.6, 0.9, 1.2]]) {
    const x = Math.cos(a) * 0.75, z = Math.sin(a) * 0.75;
    const elbow = add(g, new THREE.CylinderGeometry(0.19, 0.19, 0.75, 8), green, x / 2, y + 0.1, z / 2);
    elbow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, 0.15, z).normalize());
    add(g, cactusColumn(0.23, len), green, x, y, z);
    add(g, new THREE.SphereGeometry(0.11, 7, 5), pink, x, y + len, z, false);
  }
  for (let i = 0; i < 3; i++) add(g, new THREE.SphereGeometry(0.1, 7, 5), pink, Math.cos(i * 2.1) * 0.14, 3.55, Math.sin(i * 2.1) * 0.14, false);
  return g;
}

/* ---------- Cali ---------- */
function buildCaneField() {
  const g = new THREE.Group();
  const rnd = seeded(61);
  const stalks: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [], plumes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 46; i++) {
    const x = (rnd() - 0.5) * 6, z = (rnd() - 0.5) * 10, h = 2.3 + rnd() * 0.9;
    stalks.push(new THREE.CylinderGeometry(0.05, 0.07, h + 1, 4, 1, true).translate(x, h / 2 - 0.5, z));
    leaves.push(blades(6, 1.5, 0.07, 0.75, rnd).translate(x, h * 0.72, z), blades(5, 1.3, 0.07, 0.4, rnd).translate(x, h * 0.38, z));
    if (i % 5 === 0) plumes.push(new THREE.ConeGeometry(0.09, 0.7, 5).translate(x, h + 0.9, z)); // the silvery flower
  }
  add(g, mergeGeometries(stalks)!, mat("#a9b04e", { roughness: 0.7 }), 0, 0, 0, false);
  add(g, mergeGeometries(leaves)!, mat("#7dbb3f", { side: THREE.DoubleSide, roughness: 0.6 }));
  add(g, mergeGeometries(plumes)!, mat("#cdb894", { roughness: 1 }), 0, 0, 0, false);
  return g;
}

/* ---------- Medellín / Cali hillside houses ---------- */
const PAINT = ["#c96a4a", "#e0a050", "#4fa8c8", "#e07a9a", "#7fbf7a", "#f0e2c8", "#b5563a"];
let brick: THREE.Texture | null = null;

function buildHillHouses(variant: number) {
  // −x faces the road; every house stands on its own brick base, so the block works on flat ground and on slopes
  const g = new THREE.Group();
  const rnd = seeded(variant * 389 + 11);
  brick ??= tex(128, 128, (c) => {
    const r = seeded(3);
    c.fillStyle = "#b9a08c";
    c.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 8; y++)
      for (let x = -1; x < 4; x++) {
        const v = r() * 40;
        c.fillStyle = `rgb(${168 + v},${84 + v * 0.7},${56 + v * 0.5})`;
        c.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14);
      }
  });
  const bare = mat("#ffffff", { map: brick, roughness: 1 });
  const tin = mat("#8d969c", { roughness: 0.45, metalness: 0.5 });
  const lit = mat("#ffd58a", { emissive: "#ffb648", emissiveIntensity: 1.5 });
  const dark = mat("#26303c", { roughness: 0.15 });
  const white = mat("#f4efe4", { roughness: 0.8 });
  for (let i = 0; i < 6; i++) {
    const row = Math.floor(i / 2);
    const w = 4 + rnd() * 1.2, d = 3.6 + rnd(), floor = row * 2.5, h = 2.7 + rnd() * 0.9;
    const x = row * 3.7 + 1.8, z = (i % 2 ? 2.6 : -2.6) + (rnd() - 0.5) * 0.8;
    const wall = rnd() < 0.3 ? bare : mat(PAINT[(variant * 2 + i) % 7], { roughness: 0.9 });
    if (floor) add(g, new THREE.BoxGeometry(d, floor + 5, w), bare, x, floor / 2 - 2.5, z);
    add(g, new THREE.BoxGeometry(d, h, w), wall, x, floor + h / 2, z);
    if (!floor) add(g, new THREE.BoxGeometry(d, 5, w), bare, x, -2.5, z);
    const roof = add(g, new THREE.BoxGeometry(d + 0.7, 0.12, w + 0.5), tin, x, floor + h + 0.14, z);
    roof.rotation.z = 0.07;
    const f = x - d / 2;
    for (let k = 0; k < 2; k++) {
      const zz = z - w * 0.24 + k * w * 0.48;
      if (!row && k === i % 2) {
        add(g, new THREE.BoxGeometry(0.1, 2, 0.95), mat(PAINT[(variant + i + 3) % 7]), f - 0.03, 1, zz, false);
        continue;
      }
      add(g, new THREE.BoxGeometry(0.08, 1.15, 1.15), white, f - 0.02, floor + h * 0.56, zz, false);
      add(g, new THREE.BoxGeometry(0.1, 0.95, 0.95), rnd() < 0.62 ? lit : dark, f - 0.05, floor + h * 0.56, zz, false);
    }
    if (rnd() < 0.4) add(g, new THREE.CylinderGeometry(0.5, 0.42, 0.9, 10), mat("#2f6fb0", { roughness: 0.4 }), x + 0.6, floor + h + 0.65, z + 0.6); // water tank
  }
  return g;
}

function buildGlowPalm() {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.14, 0.24, 6.4, 8), mat("#2a2438", { roughness: 0.4 }), 0, 3.2, 0);
  const pink = mat("#ff4f9a", { emissive: "#ff2a85", emissiveIntensity: 2 });
  for (let i = 0; i < 6; i++) add(g, new THREE.TorusGeometry(0.24 - i * 0.012, 0.035, 5, 14), pink, 0, 0.9 + i * 1, 0, false).rotation.x = Math.PI / 2;
  add(g, palmCrown(9, 8, 2.7), mat("#2fd0c0", { emissive: "#12b8d8", emissiveIntensity: 0.45, side: THREE.DoubleSide }), 0, 6.3, 0);
  return g;
}

/** Scenery kinds that have a new-look version (the endless rally keeps the classic ones). */
export const RICH_BUILDERS: Record<string, () => THREE.Object3D> = {
  pine: buildFir,
  frailejon: buildEspeletia,
  boulder: buildRock,
  redRock: buildHoodoo,
  cactus: buildCandelabra,
  sugarcane: buildCaneField,
  coconutPalm: buildCaribePalm,
  neonPalm: buildGlowPalm,
};
for (let v = 0; v < 7; v++) RICH_BUILDERS[`house${v}`] = () => buildPaisaHouse(v);
for (let v = 0; v < 5; v++) RICH_BUILDERS[`barrio${v}`] = () => buildHillHouses(v);
