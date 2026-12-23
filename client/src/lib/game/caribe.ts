import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { toonMat } from "./toon";

/** Cartagena's scenery: palms, colonial houses, the stone walls, the clock tower, Bocagrande's skyline. */

export const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => toonMat({ color, ...extra });

export function tex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Seeded, so every player sees the same city. */
export function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function add(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const me = new THREE.Mesh(geo, m);
  me.castShadow = me.receiveShadow = shadow;
  me.position.set(x, y, z);
  g.add(me);
  return me;
}

/** A palm crown of drooping fronds, each a spine with leaflets on both sides. */
export function palmCrown(fronds: number, leaflets: number, length: number) {
  const pos: number[] = [];
  const at = (a: number, t: number, side: number, out: number) => {
    // the frond rises, then droops under its own weight; leaflets hang a little below the spine
    const r = length * (t * 0.98 - t * t * 0.12);
    const y = length * (0.42 * t - 0.85 * t * t) - out * 0.35;
    const px = -Math.sin(a), pz = Math.cos(a);
    pos.push(Math.cos(a) * r + px * side * out, y, Math.sin(a) * r + pz * side * out);
  };
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + (f % 2) * 0.2;
    for (let i = 0; i < leaflets; i++) {
      const t0 = i / leaflets, t1 = (i + 1) / leaflets;
      const w = length * 0.3 * Math.sin(Math.PI * (0.12 + t0 * 0.84));
      for (const side of [-1, 1]) {
        at(a, t0, side, 0);
        at(a, t1, side, 0);
        at(a, Math.min(1.05, t0 + 0.17), side, w);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

export function buildCaribePalm() {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.25, 2.2, 0), new THREE.Vector3(0.8, 4.4, 0), new THREE.Vector3(1.7, 6.6, 0)]);
  const bark = mat("#a58460", { roughness: 0.95 });
  for (let i = 0; i < 9; i++) {
    // stacked rings, like a real coconut trunk
    const a = curve.getPoint(i / 9), b = curve.getPoint((i + 1) / 9);
    const r = 0.27 - i * 0.014;
    const seg = add(g, new THREE.CylinderGeometry(r * 1.12, r * 0.92, a.distanceTo(b) * 1.04, 8), bark);
    seg.position.copy(a).lerp(b, 0.5);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  }
  const top = curve.getPoint(1);
  add(g, palmCrown(11, 11, 3.5), mat("#4d9e35", { side: THREE.DoubleSide, roughness: 0.55 }), top.x, top.y, top.z);
  const young = add(g, palmCrown(6, 9, 2.4), mat("#86c04a", { side: THREE.DoubleSide, roughness: 0.55 }), top.x, top.y + 0.15, top.z);
  young.scale.y = 0.35;
  for (let i = 0; i < 4; i++) add(g, new THREE.SphereGeometry(0.18, 8, 6), mat("#7a5a2c"), top.x + Math.cos(i * 1.6) * 0.28, top.y - 0.18, top.z + Math.sin(i * 1.6) * 0.28);
  return g;
}

const WALLS = ["#f6b93b", "#ee6352", "#3cbfae", "#f08a3c", "#6f8fe0", "#e88aa8", "#f7efe0"];
let tiles: THREE.Texture | null = null;
let stone: THREE.Texture | null = null;

/** Pitched clay roof, ridge along z, over a house centred at x that is d deep and w wide. */
export function tiledRoof(g: THREE.Object3D, x: number, h: number, d: number, w: number, wall: THREE.Material) {
  tiles ??= tex(128, 64, (c) => {
    for (let x = 0; x < 128; x += 16) {
      const gr = c.createLinearGradient(x, 0, x + 16, 0);
      gr.addColorStop(0, "#8a3a20");
      gr.addColorStop(0.5, "#d9764a");
      gr.addColorStop(1, "#8a3a20");
      c.fillStyle = gr;
      c.fillRect(x, 0, 16, 64);
    }
    c.fillStyle = "rgba(60,20,10,0.35)";
    for (let y = 0; y < 64; y += 16) c.fillRect(0, y, 128, 2);
  });
  const roofMat = mat("#ffffff", { map: tiles, roughness: 0.8 });
  for (const s of [-1, 1]) {
    const slab = new THREE.BoxGeometry(d * 0.67, 0.16, w + 0.7);
    const uv = slab.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 3, uv.getX(i) * 2);
    add(g, slab, roofMat, x + s * d * 0.3, h + 0.62, 0).rotation.z = -s * 0.42;
  }
  const gable = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, d * 0.24)]);
  add(g, new THREE.ExtrudeGeometry(gable, { depth: w - 0.02, bevelEnabled: false }), wall, x, h - 0.02, -w / 2 + 0.01);
  return roofMat;
}

