import { useLayoutEffect, useMemo, useRef } from "react";
import { burst } from "@/lib/game/fx";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildVehicle, type CarRig } from "@/lib/game/vehicles";
import { run } from "@/lib/game/run";
import { race } from "@/lib/game/race";
import { animateRig, THROW_TIME, type RigPose } from "@/lib/game/rigAnim";
import { roadPitch } from "@/lib/track";
import { groundHeight } from "@/lib/game/physics";
import { useProfile } from "@/lib/stores/useProfile";
import type { CarId, DriverId, PaintId } from "@/lib/game/garage";

/** The player's car. Purely visual: it reads the live `run` state. */
export function Car() {
  const { car, paint, driver } = useProfile.getState();
  const rig = useMemo(() => buildVehicle(car, paint, driver), [car, paint, driver]);
  const blob = useMemo(() => rig.root.getObjectByName("blob") as THREE.Mesh, [rig]);
  // Chiva Express: for a few seconds you ARE a chiva
  const chiva = useMemo(() => (car === "chiva" ? null : buildVehicle("chiva", paint, driver)), [car, paint, driver]);
  const wasChiva = useRef(false);
  const tmpCol = useMemo(() => new THREE.Color(), []);
  const anim = useRef<RigPose>({ speed: 0, steer: 0, pitch: 0, air: false, vy: 0, offroad: false, nitro: false, drift: 0, dizzy: false, star: false, cheer: 0, throwing: 0 });
  const smoke = useRef(0);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const z = run.z;
    const y = groundHeight();
    rig.root.position.set(run.wx, y + run.y, run.wz);
    const x = run.wx;

    // the car faces where it's going, plus the drift slide angle
    const slide = 0; // the slide angle is real now (run.rel vs run.vdir)
    const trickSpin = run.trick > 0 ? (1 - run.trick / 0.55) * Math.PI * 2 : 0; // a full 360 in the air
    rig.root.rotation.set(0, run.heading + run.rel + slide + trickSpin + (run.spin > 0 ? (1 - run.spin) * Math.PI * 4 : 0), 0);
    if (run.cheer > 0) run.cheer -= delta;
    if (run.throwT > 0) run.throwT -= delta;
    const pose = anim.current;
    pose.speed = run.speed;
    pose.steer = run.steer;
    pose.pitch = roadPitch(z);
    pose.air = run.airborne;
    pose.vy = run.vy;
    pose.offroad = run.offroad;
    pose.nitro = run.nitroTime > 0;
    pose.drift = THREE.MathUtils.clamp((run.rel - run.vdir) * 2.2, -1, 1);
    pose.dizzy = run.spin > 0;
    pose.star = run.star > 0;
    pose.cheer = race.finishedAt !== null && run.lastPos > 0 && run.lastPos <= 3 ? 1 : run.cheer;
    pose.throwing = run.throwT;
    // someone alongside? look at them
    const beside = race.racers.find((r) => Math.abs(r.z - run.z) < 4 && r.finishedAt === null);
    pose.look = beside ? Math.sign(beside.lat - run.lat) : 0;
    // landing: a puff of dust
    if (animateRig(rig, pose, t, delta)) burst(x, y + 0.2, rig.root.position.z, ["#c9a46a", "#e6d2a8", "#8b6b3e"], 14, 5, 2.5, 0.22);
    // wheel-spin smoke off the line and tyre smoke in a slide
    smoke.current -= delta;
    if (smoke.current <= 0 && !run.airborne && ((run.speed > 3 && run.speed < 22 && rig.anim.pitch < -0.02) || Math.abs(pose.drift) > 0.6)) {
      smoke.current = 0.09;
      burst(x - Math.sin(rig.root.rotation.y) * 1.5, y + 0.25, rig.root.position.z - Math.cos(rig.root.rotation.y) * 1.5, ["#ffffff", "#dfe6ee", "#c5ccd6"], 1, 1, 1.4, 0.13);
    }

    // shrunk by an apagón
    const size = run.tiny > 0 ? 0.55 : run.giant > 0 ? 1.7 : 1;
    if (Math.abs(rig.root.scale.x - size) > 0.005) rig.root.scale.setScalar(THREE.MathUtils.lerp(rig.root.scale.x, size, Math.min(1, delta * 9)));
    // transformed into a chiva
    const isChiva = !!chiva && run.bullet > 0;
    if (isChiva !== wasChiva.current) {
      wasChiva.current = isChiva;
      burst(x, y + 1.2, rig.root.position.z, ["#ffffff", "#FCD116", "#CE1126", "#003893"], 26, 8, 7, 0.17);
    }
    if (chiva) {
      chiva.root.visible = isChiva;
      rig.root.visible = !isChiva;
      if (isChiva) {
        chiva.root.position.copy(rig.root.position);
        chiva.root.rotation.copy(rig.root.rotation);
        pose.cheer = 1;
        animateRig(chiva, pose, t, delta);
        chiva.flames.visible = true;
        chiva.flames.scale.set(1.4, 1.4, 1.2 + Math.random() * 0.8);
      }
    }

    // blink while invulnerable after a hit
    rig.body.visible = run.invulnerable > 0 && run.invulnerable < 50 ? Math.floor(t * 14) % 2 === 0 : true;

    rig.flames.visible = run.nitroTime > 0;
    if (rig.flames.visible) rig.flames.scale.set(1, 1, 0.8 + Math.random() * 0.6);

    rig.shield.visible = run.shield || run.star > 0;
    // panela: the aura cycles through the rainbow
    const sm = rig.shield.material as THREE.MeshStandardMaterial;
    if (run.star > 0) {
      tmpCol.setHSL((t * 1.6) % 1, 1, 0.6);
      sm.color.copy(tmpCol);
      sm.emissive.copy(tmpCol);
    } else {
      sm.color.set("#5fd8ff");
      sm.emissive.set("#24A0CE");
    }
    if (rig.shield.visible) {
      const p = 1 + Math.sin(t * 5) * 0.04;
      rig.shield.scale.set(0.85 * p, 0.62 * p, (rig.length / 3.9) * 1.05 * p);
    }

    if (blob) {
      blob.position.y = -run.y + 0.04;
      const s = Math.max(0.4, 1 - run.y * 0.15);
      blob.scale.set(s, s, 1);
    }
  });

  return (
    <>
      <primitive object={rig.root} />
      {chiva && <primitive object={chiva.root} visible={false} />}
    </>
  );
}

