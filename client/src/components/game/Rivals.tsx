import { tr } from "@/lib/lang";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { isGone, posAge, race, type Racer } from "@/lib/game/race";
import { run } from "@/lib/game/run";
import { session, hasRivals, classRivals, classSpeed } from "@/lib/game/session";
import { RIVALS } from "@/lib/game/circuits";
import { carById, type CarId, type DriverId, type PaintId } from "@/lib/game/garage";
import { buildVehicle, type CarRig } from "@/lib/game/vehicles";
import { room, myId } from "@/lib/game/net";
import { toWorld, headingAt, roadCurvature, roadHalf, bendAhead, cornerSpeed, roadPitch, isCircuit, roadVerticalCurve } from "@/lib/track";
import { useRally } from "@/lib/stores/useRally";
import { audioManager } from "@/lib/audio";
import { animateRig, type RigPose } from "@/lib/game/rigAnim";
import { shoveLat } from "@/lib/game/physics";
import { burst } from "@/lib/game/fx";
import { racingLine, rampLat } from "@/lib/game/laps";
import { useProfile } from "@/lib/stores/useProfile";
import { shown } from "@/lib/moderation";

const tmpV = { x: 0, y: 0, z: 0 };
/** Rough kart mass (relative): what wins a shoving match. */
const massOf = (id: string) => (id === "chiva" ? 2.2 : id === "willys" ? 1.5 : id === "taxi" ? 1.3 : id === "cuatro" ? 0.9 : id === "dn" ? 1.1 : 1);

export function nameTag(text: string, color: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "rgba(14,27,36,0.75)";
  ctx.beginPath();
  ctx.roundRect(4, 8, 248, 48, 20);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = "bold 30px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(3.2, 0.8, 1);
  s.renderOrder = 10;
  return s;
}