export function buildColonial(variant: number) {
  // two-storey colonial house: wooden balcony, white-framed doors, tiled roof, bougainvillea (−x faces the road)
  const g = new THREE.Group();
  const rnd = seeded(variant * 977 + 13);
  const wall = mat(WALLS[variant % WALLS.length], { roughness: 0.9 });
  const white = mat("#fbf6ea", { roughness: 0.8 });
  const wood = mat(["#7a4a26", "#2f6b52", "#33568a"][variant % 3], { roughness: 0.6 });
  const dark = mat("#26343c", { roughness: 0.15 });
  const w = 9, h = 6 + (variant % 3) * 0.5;
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material, shadow = true) => add(g, new THREE.BoxGeometry(sx, sy, sz), m, x, y, z, shadow);
  box(2.5, h / 2, 0, 5, h, w, wall);
  box(2.45, 0.4, 0, 5.1, 0.8, w + 0.06, mat("#d9cdb6", { roughness: 1 })); // stone base
  [-w / 2 + 0.18, w / 2 - 0.18].forEach((z) => box(-0.03, h / 2, z, 0.12, h, 0.36, white, false)); // corner pilasters
  box(-0.06, h - 0.12, 0, 0.3, 0.26, w + 0.1, white); // cornice
  const roofMat = tiledRoof(g, 2.5, h, 5, w, wall);
  // three bays: doors below, balcony doors above
  for (let i = 0; i < 3; i++) {
    const z = -2.8 + i * 2.8;
    const door = i === variant % 3;
    const dh = door ? 2.7 : 1.7, dy = door ? 1.35 : 1.9;
    box(-0.05, dy, z, 0.14, dh + 0.3, 1.5, white, false);
    box(-0.1, dy, z, 0.12, dh, 1.15, door ? wood : dark, false);
    if (!door) [-0.72, 0.72].forEach((d) => box(-0.16, dy, z + d, 0.08, dh, 0.42, wood, false)); // shutters
    box(-0.05, 4.45, z, 0.14, 2.2, 1.4, white, false);
    box(-0.1, 4.4, z, 0.12, 2, 1.05, dark, false);
    box(-0.16, 4.4, z, 0.06, 2, 0.08, white, false);
  }
  // balcony with posts and its own little roof
  box(-0.65, 3.25, 0, 1.3, 0.16, w - 1, wood);
  box(-1.24, 4.15, 0, 0.1, 0.1, w - 1, wood);
  for (let i = 0; i <= 16; i++) box(-1.24, 3.7, -w / 2 + 0.5 + (i * (w - 1)) / 16, 0.06, 0.85, 0.06, wood, false);
  for (let i = 0; i < 4; i++) {
    const z = -w / 2 + 0.56 + (i * (w - 1.12)) / 3;
    box(-1.24, 4.5, z, 0.12, 2.4, 0.12, wood);
    box(-0.55, 3.02, z, 1.1, 0.18, 0.14, wood, false); // brackets
  }
  const eave = new THREE.BoxGeometry(1.6, 0.12, w - 0.5);
  add(g, eave, roofMat, -0.68, 5.75, 0).rotation.z = 0.24;
  // bougainvillea spilling over the balcony: leaves with flowers on top
  const leaf = mat("#4f8f3a", { roughness: 0.9 });
  const bloom = mat(["#e0287a", "#c236b0", "#ff5a4a"][variant % 3], { roughness: 0.8, flatShading: true });
  const from = rnd() * 3 - 4;
  for (let i = 0; i < 46; i++) {
    // thick along the rail, thinning into strands that hang down
    const z = rnd() * 3.6;
    const fall = rnd() * rnd() * (1.1 + Math.sin(z * 2.1) * 0.7);
    const clump = add(g, new THREE.IcosahedronGeometry(0.11 + rnd() * 0.15, 0), i % 3 === 0 ? leaf : bloom, -1.26 - rnd() * 0.16, 4.28 - fall, from + z);
    clump.rotation.set(rnd() * 3, rnd() * 3, 0);
    clump.scale.set(0.8, 0.8, 1.35);
  }
  // a lantern by the door
  box(-0.4, 2.95, 1.4, 0.7, 0.06, 0.06, dark, false);
  box(-0.72, 2.7, 1.4, 0.24, 0.36, 0.24, mat("#ffe2a0", { emissive: "#ffb84a", emissiveIntensity: 1.1 }), false);
  return g;
}

