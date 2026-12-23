import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ghostAt, ghostRun } from "@/lib/game/ghost";
import { buildVehicle } from "@/lib/game/vehicles";
import type { CarId, DriverId, PaintId } from "@/lib/game/garage";
import { run } from "@/lib/game/run";
import { headingAt, toWorld } from "@/lib/track";
import { nameTag } from "./Rivals";

/** The see-through kart you chase in a time trial. It never touches you. */
export function GhostCar() {
  const g = ghostRun.rival;
  const root = useMemo(() => {
    if (!g) return null;
    const rig = buildVehicle(g.car as CarId, g.paint as PaintId, g.driver as DriverId);
    rig.flames.visible = rig.shield.visible = false;
    const blob = rig.root.getObjectByName("blob");
    if (blob) blob.visible = false;
    const fade = (m: THREE.Material) => Object.assign(m.clone(), { transparent: true, opacity: m.opacity * 0.4 });
    rig.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = false;
      if (m.userData.outline) m.visible = false;
      else m.material = Array.isArray(m.material) ? m.material.map(fade) : fade(m.material);
    });
    const tag = nameTag(`👻 ${g.name}`, "#bfe9ff");
    tag.position.y = g.car === "chiva" ? 4.4 : 3.1;
    rig.root.add(tag);
    return rig.root;
  }, [g]);

  useFrame(() => {
    if (!g || !root) return;
    const p = ghostAt(g, run.time);
    toWorld(p.z, p.lat, 0, root.position);
    root.rotation.y = headingAt(p.z);
    root.visible = run.time < g.time; // gone once it takes the flag
  });

  return root ? <primitive object={root} /> : null;
}
