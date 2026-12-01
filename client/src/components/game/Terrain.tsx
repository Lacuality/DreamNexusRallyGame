import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { sessionCircuit } from "@/lib/game/session";
import { circuitById } from "@/lib/game/circuits";
import { terrainFor, setCurrentTerrain, type TerrainField } from "@/lib/game/terrain";
import { toonMat } from "@/lib/game/toon";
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

/** Terrain material: cel shaded, with a valley haze so low ground fades like the road and peaks stand out. */
function terrainMaterial(field: TerrainField) {
  const m = toonMat({ vertexColors: true });
  const uBase = { value: field.base };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBase = uBase;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vTerrY;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTerrY = (modelMatrix * vec4(transformed, 1.0)).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vTerrY;\nuniform float uBase;")
      .replace(
        "#include <fog_fragment>",
        `#ifdef USE_FOG
          float lowF = smoothstep(fogNear, fogFar, vFogDepth) * (1.0 - smoothstep(uBase + 6.0, uBase + 110.0, vTerrY));
          float farF = smoothstep(250.0, 2400.0, vFogDepth) * 0.8;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, max(lowF, farF));
        #endif`,
      );
  };
  m.customProgramCacheKey = () => "terrain";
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
  return { geo, extentX: xs[nx - 1] - xs[0], extentZ: zs[nz - 1] - zs[0] };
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
      return { a: m(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 5), 0.8), b: m(new THREE.ConeGeometry(1.9, 5.5, 7), 4.1), ca: "#6b4a2e", cb: ["#2f6b3a", "#3a7a40", "#28603a"] };
    case "round":
      return { a: m(new THREE.CylinderGeometry(0.28, 0.38, 2.4, 5), 1.2), b: m(new THREE.IcosahedronGeometry(2.3, 0), 3.8), ca: "#6b4a2e", cb: ["#3f9a35", "#4fae3a", "#2f8a3a", "#5aa83a"] };
    case "palm": {
      const crown = new THREE.ConeGeometry(2.8, 1.3, 7);
      crown.rotateX(Math.PI);
      return { a: m(new THREE.CylinderGeometry(0.18, 0.28, 7, 5), 3.5), b: m(crown, 7.3), ca: "#a07c52", cb: ["#3f8a3a", "#4f9a3a", "#5aa03a"] };
    }
    case "cactus":
      return { a: m(new THREE.CylinderGeometry(0.42, 0.5, 3.4, 7), 1.7), b: m(new THREE.CylinderGeometry(0.28, 0.32, 1.6, 6).rotateZ(Math.PI / 2), 2.2), ca: "#4f8a3a", cb: ["#5a9a42", "#4f8a3a"] };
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
  for (let z = z0; z < z1 && items.length < max; z += spec.step) {
    for (let x = x0; x < x1 && items.length < max; x += spec.step) {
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
  const n = items.length;
  if (!n) return null;
  const matA = toonMat({ color: "#ffffff" });
  const matB = toonMat({ color: "#ffffff" });
  const a = new THREE.InstancedMesh(parts.a, matA, n);
  const b = new THREE.InstancedMesh(parts.b, matB, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  let windows: THREE.InstancedMesh | null = null;
  if (spec.style === "house") {
    const wg = new THREE.BoxGeometry(0.34, 0.24, 0.02);
    windows = new THREE.InstancedMesh(wg, new THREE.MeshBasicMaterial({ color: "#ffffff", fog: true }), n * 2);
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
function buildLandmarks(field: TerrainField) {
  const g = new THREE.Group();
  const white = toonMat({ color: "#f4f1ea", emissive: "#ffffff", emissiveIntensity: 0.12 });
  for (const l of field.landmarks) {
    const y = field.height(l.x, l.z);
    if (l.kind === "popa") {
      // the convent on top of La Popa
      const c = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(34, 10, 26), white);
      body.position.y = 5;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(36, 2, 28), toonMat({ color: "#b5583a" }));
      roof.position.y = 11;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(7, 18, 7), white);
      tower.position.set(-12, 9, 0);
      c.add(body, roof, tower);
      c.position.set(l.x, y - 1, l.z);
      g.add(c);
    } else if (l.kind === "cristo") {
      // Cristo Rey, arms open over Cali
      const c = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(7, 9, 7), toonMat({ color: "#cfc8ba" }));
      base.position.y = 4.5;
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.4, 24, 10), white);
      robe.position.y = 21;
      const arms = new THREE.Mesh(new THREE.BoxGeometry(27, 2.4, 2.4), white);
      arms.position.y = 30;
      const head = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 10), white);
      head.position.y = 36;
      c.add(base, robe, arms, head);
      c.position.set(l.x, y - 1, l.z);
      c.rotation.y = Math.atan2(field.cx - l.x, field.cz - l.z);
      g.add(c);
    } else if (l.kind === "penol") {
      // the 740 steps zig-zagging up the crack of El Peñol
      const toTrack = Math.atan2(field.cx - l.x, field.cz - l.z);
      const steps = toonMat({ color: "#ffffff" });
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
  useEffect(() => {
    setCurrentTerrain(field);
    (window as any).__terrain = field;
    (window as any).__THREE_Color = THREE.Color;
    return () => setCurrentTerrain(null);
  }, [field]);
  const built = useMemo(() => {
    if (!field) return null;
    const t0 = performance.now();
    const { geo, extentX, extentZ } = buildMesh(field);
    const mat = terrainMaterial(field);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    let water: THREE.Mesh | null = null;
    if (field.water !== null) {
      water = new THREE.Mesh(
        new THREE.PlaneGeometry(extentX, extentZ, 1, 1),
        toonMat({ color: field.biome === "cartagena" ? "#18b3c9" : "#2f8fbf", transparent: true, opacity: 0.9, depthWrite: true }),
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(field.cx, field.water, field.cz);
      // ripples and glints drifting across the surface
      const wm = water.material as THREE.Material;
      wm.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = worldTime;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec2 vWXZ;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec2 vWXZ;\nuniform float uTime;")
          .replace(
            "#include <fog_fragment>",
            `float w1 = sin(vWXZ.x * 0.09 + uTime * 0.8 + sin(vWXZ.y * 0.05) * 2.0);
             float w2 = sin(vWXZ.y * 0.11 - uTime * 0.6 + sin(vWXZ.x * 0.04) * 2.0);
             float glint = smoothstep(0.86, 0.97, w1 * w2);
             gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), glint * 0.55);
             gl_FragColor.rgb *= 0.94 + 0.06 * w1;
             #include <fog_fragment>`,
          );
      };
      wm.customProgramCacheKey = () => "water";
      water.receiveShadow = true;
    }
    const lm = buildLandmarks(field);
    (window as any).__terrMs += performance.now() - t0;
    return { mesh, water, landmarks: lm };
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

  // the water picks up the sky's colour a little
  const tmp = useMemo(() => new THREE.Color(), []);
  useFrame((state) => {
    if (!built?.water) return;
    const m = built.water.material as THREE.MeshToonMaterial;
    const base = field?.biome === "cartagena" ? "#18b3c9" : "#2f8fbf";
    m.color.set(base).lerp(tmp.set(blendedBiome().skyTop), 0.18 + Math.sin(state.clock.elapsedTime * 0.7) * 0.03);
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
