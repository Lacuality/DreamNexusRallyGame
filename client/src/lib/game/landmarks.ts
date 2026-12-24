import * as THREE from "three";
import { seeded, tex } from "./caribe";
import { Sculpt, taper } from "./sculpt";
import type { Landmark, TerrainField } from "./terrain";
import { toonMat } from "./toon";

/** The big things on the horizon that tell you which city you are in. */

/** Landmarks stand far past where the road's fog ends: only the light haze of the distance reaches them. */
function mat(color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const m = toonMat({ color, ...extra });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <fog_fragment>", "gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(250.0, 2400.0, vFogDepth) * 0.8);");
  };
  m.customProgramCacheKey = () => "landmark";
  return m;
}
const white = () => mat("#f4f1ea", { emissive: "#ffffff", emissiveIntensity: 0.12 });

/** The wall of a tall building: rows of windows, lit at night. */
function tower(wall: string, glass: string, night: boolean, seed: number) {
  const draw = (w: string, lit: boolean) =>
    tex(64, 256, (c) => {
      const r = seeded(seed);
      c.fillStyle = w;
      c.fillRect(0, 0, 64, 256);
      for (let y = 5; y < 250; y += 10)
        for (let k = 4; k < 60; k += 12) {
          c.fillStyle = lit ? (r() > 0.5 ? "#ffd890" : "#000") : glass;
          c.fillRect(k, y, 8, 6);
        }
    });
  return mat("#ffffff", { map: draw(wall, false), ...(night && { emissive: "#ffffff", emissiveMap: draw("#000", true), emissiveIntensity: 1 }) });
}

