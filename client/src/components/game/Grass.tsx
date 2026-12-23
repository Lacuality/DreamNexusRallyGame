import { useMemo } from "react";
import * as THREE from "three";
import { sessionCircuit } from "@/lib/game/session";
import { circuitById } from "@/lib/game/circuits";
import { terrainFor } from "@/lib/game/terrain";
import { toWorld, lapLength, roadHalf, headingAt } from "@/lib/track";
import { toonMat } from "@/lib/game/toon";
import { worldTime } from "@/lib/game/models";
import { useSettings } from "@/lib/stores/useSettings";

/**
 * Tufts of grass along both sides of the circuit, swaying in the wind.
 * One instanced mesh; the sway happens in the vertex shader.
 */
const PALETTE: Record<string, string[] | null> = {
  andes_highland: ["#8fbf4a", "#a7b85a", "#7aa83e", "#b8a85c"],
  pueblo: ["#5cbc3e", "#7acc48", "#4aa83a"],
  tatacoa: ["#c9a25a", "#b88a4a", "#d8b46a"],
  cartagena: ["#9ccf55", "#b8d36a", "#86c04a"],
  cali: ["#8fd14a", "#a3d13a", "#6fbf3a"],
  comuna_13: ["#3f6a4a", "#4a5a3a"],
};

function tuftGeometry() {
  // five blades leaning outwards, 0.5–0.9 m tall
  const pos: number[] = [];
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + 0.3;
    const h = 0.55 + ((b * 37) % 5) * 0.08;
    const w = 0.09;
    const ox = Math.cos(a) * 0.1, oz = Math.sin(a) * 0.1;
    const tx = Math.cos(a) * 0.32, tz = Math.sin(a) * 0.32;
    const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, tx, h, tz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function Grass() {
  const graphics = useSettings((s) => s.graphics);
  const mesh = useMemo(() => {
    const c = sessionCircuit();
    if (!c) return null;
    const def = circuitById(c.id);
    const colors = PALETTE[def.biome];
    if (!colors) return null;
    const field = terrainFor(def);
    if (!field) return null;
    const L = lapLength();
    const step = graphics === "high" ? 0.55 : 1.2;
    const items: { x: number; y: number; z: number; s: number; r: number; c: string }[] = [];
    const tmp = { x: 0, y: 0, z: 0 };
    const tunnels = (def.setPieces ?? []).filter((p) => p.kind === "tunnel" || p.kind === "bridge").map((p) => [p.at * L - 20, p.at * L + p.length + 20]);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const rw = roadHalf();
    for (let z = 0; z < L; z += step) {
      if (tunnels.some(([a, b]) => z > a && z < b)) continue;
      const nearStart = z < 160 || z > L - 70;
      for (const side of [-1, 1]) {
        if (rnd() < (def.biome === "tatacoa" ? 0.6 : 0.15)) continue;
        // denser just outside the barrier, thinning out into the fields
        const lat = side * (rw + 4.4 + Math.pow(rnd(), 1.6) * 26);
        if (nearStart && Math.abs(lat) < 20) continue; // the grandstands
        toWorld(z + (rnd() - 0.5) * step, lat, 0, tmp);
        const y = field.height(tmp.x, tmp.z);
        if (field.water !== null && y < field.water + 0.3) continue;
        items.push({ x: tmp.x, y, z: tmp.z, s: 0.7 + rnd() * 0.9, r: rnd() * Math.PI * 2, c: colors[Math.floor(rnd() * colors.length)] });
      }
    }
    void headingAt;
    const mat = toonMat({ color: "#ffffff", roughness: 0.9, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = worldTime;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           vec4 gw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
           float sway = sin(uTime * 2.1 + gw.x * 0.21 + gw.z * 0.17) * 0.6 + sin(uTime * 3.7 + gw.z * 0.4) * 0.25;
           transformed.x += sway * position.y * 0.35;
           transformed.z += sway * position.y * 0.2;`,
        );
    };
    mat.customProgramCacheKey = () => "grass";
    const m = new THREE.InstancedMesh(tuftGeometry(), mat, items.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    items.forEach((it, i) => {
      q.setFromAxisAngle(up, it.r);
      p.set(it.x, it.y - 0.05, it.z);
      sc.set(it.s, it.s * (0.8 + (i % 7) * 0.08), it.s);
      m.setMatrixAt(i, m4.compose(p, q, sc));
      m.setColorAt(i, col.set(it.c));
    });
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    m.receiveShadow = true;
    return m;
  }, [graphics]);
  if (!mesh) return null;
  return <primitive object={mesh} />;
}
