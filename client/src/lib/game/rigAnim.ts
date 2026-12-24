import * as THREE from "three";
import type { CarRig } from "./vehicles";
import type { DriverId } from "./garage";

/**
 * Brings a kart and its driver to life. Shared by the player's car and the rivals:
 * you describe what the car is doing and this poses the body, wheels, driver and hands.
 */
export interface RigPose {
  speed: number; // m/s
  steer: number; // -1..1
  pitch: number; // slope of the road under the car
  air: boolean;
  vy: number; // vertical speed while in the air
  offroad: boolean;
  nitro: boolean;
  drift: number; // -1..1: sliding left / right
  dizzy: boolean; // spinning out after a hit
  star: boolean; // powered up
  cheer: number; // seconds of celebration left
  throwing: number; // seconds left of the throwing gesture (0.35 -> 0)
  look?: number; // -1..1: someone right next to you, on the right (-) or left (+)
  sad?: boolean; // lost
}

export const THROW_TIME = 0.35;

/** Everyone celebrates in their own way: how high and fast they hop, how they sway, nod and turn, and what the hands do. */
type Party = { hop: number; rate: number; sway: number; nod: number; turn?: number; hands: "pump" | "chest" | "claws" | "wide" | "one" | "clap" };
const PARTY: Record<DriverId, Party> = {
  pixel: { hop: 0.26, rate: 9, sway: 0.1, nod: 0.05, hands: "pump" },
  chiguiro: { hop: 0.03, rate: 3.2, sway: 0.22, nod: 0.05, hands: "one" }, // too relaxed to jump
  tucan: { hop: 0.08, rate: 10, sway: 0.08, nod: 0.38, hands: "clap" }, // pecks the air
  rana: { hop: 0.42, rate: 7, sway: 0.05, nod: 0.1, hands: "wide" }, // it's a frog
  oso: { hop: 0.05, rate: 8, sway: 0.16, nod: -0.12, hands: "chest" },
  jaguar: { hop: 0.06, rate: 5, sway: 0.12, nod: -0.4, hands: "claws" }, // roars
  titi: { hop: 0.16, rate: 8, sway: 0.42, nod: 0.05, hands: "pump" }, // can't stop dancing
  condor: { hop: 0.12, rate: 5, sway: 0.1, nod: -0.1, hands: "wide" }, // wings out
  nexi: { hop: 0.02, rate: 6, sway: 0.05, nod: 0, turn: 1, hands: "claws" }, // spins its head
};

const UP = new THREE.Vector3(0, 1, 0);
const reach = new THREE.Vector3();

const lerp = THREE.MathUtils.lerp;

