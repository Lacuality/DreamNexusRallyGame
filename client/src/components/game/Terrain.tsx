import { useEffect, useLayoutEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { sessionCircuit } from "@/lib/game/session";
import { circuitById } from "@/lib/game/circuits";
import { terrainFor, setCurrentTerrain, type TerrainField } from "@/lib/game/terrain";
import { toonMat, NOISE_GLSL } from "@/lib/game/toon";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { firCrown, leafyCrown, cactusColumn } from "@/lib/game/flora";
import { palmCrown, buildSkyline, buildBoats } from "@/lib/game/caribe";
import { mood } from "@/lib/game/laps";
import { worldTime } from "@/lib/game/models";
import { blendedBiome } from "@/lib/stores/useBiome";
import { useSettings } from "@/lib/stores/useSettings";

/**
 * The landscape around a circuit: one heightfield mesh (fine near the track,
 * coarse towards the horizon), lake or sea, forests / cacti / houses on the
 * slopes, and the local landmark.
 */

const INNER_CELL = 8; // metres between vertices around the track
const OUTER_STEPS = 28; // rings of growing cells out to the horizon
const HORIZON = 1500; // how far past the track area the land goes

/** Vertex positions along one axis: even spacing in the middle, stretching out to the horizon. */
function axis(c: number, A: number) {
  const ni = Math.max(2, Math.round((2 * A) / INNER_CELL));
  const inner: number[] = [];
  for (let i = 0; i <= ni; i++) inner.push(c - A + (2 * A * i) / ni);
  const out: number[] = [];
  for (let j = 1; j <= OUTER_STEPS; j++) {
    const s = j / OUTER_STEPS;
    out.push(A + HORIZON * (s * 0.25 + 0.75 * s * s));
  }
  return [...out.slice().reverse().map((d) => c - d), ...inner, ...out.map((d) => c + d)];
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Valley haze: low ground fades like the road, peaks stand out. Needs `vHazeY` (world height) and `uBase`. */
const HAZE = `#ifdef USE_FOG
  float lowF = smoothstep(fogNear, fogFar, vFogDepth) * (1.0 - smoothstep(uBase + 6.0, uBase + 110.0, vHazeY)) * 0.8;
  float farF = smoothstep(250.0, 2400.0, vFogDepth) * 0.8;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, max(lowF, farF));
#endif`;

/** Trees and houses on the slopes fade exactly like the ground they stand on. */
function hazed<T extends THREE.Material>(m: T, field: TerrainField): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBase = { value: field.base };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vHazeY;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHazeY = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vHazeY;\nuniform float uBase;")
      .replace("#include <fog_fragment>", HAZE);
  };
  m.customProgramCacheKey = () => "hazed";
  return m;
}