function stoneMat() {
  stone ??= tex(256, 128, (c) => {
    const rnd = seeded(5);
    c.fillStyle = "#8f7f62";
    c.fillRect(0, 0, 256, 128);
    for (let r = 0; r < 4; r++)
      for (let k = -1; k < 5; k++) {
        const v = rnd() * 34;
        c.fillStyle = `rgb(${196 + v},${176 + v},${138 + v * 0.9})`;
        c.fillRect(k * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28);
        c.fillStyle = "rgba(120,100,70,0.25)";
        for (let s = 0; s < 7; s++) c.fillRect(k * 64 + (r % 2) * 32 + rnd() * 56, r * 32 + rnd() * 26, 3, 2);
      }
  });
  return mat("#ffffff", { map: stone, roughness: 1 });
}

function scaleUv(geo: THREE.BufferGeometry, u: number, v: number) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  return geo;
}

/** The old city wall; `garita` adds the round sentry box, Cartagena's symbol. */
export function buildCityWall(garita = false) {
  const g = new THREE.Group();
  const m = stoneMat();
  const high = 2.1; // low enough to see the sea over it
  add(g, scaleUv(new THREE.BoxGeometry(2, high, 12), 5, 1), m, 0.6, high / 2, 0);
  for (let i = 0; i < 4; i++) add(g, scaleUv(new THREE.BoxGeometry(0.9, 0.7, 1.7), 1, 0.5), m, 0.05, high + 0.35, -4.5 + i * 3);
  if (garita) {
    add(g, scaleUv(new THREE.CylinderGeometry(1.05, 1.2, 3, 14), 3, 1.2), m, 0.2, 3, 0);
    add(g, scaleUv(new THREE.CylinderGeometry(1.3, 1.3, 0.22, 14), 3, 0.2), m, 0.2, 4.55, 0);
    add(g, scaleUv(new THREE.SphereGeometry(1.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 3, 1), m, 0.2, 4.65, 0);
    add(g, new THREE.SphereGeometry(0.2, 8, 6), m, 0.2, 5.8, 0);
    const slit = mat("#1f1a14");
    for (const a of [0, 2.1, 4.2]) {
      const s = add(g, new THREE.BoxGeometry(0.3, 0.9, 0.24), slit, 0.2 - Math.cos(a) * 0.99, 3.5, Math.sin(a) * 0.99, false);
      s.rotation.y = a;
    }
  } else {
    // a cannon pointing out to sea
    const iron = mat("#2b3036", { roughness: 0.35, metalness: 0.7 });
    add(g, new THREE.CylinderGeometry(0.15, 0.24, 2, 10), iron, 0.9, high + 0.5, 0).rotation.z = -Math.PI / 2;
    add(g, new THREE.BoxGeometry(1, 0.3, 0.5), mat("#6b4426"), 0.5, high + 0.2, 0);
  }
  return g;
}

export function buildClockTower() {
  // Torre del Reloj: yellow gate with three arches, white tower and a slim spire
  const g = new THREE.Group();
  const yellow = mat("#efb23c", { roughness: 0.85 });
  const white = mat("#fbf6ea", { roughness: 0.8 });
  const dark = mat("#2a2420");
  add(g, new THREE.BoxGeometry(4, 6.2, 15), yellow, 0, 3.1, 0);
  add(g, new THREE.BoxGeometry(4.4, 0.4, 15.4), white, 0, 6.3, 0);
  for (const z of [-4.6, 0, 4.6]) {
    add(g, new THREE.BoxGeometry(0.2, 3.4, 2.9), white, -1.98, 1.7, z, false);
    add(g, new THREE.CylinderGeometry(1.45, 1.45, 0.2, 20), white, -1.98, 3.4, z, false).rotation.z = Math.PI / 2;
    add(g, new THREE.BoxGeometry(0.2, 3.4, 2.2), dark, -2.05, 1.7, z, false);
    add(g, new THREE.CylinderGeometry(1.1, 1.1, 0.2, 20), dark, -2.05, 3.4, z, false).rotation.z = Math.PI / 2;
  }
  add(g, new THREE.BoxGeometry(3.4, 4.4, 3.4), yellow, 0, 8.6, 0);
  add(g, new THREE.BoxGeometry(3.8, 0.35, 3.8), white, 0, 10.9, 0);
  add(g, new THREE.CylinderGeometry(1.1, 1.1, 0.16, 24), white, -1.76, 8.8, 0, false).rotation.z = Math.PI / 2;
  add(g, new THREE.CylinderGeometry(0.9, 0.9, 0.18, 24), mat("#fffbe8", { emissive: "#fff0b8", emissiveIntensity: 0.5 }), -1.79, 8.8, 0, false).rotation.z = Math.PI / 2;
  add(g, new THREE.BoxGeometry(0.06, 0.7, 0.1), dark, -1.9, 9.1, 0, false);
  add(g, new THREE.BoxGeometry(0.06, 0.1, 0.5), dark, -1.9, 8.8, 0.22, false);
  add(g, new THREE.CylinderGeometry(1.3, 1.5, 2, 8), white, 0, 12, 0);
  add(g, new THREE.ConeGeometry(1.6, 4, 8), mat("#c2562f"), 0, 15, 0);
  return g;
}

/** Bocagrande: white towers on their own strip of beach across the bay. The windows light up at dusk. */
export function buildSkyline(x: number, z: number, water: number) {
  const g = new THREE.Group();
  const rnd = seeded(31);
  const draw = (wallC: string, lit: boolean) =>
    tex(64, 256, (c) => {
      const r = seeded(9);
      c.fillStyle = wallC;
      c.fillRect(0, 0, 64, 256);
      for (let y = 6; y < 250; y += 12)
        for (let k = 4; k < 60; k += 15) {
          const on = r() > 0.45;
          c.fillStyle = lit ? (on ? "#ffd890" : "#000") : "#6fa3bd";
          c.fillRect(k, y, 11, 7);
        }
    });
  const m = mat("#ffffff", { map: draw("#f3f1ec", false), emissive: "#ffffff", emissiveMap: draw("#000", true), emissiveIntensity: 0, roughness: 0.35 });
  const N = 34;
  const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), m, N);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const h = 45 + rnd() * 85;
    o.position.set(x + (rnd() - 0.5) * 70, water, z + (i - N / 2) * 21 + rnd() * 8);
    o.scale.set(13 + rnd() * 9, h, 13 + rnd() * 9);
    o.updateMatrix();
    towers.setMatrixAt(i, o.matrix);
    towers.setColorAt(i, col.set(["#ffffff", "#fff4e4", "#e6f0f4", "#ffe9dc"][i % 4]));
  }
  towers.frustumCulled = false;
  g.add(towers);
  add(g, new THREE.BoxGeometry(130, 3, N * 21 + 60), mat("#f3e2ae", { roughness: 1 }), x, water, z, false);
  return { group: g, material: m };
}

/** Sailing boats on the bay. */
export function buildBoats(x: number, z: number, water: number) {
  const rnd = seeded(77);
  const hulls: THREE.BufferGeometry[] = [], sails: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Matrix4().makeRotationY(rnd() * 6).setPosition(x + rnd() * 230, water, z + (rnd() - 0.5) * 460);
    const hull = new THREE.CylinderGeometry(1.5, 0.7, 1.4, 8).scale(1, 1, 3);
    hulls.push(hull.applyMatrix4(m));
    const s = new THREE.BufferGeometry();
    s.setAttribute("position", new THREE.Float32BufferAttribute([0, 1.6, 0.2, 0, 11, 0.2, 0.9, 1.6, -4.4, 0, 1.6, 0.6, 0, 9.4, 0.4, 0.7, 1.6, 4], 3));
    s.computeVertexNormals();
    sails.push(s.applyMatrix4(m));
  }
  const g = new THREE.Group();
  add(g, mergeGeometries(hulls)!, mat("#fdfdfd", { roughness: 0.3 }), 0, 0, 0, false);
  add(g, mergeGeometries(sails)!, mat("#ffffff", { side: THREE.DoubleSide }), 0, 0, 0, false);
  return g;
}