const BUILD: Record<Landmark["kind"], (s: Sculpt, l: Landmark, f: TerrainField) => void> = {
  popa(s) {
    // the convent on top of La Popa
    const w = white();
    s.box(w, [0, 5, 0], [34, 10, 26]).box(mat("#b5583a"), [0, 11, 0], [36, 2, 28]).box(w, [-12, 9, 0], [7, 18, 7]);
  },
  cristo(s) {
    // Cristo Rey, arms open over Cali; bigger than life, to read from the road 400 m away
    const w = white();
    s.box(mat("#cfc8ba"), [0, 8, 0], [12.6, 16, 12.6]).put(w, new THREE.CylinderGeometry(4.7, 7.9, 43, 10), [0, 38, 0]);
    s.box(w, [0, 54, 0], [48.6, 4.3, 4.3]).ball(w, [0, 65, 0], [4.5, 4.5, 4.5]);
  },
  torre(s) {
    // Torre de Cali: slim, white floors over dark glass, a mast on top
    const w = white();
    s.box(mat("#4f6274"), [0, 58, 0], [20, 116, 20]).box(w, [0, 5, 0], [40, 10, 40]).box(w, [0, 117, 0], [23, 5, 23]).box(w, [0, 123, 0], [12, 8, 12]);
    for (let f = 0; f < 21; f++) s.box(w, [0, 13 + f * 5, 0], [21.5, 2.4, 21.5]);
    for (const x of [-10, 10]) for (const z of [-10, 10]) s.box(w, [x, 59, z], [4, 118, 4]);
    s.put(mat("#d8483a"), new THREE.CylinderGeometry(0.5, 1.4, 34, 6), [0, 144, 0]);
  },
  penol(s, l, field) {
    // the 740 steps zig-zagging up the crack of El Peñol
    const toTrack = Math.atan2(field.cx - l.x, field.cz - l.z);
    const steps = mat("#ffffff"), top = field.base - field.height(l.x, l.z);
    for (let i = 0; i < 16; i++) {
      const hh = 18 + (i / 16) * 175;
      // radius of the rock at this height (inverse of its profile)
      const r = 82 * Math.pow(1 - Math.pow(hh / 205, 1 / 0.42), 1 / 2.4) + 1.5;
      const a = toTrack + (i % 2 ? 0.06 : -0.06);
      s.put(steps, new THREE.BoxGeometry(2.2, 11, 2.2).rotateZ(i % 2 ? 0.5 : -0.5), [Math.sin(a) * r, top + hh, Math.cos(a) * r], [0, a, 0]);
    }
    // the lookout on the very top
    s.box(mat("#e8762c"), [0, 5, 0], [16, 12, 14]).box(white(), [0, 12, 0], [18, 2, 16]);
  },
  monserrate(s) {
    // the white church on the mountain over Bogotá: nave, bell tower in front, cloister beside it, garden around
    const w = white(), roof = mat("#a8462e"), dark = mat("#3a3f4a"), stone = mat("#b9ae98"), tree = mat("#2f6636");
    const gable = (half: number, up: number, depth: number) => new THREE.ExtrudeGeometry(new THREE.Shape([[-half, 0], [half, 0], [0, up]].map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false });
    s.box(stone, [0, -16, 0], [92, 36, 50]);
    s.box(w, [0, 12, -6], [22, 22, 32]).put(w, gable(11, 9, 32), [0, 23, -22]).put(roof, gable(13, 10.6, 31), [0, 23.2, -23]);
    for (const x of [-15, 15]) s.box(w, [x, 8, -6], [9, 13, 30]).put(roof, new THREE.BoxGeometry(11, 1.2, 32), [x, 15.6, -6], [0, 0, x > 0 ? -0.3 : 0.3]);
    s.box(w, [0, 18, 13], [13, 36, 11]).box(stone, [0, 27, 13], [14.4, 1.2, 12.4]).box(stone, [0, 36.4, 13], [14.4, 1.4, 12.4]);
    s.box(w, [0, 42, 13], [10, 10, 9]).put(roof, new THREE.ConeGeometry(8.4, 13, 4).rotateY(Math.PI / 4), [0, 53.4, 13]);
    s.box(w, [0, 63, 13], [1, 7, 1]).box(w, [0, 63.8, 13], [4, 1, 1]);
    // door, rose window and belfry openings
    s.box(dark, [0, 5.5, 18.6], [5, 8, 0.6]).put(dark, new THREE.CylinderGeometry(2.5, 2.5, 0.6, 16), [0, 9.5, 18.6], [Math.PI / 2, 0, 0]);
    s.put(dark, new THREE.CylinderGeometry(2.4, 2.4, 0.6, 18), [0, 21, 18.6], [Math.PI / 2, 0, 0]).box(dark, [0, 42, 17.6], [4, 6, 0.6]);
    for (const x of [-5.1, 5.1]) s.box(dark, [x, 42, 13], [0.6, 6, 4]);
    s.box(w, [34, 7, -4], [22, 11, 24]).put(roof, gable(14, 5, 26), [34, 12.4, -17]);
    for (let i = 0; i < 4; i++) s.box(dark, [26.5 + i * 5, 7, 8.2], [2.4, 5, 0.5]);
    for (const [x, z, k] of [[-28, 12, 1], [-36, 2, 1.25], [-30, -10, 1.1], [-41, -14, 0.9], [20, 17, 0.8], [43, 15, 1]]) s.put(tree, new THREE.ConeGeometry(5 * k, 17 * k, 9), [x, 1.5 + 8.5 * k, z]);
  },
  bogota(s, _l, f) {
    // downtown Bogotá: brick towers, and the Colpatria tower with its coloured stripes of light
    const rnd = seeded(23), walls = [tower("#b8674a", "#5a3a34", f.night, 3), tower("#d9d2c6", "#5f7f94", f.night, 4), tower("#7f97a8", "#3c5568", f.night, 5)];
    for (let i = 0; i < 16; i++) {
      const h = 40 + rnd() * 75, w = 16 + rnd() * 12;
      s.box(walls[i % 3], [(i - 7.5) * 24 + rnd() * 8, h / 2, rnd() * 70 + 20], [w, h, w]);
    }
    s.box(tower("#f2efe8", "#8fb0c4", f.night, 6), [10, 90, 0], [26, 180, 26]);
    ["#ffd23f", "#2f6bff", "#ff3b3b"].forEach((c, i) => s.box(mat(c, { emissive: c, emissiveIntensity: 0.7 }), [10, 150 - i * 9, 0], [26.8, 8, 26.8]));
    s.put(mat("#d8483a"), new THREE.CylinderGeometry(0.5, 1.4, 26, 6), [10, 193, 0]);
  },
  coltejer(s, _l, f) {
    // Medellín: the Coltejer building, a needle with its eye, among brick towers
    const w = tower("#e9e4da", "#7d8ea0", f.night, 8), brick = tower("#c0603c", "#5a3430", f.night, 9), rnd = seeded(41);
    s.box(w, [0, 65, 0], [34, 130, 18]);
    const tip = new THREE.Shape([[-17, 0], [17, 0], [2, 46], [-2, 46]].map(([x, y]) => new THREE.Vector2(x, y)));
    tip.holes.push(new THREE.Path([[-4, 10], [0, 26], [4, 10]].map(([x, y]) => new THREE.Vector2(x, y))));
    s.put(mat("#f0ece2", { emissive: "#fff2d0", emissiveIntensity: f.night ? 0.55 : 0.1 }), new THREE.ExtrudeGeometry(tip, { depth: 18, bevelEnabled: false }), [0, 130, -9]);
    for (let i = 0; i < 14; i++) {
      const h = 35 + rnd() * 65, b = 15 + rnd() * 10;
      s.box(i % 3 ? brick : w, [(i - 6.5) * 27 + rnd() * 8, h / 2, 30 + rnd() * 60], [b, h, b]);
    }
  },
  sanfelipe(s) {
    // Castillo San Felipe de Barajas: sloping stone walls stacked on a hill, sentry boxes, the flag
    const stone = mat("#b9a57e"), dark = mat("#8f7c5a"), block = (w: number, d: number, h: number, y: number, x = 0) => {
      const g = new THREE.CylinderGeometry(0.62, 0.71, h, 4, 1).rotateY(Math.PI / 4).scale(w, 1, d);
      s.put(stone, g, [x, y + h / 2, 0]).box(dark, [x, y + h, 0], [w * 0.9, 1.4, d * 0.9]);
    };
    block(120, 74, 16, -4), block(86, 52, 13, 12, 6), block(50, 34, 12, 25, 12), block(20, 16, 9, 37, 16);
    for (const [x, y, z] of [[-52, 12, 30], [52, 12, 30], [-52, 12, -30], [-30, 25, 21], [42, 25, 21]]) s.put(stone, new THREE.CylinderGeometry(3, 3.4, 9, 10), [x, y + 4, z]).ball(stone, [x, y + 8.5, z], [3.3, 3.3, 3.3], undefined, 10);
    for (let i = 0; i < 9; i++) s.box(dark, [-44 + i * 11, 7, 33.5], [3, 5, 3], [-0.2, 0, 0]);
    s.put(mat("#eeeeee"), new THREE.CylinderGeometry(0.5, 0.6, 32, 6), [16, 60, 0]);
    [["#ffd23f", 8, 71], ["#2456c8", 4, 65], ["#d8262e", 4, 61]].forEach(([c, h, y]) => s.box(mat(c as string, { emissive: c as string, emissiveIntensity: 0.25 }), [27, y as number, 0], [21, h as number, 0.6]));
  },
  fantasmas(s) {
    // the "ghosts" of the Tatacoa: pillars the rain carved, with a hard cap on top
    const rnd = seeded(17), bands = ["#c8683c", "#e0a06a", "#b2522f", "#d8b48c"].map((c) => mat(c, { flatShading: true }));
    for (let i = 0; i < 15; i++) {
      const h = 26 + rnd() * 40, x = (i - 7) * 15 + rnd() * 9, z = rnd() * 60 - 30, r = 5 + rnd() * 5;
      for (let k = 0; k < 6; k++) {
        const a = r * (1.5 - k * 0.17 + (k % 2) * 0.16);
        s.put(bands[(k + i) % 4], new THREE.CylinderGeometry(a * 0.9, a, h / 6 + 0.4, 9), [x, (k + 0.5) * (h / 6) - 3, z], [0, k + i, 0]);
      }
      s.put(bands[3], new THREE.CylinderGeometry(r * 1.05, r * 0.8, 4, 9), [x, h - 1.5, z]);
    }
  },
  domo(s) {
    // the observatory, white dome on a red mesa, telescope out
    const w = white(), dark = mat("#2c3442");
    s.put(mat("#c4683e"), new THREE.CylinderGeometry(40, 54, 26, 14), [0, 6, 0]).put(w, new THREE.CylinderGeometry(20, 20, 16, 24), [0, 27, 0]);
    s.put(w, new THREE.SphereGeometry(20.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), [0, 35, 0]).box(dark, [0, 46, 11], [6, 20, 14], [-0.75, 0, 0]);
    s.put(mat("#dfe6ee"), new THREE.CylinderGeometry(2, 2.6, 26, 14), [0, 54, 17], [0.75, 0, 0]);
    for (const x of [-34, 34]) s.box(w, [x, 24, 0], [18, 10, 16]);
  },
};