/** The ground: blotches and grain, wet sand at the waterline, and the desert's stripes on steep cliffs. */
function terrainMaterial(field: TerrainField) {
  const m = toonMat({ vertexColors: true, roughness: 1 });
  const desert = field.biome === "tatacoa";
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBase = { value: field.base };
    shader.uniforms.uSea = { value: field.water ?? -999 };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vHazeY;\nvarying vec2 vTerrXZ;\nvarying float vUp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvec4 terrW = modelMatrix * vec4(transformed, 1.0);\nvHazeY = terrW.y;\nvTerrXZ = terrW.xz;\nvUp = normal.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vHazeY;\nvarying vec2 vTerrXZ;\nvarying float vUp;\nuniform float uBase;\nuniform float uSea;\n${NOISE_GLSL}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         ${desert ? `
         float sy = (vHazeY - uBase) / 2.6 + vNoise(vTerrXZ * 0.05) * 1.6 + vNoise(vTerrXZ * 0.4) * 0.25;
         float sf = fract(sy), si = floor(sy);
         vec3 sa = mix(vec3(0.52, 0.12, 0.05), vec3(0.76, 0.36, 0.14), nHash(vec2(si, 3.7)));
         vec3 sb = mix(vec3(0.52, 0.12, 0.05), vec3(0.76, 0.36, 0.14), nHash(vec2(si + 1.0, 3.7)));
         diffuseColor.rgb = mix(diffuseColor.rgb, mix(sa, sb, smoothstep(0.8, 1.0, sf)), smoothstep(0.985, 0.88, vUp) * 0.85);` : ""}
         float ground = vNoise(vTerrXZ * 0.12) * 0.55 + vNoise(vTerrXZ * 0.9) * 0.3 + vNoise(vTerrXZ * 5.0) * 0.15;
         diffuseColor.rgb *= 0.74 + 0.5 * ground;
         float wetSand = 1.0 - smoothstep(0.1, 0.75, vHazeY - uSea);
         diffuseColor.rgb *= mix(1.0, 0.62, wetSand);`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(1.0, 0.3, wetSand);")
      .replace("#include <fog_fragment>", HAZE);
  };
  m.customProgramCacheKey = () => (desert ? "terrain-desert" : "terrain");
  return m;
}

function buildMesh(field: TerrainField) {
  const xs = axis(field.cx, field.hx + 170);
  const zs = axis(field.cz, field.hz + 170);
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3);
  const col = new Float32Array(nx * nz * 3);
  const H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = field.height(xs[i], zs[j]);
  const c = new THREE.Color();
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const h = H[k];
      const i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nz - 1, j + 1);
      const gx = (H[j * nx + i1] - H[j * nx + i0]) / Math.max(1e-3, xs[i1] - xs[i0]);
      const gz = (H[j1 * nx + i] - H[j0 * nx + i]) / Math.max(1e-3, zs[j1] - zs[j0]);
      const slope = Math.hypot(gx, gz);
      pos[k * 3] = xs[i];
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = zs[j];
      field.color(h, slope, xs[i], zs[j], c);
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  /** height of the actual triangles (what you see), for checks */
  const find = (arr: number[], v: number) => {
    let lo = 0, hi = arr.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (arr[mid] <= v) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const meshHeight = (x: number, z: number) => {
    const i = find(xs, x), j = find(zs, z);
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]), v = (z - zs[j]) / (zs[j + 1] - zs[j]);
    const a = H[j * nx + i], b = H[j * nx + i + 1], d = H[(j + 1) * nx + i], e = H[(j + 1) * nx + i + 1];
    return u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v);
  };
  (window as any).__meshH = meshHeight;
  return geo;
}

/** shallow, middle and deep water, and how much surf there is */
const WATER: Record<string, [string, string, string, number]> = {
  cartagena: ["0.16, 0.78, 0.72", "0.01, 0.42, 0.55", "0.005, 0.13, 0.32", 1],
  pueblo: ["0.16, 0.50, 0.40", "0.03, 0.30, 0.34", "0.01, 0.15, 0.25", 0.3], // the calm green reservoir of Guatapé
};

/** Sea or lake: clear over the shallows, darker further out, foam on the shore, sun on the ripples. */
function buildWater(field: TerrainField, land: THREE.BufferGeometry) {
  // same grid as the land, so the depth (and the foam) follows the shoreline exactly
  const sea = field.water!;
  const [shallow, mid, deep, surf] = WATER[field.biome] ?? WATER.pueblo;
  const src = land.attributes.position;
  const pos = new Float32Array(src.count * 3), depth = new Float32Array(src.count);
  const nor = new Float32Array(src.count * 3);
  for (let i = 0; i < src.count; i++) {
    pos[i * 3] = src.getX(i);
    pos[i * 3 + 1] = sea;
    pos[i * 3 + 2] = src.getZ(i);
    nor[i * 3 + 1] = 1;
    depth[i] = sea - src.getY(i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("aDepth", new THREE.BufferAttribute(depth, 1));
  // only the squares that touch water
  const idx = land.index!, keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
    if (Math.max(depth[a], depth[b], depth[c]) > -0.1) keep.push(a, b, c);
  }
  geo.setIndex(keep);
  const m = toonMat({ color: "#ffffff", transparent: true, roughness: 0.12 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aDepth;\nvarying float vDepth;\nvarying vec2 vSea;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDepth = aDepth;\nvSea = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vDepth;\nvarying vec2 vSea;\nuniform float uTime;\n${NOISE_GLSL}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         float patches = vNoise(vSea * 0.02) * 2.0;
         vec3 shallow = vec3(${shallow}), mid = vec3(${mid}), deep = vec3(${deep});
         diffuseColor.rgb = mix(mix(shallow, mid, smoothstep(0.4, 3.5, vDepth + patches * 0.5)), deep, smoothstep(4.0, 11.0, vDepth + patches));
         // waves roll in: lines of foam that move towards the beach and break up
         float wob = vNoise(vSea * 0.22 + uTime * 0.15) * 1.1;
         float swash = smoothstep(0.34 + 0.16 * sin(uTime * 0.9), 0.0, vDepth + wob * 0.18);
         float roll = smoothstep(0.86, 0.98, sin(vDepth * 5.0 + uTime * 1.3 + wob * 2.4)) * smoothstep(2.4, 0.3, vDepth) * smoothstep(0.35, 0.6, vNoise(vSea * 0.6));
         float foam = clamp(swash + roll * 0.8, 0.0, 1.0) * ${surf.toFixed(2)};
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam);
         diffuseColor.a = max(foam, smoothstep(-0.05, 1.6, vDepth) * 0.55 + 0.4);`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, foam);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
         float calm = 1.0 / (1.0 + length(vViewPosition) * 0.012);
         vec2 s1 = vSea * 0.35 + vec2(uTime * 0.5, uTime * 0.3), s2 = vSea.yx * 1.3 - vec2(uTime * 0.7, uTime * 0.4);
         vec2 slope = (vec2(vNoise(s1), vNoise(s1 + 31.7)) - 0.5) * 0.24 + (vec2(vNoise(s2), vNoise(s2 + 17.3)) - 0.5) * 0.2;
         normal = normalize((viewMatrix * vec4(normalize(vec3(slope.x * calm, 1.0, slope.y * calm)), 0.0)).xyz);`,
      )
      .replace(
        "#include <fog_fragment>",
        "gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(200.0, 1900.0, vFogDepth) * 0.85);",
      );
  };
  m.customProgramCacheKey = () => "water" + field.biome;
  const mesh = new THREE.Mesh(geo, m);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/* ---------- forests, cacti, houses ---------- */
type Style = "pine" | "round" | "palm" | "cactus" | "house";
const STYLE: Record<string, { style: Style; step: number; keep: number; minD: number }> = {
  andes_highland: { style: "pine", step: 11, keep: 0.5, minD: 34 },
  pueblo: { style: "round", step: 10, keep: 0.55, minD: 32 },
  tatacoa: { style: "cactus", step: 14, keep: 0.25, minD: 30 },
  cartagena: { style: "palm", step: 13, keep: 0.4, minD: 30 },
  cali: { style: "round", step: 11, keep: 0.5, minD: 34 },
  comuna_13: { style: "house", step: 9, keep: 0.75, minD: 30 },
};

function partsFor(style: Style) {
  const m = (geo: THREE.BufferGeometry, y: number) => geo.translate(0, y, 0);
  switch (style) {
    case "pine":
      return { a: m(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 5), 0.8), b: m(firCrown(3, 6, 2, 5.6), 1), ca: "#6b4a2e", cb: ["#3d7a45", "#4a8a4c", "#34693f"] };
    case "round":
      return { a: m(new THREE.CylinderGeometry(0.28, 0.38, 2.4, 5), 1.2), b: m(leafyCrown(6, 2.5), 3.8), ca: "#7a5a3c", cb: ["#4f9a3c", "#64ad42", "#3f8a3c", "#7ab548"] };
    case "palm": {
      return { a: m(new THREE.CylinderGeometry(0.15, 0.26, 7, 5), 3.5), b: m(palmCrown(8, 5, 3.2), 7), ca: "#a58460", cb: ["#4d9e35", "#5cab3c", "#3f8c33"] };
    }
    case "cactus":
      return { a: m(cactusColumn(0.42, 3.4, 5), 0), b: m(mergeGeometries([cactusColumn(0.26, 1.5, 4).translate(0.8, 1.2, 0), cactusColumn(0.26, 1.2, 4).translate(-0.8, 1.6, 0), new THREE.CylinderGeometry(0.2, 0.2, 1.6, 5).toNonIndexed().rotateZ(Math.PI / 2).translate(0, 1.5, 0)].map((g) => (g.index ? g.toNonIndexed() : g)))!, 0), ca: "#4f8a3a", cb: ["#5a9a42", "#4f8a3a"] };
    case "house": {
      const roof = new THREE.ConeGeometry(0.78, 0.45, 4);
      roof.rotateY(Math.PI / 4);
      return { a: m(new THREE.BoxGeometry(1, 1, 1), 0.5), b: m(roof, 1.2), ca: "#c26a44", cb: ["#9a3d2a", "#a8492e", "#7a3324"] };
    }
  }
}

const HOUSE_WALLS = ["#c26a44", "#d98a5a", "#e8c07a", "#7fb2d9", "#e88ab0", "#a7d07a", "#f2e2c8", "#b5583a"];

function buildScatter(field: TerrainField, high: boolean) {
  const spec = STYLE[field.biome];
  if (!spec) return null;
  const parts = partsFor(spec.style);
  const max = spec.style === "house" ? (high ? 2600 : 1300) : high ? 1700 : 850;
  const rand = rng(field.id.length * 7919 + 17);
  const items: { x: number; y: number; z: number; s: number; sy: number; r: number }[] = [];
  const margin = spec.style === "house" ? 700 : 520;
  const x0 = field.cx - field.hx - margin, x1 = field.cx + field.hx + margin;
  const z0 = field.cz - field.hz - margin, z1 = field.cz + field.hz + margin;
  const keepF = (x: number, z: number) => {
    // forests grow in patches
    const n = Math.sin(x * 0.013 + Math.sin(z * 0.009) * 2) * Math.sin(z * 0.011 + Math.cos(x * 0.007) * 2);
    return 0.5 + 0.5 * n;
  };
  for (let z = z0; z < z1; z += spec.step) {
    for (let x = x0; x < x1; x += spec.step) {
      if (rand() > spec.keep) continue;
      const px = x + (rand() - 0.5) * spec.step, pz = z + (rand() - 0.5) * spec.step;
      if (keepF(px, pz) < (spec.style === "house" ? 0.15 : 0.42)) continue;
      const d = field.distance(px, pz);
      if (d < spec.minD) continue;
      const h = field.height(px, pz);
      const rel = h - field.base;
      if (field.water !== null && h < field.water + 0.8) continue;
      if (field.biome === "andes_highland" && rel > 185) continue; // tree line
      if (field.biome === "cali" && rel < 10 && rand() < 0.8) continue; // the valley floor is cane fields
      if (spec.style === "house" && (rel < 6 || rel > 280)) continue;
      if (field.landmarks.some((l) => Math.hypot(px - l.x, pz - l.z) < 110)) continue;
      const hx = field.height(px + 3, pz), hz = field.height(px, pz + 3);
      const slope = Math.hypot(hx - h, hz - h) / 3;
      if (slope > (spec.style === "house" ? 1.3 : 0.9)) continue;
      const s = spec.style === "house" ? 5 + rand() * 4 : 0.75 + rand() * 0.9;
      const sy = spec.style === "house" ? 4 + rand() * 6 : s;
      items.push({ x: px, y: h - (spec.style === "house" ? 1 : 0.2), z: pz, s, sy, r: rand() * Math.PI * 2 });
    }
  }
  if (items.length > max) {
    // too many for the graphics card: thin them out evenly, keeping more of the ones close to the track
    const far = (i: { x: number; z: number }) => Math.hypot(Math.max(0, Math.abs(i.x - field.cx) - field.hx), Math.max(0, Math.abs(i.z - field.cz) - field.hz));
    const order = items.map((it) => ({ it, k: rand() * (1 + far(it) / 220) })).sort((a, b) => a.k - b.k);
    items.length = 0;
    for (let i = 0; i < max; i++) items.push(order[i].it);
  }
  const n = items.length;
  if (!n) return null;
  const matA = hazed(toonMat({ color: "#ffffff", roughness: 0.95 }), field);
  const matB = hazed(toonMat({ color: "#ffffff", roughness: 0.85, side: THREE.DoubleSide }), field);
  const a = new THREE.InstancedMesh(parts.a, matA, n);
  const b = new THREE.InstancedMesh(parts.b, matB, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  let windows: THREE.InstancedMesh | null = null;
  if (spec.style === "house") {
    const wg = new THREE.BoxGeometry(0.34, 0.24, 0.02);
    windows = new THREE.InstancedMesh(wg, hazed(new THREE.MeshBasicMaterial({ color: "#ffffff", fog: true }), field), n * 2);
  }
  let wi = 0;
  items.forEach((it, i) => {
    q.setFromAxisAngle(up, spec.style === "house" ? Math.atan2(field.cx - it.x, field.cz - it.z) : it.r);
    p.set(it.x, it.y, it.z);
    sc.set(it.s, it.sy, it.s);
    m4.compose(p, q, sc);
    a.setMatrixAt(i, m4);
    b.setMatrixAt(i, m4);
    const pick = (arr: string[]) => arr[Math.floor(rand() * arr.length)];
    a.setColorAt(i, c.set(spec.style === "house" ? pick(HOUSE_WALLS) : parts.ca));
    b.setColorAt(i, c.set(pick(parts.cb)));
    if (windows) {
      // two lit windows on the side that looks down the valley
      for (let k = 0; k < 2; k++) {
        if (rand() < 0.25) continue;
        const local = new THREE.Vector3(k ? 0.22 : -0.22, 0.35 + rand() * 0.35 * (it.sy / 6), 0.51);
        const world = local.clone().multiply(sc).applyQuaternion(q).add(p);
        m4.compose(world, q, new THREE.Vector3(it.s, it.s, it.s));
        windows.setMatrixAt(wi, m4);
        windows.setColorAt(wi, c.set(pick(["#ffd97a", "#ffe9b0", "#ffb35a", "#fff3d6", "#9fe0ff"])));
        wi++;
      }
    }
  });
  a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
  a.castShadow = b.castShadow = false;
  a.receiveShadow = b.receiveShadow = true;
  a.frustumCulled = b.frustumCulled = false;
  if (windows) {
    windows.count = wi;
    windows.frustumCulled = false;
  }
  return { a, b, windows };
}

/* ---------- landmarks ---------- */
/** Landmarks stand far past where the road's fog ends: only the light haze of the distance reaches them. */
function landmarkMat(p: Parameters<typeof toonMat>[0]) {
  const m = toonMat(p);
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <fog_fragment>", "gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(250.0, 2400.0, vFogDepth) * 0.8);");
  };
  m.customProgramCacheKey = () => "landmark";
  return m;
}

function buildLandmarks(field: TerrainField) {
  const g = new THREE.Group();
  const white = landmarkMat({ color: "#f4f1ea", emissive: "#ffffff", emissiveIntensity: 0.12 });
  for (const l of field.landmarks) {
    const y = field.height(l.x, l.z);
    if (l.kind === "popa") {
      // the convent on top of La Popa
      const c = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(34, 10, 26), white);
      body.position.y = 5;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(36, 2, 28), landmarkMat({ color: "#b5583a" }));
      roof.position.y = 11;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(7, 18, 7), white);
      tower.position.set(-12, 9, 0);
      c.add(body, roof, tower);
      c.position.set(l.x, y - 1, l.z);
      g.add(c);
    } else if (l.kind === "cristo") {
      // Cristo Rey, arms open over Cali
      const c = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(7, 9, 7), landmarkMat({ color: "#cfc8ba" }));
      base.position.y = 4.5;
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.4, 24, 10), white);
      robe.position.y = 21;
      const arms = new THREE.Mesh(new THREE.BoxGeometry(27, 2.4, 2.4), white);
      arms.position.y = 30;
      const head = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 10), white);
      head.position.y = 36;
      c.add(base, robe, arms, head);
      c.scale.setScalar(1.8); // bigger than life, to read from the road 400 m away
      c.position.set(l.x, y - 1, l.z);
      c.rotation.y = Math.atan2(field.cx - l.x, field.cz - l.z);
      g.add(c);
    } else if (l.kind === "torre") {
      // Torre de Cali: slim, white floors over dark glass, a mast on top
      const c = new THREE.Group();
      const box = (w: number, h: number, yy: number, x = 0, z = 0) => new THREE.BoxGeometry(w, h, w).translate(x, yy, z);
      const glass = new THREE.Mesh(box(20, 116, 58), landmarkMat({ color: "#4f6274" }));
      const shell = [box(40, 10, 5), box(23, 5, 117), box(12, 8, 123)];
      for (let f = 0; f < 21; f++) shell.push(box(21.5, 2.4, 13 + f * 5));
      for (const x of [-10, 10]) for (const z of [-10, 10]) shell.push(box(4, 118, 59, x, z));
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.4, 34, 6), landmarkMat({ color: "#d8483a" }));
      mast.position.y = 144;
      c.add(glass, new THREE.Mesh(mergeGeometries(shell)!, white), mast);
      c.position.set(l.x, y - 1, l.z);
      g.add(c);
    } else if (l.kind === "penol") {
      // the 740 steps zig-zagging up the crack of El Peñol
      const toTrack = Math.atan2(field.cx - l.x, field.cz - l.z);
      const steps = landmarkMat({ color: "#ffffff" });
      for (let i = 0; i < 16; i++) {
        const t = i / 16;
        const hh = 18 + t * 175;
        // radius of the rock at this height (inverse of its profile)
        const r = 82 * Math.pow(1 - Math.pow((hh) / 205, 1 / 0.42), 1 / 2.4) + 1.5;
        const a = toTrack + (i % 2 ? 0.06 : -0.06);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(2.2, 11, 2.2), steps);
        seg.position.set(l.x + Math.sin(a) * r, field.base + hh, l.z + Math.cos(a) * r);
        seg.rotation.set(0, a, i % 2 ? 0.5 : -0.5);
        g.add(seg);
      }
    }
  }
  return g;
}

export function Terrain() {
  const graphics = useSettings((s) => s.graphics);
  const field = useMemo(() => {
    const c = sessionCircuit();
    const t0 = performance.now();
    const f = c ? terrainFor(circuitById(c.id)) : null;
    (window as any).__terrMs = performance.now() - t0;
    return f;
  }, []);
  // before the first frame: the roadside scenery is placed on this ground then
  useLayoutEffect(() => {
    setCurrentTerrain(field);
    (window as any).__terrain = field;
    (window as any).__THREE_Color = THREE.Color;
    return () => setCurrentTerrain(null);
  }, [field]);
  const built = useMemo(() => {
    if (!field) return null;
    const t0 = performance.now();
    const geo = buildMesh(field);
    const mat = terrainMaterial(field);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const water = field.water !== null ? buildWater(field, geo) : null;
    const lm = buildLandmarks(field);
    let skyline: THREE.MeshStandardMaterial | null = null;
    if (field.biome === "cartagena" && field.water !== null) {
      const far = buildSkyline(field.cx + field.hx + 620, field.cz + 60, field.water);
      const haze = new THREE.Color();
      far.material.fog = false;
      far.material.onBeforeCompile = (shader) => {
        shader.uniforms.uHaze = { value: haze };
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform vec3 uHaze;")
          .replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 0.3);");
      };
      far.material.userData.haze = haze;
      skyline = far.material;
      lm.add(far.group, buildBoats(field.cx + field.hx + 130, field.cz, field.water));
    }
    (window as any).__terrMs += performance.now() - t0;
    return { mesh, water, landmarks: lm, skyline };
  }, [field]);
  const scatter = useMemo(() => {
    const t0 = performance.now();
    const sc = field ? buildScatter(field, graphics === "high") : null;
    (window as any).__scatMs = performance.now() - t0;
    return sc;
  }, [field, graphics]);

  // the camera has to see the mountains on the horizon
  const { camera } = useThree();
  useEffect(() => {
    if (!field) return;
    const cam = camera as THREE.PerspectiveCamera;
    const old = cam.far;
    cam.far = 3200;
    cam.near = 0.2;
    cam.updateProjectionMatrix();
    return () => {
      cam.far = old;
      cam.near = 0.1;
      cam.updateProjectionMatrix();
    };
  }, [camera, field]);

  useFrame(() => {
    if (built?.skyline) {
      built.skyline.userData.haze.set(blendedBiome().skyHorizon);
      built.skyline.emissiveIntensity = mood.dusk * 1.3; // the lights come on as the sun goes down
    }
  });

  if (!built) return null;
  return (
    <group>
      <primitive object={built.mesh} />
      {built.water && <primitive object={built.water} />}
      <primitive object={built.landmarks} />
      {scatter && <primitive object={scatter.a} />}
      {scatter && <primitive object={scatter.b} />}
      {scatter?.windows && <primitive object={scatter.windows} />}
    </group>
  );
}
