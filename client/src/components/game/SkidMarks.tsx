import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { run } from "@/lib/game/run";
import { groundHeight } from "@/lib/game/physics";

/**
 * Black rubber left on the asphalt by the rear tyres whenever the kart slides:
 * drifts paint long arcs, a scrubbing corner leaves short streaks. Each tyre
 * writes into a ring of quads, so the oldest marks are reused.
 */
const SEGMENTS = 900; // per tyre
const WIDTH = 0.34;

function makeTrail() {
  const pos = new Float32Array(SEGMENTS * 4 * 3);
  const alpha = new Float32Array(SEGMENTS * 4 * 4); // rgba per vertex
  const idx: number[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const a = i * 4;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("color", new THREE.BufferAttribute(alpha, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  return { geo, pos, alpha, head: 0, last: null as null | { lx: number; lz: number; rx: number; rz: number; y: number } };
}

const material = () =>
  new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

export function SkidMarks() {
  const trails = useMemo(() => [makeTrail(), makeTrail()], []);
  const mat = useMemo(material, []);
  const age = useRef(0);

  useFrame(() => {
    const slip = run.rel - run.vdir;
    const sliding = !run.airborne && run.speed > 8 && (run.drift > 0 || Math.abs(slip) > 0.12) && run.spin <= 0;
    // where the rear tyres are
    const yaw = run.heading + run.rel;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const y = groundHeight() + 0.03;
    const strength = run.drift > 0 ? 0.62 : Math.min(0.55, (Math.abs(slip) - 0.1) * 2.5);
    [-0.78, 0.78].forEach((side, w) => {
      const t = trails[w];
      if (!sliding) {
        t.last = null;
        return;
      }
      const cx = run.wx - fx * 1.25 + rx * side, cz = run.wz - fz * 1.25 + rz * side;
      const cur = { lx: cx - rx * WIDTH * 0.5, lz: cz - rz * WIDTH * 0.5, rx: cx + rx * WIDTH * 0.5, rz: cz + rz * WIDTH * 0.5, y };
      const prev = t.last;
      if (prev) {
        const dx = cx - (prev.lx + prev.rx) / 2, dz = cz - (prev.lz + prev.rz) / 2;
        if (dx * dx + dz * dz < 0.36) return; // wait until the tyre has moved a bit
        const i = t.head;
        t.head = (t.head + 1) % SEGMENTS;
        const p = t.pos, k = i * 12;
        p[k] = prev.lx; p[k + 1] = prev.y; p[k + 2] = prev.lz;
        p[k + 3] = prev.rx; p[k + 4] = prev.y; p[k + 5] = prev.rz;
        p[k + 6] = cur.lx; p[k + 7] = cur.y; p[k + 8] = cur.lz;
        p[k + 9] = cur.rx; p[k + 10] = cur.y; p[k + 11] = cur.rz;
        const a = t.alpha;
        const al = Math.max(0.15, strength);
        for (let v = 0; v < 4; v++) {
          a[(i * 4 + v) * 4] = 0.05;
          a[(i * 4 + v) * 4 + 1] = 0.05;
          a[(i * 4 + v) * 4 + 2] = 0.07;
          a[(i * 4 + v) * 4 + 3] = al;
        }
        const pa = t.geo.attributes.position as THREE.BufferAttribute;
        const aa = t.geo.attributes.color as THREE.BufferAttribute;
        pa.needsUpdate = aa.needsUpdate = true;
      }
      t.last = cur;
    });
    age.current++;
  });

  return (
    <>
      {trails.map((t, i) => (
        <mesh key={i} geometry={t.geo} material={mat} frustumCulled={false} renderOrder={2} />
      ))}
    </>
  );
}