/** Gondolas on a cable, from one spot to another, over whatever is between. */
function cableway(f: TerrainField, a: [number, number], b: [number, number], color: string) {
  const g = new THREE.Group(), s = new Sculpt();
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(len / 110));
  const steel = mat("#dfe5ea"), wire = mat("#30353c"), pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n;
    if (i && i < n && f.distance(x, z) < 22) continue; // no pylons on the road
    const y = f.height(x, z), top = y + (i && i < n ? 34 : 14);
    pts.push(new THREE.Vector3(x, top, z));
    s.put(steel, new THREE.CylinderGeometry(0.9, 1.6, top - y + 4, 8), [x, (y + top) / 2 - 2, z]);
  }
  const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  for (const p of pts) s.box(steel, p.toArray(), [10, 0.9, 1.2], [0, yaw, 0]);
  for (const k of [-1, 1])
    for (let i = 1; i < pts.length; i++) {
      const o = side.clone().multiplyScalar(k * 4.4), p = pts[i - 1].clone().add(o), q = pts[i].clone().add(o);
      s.put(wire, taper([p.toArray(), q.toArray()], () => 0.16, 1, 5));
    }
  s.build(g, false);
  const cabin = new Sculpt(), glow = f.night ? { emissive: "#ffe9b0", emissiveIntensity: 1.1 } : {};
  cabin.box(wire, [0, -1.6, 0], [0.3, 3.2, 0.3]).box(mat(color, f.night ? { emissive: color, emissiveIntensity: 0.35 } : {}), [0, -5.9, 0], [4, 1.7, 4.6]).box(mat("#bfe3f2", glow), [0, -4.2, 0], [3.8, 1.8, 4.4]).box(mat("#f4f4f4"), [0, -3.1, 0], [4.1, 0.5, 4.7]);
  const model = cabin.build(new THREE.Group(), false);
  const line = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < pts.length; i++) line.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
  const total = line.getLength(), cars = Math.round(total / 60), at = new THREE.Vector3();
  const list = Array.from({ length: cars * 2 }, () => {
    const c = model.clone();
    c.rotation.y = yaw;
    g.add(c);
    return c;
  });
  g.userData.tick = (t: number) =>
    list.forEach((c, i) => {
      const up = i < cars, u = (((i % cars) / cars + (t * 6) / total) % 1 + 1) % 1;
      line.getPointAt(up ? u : 1 - u, at);
      c.position.copy(at).addScaledVector(side, up ? 4.4 : -4.4);
    });
  g.userData.tick(0);
  return g;
}