/** Returns true on the frame the car lands from a jump. */
export function animateRig(rig: CarRig, p: RigPose, t: number, dt: number): boolean {
  const a = rig.anim;
  const k = (rate: number) => Math.min(1, dt * rate);
  const sp = Math.min(1, p.speed / 20);

  // --- feel the forces
  const accel = (p.speed - a.prevSpeed) / Math.max(dt, 1e-3);
  a.prevSpeed = p.speed;
  const wantPitch = THREE.MathUtils.clamp(-accel * 0.006, -0.1, 0.08) - (p.nitro ? 0.09 : 0);
  a.pitch += (wantPitch - a.pitch) * k(6);
  a.steer += (p.steer - a.steer) * k(9);
  a.drift += (p.drift - a.drift) * k(8);

  // --- squash and stretch: landing, getting hit, and the kick of a boost
  const landed = a.wasAir && !p.air;
  if (landed) a.squash = 1;
  a.wasAir = p.air;
  if (p.dizzy && !a.wasDizzy) a.squash = 1;
  a.wasDizzy = p.dizzy;
  if (p.nitro && !a.wasNitro) a.kick = 1;
  a.wasNitro = p.nitro;
  a.squash = Math.max(0, a.squash - dt * 4);
  a.kick = Math.max(0, a.kick - dt * 2.2);
  const sq = Math.sin(a.squash * Math.PI) * 0.2;
  const st = Math.sin(a.kick * Math.PI) * 0.16 + (p.nitro ? 0.04 : 0);
  const pulse = p.star ? Math.sin(t * 18) * 0.05 : 0;
  rig.body.scale.set(1 + sq * 0.5 - st * 0.45 + pulse, 1 - sq + pulse, 1 + sq * 0.3 + st + pulse);

  // --- body: roll out of corners, tip into a drift, shake at idle, bounce on rough ground
  rig.body.rotation.x = -p.pitch + (p.air ? -p.vy * 0.025 : a.pitch);
  rig.body.rotation.z = lerp(rig.body.rotation.z, a.steer * 0.07 - a.drift * 0.13, k(8));
  const idle = (1 - Math.min(1, p.speed / 6)) * Math.sin(t * 46 + a.seed) * 0.012; // the engine ticking over on the grid
  const bounce = p.air ? 0 : Math.sin(t * 22 + a.seed) * (p.offroad ? 0.06 : 0.012) * sp;
  const driftBob = Math.abs(a.drift) * Math.abs(Math.sin(t * 16)) * 0.035;
  rig.body.position.y = bounce + idle + driftBob;

  const roll = (p.speed * dt) / 0.42;
  for (const w of rig.wheels) w.rotation.x += roll;
  for (const w of rig.frontWheels) w.rotation.y = a.steer * 0.4;

  rig.steering.rotation.z = -a.steer * 0.9;

  // --- ears, crests, antennas stream back with speed
  const flow = Math.min(1, p.speed / 55);
  rig.wobble.forEach((w, i) => {
    const flop = Math.sin(t * 9 + i * 1.7 + a.seed) * 0.08 * (p.offroad ? 2.5 : 1);
    w.rotation.x = (w.userData.baseX ?? 0) - 0.25 - flow * 0.9 + flop + (p.cheer > 0 ? Math.sin(t * 20 + i) * 0.3 : 0);
  });

  // --- the driver: leans into corners, looks where they're going, gets thrown about
  const d = rig.driver;
  const party = PARTY[rig.driverId] ?? PARTY.pixel;
  const cheer = (a.cheer = lerp(a.cheer, p.cheer > 0 ? 1 : 0, k(10)));
  const dizzy = (a.dizzy = lerp(a.dizzy, p.dizzy ? 1 : 0, k(p.dizzy ? 14 : 4)));
  const sad = (a.sad = lerp(a.sad, p.sad ? 1 : 0, k(4)));
  const still = (1 - Math.min(1, p.speed / 8)) * (1 - cheer) * (1 - sad); // waiting: look around
  const s = t + a.seed;
  // glance left, right, ahead: holds a pose, then snaps to the next one like a real head
  const glance = Math.round(Math.sin(s * 0.7) * 1.4 + Math.sin(s * 1.9) * 0.6) * 0.42 * still;
  a.look += ((p.look ?? 0) * 0.75 * (1 - cheer) + glance - a.look) * k(7);
  const beat = s * party.rate;

  const h = Math.min(dt, 0.05);
  const wantRoll = -a.steer * 0.3 - a.drift * 0.18;
  a.rollV += ((wantRoll - a.roll) * 130 - a.rollV * 11) * h;
  a.roll += a.rollV * h;
  d.rotation.z = a.roll + dizzy * Math.sin(t * 13) * 0.35 + cheer * Math.sin(beat) * party.sway;
  d.rotation.y = a.steer * 0.45 + a.look + dizzy * Math.sin(t * 9) * 0.6 + sad * Math.sin(s * 1.6) * 0.3 + (party.turn ? cheer * beat * party.turn : 0);
  d.rotation.x =
    THREE.MathUtils.clamp(a.pitch * -2.2, -0.25, 0.3) + (p.nitro ? -0.22 : 0) + dizzy * Math.cos(t * 11) * 0.2 +
    cheer * party.nod * (0.5 + 0.5 * Math.sin(beat)) + sad * 0.42 + (p.air ? THREE.MathUtils.clamp(-p.vy * 0.02, -0.25, 0.25) : 0);
  const hop = Math.abs(Math.sin(beat));
  d.position.y = a.driverY + hop * party.hop * cheer + Math.sin(t * 22 + a.seed) * 0.012 * sp - sad * 0.07;
  // breathing at rest, squash and stretch in the hops
  const dsq = 1 + Math.sin(s * 2.4) * 0.018 * still + (hop - 0.4) * 0.16 * cheer * Math.min(1, party.hop * 5) - Math.sin(a.squash * Math.PI) * 0.18;
  d.scale.set(1 / dsq, dsq, 1 / dsq);

  // --- eyes: blink, wide open when hit, happy squint when celebrating
  const blink = s % 3.7 < 0.13 ? 0.1 : 1;
  const lid = Math.min(blink, 1 - cheer * 0.45 - sad * 0.45) * (1 + dizzy * 0.5);
  for (const e of rig.eyes) e.scale.y = lid;

  // --- the condor has wings on its shoulders: folded, spread in the air, flapping at a party
  if (rig.driverId === "condor") {
    const open = Math.max(cheer, p.air ? 1 : 0);
    rig.wobble.slice(1).forEach((w, i) => (w.rotation.z = (i === 0 ? 1 : -1) * (0.7 - open * (0.9 + Math.sin(t * 13) * 0.5))));
  }

  rig.stars.visible = dizzy > 0.3;
  if (rig.stars.visible) rig.stars.rotation.y = t * 7;

  // --- hands: on the wheel, in the air when celebrating, swinging when throwing
  const th = p.throwing > 0 ? Math.sin((1 - p.throwing / THROW_TIME) * Math.PI) : 0;
  rig.hands.forEach((hand, i) => {
    const side = i === 0 ? 1 : -1;
    const b = hand.userData.base as THREE.Vector3;
    const wave = Math.sin(t * 14 + i * 1.3 + a.seed);
    const alt = Math.sin(beat + (i ? Math.PI : 0)); // one hand, then the other
    // on the wheel, fingers drumming while waiting
    let x = b.x, y = b.y + side * a.steer * 0.09 + Math.max(0, alt) * 0.035 * still, z = b.z;
    // hang on tight in a drift / flail when dizzy
    y += dizzy * (0.35 + wave * 0.15);
    x += dizzy * side * 0.15;
    // the party
    let px = side * 0.5, py = b.y + 0.72 + wave * 0.12, pz = 0.05; // pump: both fists
    if (party.hands === "chest") (px = side * 0.14), (py = 0.0), (pz = 0.32 + Math.max(0, alt) * 0.3);
    else if (party.hands === "claws") (px = side * (0.48 + alt * 0.05)), (py = b.y + 0.42 + alt * 0.1), (pz = 0.4);
    else if (party.hands === "wide") (px = side * 0.72), (py = b.y + 0.4 + hop * 0.4), (pz = 0);
    else if (party.hands === "clap") (px = side * (0.06 + hop * 0.3)), (py = b.y + 0.35), (pz = 0.42);
    else if (party.hands === "one") i === 1 ? ((px = side * (0.42 + Math.sin(beat) * 0.12)), (py = b.y + 0.75)) : ((px = b.x), (py = b.y), (pz = b.z));
    x = lerp(x, px, cheer);
    y = lerp(y, py, cheer);
    z = lerp(z, pz, cheer);
    // lost: hands on the face
    x = lerp(x, side * 0.15, sad);
    y = lerp(y, 0.3, sad);
    z = lerp(z, 0.46, sad);
    // throw with the right hand: wind up behind the head, then forward
    if (i === 1 && th > 0) {
      y += th * 0.75;
      z += p.throwing > THROW_TIME * 0.6 ? -th * 0.5 : th * 0.35;
    }
    hand.position.set(x, y, z);

    const arm = rig.arms[i];
    reach.set(x, y, z).sub(arm.position);
    const len = Math.max(0.05, reach.length());
    arm.scale.y = len;
    arm.quaternion.setFromUnitVectors(UP, reach.divideScalar(len));
  });

  return landed;
}