/** AI rivals on circuits, and friends' cars in online races. */
export function Rivals() {
  const group = useRef<THREE.Group>(null);
  const rigs = useRef(new Map<string, CarRig>());
  const steerOf = useRef(new Map<string, { h: number; s: number }>());
  const pose = useMemo<RigPose>(() => ({ speed: 0, steer: 0, pitch: 0, air: false, vy: 0, offroad: false, nitro: false, drift: 0, dizzy: false, star: false, cheer: 0, throwing: 0 }), []);
  const bumpCd = useRef(new Map<string, number>());
  const targets = useRef(new Map<string, { z: number; lat: number; y: number; speed: number }>());
  const said = useRef(new Set<string>());
  const online = session.mode === "online";

  // create the grid
  useMemo(() => {
    if (!race.active || online || race.racers.length || !hasRivals()) return;
    RIVALS.forEach((r, i) => {
      race.racers.push({
        id: `ai${i}`,
        name: r.name,
        car: r.car,
        driver: r.driver,
        paint: r.paint,
        z: 8 + Math.floor(i / 2) * 9,
        lat: i % 2 ? 3 : -3,
        y: 0,
        speed: 0,
        skill: r.skill,
        seed: i * 1.7,
        finishedAt: null,
        remote: false,
        lastSeen: 0,
        nitro: 0,
        spin: 0,
        slow: 0,
        shield: false,
        item: null,
        itemCd: 0,
        flow: (i * 0.37) % 0.6, // their supers come at different moments
      });
    });
  }, [online]);

  // online: listen for friends' positions
  useEffect(() => {
    if (!online) return;
    return room.onMessage((m) => {
      if (m.t === "pos" && m.id !== myId && !race.out.some((r) => r.id === m.id)) {
        let r = race.racers.find((x) => x.id === m.id);
        if (!r) {
          const peer = room.peers.get(m.id);
          r = {
            id: m.id,
            name: peer ? shown(peer).name : tr("Amigo", "Friend"),
            car: peer?.car || "rally7",
            driver: peer?.driver || "pixel",
            paint: peer?.paint || "dn",
            z: m.z,
            lat: m.lat,
            y: m.y,
            speed: m.speed,
            skill: 1,
            seed: 0,
            finishedAt: null,
            remote: true,
            lastSeen: Date.now(),
            nitro: 0,
            spin: 0,
            slow: 0,
            shield: false,
            item: null,
            itemCd: 0,
          };
          race.racers.push(r);
        }
        r.lastSeen = Date.now();
        r.shield = !!m.sh;
        if (m.sp && r.spin <= 0) r.spin = m.sp;
        r.nitro = m.n ? 0.3 : 0;
        if (typeof m.h === "number") r.heading = m.h;
        const age = useRally.getState().phase === "playing" ? posAge(run.time, m.at) : 0;
        targets.current.set(m.id, { z: m.z + m.speed * age, lat: m.lat, y: m.y, speed: m.speed });
      } else if (m.t === "finish") {
        const r = race.racers.find((x) => x.id === m.id);
        if (r) r.finishedAt = m.time;
      } else if (m.t === "leave" || m.t === "quit") {
        const r = race.racers.find((x) => x.id === m.id);
        if (r && r.finishedAt === null) r.lastSeen = 0; // nobody waits for them
      }
    });
  }, [online]);
  // finish times we missed while our own connection was down
  useEffect(() => {
    if (!online) return;
    return room.onPeers(() => {
      for (const r of race.racers) {
        const fin = room.peers.get(r.id)?.fin;
        if (r.finishedAt === null && fin?.race === room.race && Number.isFinite(fin.time)) r.finishedAt = fin.time;
      }
    });
  }, [online]);

  useEffect(() => {
    const map = rigs.current;
    return () => {
      map.forEach((rig) => rig.root.parent?.remove(rig.root));
      map.clear();
    };
  }, []);

  useFrame((state, delta) => {
    if (!race.active) return;
    const dt = Math.min(delta, 1 / 20) * run.timeScale;
    const phase = useRally.getState().phase;
    const t = state.clock.elapsedTime;
    const total = race.laps * race.length;

    // friends who dropped out: say it once, and in elimination they're gone for good
    if (online)
      for (const r of race.racers) {
        if (!isGone(r)) said.current.delete(r.id);
        else if (!said.current.has(r.id)) {
          said.current.add(r.id);
          if (phase === "playing") useRally.getState().popup(tr(`📵 ${r.name} ya no está`, `📵 ${r.name} dropped out`), "#ff9f43", true);
          if (race.knockout) {
            race.racers = race.racers.filter((x) => x !== r);
            race.out.push(r);
          }
        }
      }

    for (const r of race.racers) {
      if (r.remote) {
        if (r.spin > 0) r.spin -= dt;
        if (r.nitro > 0) r.nitro -= dt;
        // smooth toward the latest network position (with a little prediction)
        const tg = targets.current.get(r.id);
        if (tg) {
          const step = Date.now() - r.lastSeen < 1500 ? tg.speed * dt : 0; // a friend who dropped out rolls to a stop
          tg.z += step;
          r.z += step + (tg.z - r.z - step) * Math.min(1, dt * 8);
          r.lat += (tg.lat - r.lat) * Math.min(1, dt * 8);
          r.y += (tg.y - r.y) * Math.min(1, dt * 8);
          r.speed = tg.speed;
        }
      } else if (phase === "playing" || phase === "gameover") {
        updateAI(r, dt, total);
        // kart-to-kart contact with the player: heavier car wins, speed difference decides the hit
        const dz = r.z - run.z;
        const dlat = run.lat - r.lat;
        const rc = carById(r.car);
        const reach = (rc.id === "chiva" ? 3 : 2.1) + 1.9;
        if (phase === "playing" && Math.abs(dz) < reach && Math.abs(dlat) < 1.9 && run.y < 1) {
          const cd = bumpCd.current.get(r.id) ?? 0;
          const dir = Math.sign(dlat) || 1;
          const overlap = 1.9 - Math.abs(dlat);
          const mR = massOf(rc.id), mP = massOf(useProfile.getState().car);
          const total = mR + mP;
          // separate in proportion to mass (light kart gets shoved more)
          shoveLat(dir * overlap * (mR / total) * 1.2);
          r.lat -= dir * overlap * (mP / total) * 1.2;
          const closing = Math.abs(run.latVel) + Math.abs(dz) * 0.1;
          const rearEnd = Math.abs(dlat) < 0.9 && Math.abs(dz) > 1.4;
          if (rearEnd) {
            // nose to tail: the car behind loses speed, the one in front gets a shove
            if (dz > 0) {
              run.speed *= 0.9;
              r.speed = Math.min(r.speed + run.speed * 0.08, r.speed * 1.12);
            } else {
              r.speed *= 0.9;
              run.speed = Math.min(run.speed + r.speed * 0.08, run.speed * 1.12);
            }
          } else {
            run.heading += dir * 0.025 * (mR / total) * 2;
            run.rel += dir * 0.04;
            run.vdir += dir * 0.03;
            run.speed *= 0.985;
            r.speed *= 0.975;
          }
          if (t > cd) {
            bumpCd.current.set(r.id, t + 0.5);
            const hard = closing > 7 || run.nitroTime > 0 || r.nitro > 0;
            run.shake = Math.max(run.shake, hard ? 0.6 : 0.25);
            audioManager.playSmash();
            toWorld(run.z, run.lat + dlat * 0.5, 0.8, tmpV);
            burst(tmpV.x, tmpV.y, tmpV.z, ["#ffffff", "#ffd23f", "#aaaaaa"], hard ? 16 : 8, 5, 4, 0.14);
            if (run.star > 0 || run.bullet > 0) {
              // powered up: whoever you touch goes spinning
              if (r.spin <= 0 && (r.immune ?? 0) <= 0 && (r.star ?? 0) <= 0) {
                r.spin = 1;
                r.immune = 2.4;
                r.speed *= 0.5;
                run.hitsLanded++;
                run.hitStop = 0.05;
                useRally.getState().popup(tr(`🌟 ¡Atropellaste a ${r.name}!`, `🌟 You ran over ${r.name}!`), "#ffd23f", true);
              }
            } else if ((r.star ?? 0) > 0) {
              if (run.spin <= 0 && run.invulnerable <= 0 && !run.shield) {
                run.spin = 0.75;
                run.invulnerable = 3;
                run.speed *= 0.5;
                run.hitStop = 0.07;
                useRally.getState().popup(tr(`🌟 ¡${r.name} venía con panela!`, `🌟 ${r.name} had panela power!`), "#ff5a5f", true);
              }
            } else if (hard && !rearEnd) {
              if (mR > mP * 1.15 && run.spin <= 0 && run.invulnerable <= 0 && !run.shield) {
                run.spin = 0.65;
                run.invulnerable = 3;
                run.speed *= 0.6;
                useRally.getState().popup(tr(`💥 ¡${r.name} te mandó a volar!`, `💥 ${r.name} sent you flying!`), "#ff9f43", true);
              } else if (mP >= mR && r.spin <= 0 && (r.immune ?? 0) <= 0 && !r.shield) {
                r.spin = 0.8;
                r.immune = 2.4;
                r.speed *= 0.6;
                run.hitsLanded++;
                useRally.getState().popup(tr(`💥 ¡Trompo a ${r.name}!`, `💥 You spun out ${r.name}!`), "#ffd23f");
              }
            }
            if (run.nitroTime > 0) r.speed *= 0.7;
          }
        }
      }
    }

    // rivals bumping into each other (AI only, so online stays in sync)
    for (let i = 0; i < race.racers.length; i++) {
      const a = race.racers[i];
      if (a.remote) continue;
      for (let j = i + 1; j < race.racers.length; j++) {
        const b = race.racers[j];
        if (b.remote) continue;
        const dz = a.z - b.z, dl = a.lat - b.lat;
        if (Math.abs(dz) < 4 && Math.abs(dl) < 1.8) {
          const dir = Math.sign(dl) || (a.seed > b.seed ? 1 : -1);
          const overlap = 1.8 - Math.abs(dl);
          a.lat += dir * overlap * 0.5;
          b.lat -= dir * overlap * 0.5;
          if (dz > 0) b.speed *= 0.985;
          else a.speed *= 0.985;
        }
      }
    }

    // draw
    for (const r of race.racers) {
      let rig = rigs.current.get(r.id);
      if (!rig) {
        rig = buildVehicle(r.car as CarId, r.paint as PaintId, r.driver as DriverId);
        const tag = nameTag(r.name, r.remote ? "#7bd389" : "#ffd23f");
        tag.position.y = carById(r.car).id === "chiva" ? 4.4 : 3.1;
        rig.root.add(tag);
        rigs.current.set(r.id, rig);
        group.current?.add(rig.root);
      }
      const z = r.z;
      toWorld(z, r.lat, r.y, rig.root.position);
      rig.root.rotation.set(0, (r.remote && r.heading !== undefined ? r.heading : headingAt(z)) + (r.spin > 0 ? (1 - r.spin) * Math.PI * 4 : 0), 0);
      rig.shield.visible = r.shield;
      // how hard is it turning? (from how fast its heading changes)
      const st = steerOf.current.get(r.id) ?? { h: rig.root.rotation.y, s: 0 };
      const hNow = r.remote && r.heading !== undefined ? r.heading : headingAt(z);
      let dh = hNow - st.h;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      st.h = hNow;
      st.s = THREE.MathUtils.clamp(dt > 0 ? (dh / dt) * 1.4 : 0, -1, 1);
      steerOf.current.set(r.id, st);
      if ((r.cheer ?? 0) > 0) r.cheer! -= dt;
      if ((r.throwT ?? 0) > 0) r.throwT! -= dt;
      const sliding = Math.abs(st.s) > 0.55 && r.speed > 30 ? st.s : 0; // they drift through the tight ones
      pose.speed = r.speed;
      pose.steer = st.s;
      pose.pitch = isCircuit() ? roadPitch(z) : 0;
      pose.air = r.y > 0.05;
      pose.nitro = r.nitro > 0 || (r.star ?? 0) > 0;
      pose.drift = sliding;
      pose.dizzy = r.spin > 0;
      pose.star = (r.star ?? 0) > 0;
      pose.cheer = r.finishedAt !== null && race.racers.filter((o) => o.finishedAt !== null && o.finishedAt < r.finishedAt!).length < 3 ? 1 : r.cheer ?? 0;
      pose.throwing = r.throwT ?? 0;
      pose.look = Math.abs(run.z - z) < 4 ? Math.sign(run.lat - r.lat) : 0; // they look at you when you're side by side
      animateRig(rig, pose, t, dt);
      rig.root.rotation.y += rig.anim.drift * 0.32;
      // struck by an apagón: tiny for a while
      const size = (r.tiny ?? 0) > 0 ? 0.55 : (r.giant ?? 0) > 0 ? 1.7 : 1;
      if (Math.abs(rig.root.scale.x - size) > 0.005) rig.root.scale.setScalar(THREE.MathUtils.lerp(rig.root.scale.x, size, Math.min(1, dt * 9)));
      rig.flames.visible = pose.nitro;
      // fade remote cars that stopped sending
      rig.root.visible = !isGone(r);
    }
    // remove rigs for racers that left
    rigs.current.forEach((rig, id) => {
      if (!race.racers.some((r) => r.id === id)) {
        rig.root.parent?.remove(rig.root);
        rigs.current.delete(id);
      }
    });
  });

  function updateAI(r: Racer, dt: number, total: number) {
    if (r.finishedAt !== null) {
      r.speed += (20 - r.speed) * Math.min(1, dt);
      r.z += r.speed * dt;
      return;
    }
    const c = carById(r.car).stats;
    const base = (208 / 3.6) * c.top * r.skill * classSpeed() * classRivals();
    // brake for corners like a real driver: look ahead, judge more distance the faster you go
    const look = 10 + r.speed * 0.6;
    // rivals carry real speed through corners now (they 'drift' too): ~1.35x the plain cornering speed
    const corner = Math.min(1, (Math.sqrt(56 / Math.max(1e-5, Math.abs(bendAhead(r.z, 0, look)))) * (1 + (r.skill - 1) * 2)) / base);
    const diff = r.z - run.z;
    // rubber band: the further from you, the more they ease off or push, so the pack stays in the fight
    const band = THREE.MathUtils.clamp(1 - diff * (diff > 0 ? 0.0012 : 0.0018), 0.88, 1.32);
    if (r.nitro > 0) r.nitro -= dt;
    else if (r.z > race.length * 0.15 && Math.random() < dt * 0.04) r.nitro = 1.6;
    if (r.spin > 0) r.spin -= dt;
    if (r.slow > 0) r.slow -= dt;
    if ((r.immune ?? 0) > 0) r.immune! -= dt;
    if ((r.star ?? 0) > 0) r.star! -= dt;
    const hurt = r.spin > 0 ? 0.25 : r.slow > 0 ? 0.6 : (r.splat ?? 0) > 0 ? 0.88 : 1;
    const target = base * corner * band * ((r.star ?? 0) > 0 ? 1.28 : r.nitro > 0 ? 1.18 : 1) * hurt;
    r.speed += (target - r.speed) * Math.min(1, dt * (target < r.speed ? 2.2 : 1.2 * c.accel));
    // the inside of a bend is shorter for them too
    const zBefore = r.z % race.length;
    r.z += (r.speed * dt) / Math.max(0.35, 1 - roadCurvature(r.z) * r.lat);
    // they take the mega ramps too
    if (race.events[Math.floor(r.z / race.length)] === "salto" && race.jumps.some((j, i) => zBefore < j && r.z % race.length >= j && Math.abs(r.lat - rampLat(i)) < 1.8)) {
      r.y = 0.05;
      r.vy = 13; // same flight as yours
    }
    if ((r.giant ?? 0) > 0) r.giant! -= dt;
    // hills slow them too, and on a turbo the crests throw them in the air like you
    if (isCircuit()) {
      const vcurve = roadVerticalCurve(r.z);
      r.speed -= Math.sin(roadPitch(r.z)) * 9.8 * 0.45 * dt;
      if (r.y <= 0 && r.nitro > 0 && r.speed * r.speed * vcurve < -27) {
        r.y = 0.02;
        r.vy = 0.6;
      }
      if (r.y > 0) {
        r.vy = (r.vy ?? 0) - (24 + r.speed * r.speed * vcurve) * dt;
        r.y += r.vy * dt;
        if (r.y <= 0) {
          r.y = 0;
          r.vy = 0;
        }
      }
    }

    // racing line: hug the inside of bends, dodge whoever is ahead
    const edge = roadHalf() - 2.2;
    let line = racingLine(r.z + 25) + Math.sin(r.z * 0.01 + r.seed) * 0.9;
    // cheese in the eyes: they weave all over the road
    if ((r.splat ?? 0) > 0) line += Math.sin(run.time * 5 + r.seed) * 3.2;
    const others = [{ z: run.z, lat: run.lat }, ...race.racers.filter((o) => o !== r)];
    for (const o of others) {
      const dz = o.z - r.z;
      if (dz > 0 && dz < 9 && Math.abs(o.lat - r.lat) < 2.2) {
        line = o.lat + (r.lat >= o.lat ? 2.6 : -2.6);
        break;
      }
    }
    // the rival just ahead of you defends: it drifts over to block your line (sharper drivers block more)
    const playerBehind = run.z < r.z && r.z - run.z < 16 && run.z > r.z - 16;
    if (playerBehind && r.skill >= 0.96 && Math.abs(run.lat - r.lat) < 4.5) line = THREE.MathUtils.clamp(run.lat, -edge, edge);
    // a rival alongside leans on you
    if (Math.abs(r.z - run.z) < 3 && Math.abs(run.lat - r.lat) < 3.2 && Math.abs(run.lat - r.lat) > 1.6 && r.skill >= 0.97) line = run.lat;
    r.lat += THREE.MathUtils.clamp(line - r.lat, -1, 1) * dt * 2.4 * c.handling;
    r.lat = THREE.MathUtils.clamp(r.lat, -(roadHalf() - 0.8), roadHalf() - 0.8);
    if (r.z >= total) r.finishedAt = run.time;
  }

  return <group ref={group} />;
}