/** Painted boats out on the reservoir of Guatapé. */
function lanchas(f: TerrainField) {
  const s = new Sculpt(0.4), rnd = seeded(61), hulls = ["#ff5a5f", "#ffd23f", "#24a0ce", "#3fae5a", "#ff8a1f"].map((c) => mat(c)), top = white();
  for (let i = 0, n = 0; i < 500 && n < 14; i++) {
    const x = f.cx + (rnd() - 0.5) * (f.hx * 2 + 420), z = f.cz + (rnd() - 0.5) * (f.hz * 2 + 420), a = rnd() * 6;
    if (f.distance(x, z) < 30 || f.height(x, z) > f.water! - 2.5 || f.height(x + 9, z) > f.water! - 1 || f.height(x - 9, z) > f.water! - 1) continue;
    n++;
    const put = (m: THREE.Material, geo: THREE.BufferGeometry) => s.put(m, geo, [x, f.water!, z], [0, a, 0]);
    put(hulls[n % 5], new THREE.CylinderGeometry(2, 1.2, 1.8, 10).scale(1, 1, 3).translate(0, 0.6, 0));
    put(top, new THREE.BoxGeometry(3, 0.25, 6).translate(0, 3.8, -0.6));
    for (const px of [-1.3, 1.3]) for (const pz of [-3.2, 2]) put(top, new THREE.CylinderGeometry(0.1, 0.1, 2.6, 5).translate(px, 2.6, pz));
  }
  return s.build(new THREE.Group(), false);
}

export function buildLandmarks(field: TerrainField) {
  const g = new THREE.Group();
  for (const l of field.landmarks) {
    const s = new Sculpt();
    BUILD[l.kind](s, l, field);
    const o = s.build();
    o.position.set(l.x, field.height(l.x, l.z) - 1, l.z);
    if (l.kind !== "penol" && l.kind !== "popa" && l.kind !== "torre") o.rotation.y = Math.atan2(field.cx - l.x, field.cz - l.z);
    if (l.kind === "penol") o.position.y += 1;
    if (l.kind === "monserrate") o.scale.setScalar(1.35), (o.position.y += 6); // bigger than life, to read from the road
    g.add(o);
  }
  const at = (k: Landmark["kind"]) => field.landmarks.find((l) => l.kind === k)!;
  if (field.biome === "andes_highland") {
    const m = at("monserrate");
    g.add(cableway(field, [m.x - 175, m.z - 225], [m.x - 52, m.z - 28], "#d8262e"));
  } else if (field.biome === "comuna_13") {
    g.add(cableway(field, [field.cx + field.hx + 190, field.cz - 30], [field.cx - field.hx - 330, field.cz + 60], "#3fae5a"));
  } else if (field.biome === "pueblo") g.add(lanchas(field));
  return g;
}
