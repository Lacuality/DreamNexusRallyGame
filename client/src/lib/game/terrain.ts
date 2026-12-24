import * as THREE from "three";
import { currentLoop, roadHalf, type BiomeType, type LoopData } from "../track";
import type { Circuit } from "./circuits";

/**
 * Real landscapes around the circuits: a heightfield with mountains, hills,
 * lakes and sea, shaped per place. Near the track the land settles to road
 * level so the road sits *in* the terrain (embankments and cuttings), further
 * out it becomes the region's own landscape.
 */

/* ---------- noise ---------- */
function h2(ix: number, iz: number, seed: number) {
  let n = ix * 374761393 + iz * 668265263 + seed * 2147483647;
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967295;
}
function vnoise(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fz = fz * fz * (3 - 2 * fz);
  const a = h2(ix, iz, seed), b = h2(ix + 1, iz, seed), c = h2(ix, iz + 1, seed), d = h2(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
/** 0..1 fractal noise. */
function fbm(x: number, z: number, seed = 1, oct = 4) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += vnoise(x * f, z * f, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return s / norm;
}
/** 0..1 sharp mountain ridges. */
function ridged(x: number, z: number, seed = 1, oct = 4) {
  let s = 0, amp = 0.5, f = 1, norm = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(vnoise(x * f, z * f, seed + i * 31) * 2 - 1);
    n *= n * w;
    w = Math.min(1, n * 1.6);
    s += n * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.1;
  }
  return s / norm;
}
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------- the field ---------- */
export interface Landmark {
  kind: "penol" | "popa" | "cristo" | "torre" | "monserrate" | "bogota" | "coltejer" | "sanfelipe" | "fantasmas" | "domo";
  x: number;
  z: number;
}

export interface TerrainField {
  id: string;
  biome: BiomeType;
  night: boolean;
  /** Height of the ground at a world point. */
  height: (x: number, z: number) => number;
  /** Distance to the nearest road centre line (Infinity when far). */
  distance: (x: number, z: number) => number;
  /** Water surface height, or null when the place has no lake/sea. */
  water: number | null;
  base: number;
  cx: number;
  cz: number;
  hx: number; // half size of the track's bounding box
  hz: number;
  landmarks: Landmark[];
  color: (h: number, slope: number, x: number, z: number, out: THREE.Color) => THREE.Color;
}

const SAMPLE = 3; // metres between road samples used for distance queries
const CELL = 32; // spatial hash cell
const REACH = 150; // nothing near the road reaches further than this

const cache = new Map<string, TerrainField>();

/** The landscape for this circuit (built once per circuit). */
export function terrainFor(def: Circuit): TerrainField | null {
  const loop = currentLoop();
  if (!loop) return null;
  const key = `${def.id}:${loop.length}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const f = build(def, loop);
  cache.set(key, f);
  return f;
}

/** The field of the circuit being raced, if built. */
let current: TerrainField | null = null;
export function setCurrentTerrain(t: TerrainField | null) {
  current = t;
}
export function currentTerrain() {
  return current;
}

function build(def: Circuit, loop: LoopData): TerrainField {
  const L = loop.length;
  const rw = roadHalf();
  // road samples in a spatial hash
  const n = Math.floor(L / SAMPLE);
  const sx = new Float32Array(n), sz = new Float32Array(n), sy = new Float32Array(n), ss = new Float32Array(n);
  const buckets = new Map<number, number[]>();
  const keyOf = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  for (let i = 0; i < n; i++) {
    const s = i * SAMPLE;
    sx[i] = loop.xs[s];
    sz[i] = loop.zs[s];
    sy[i] = loop.ys[s];
    ss[i] = s;
    const k = keyOf(Math.floor(sx[i] / CELL), Math.floor(sz[i] / CELL));
    let b = buckets.get(k);
    if (!b) buckets.set(k, (b = []));
    b.push(i);
  }
  const span = Math.ceil(REACH / CELL);
  /** nearest road point: distance, smoothly blended road height, lap offset */
  const near = { d: Infinity, y: 0, s: 0 };
  const nearest = (x: number, z: number) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = Infinity, bs = 0, wy = 0, w = 0;
    for (let a = -span; a <= span; a++) {
      for (let b = -span; b <= span; b++) {
        const list = buckets.get(keyOf(cx + a, cz + b));
        if (!list) continue;
        for (const i of list) {
          const dx = x - sx[i], dz = z - sz[i];
          const d2 = dx * dx + dz * dz;
          if (d2 > REACH * REACH) continue;
          if (d2 < best) {
            best = d2;
            bs = ss[i];
          }
          const wi = 1 / ((d2 + 16) * (d2 + 16));
          wy += sy[i] * wi;
          w += wi;
        }
      }
    }
    near.d = Math.sqrt(best);
    near.y = w > 0 ? wy / w : 0;
    // never above the lowest bit of road close by (crests, slopes): the land must stay under the asphalt
    if (best < Infinity) {
      const lim = (near.d + 7) * (near.d + 7);
      let ymin = Infinity;
      for (let a = -span; a <= span; a++) {
        for (let b = -span; b <= span; b++) {
          const list = buckets.get(keyOf(cx + a, cz + b));
          if (!list) continue;
          for (const i of list) {
            const dx = x - sx[i], dz = z - sz[i];
            if (dx * dx + dz * dz < lim && sy[i] < ymin) ymin = sy[i];
          }
        }
      }
      near.y = Math.min(near.y, ymin);
    }
    near.s = bs;
    return near;
  };

  const cx = (loop.minX + loop.maxX) / 2, cz = (loop.minZ + loop.maxZ) / 2;
  const hx = (loop.maxX - loop.minX) / 2, hz = (loop.maxZ - loop.minZ) / 2;
  const base = loop.minY;
  /** how far outside the track's bounding box (0 inside) */
  const outside = (x: number, z: number) => {
    const dx = Math.max(0, Math.abs(x - cx) - hx), dz = Math.max(0, Math.abs(z - cz) - hz);
    return Math.hypot(dx, dz);
  };
  const biome = def.biome;
  const landmarks: Landmark[] = [];
  let water: number | null = null;
  let natural: (x: number, z: number) => number;
  let bankW = 60;

  switch (biome) {
    case "andes_highland": {
      // la Sabana de Bogotá: a high plain with soft hills, the Andes rising all round, Monserrate ahead of the start straight
      const mx = cx + hx + 60, mz = cz + hz + 330;
      landmarks.push({ kind: "monserrate", x: mx, z: mz }, { kind: "bogota", x: cx - hx * 0.6, z: cz - hz - 330 });
      natural = (x, z) => {
        const o = outside(x, z);
        const plain = base + 2.5 * fbm(x / 70, z / 70, 3) + 16 * Math.pow(fbm(x / 260, z / 260, 5), 2) * sstep(60, 260, o + 40);
        const ridge = ridged(x / 430, z / 430, 7);
        const mtn = 300 * sstep(140, 950, o) * (0.45 + 0.55 * ridge) + 40 * sstep(40, 300, o) * fbm(x / 120, z / 120, 9);
        // Monserrate: a long steep ridge with a level top for the church, and a lower shoulder beside it
        const hill = (hx0: number, hz0: number, top: number) => {
          const t = sstep(235, 26, Math.hypot((x - hx0) / 1.7, z - hz0));
          return top * t + 34 * (ridged(x / 95, z / 150, 8) - 0.45) * Math.min(1, 4 * t * (1 - t));
        };
        const peak = base + Math.max(hill(mx, mz, 118), hill(mx + 250, mz + 90, 84));
        const city = sstep(260, 150, Math.hypot(x - landmarks[1].x, z - landmarks[1].z)); // downtown stands on the plain
        return Math.max(plain + mtn * (1 - city), peak);
      };
      break;
    }
    case "pueblo": {
      // Guatapé: steep green hills drowned by the reservoir, islands everywhere, El Peñol watching
      water = base - 3;
      const px = cx + hx + 260, pz = cz + hz * 0.2;
      landmarks.push({ kind: "penol", x: px, z: pz });
      natural = (x, z) => {
        const o = outside(x, z);
        const hills = 34 * Math.pow(fbm(x / 170, z / 170, 11), 1.6) + 10 * fbm(x / 55, z / 55, 12);
        const lake = sstep(0.56, 0.47, fbm(x / 240 + 3.1, z / 240 - 1.7, 13)); // 1 where the reservoir is
        let h = base - 12 * lake + hills * (1 - lake * 0.9) - 1;
        h += 150 * sstep(250, 1100, o) * (0.5 + 0.5 * fbm(x / 300, z / 300, 14));
        // El Peñol: a 200 m granite monolith
        const r = Math.hypot(x - px, z - pz);
        if (r < 120) h = Math.max(h, base + 205 * Math.pow(Math.max(0, 1 - Math.pow(r / 82, 2.4)), 0.42));
        return h;
      };
      bankW = 36;
      break;
    }
    case "tatacoa": {
      // badlands: stepped mesas and gullies in red and grey, the Andes far off
      landmarks.push({ kind: "fantasmas", x: cx + hx * 0.5, z: cz + hz + 170 }, { kind: "domo", x: cx - hx * 0.5, z: cz - hz - 190 });
      natural = (x, z) => {
        const o = outside(x, z);
        const raw = 46 * Math.pow(fbm(x / 150, z / 150, 21), 1.4) + 8 * fbm(x / 40, z / 40, 22);
        const step = 7;
        const k = Math.floor(raw / step);
        const fr = raw / step - k;
        const terr = (k + sstep(0.72, 0.95, fr)) * step; // flat tops, cliffs between them
        const mtn = 240 * sstep(300, 1200, o) * (0.4 + 0.6 * ridged(x / 520, z / 520, 23));
        return base - 4 + terr + mtn;
      };
      bankW = 45;
      break;
    }
    case "cartagena": {
      // the Caribbean on one side, a lagoon under the bridge, La Popa hill on the other
      water = base - 1.2;
      const popaX = cx - hx - 230, popaZ = cz + hz * 0.1;
      const fx = cx - hx * 0.5, fz = cz + hz + 190; // Castillo San Felipe
      landmarks.push({ kind: "popa", x: popaX, z: popaZ }, { kind: "sanfelipe", x: fx, z: fz });
      natural = (x, z) => {
        const sea = sstep(cx + hx + 2, cx + hx + 62, x) + sstep(cz - hz - 30, cz - hz - 140, z) * 0.8;
        let h = base + 0.8 + 2.2 * fbm(x / 60, z / 60, 31) - 14 * Math.min(1, sea);
        const r = Math.hypot(x - popaX, z - popaZ);
        h += 150 * Math.pow(Math.max(0, 1 - r / 260), 1.6) * (0.85 + 0.15 * fbm(x / 40, z / 40, 32));
        h += 22 * sstep(130, 60, Math.hypot(x - fx, z - fz));
        const o = outside(x, z);
        h += 50 * sstep(500, 1300, o) * fbm(x / 200, z / 200, 33) * (1 - Math.min(1, sea));
        return h;
      };
      bankW = 40;
      break;
    }
    case "cali": {
      // the Cauca valley floor (sugar cane) with the Farallones walling it to the west
      const crX = loop.minX - 330, crZ = cz + 40;
      landmarks.push({ kind: "cristo", x: crX, z: crZ });
      landmarks.push({ kind: "torre", x: loop.maxX + 40, z: loop.maxZ + 230 }); // downtown, ahead of the start straight
      natural = (x, z) => {
        const west = sstep(loop.minX - 40, loop.minX - 700, x);
        let h = base + 1.5 * fbm(x / 60, z / 60, 41) + 6 * fbm(x / 200, z / 200, 42) * (1 - west);
        h += 380 * west * (0.55 + 0.45 * ridged(x / 360, z / 360, 43));
        const o = outside(x, z);
        h += 90 * sstep(500, 1300, o) * fbm(x / 260, z / 260, 44);
        // Cerro de Cristo Rey: a peak in front of the range
        const r = Math.hypot(x - crX, z - crZ);
        h = Math.max(h, base + 150 * Math.max(0, 1 - Math.pow(r / 150, 1.3)));
        return h;
      };
      break;
    }
    case "comuna_13": {
      // Medellín at night: a deep valley, its slopes covered in houses, downtown at the end of the start straight
      const tx = cx + hx * 0.6, tz = cz + hz + 300;
      landmarks.push({ kind: "coltejer", x: tx, z: tz });
      natural = (x, z) => {
        const o = outside(x, z);
        const flat = sstep(230, 330, Math.hypot(x - tx, z - tz));
        return base + 18 * fbm(x / 120, z / 120, 51) + 320 * flat * sstep(20, 950, o + 30 * fbm(x / 90, z / 90, 52)) * (0.75 + 0.25 * fbm(x / 240, z / 240, 53));
      };
      bankW = 50;
      break;
    }
    default: {
      natural = (x, z) => base + 40 * fbm(x / 180, z / 180, 61) + 160 * sstep(200, 1100, outside(x, z));
    }
  }

  const tunnels = (def.setPieces ?? []).filter((p) => p.kind === "tunnel").map((p) => ({ a: p.at * L, b: p.at * L + p.length }));
  const bridges = (def.setPieces ?? []).filter((p) => p.kind === "bridge").map((p) => ({ a: p.at * L, b: p.at * L + p.length }));
  /** 0..1 how deep inside a stretch [a,b] the lap offset s is, fading over `fade` m at both ends */
  const inside = (s: number, r: { a: number; b: number }, fade: number) => {
    let d = Math.min(s - r.a, r.b - s);
    if (d < -fade) {
      // wrap around the lap
      const s2 = s + (s < r.a ? L : -L);
      d = Math.min(s2 - r.a, r.b - s2);
    }
    return sstep(-fade, fade * 0.5, d);
  };

  const height = (x: number, z: number) => {
    const T = natural(x, z);
    const nr = nearest(x, z);
    if (nr.d === Infinity) return T;
    const s = nr.s;
    const nearStart = s < 160 || s > L - 70;
    const flatR = nearStart ? 30 : 24; // must cover road + gravel + a grid cell, so the land never pokes through
    const flatY = nr.y - 0.35;
    let h = flatY + (T - flatY) * sstep(flatR, flatR + bankW, nr.d);
    // tunnels go through a mountain: the land rises steeply on both sides
    for (const t of tunnels) {
      const k = inside(s, t, 40);
      if (k > 0) h = Math.max(h, flatY + 30 * sstep(20, 38, nr.d) * k);
    }
    // the bridge crosses a lagoon
    for (const b of bridges) {
      const k = inside(s, b, 25);
      if (k > 0) {
        const bed = (water ?? base) - 3;
        const m = k * sstep(rw + 5, rw + 16, nr.d) * (1 - sstep(110, 150, nr.d));
        h = h + (Math.min(h, bed) - h) * m;
      }
    }
    return h;
  };

  // colours
  const C = (hex: string) => new THREE.Color(hex);
  const tmp = new THREE.Color();
  let color: TerrainField["color"];
  switch (biome) {
    case "andes_highland": {
      const grass = C("#86b84e"), dark = C("#5e9a3a"), paramo = C("#b8a85c"), forest = C("#2f6a32"), rock = C("#8c8578"), snow = C("#f4f8ff");
      color = (hh, sl, x, z, out) => {
        const rel = hh - base;
        out.copy(grass).lerp(dark, fbm(x / 50, z / 50, 71) * 0.7);
        const wood = sstep(330, 230, Math.hypot((x - landmarks[0].x - 60) / 1.9, z - landmarks[0].z)); // Monserrate is dark with trees
        out.lerp(paramo, sstep(40, 120, rel) * (1 - wood));
        out.lerp(forest, wood * sstep(6, 30, rel) * (0.75 + 0.25 * fbm(x / 25, z / 25, 76)));
        out.lerp(rock, sstep(0.55, 0.9, sl) * 0.85 * (1 - wood * 0.7) + sstep(150, 210, rel) * 0.5);
        return out.lerp(snow, sstep(205, 225, rel + fbm(x / 30, z / 30, 72) * 20));
      };
      break;
    }
    case "pueblo": {
      const grass = C("#5cbc3e"), dark = C("#3a9a35"), clay = C("#c4774a"), rock = C("#8f8c84"), granite = C("#a9a49a");
      color = (hh, sl, x, z, out) => {
        out.copy(grass).lerp(dark, fbm(x / 45, z / 45, 73) * 0.8);
        out.lerp(clay, sstep(1.5, -0.5, hh - (water ?? 0)) * 0.9); // red earth at the water's edge
        out.lerp(rock, sstep(0.7, 1.1, sl) * 0.8);
        const pk = landmarks[0];
        if (pk && Math.hypot(x - pk.x, z - pk.z) < 95) out.lerp(granite, sstep(10, 40, hh - base));
        return out;
      };
      break;
    }
    case "tatacoa": {
      const floor = C("#dca873"), grey = C("#b0a498");
      color = (_h, _sl, x, z, out) => {
        out.copy(floor); // the stripes on the cliffs are painted in Terrain.tsx
        // the grey zone of the desert (Los Hoyos)
        return out.lerp(grey, sstep(0.55, 0.7, fbm(x / 260, z / 260, 74)) * 0.75);
      };
      break;
    }
    case "cartagena": {
      const sand = C("#efd894"), grass = C("#8fc94e"), dark = C("#5f9a3a"), rock = C("#b39a6c");
      color = (hh, sl, x, z, out) => {
        const rel = hh - (water ?? base);
        out.copy(sand).lerp(grass, sstep(1.6, 3.2, rel));
        out.lerp(dark, sstep(25, 70, rel) * 0.7);
        return out.lerp(rock, sstep(0.6, 1.0, sl) * 0.7);
      };
      break;
    }
    case "cali": {
      const cane = C("#a3d13a"), grass = C("#62b83a"), forest = C("#2f7d38"), rock = C("#6f7a68");
      color = (hh, sl, x, z, out) => {
        const rel = hh - base;
        // patchwork of cane fields on the valley floor
        const field = Math.floor(x / 60) * 7 + Math.floor(z / 45) * 13;
        out.copy(grass).lerp(cane, (Math.sin(field) * 0.5 + 0.5) * (1 - sstep(4, 14, rel)));
        out.lerp(forest, sstep(14, 60, rel));
        return out.lerp(rock, sstep(0.75, 1.1, sl) * 0.7);
      };
      break;
    }
    case "comuna_13": {
      const low = C("#5c6a78"), mid = C("#46506e"), high = C("#30355c");
      color = (hh, _sl, x, z, out) => {
        const rel = hh - base;
        out.copy(low).lerp(mid, sstep(10, 80, rel)).lerp(high, sstep(120, 300, rel));
        return out.lerp(tmp.set("#5a7a6a"), fbm(x / 40, z / 40, 75) * 0.3);
      };
      break;
    }
    default: {
      const grass = C("#58b83e"), rock = C("#8a8478");
      color = (_hh, sl, _x, _z, out) => out.copy(grass).lerp(rock, sstep(0.6, 1, sl));
    }
  }

  return {
    id: def.id,
    biome,
    night: !!def.night,
    height,
    distance: (x, z) => nearest(x, z).d,
    water,
    base,
    cx,
    cz,
    hx,
    hz,
    landmarks,
    color,
  };
}
