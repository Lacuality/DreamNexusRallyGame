import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { race } from "@/lib/game/race";
import { mood } from "@/lib/game/laps";
import { run } from "@/lib/game/run";

const DROPS = 700;

/** Eases the sky towards this lap's weather and sunset, and draws the rain around the camera. */
export function Weather() {
  const ref = useRef<THREE.LineSegments>(null);
  const { camera } = useThree();
  const { geo, drops } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3));
    return { geo, drops: Array.from({ length: DROPS }, () => [(Math.random() - 0.5) * 34, Math.random() * 16, (Math.random() - 0.5) * 34]) };
  }, []);

  useEffect(() => {
    mood.dusk = mood.rain = 0;
    return () => {
      mood.dusk = mood.rain = 0;
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const last = race.knockout ? race.racers.length <= 2 : race.lap >= race.laps - 1;
    const dusk = !race.events.length ? 0 : last ? 1 : Math.min(0.6, race.lap * 0.3);
    const rain = race.events[race.lap] === "lluvia" ? 1 : 0;
    mood.dusk += (dusk - mood.dusk) * Math.min(1, dt * 0.7);
    mood.rain += (rain - mood.rain) * Math.min(1, dt * 0.9);
    const lines = ref.current;
    if (!lines) return;
    lines.visible = mood.rain > 0.05;
    if (!lines.visible) return;
    const p = geo.attributes.position.array as Float32Array;
    // the faster you go, the more the rain comes at you
    const vx = -Math.sin(run.heading) * run.speed * 0.45, vz = -Math.cos(run.heading) * run.speed * 0.45;
    const wrap = (v: number) => ((((v + 17) % 34) + 34) % 34) - 17;
    drops.forEach((d, i) => {
      d[0] = wrap(d[0] + vx * dt);
      d[2] = wrap(d[2] + vz * dt);
      d[1] -= 26 * dt;
      if (d[1] < 0) d[1] += 16;
      p.set([d[0], d[1], d[2], d[0] - vx * 0.022, d[1] + 0.8, d[2] - vz * 0.022], i * 6);
    });
    geo.attributes.position.needsUpdate = true;
    lines.position.set(camera.position.x, camera.position.y - 7, camera.position.z);
    (lines.material as THREE.LineBasicMaterial).opacity = mood.rain * 0.8;
  });

  return (
    <lineSegments ref={ref} geometry={geo} frustumCulled={false} visible={false}>
      <lineBasicMaterial color="#dcecff" transparent opacity={0} depthWrite={false} />
    </lineSegments>
  );
}