const POWER_EVERY = 5; // s between two power moves on the showcase

/** Showcase car for the title screen, garage and driver choice. With `demo` the driver shows off their power every few seconds; `solo` leaves the kart out. */
export function ShowcaseCar({
  car,
  paint,
  driver,
  demo = false,
  solo = false,
  ...props
}: JSX.IntrinsicElements["group"] & { car?: CarId; paint?: PaintId; driver?: DriverId; demo?: boolean; solo?: boolean }) {
  const sel = useProfile();
  const c = car ?? sel.car;
  const p = paint ?? sel.paint;
  const d = driver ?? sel.driver;
  const rig = useMemo(() => {
    const r = buildVehicle(c, p, d);
    if (solo) {
      for (const o of [...r.root.children, ...r.body.children]) o.visible = o === r.body || o === r.driver;
      r.driver.position.set(0, 0, 0);
      r.anim.driverY = 0.52;
    }
    return r;
  }, [c, p, d, solo]);
  const clock = useRef(0);
  const pose = useMemo<RigPose>(() => ({ speed: 0, steer: 0, pitch: 0, air: false, vy: 0, offroad: false, nitro: false, drift: 0, dizzy: false, star: false, cheer: 0, throwing: 0 }), []);
  useLayoutEffect(() => {
    clock.current = 0; // a new driver starts with their move
  }, [rig]);
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    clock.current += dt;
    const u = demo ? (clock.current % POWER_EVERY) / 2.2 : 2; // 0..1 during the move
    const on = u < 1;
    const arc = on ? Math.sin(u * Math.PI) : 0;
    pose.cheer = on ? 1 : 0;
    pose.star = on && d === "oso";
    pose.nitro = on && (d === "jaguar" || d === "pixel" || d === "condor");
    pose.throwing = on && (d === "titi" || d === "tucan") ? THROW_TIME * (1 - ((u * 4) % 1)) : 0;
    if (pose.throwing) pose.cheer = 0;
    animateRig(rig, pose, state.clock.elapsedTime, dt);
    rig.flames.visible = pose.nitro && !solo;
    rig.root.scale.setScalar(1 + (d === "oso" ? arc * 0.3 : 0));
    rig.root.position.y = d === "condor" ? arc * (solo ? 0.45 : 0.9) : 0;
    rig.root.rotation.y = on && (d === "pixel" || d === "rana") ? (1 - (1 - u) ** 3) * Math.PI * 2 : 0;
  });
  return (
    <group {...props}>
      <primitive object={rig.root} />
    </group>
  );
}
