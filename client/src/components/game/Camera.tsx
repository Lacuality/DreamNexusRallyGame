import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { run } from "@/lib/game/run";
import { groundHeight } from "@/lib/game/physics";
import { isCircuit, frameAt, roadHalf } from "@/lib/track";
import { input } from "@/lib/input";
import { useSettings } from "@/lib/stores/useSettings";
import { useRally } from "@/lib/stores/useRally";

/**
 * Chase camera: sits behind the car along the road direction, widens its view
 * with speed, shakes on hits. Hold B (or the 👀 button) to look behind you.
 */
export function Camera() {
  const { camera, size } = useThree();
  const pos = useRef(new THREE.Vector3(0, 4, -9));
  const look = useRef(new THREE.Vector3(0, 1, 5));
  const tmp = useRef(new THREE.Vector3());
  const car = useRef(new THREE.Vector3());
  const reducedMotion = useSettings((s) => s.reducedMotion);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const z = run.z;
    const phase = useRally.getState().phase;
    if (phase === "countdown" && run.time === 0) {
      // intro: swing round the car from the front to the chase position while the lights count down
      intro.current = Math.min(2.4, intro.current + dt);
      const k = intro.current / 2.4;
      const e = k * k * (3 - 2 * k);
      const a = Math.PI * (1 - e); // front → behind
      const r = 15 - 7 * e;
      const h = 7 - 3.6 * e;
      car.current.set(run.wx, groundHeight(), run.wz);
      const hx = Math.sin(run.heading + run.rel), hz = Math.cos(run.heading + run.rel);
      const nx = Math.cos(run.heading), nz = -Math.sin(run.heading);
      pos.current.set(car.current.x + hx * Math.cos(a) * r * -1 + nx * Math.sin(a) * r * 0.6, car.current.y + h, car.current.z + hz * Math.cos(a) * r * -1 + nz * Math.sin(a) * r * 0.6);
      look.current.set(car.current.x + hx * 4 * e, car.current.y + 1.2, car.current.z + hz * 4 * e);
      camera.position.copy(pos.current);
      camera.lookAt(look.current);
      heading.current = run.heading;
      return;
    }
    if (phase !== "countdown") intro.current = 0;
    const sp = Math.min(1.3, run.speed / 50);
    const behind = input.lookBack || input.touchLook;
    const dir = behind ? -1 : 1;

    car.current.set(run.wx, groundHeight() + run.y * 0.6, run.wz);
    // follow the car's own heading, with a little lag so corners feel like corners
    // the view turns into the corner with you (a bit less than the car does)
    let dh = run.heading + run.vdir * 0.85 + (run.rel - run.vdir) * 0.15 - heading.current;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    heading.current += dh * Math.min(1, dt * (run.drift > 0 ? 3.2 : 5));
    (window as any).__camH = heading.current; // debug
    const h = heading.current;
    const tx = Math.sin(h), tz = Math.cos(h);
    const f = { nx: Math.cos(h), nz: -Math.sin(h) };
    void z;

    const portrait = size.width < size.height;
    const kart = isCircuit(); // kart racing: low and close, the car big on screen
    const sideways = !portrait && size.height < 500; // a phone on its side: a short screen, so the car needs to be nearer
    // the camera trails about speed / 7 metres on top of this, so sideways takes some of that back
    const back = (kart ? 6.6 : 8.2) + (sideways ? -0.8 - sp * 2.2 : sp * 1.4) + (portrait ? 3 : 0);
    const height = (kart ? 2.5 : 3.4) + sp * 0.35 + (portrait ? 1.6 : 0);
    // behind the car along the road, leaning slightly into the steer / drift
    // swing out to the outside of a slide so you can see the kart's angle
    const lean = ((run.rel - run.vdir) * 2.2 + run.vdir * 0.6) * dir;
    tmp.current.set(car.current.x - tx * back * dir - f.nx * lean, 0, car.current.z - tz * back * dir - f.nz * lean);
    tmp.current.y = car.current.y + height;
    // never put the camera outside the barriers (it would look through the scenery)
    if (kart) {
      const fr = frameAt(run.z - back * 0.8);
      const cl = (tmp.current.x - fr.x) * fr.nx + (tmp.current.z - fr.z) * fr.nz;
      const lim = roadHalf() + 2.8;
      if (Math.abs(cl) > lim) {
        const d = Math.sign(cl) * lim - cl;
        tmp.current.x += fr.nx * d;
        tmp.current.z += fr.nz * d;
      }
    }
    // snap when flipping to the rear view so it doesn't swing through the car
    pos.current.lerp(tmp.current, behind !== lastBehind.current ? 1 : 1 - Math.exp(-dt * 7));

    tmp.current.set(car.current.x + tx * 9 * dir, car.current.y + (kart ? 0.9 : 1.2), car.current.z + tz * 9 * dir);
    look.current.lerp(tmp.current, behind !== lastBehind.current ? 1 : 1 - Math.exp(-dt * 10));
    lastBehind.current = behind;

    camera.position.copy(pos.current);
    // hit shake, plus a fine high-speed vibration so flat out never feels calm
    const vib = !reducedMotion && run.speed > 45 ? Math.min(0.06, (run.speed - 45) * 0.004) + (run.nitroTime > 0 ? 0.05 : 0) : 0;
    if ((run.shake > 0 || vib > 0) && !reducedMotion) {
      const s = run.shake * 0.35 + vib;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
    }
    camera.lookAt(look.current);

    const cam = camera as THREE.PerspectiveCamera;
    // the view widens with speed and punches out on nitro / turbo: that's where the sense of speed comes from
    const targetFov = (kart ? 64 : 62) + sp * 16 + (run.nitroTime > 0 ? 9 : 0) + (run.drift > 0 ? 4 : 0);
    if (Math.abs(cam.fov - targetFov) > 0.05) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 4);
      cam.updateProjectionMatrix();
    }
  });

  const lastBehind = useRef(false);
  const heading = useRef(0);
  const intro = useRef(0);
  return null;
}
