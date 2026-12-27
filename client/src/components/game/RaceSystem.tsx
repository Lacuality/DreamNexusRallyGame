import { tr } from "@/lib/lang";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { burst, FX } from "@/lib/game/fx";
import { placeOnTrack, groundHeight } from "@/lib/game/physics";
import { run, multiplierFor, MAX_HEARTS, NITRO_DURATION, INVULNERABLE_TIME, speedGear, untouchable, gainFlow, earnBoost } from "@/lib/game/run";
import { taunt } from "@/lib/game/taunts";
import { driverById } from "@/lib/game/garage";
import { input, steerInput, touch, pollGamepad } from "@/lib/input";
import { toWorld, headingAt, frameAt, bendAhead, roadCurvature, roadHalf, lanes, hash, biomeAt, lapLength, isCircuit, roadY, roadVerticalCurve, roadPitch, type BiomeType } from "@/lib/track";

const tmpV = { x: 0, y: 0, z: 0 };
import { batchStill } from "@/lib/game/batch";
import { bubbleTex, feat, SIGHTS, STREET, type Doings } from "@/lib/game/street";
import { ModelPool, animalFor, worldTime, crowdHype, OBSTACLE_SIZE, type ObstacleKind, type PickupKind, makeArch, makeFinishLine } from "@/lib/game/models";
import { useRally, goalProgress } from "@/lib/stores/useRally";
import { car, session, classSpeed, sessionCircuit, isBattle, spinOut } from "@/lib/game/session";
import { circuitById } from "@/lib/game/circuits";
import { chapterById } from "@/lib/game/story";
import { GONE_MS, ordinal, race, playerPosition, referee, type Racer } from "@/lib/game/race";
import { EVENT_INFO, type LapEvent, circuitLayout, racingLine } from "@/lib/game/laps";
import { recordGhost } from "@/lib/game/ghost";
import { currentTerrain } from "@/lib/game/terrain";
import { room, myId } from "@/lib/game/net";
import { useProfile } from "@/lib/stores/useProfile";
import { useBiome, BIOME_CONFIGS } from "@/lib/stores/useBiome";
import { audioManager } from "@/lib/audio";

/**
 * The race: driving physics, spawning, collisions and scoring.
 * Everything runs inside one useFrame and mutates `run` directly.
 */

const CAR_HALF_W = 0.9;
const CAR_HALF_L = 1.9;
const SOLID: ObstacleKind[] = ["cone", "rock", "sacks", "barrier", "animal", "limpiavidrios", "hueco"];
const SMALL: ObstacleKind[] = ["cone", "sacks"];

interface Entity {
  kind: ObstacleKind | PickupKind;
  pickup: boolean;
  z: number;
  lat: number;
  h: number; // height above road (air jars)
  passed: boolean;
  done: boolean;
  fly: number; // >0 while flung away after a smash
  vx: number;
  vy: number;
  spin: number;
  obj: THREE.Object3D;
  seed: number;
  walk: number; // animals: sideways walking speed (m/s)
  state: number; // semáforo: 0 red, 1 washing, 2 green; fotomulta: 1 once it has flashed
  timer: number;
}

const COLORS = {
  gold: "#ffd23f",
  cyan: "#5fd8ff",
  pink: "#FDC6B5",
  red: "#ff5a5f",
  green: "#7bd389",
  orange: "#ff9f43",
};

/** Music style for each region. */
function themeFor(b: string) {
  switch (b) {
    case "comuna_13":
      return "neon" as const;
    case "cali":
      return "salsa" as const;
    case "andes_highland":
      return "arroz" as const;
    case "pueblo":
      return "pepe" as const;
    case "tatacoa":
    case "ciudad_perdida":
      return "merengue" as const;
    default:
      return "cumbia" as const; // coffee hills, Cartagena
  }
}

export function RaceSystem({ carPositionRef, carSpeedRef }: {
  carPositionRef: React.MutableRefObject<THREE.Vector3>;
  carSpeedRef: React.MutableRefObject<number>;
}) {
  const group = useRef<THREE.Group>(null);
  const pool = useMemo(() => new ModelPool(), []);
  const ents = useRef<Entity[]>([]);
  const nextRow = useRef(60);
  const rowCount = useRef(0);
  const hudTimer = useRef(0);
  const gravelMsg = useRef(-99);
  const crestMsg = useRef(-9);
  const nextLight = useRef(1400);
  const nextCam = useRef(1200);
  const prevSpeed = useRef(0);
  const lastDt = useRef(1 / 60);
  const driftSpark = useRef(0);
  const driftStage = useRef(-1);
  const countdownTimer = useRef(0);
  const holdStart = useRef(-1);
  const lastCount = useRef(4);
  const arches = useRef<THREE.Object3D[]>([]);
  const netTimer = useRef(0);
  const lapItems = useMemo(() => Array.from({ length: race.active ? race.laps : 1 }, (_, i) =>
    race.active ? circuitLayout(lapLength(), race.events[i] ?? "none", biomeAt(0), race.jumps, circuitDef()?.setPieces) : []), []);
  const lastHits = useRef(0);
  const superReady = useRef(false);
  if (typeof window !== "undefined") (window as any).__layout = lapItems; // debug
  const circuitNext = useRef({ lap: 0, idx: 0 });

  const rally = useRally;

  // biome change banner
  useLayoutEffect(() => {
    useBiome.getState().reset(biomeAt(0));
    audioManager.setMusicTheme(themeFor(biomeAt(0)));
    useProfile.getState().visitRegion(biomeAt(0));
    return useBiome.subscribe((s, prev) => {
      if (s.currentBiome !== prev.currentBiome) {
        audioManager.setMusicTheme(themeFor(s.currentBiome));
        const isNew = useProfile.getState().visitRegion(s.currentBiome);
        if (isNew) rally.getState().popup(tr("¡NUEVA REGIÓN EN TU MAPA!", "NEW REGION ON YOUR MAP!"), COLORS.green, true);
      }
      if (s.currentBiome !== prev.currentBiome && rally.getState().phase === "playing") {
        const c = BIOME_CONFIGS[s.currentBiome];
        rally.getState().showBanner(c.name, c.subtitle);
        audioManager.playMilestone();
      }
    });
  }, [rally]);

  useEffect(() => {
    return () => {
      ents.current.forEach((e) => pool.release(e.obj));
      ents.current = [];
      audioManager.stopEngineSound();
    };
  }, [pool]);

  /* ---------------- spawning ---------------- */
  const add = (kind: Entity["kind"], z: number, lat: number, h = 0) => {
    const pickup = kind === "jar" || kind === "nitro" || kind === "shield" || kind === "heart" || kind === "tunjo";
    const obj = pool.acquire(kind === "animal" ? animalFor(biomeAt(z)) : kind);
    obj.visible = true;
    obj.rotation.set(0, 0, 0);
    const mark = obj.getObjectByName("danger");
    if (mark) mark.visible = true;
    obj.scale.setScalar(1);
    group.current?.add(obj);
    const walk = kind === "animal" ? (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.8) : kind === "limpiavidrios" ? (Math.random() < 0.5 ? -1 : 1) * 1.3 : 0;
    ents.current.push({ kind, pickup, z, lat, h, passed: false, done: false, fly: 0, vx: 0, vy: 0, spin: 0, obj, seed: Math.random() * 10, walk, state: 0, timer: 0 });
  };

  const lane = (i: number) => lanes()[((i % 3) + 3) % 3];

  const spawnRow = (z: number) => {
    const d = Math.min(1, z / 2400); // difficulty 0..1 over the first 2.4 km
    const d2 = Math.max(0, Math.min(1, (z - 2400) / 4000)); // ...and keeps climbing to ~6 km
    const r = Math.random();
    const li = Math.floor(Math.random() * 3);
    rowCount.current++;

    // the very first rows teach the game: jars, then one obstacle, then a ramp
    if (rowCount.current === 1) {
      for (let i = 0; i < 6; i++) add("jar", z + i * 4, 0);
      return 30;
    }
    if (rowCount.current === 2) {
      add("cone", z, 0);
      for (let i = 0; i < 4; i++) add("jar", z + i * 4, 3);
      return 34;
    }
    if (rowCount.current === 3) {
      add("ramp", z, 0);
      for (let i = 0; i < 5; i++) add("jar", z + 8 + i * 4.5, 0, 1.6 + Math.sin((i / 4) * Math.PI) * 1.4);
      add("barrier", z + 14, 0);
      return 40;
    }

    const solid = (): ObstacleKind => {
      const k = Math.random();
      if (k < 0.3) return "cone";
      if (k < 0.55) return "rock";
      if (k < 0.8) return "sacks";
      return "barrier";
    };

    // a semáforo every ~2 km with the limpiavidrios working the lanes: dodge them
    if (session.mode === "endless" && z > nextLight.current) {
      nextLight.current = z + 1700 + Math.random() * 700;
      add("semaforo", z + 30, 0);
      add("limpiavidrios", z + 14, lane(li) + (Math.random() - 0.5));
      if (d > 0.35) add("limpiavidrios", z + 26, lane(li + 1) + (Math.random() - 0.5));
      for (let i = 0; i < 3; i++) add("jar", z + 36 + i * 4, lane(li + 2));
      return 64;
    }
    // speed cameras: 100 km/h limit
    if (z > nextCam.current) {
      nextCam.current = z + 1300 + Math.random() * 700;
      add("fotomulta", z + 20, 0);
      for (let i = 0; i < 3; i++) add("jar", z + 34 + i * 4, lane(li));
      return 56;
    }

    const patterns: [number, () => number][] = [
      [0.8 + d * 1.6, () => { // huecos: potholes you weave around
        add("hueco", z, lane(li));
        add("hueco", z + 9, lane(li + 1));
        if (d > 0.4) add("hueco", z + 18, lane(li + 2));
        add("jar", z + 5, lane(li + 2));
        add("jar", z + 14, lane(li));
        return 30;
      }],
      [3, () => { // jar line
        for (let i = 0; i < 6; i++) add("jar", z + i * 4, lane(li));
        if (Math.random() < 0.55 + d * 0.4) add(solid(), z + 10, lane(li + 1 + Math.floor(Math.random() * 2)));
        if (d2 > 0.3 && Math.random() < d2) add(solid(), z + 22, lane(li));
        return 32;
      }],
      [1.6, () => { // jar weave
        for (let i = 0; i < 9; i++) add("jar", z + i * 4, Math.sin(i * 0.7) * 3);
        return 40;
      }],
      [3, () => { // single obstacle + jar bait
        add(solid(), z, lane(li));
        if (Math.random() < 0.7) for (let i = 0; i < 3; i++) add("jar", z + i * 3.5 - 3.5, lane(li + 1));
        return 24;
      }],
      [d * 1.5 + d2 * 2, () => { // zigzag: three walls, you have to change lane twice
        add("barrier", z, lane(li));
        add("barrier", z + 15, lane(li + 1));
        add("barrier", z + 30, lane(li + 2));
        add("jar", z + 7, lane(li + 1));
        add("jar", z + 22, lane(li + 2));
        add("jar", z + 37, lane(li));
        return 46;
      }],
      [1 + d * 3.5 + d2 * 2, () => { // double: thread the gap
        add(solid(), z, lane(li));
        add(solid(), z, lane(li + 1));
        add("jar", z, lane(li + 2));
        add("jar", z + 4, lane(li + 2));
        return 28;
      }],
      [0.5 + d * 2, () => { // cone slalom
        for (let i = 0; i < 4; i++) add("cone", z + i * 11, i % 2 ? 2.4 : -2.4);
        for (let i = 0; i < 4; i++) add("jar", z + i * 11 + 5.5, 0);
        return 50;
      }],
      [1.2, () => { // ramp over a wall
        add("ramp", z, lane(li));
        for (let i = 0; i < 5; i++) add("jar", z + 8 + i * 4.5, lane(li), 1.6 + Math.sin((i / 4) * Math.PI) * 1.4);
        add("barrier", z + 14, lane(li));
        add("barrier", z + 14, lane(li + 1));
        return 44;
      }],
      [0.9, () => { // puddles
        add("puddle", z, lane(li));
        if (Math.random() < 0.5) add("puddle", z + 12, lane(li + 1));
        add("jar", z + 6, lane(li + 2));
        return 26;
      }],
      [["coffee_hills", "andes_highland", "pueblo"].includes(biomeAt(z)) ? 0.9 + d * 0.5 : 0, () => { // animals crossing!
        add("animal", z, lane(li) + (Math.random() - 0.5));
        if (Math.random() < 0.5) add("animal", z + 9, lane(li + 1));
        for (let i = 0; i < 3; i++) add("jar", z + 16 + i * 4, lane(li + 2));
        return 34;
      }],
      [0.18, () => { // rare golden tunjo, guarded
        add("tunjo", z + 6, lane(li));
        add(solid(), z, lane(li + 1));
        add(solid(), z + 12, lane(li + 2));
        return 30;
      }],
      [0.55 - d2 * 0.2, () => { // power-up
        const p = Math.random();
        const hearts = run.hearts;
        const kind: PickupKind = hearts < run.maxHearts && p < 0.3 ? "heart" : p < 0.65 ? "nitro" : "shield";
        add(kind, z, lane(li));
        if (d > 0.3) add(solid(), z + 6, lane(li + 1));
        return 26;
      }],
    ];

    let total = 0;
    patterns.forEach(([w]) => (total += w));
    let pick = r * total;
    for (const [w, fn] of patterns) {
      pick -= w;
      if (pick <= 0) {
        const len = fn();
        // gaps shrink as the run goes on
        return len + 24 - d * 14 - d2 * 6 + Math.random() * 6;
      }
    }
    return 30;
  };

  /* ---------------- scoring helpers ---------------- */
  const bumpCombo = () => {
    const before = multiplierFor(run.combo);
    run.combo++;
    run.comboTimer = 4.5 + car.comboTime;
    run.bestCombo = Math.max(run.bestCombo, run.combo);
    const after = multiplierFor(run.combo);
    if (after > before) {
      rally.getState().popup(`x${after} COMBO!`, COLORS.orange, true);
      audioManager.playCombo(after);
    }
  };

  /** Particle burst just in front of the player's car. */
  const fxCar = (colors: string[], count = 14, speed = 6, up = 5) => {
    toWorld(run.z + 1.5, run.lat, run.y + 1, tmpV);
    burst(tmpV.x, tmpV.y, tmpV.z, colors, count, speed, up);
  };

  const award = (pts: number) => {
    // nitro doubles everything you earn
    const p = Math.round(pts * multiplierFor(run.combo) * (run.nitroTime > 0 ? 2 : 1));
    run.score += p;
    return p;
  };

  /** A boost earned by driving well: feeds the super meter, and boosts in a row chain into more speed. */
  const turbo = (seconds: number, flow: number) => {
    const n = earnBoost(seconds);
    gainFlow(flow * (1 + (n - 1) * 0.15));
    if (n > 1) audioManager.playCombo(n); // the HUD shows the chain
  };

  const announceLap = () => {
    const gs = rally.getState();
    const label = race.lap === race.laps - 1 ? tr("🏁 ¡ÚLTIMA VUELTA!", "🏁 FINAL LAP!") : tr(`VUELTA ${race.lap + 1}`, `LAP ${race.lap + 1}`);
    const ev = race.events[race.lap];
    if (ev && ev !== "none") gs.showBanner(EVENT_INFO[ev].title, EVENT_INFO[ev].hint, label);
    else gs.popup(label, COLORS.gold, true);
  };

  /** Elimination: whoever is last when the clock runs out is gone. Returns true when the race is over. */
  const lastStanding = () => {
    if (race.racers.length || race.finishedAt !== null) return;
    race.finishedAt = run.time;
    run.finishing = 1.4;
    run.timeScale = 0.3;
    audioManager.playCrowd("roar");
    rally.getState().popup(tr("👑 ¡ÚLTIMO EN PIE!", "👑 LAST ONE STANDING!"), COLORS.gold, true);
  };
  const knockOut = (last: Racer) => {
    race.racers = race.racers.filter((r) => r !== last);
    race.out.push(last);
    race.cut = race.gap;
    if (rally.getState().phase !== "playing") return; // you're out already, just keep the order right
    toWorld(last.z, last.lat, 1, tmpV);
    burst(tmpV.x, tmpV.y, tmpV.z, FX.hit, 30, 10, 9);
    audioManager.playBoom();
    gainFlow(0.1);
    const line = taunt(last.name, "ouch");
    rally.getState().popup(`❌ ${driverById(last.driver).emoji} ${last.name} eliminado${line ? ` «${line}»` : ""}`, COLORS.red, true);
    lastStanding();
  };
  const imOut = () => {
    if (rally.getState().phase !== "playing") {
      audioManager.duckMusic(1);
      rally.setState({ phase: "playing" }); // out while paused: close the pause menu so the race can end
    }
    race.outAt = race.out.length;
    run.flash = 1;
    audioManager.playCrash();
    rally.getState().syncHud();
    rally.getState().gameOver();
  };
  /** Time's up: the last kart is out. True when that's you. */
  const cutLast = () => {
    const online = session.mode === "online";
    race.cut = race.gap;
    if (!race.racers.length) return false; // friends still loading
    const me = playerPosition(run.z, null) > race.racers.length;
    const last = race.racers.reduce((a, b) => (b.z < a.z ? b : a));
    if (online) room.send({ t: "out", id: me ? myId : last.id });
    if (me) imOut();
    else knockOut(last);
    return me;
  };
  const refereeId = () => referee(myId, Date.now());
  /** The elimination clock. True when you're out. */
  const tickKnockout = (dt: number) => {
    if (!race.knockout || race.finishedAt !== null) return false;
    if (verdict.current) {
      imOut();
      return true;
    }
    const online = session.mode === "online";
    if (online && race.out.length && rally.getState().phase === "playing") lastStanding(); // the others left
    const before = Math.ceil(race.cut);
    race.cut = Math.max(0, race.cut - dt);
    if (race.cut <= 3 && Math.ceil(race.cut) !== before && race.cut > 0) audioManager.playCountdown(false);
    return race.cut <= 0 && race.finishedAt === null && (!online || refereeId() === myId) && cutLast();
  };
  /** Friends see where you are, also on the grid and while you pause (silence means you lost the connection). */
  const sendPos = (dt: number) => {
    netTimer.current += dt;
    if (session.mode !== "online" || netTimer.current <= 0.1) return;
    netTimer.current = 0;
    room.send({ t: "pos", id: myId, z: run.z, lat: run.lat, y: run.y, speed: run.speed, at: run.time, sh: run.shield, sp: run.spin > 0 ? run.spin : 0, n: run.nitroTime > 0, h: run.heading, c: race.knockout && refereeId() === myId ? race.cut : undefined });
  };

  // elimination with friends: the referee's clock and verdicts
  const verdict = useRef(false);
  useEffect(() => {
    if (session.mode !== "online" || !race.knockout) return;
    return room.onMessage((m) => {
      if (m.t === "out") {
        if (m.id === myId) verdict.current = true; // handled in the next frame you're driving
        const r = race.racers.find((x) => x.id === m.id);
        if (r) knockOut(r);
      } else if (m.t === "pos" && Number.isFinite(m.c) && m.id === refereeId()) race.cut = m.c!;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hurt = () => {
    if (run.invulnerable > 0) return;
    if (run.shield) {
      run.shield = false;
      run.invulnerable = 1.0;
      run.shake = 0.6;
      audioManager.playShieldBreak();
      rally.getState().popup(tr("¡EL ESCUDO TE SALVÓ!", "SHIELD SAVED YOU!"), COLORS.cyan, true);
      return;
    }
    if (race.active) {
      if (untouchable()) return;
      // kart racing: you spin, lose speed and get a moment of immunity; nobody is knocked out of a race
      fxCar(FX.hit, 22, 8, 6);
      if (spinOut(0.7, 0.55)) fxCar(FX.jar, 14, 7, 7);
      run.hitStop = 0.07;
      run.combo = 0;
      run.shake = 1;
      run.flash = 0.5;
      audioManager.playCrash();
      if (navigator.vibrate) navigator.vibrate(100);
      rally.getState().popup(tr("💫 ¡TROMPO!", "💫 SPIN-OUT!"), COLORS.red, true);
      return;
    }
    run.hearts--;
    fxCar(FX.hit, 22, 8, 6);
    if (run.firstHitZ < 0) run.firstHitZ = run.z;
    run.speed *= 0.4;
    run.invulnerable = INVULNERABLE_TIME;
    run.combo = 0;
    run.shake = 1.2;
    run.flash = 1;
    audioManager.playCrash();
    if (navigator.vibrate) navigator.vibrate(120);
    if (run.hearts <= 0) {
      rally.getState().syncHud();
      // tiny delay so the crash registers before the game-over screen
      setTimeout(() => rally.getState().gameOver(), 450);
      run.speed = 0;
    } else {
      rally.getState().popup(tr("¡AY! -1 ♥", "OUCH! -1 ♥"), COLORS.red, true);
    }
  };

  /* ---------------- main loop ---------------- */
  useFrame((state, delta) => {
    if (pollGamepad()) {
      const gs = rally.getState();
      if (gs.phase === "paused") gs.resume();
      else gs.pause();
    }
    const phase = rally.getState().phase;
    // slow-motion photo finish: everything in the race runs at run.timeScale
    // freeze-frame on big hits: a few hundredths of a second where everything nearly stops
    if (run.hitStop > 0) {
      run.hitStop -= delta;
      run.timeScale = 0.06;
    } else if (run.finishing <= 0) run.timeScale = 1;
    const dt = Math.min(delta, 1 / 20) * run.timeScale;
    lastDt.current = dt;
    // the phone was asleep: in elimination the others have moved on without you, in a race you just carry on
    if (session.mode === "online" && phase === "playing" && delta > 1) {
      if (race.knockout && delta * 1000 > GONE_MS) verdict.current = true;
      else race.racers.forEach((r) => r.lastSeen && (r.lastSeen = Date.now()));
    }
    (window as any).__ents = ents.current; // debug

    // friends don't stop when you pause, so neither do the clocks
    if (session.mode === "online" && run.time > 0 && (phase === "paused" || phase === "countdown")) {
      run.time += delta;
      if (tickKnockout(delta)) return;
    }

    // countdown 3-2-1-GO
    if (phase === "countdown") {
      placeOnTrack(run.z, run.lat); // sit on the grid facing down the track
      countdownTimer.current += dt;
      if (countdownTimer.current <= dt && race.active) audioManager.playCrowd("build");
      // rocket start: hold ↑ just as it goes green; hold it too long before and the engine floods
      if (input.up || input.touchNitro) {
        if (holdStart.current < 0) holdStart.current = countdownTimer.current;
      } else holdStart.current = -1;
      const left = 3 - Math.floor(countdownTimer.current / 0.8);
      if (left !== lastCount.current) {
        lastCount.current = left;
        if (left > 0) {
          rally.getState().setCountdown(left);
          audioManager.playCountdown(false);
          audioManager.unlock();
        } else {
          rally.getState().setCountdown(0);
          audioManager.playCountdown(true);
          audioManager.startEngineSound();
          rally.getState().beginRace();
          if (race.active) audioManager.playCrowd("roar");
          const held = holdStart.current >= 0 ? countdownTimer.current - holdStart.current : -1;
          if (held >= 0 && held < 0.55 && race.active) {
            turbo(1.4, 0.12);
            run.speed = Math.max(run.speed, 12);
            fxCar(FX.nitro, 24, 8, 3);
            audioManager.playNitro();
            rally.getState().popup(tr("🚀 ¡ARRANCÓN PERFECTO!", "🚀 PERFECT START!"), COLORS.orange, true);
          } else if (held >= 1.3 && race.active) {
            run.busted = 1.1; // flooded engine: you sit there while they all go past
            audioManager.playShieldBreak();
            rally.getState().popup(tr("💨 ¡SE AHOGÓ EL MOTOR! (muy temprano)", "💨 ENGINE STALLED! (too early)"), COLORS.red, true);
          } else rally.getState().popup(tr("¡YA!", "GO!"), COLORS.gold, true);
          countdownTimer.current = 0;
          lastCount.current = 4;
          holdStart.current = -1;
        }
      }
      updateVisuals(dt, state.clock.elapsedTime);
      writeCar();
      sendPos(delta);
      hudTimer.current += dt;
      if (hudTimer.current > 0.2) {
        hudTimer.current = 0;
        rally.getState().syncHud();
      }
      return;
    }
    countdownTimer.current = 0;
    lastCount.current = 4;

    if (phase !== "playing" || run.hearts <= 0) {
      if (phase === "paused") sendPos(delta);
      updateVisuals(dt, state.clock.elapsedTime);
      return;
    }

    run.time += session.mode === "online" ? delta : dt; // with friends it is real time, also after a look at another app
    const circ = race.active;
    const d = circ ? 0.6 : Math.min(1, run.z / 3500);

    /* --- speed (car stats apply) --- */
    // endless: the rally shifts up a gear every kilometre (announced on screen)
    const gear = circ ? 0 : speedGear(run.z);
    // circuits: proper kart speed; lifting off costs you, so hold the throttle
    // in a race every jar you carry adds a little top speed (up to 10)
    const top = ((circ ? 208 * classSpeed() * (1 + Math.min(10, run.coins) * 0.006) : 178 + gear * 12) / 3.6) * (circ ? car.raceTop : car.top);
    const cruise = circ ? top * 0.8 : ((124 + gear * 14) / 3.6) * car.top;
    let target = input.up || touch.active ? top : cruise;
    // drifting is automatic: steer into a real bend and the kart slides and charges; leaving the bend fires the turbo
    const braking = input.down || input.touchBrake;
    const bendLoad = roadCurvature(run.z) * run.speed * run.speed; // m/s² the bend asks for, + = left
    const bendSide = Math.sign(bendLoad);
    const canDrift =
      !braking && run.speed > 12 && run.spin <= 0 && !run.offroad &&
      (run.drift > 0
        ? bendSide === run.driftDir && Math.abs(bendLoad) > 6
        : !run.airborne && Math.abs(bendLoad) > 14 && run.steer * bendSide > 0.35);
    if (canDrift) {
      if (run.drift === 0) {
        run.driftDir = bendSide;
        audioManager.playClick();
      }
      // holding the inside of the bend charges the turbo; out wide it hardly does (faster on a wet road)
      const inside = THREE.MathUtils.clamp(0.45 + run.lat * run.driftDir * 0.2, 0.1, 1.25);
      run.drift += dt * inside * (race.events[race.lap] === "lluvia" ? 1.3 : 1);
      const stage = driftTier(run.drift);
      driftSpark.current -= dt;
      if (driftSpark.current <= 0) {
        driftSpark.current = 0.07;
        toWorld(run.z - 1.6, run.lat - run.driftDir * 0.9, 0.25, tmpV);
        burst(tmpV.x, tmpV.y, tmpV.z, [["#e8e0d0", "#ffffff"], ["#5fd8ff", "#ffffff"], ["#ff9f43", "#ffd23f"], ["#c84bff", "#ff4f9a"]][stage + 1], 4, 3, 2.5, 0.12);
      }
      if (stage !== driftStage.current) {
        driftStage.current = stage;
        if (stage >= 0) audioManager.playClick();
      }
    } else {
      const stage = driftTier(run.drift);
      if (stage >= 0 && run.spin <= 0 && !braking && !run.offroad) {
        // out of the bend = mini-turbo, bigger the longer you held the inside
        turbo([0.7, 1.1, 1.7][stage] * (circ ? car.race.miniTurbo ?? 1 : 1), [0.05, 0.09, 0.15][stage]);
        run.driftBoosts++;
        run.shake = Math.max(run.shake, 0.25);
        audioManager.playNitro();
        rally.getState().popup([tr("¡MINI-TURBO!", "MINI-TURBO!"), tr("¡SÚPER TURBO!", "SUPER TURBO!"), tr("¡ULTRA TURBO! 💜", "ULTRA TURBO! 💜")][stage], [COLORS.cyan, COLORS.orange, "#c84bff"][stage], stage > 0);
        fxCar(FX.nitro, 10 + stage * 8, 7, 3);
      }
      run.drift = 0;
      driftStage.current = -1;
      if (braking) target = 40 / 3.6;
    }

    // nitro
    const wantNitro = input.nitro || input.touchNitro || input.nitroQueued;
    input.nitroQueued = false;
    if (wantNitro && circ && run.airborne && run.y > 0.5 && !run.tricked) {
      // pirueta: NITRO in the air = a trick; you get a boost when you land it
      run.tricked = true;
      run.trick = 0.55;
      audioManager.playJump();
      fxCar(FX.nitro, 10, 5, 4);
    } else if (wantNitro && run.nitro >= 1 && run.nitroTime <= 0 && !run.airborne) {
      turbo(NITRO_DURATION * car.nitroTime, 0);
      run.nitro = 0;
      run.nitroUses++;
      run.shake = 0.5;
      fxCar(FX.nitro, 26, 9, 3);
      audioManager.playNitro();
      rally.getState().popup(tr("¡NITRO! PUNTOS x2", "NITRO! x2 POINTS"), COLORS.orange, true);
    }
    if (run.star > 0) {
      // Panela Power: invincible and flat out
      run.star -= dt;
      run.nitroTime = Math.max(run.nitroTime, 0.12);
      if (run.star <= 0) rally.getState().popup(tr("🌟 Se acabó la panela", "🌟 Panela is over"), COLORS.cyan);
    }
    if (run.bullet > 0) {
      run.bullet -= dt;
      run.nitroTime = Math.max(run.nitroTime, 0.12);
    }
    if (run.trick > 0) run.trick -= dt;
    if (run.nitroTime > 0) {
      run.nitroTime -= dt;
      target = top + (circ ? 50 : 40) / 3.6 + Math.max(0, run.chain - 1) * 1.4;
      run.chainTime = 1.6;
    } else if (run.chainTime > 0) {
      run.chainTime -= dt;
      if (run.chainTime <= 0) run.chain = 0;
    }
    if (run.slowTime > 0) {
      run.slowTime -= dt;
      target *= 0.55;
    }
    if (run.offroad && !run.airborne && !untouchable()) {
      if (circ) {
        // circuits: grass costs a lot, the gravel trap nearly stops you
        const deep = Math.abs(run.lat) > roadHalf() + 1.4;
        target = car.race.mud ? target * 0.85 : deep ? Math.min(target, 9 + car.offroad * 6) : target * car.offroad * 0.75;
        if (!car.race.mud && Math.abs(run.lat) > roadHalf() + 3.9) target = Math.min(target, 12 + car.offroad * 8); // grass
        if (deep && !car.race.mud && run.speed > 14) {
          run.shake = Math.max(run.shake, 0.3);
          if (run.time - gravelMsg.current > 4) {
            gravelMsg.current = run.time;
            rally.getState().popup(tr("¡FUERA DE PISTA! 🪨", "OFF TRACK! 🪨"), COLORS.orange);
          }
        }
      } else target *= car.offroad;
    }
    if (run.spin > 0) {
      run.spin -= dt;
      target = 16;
    }
    if (run.pullOver) {
      run.pullOver = false;
      const hadShield = run.shield;
      hurt();
      if (run.hearts > 0) {
        run.busted = 2.2;
        run.combo = 0;
        audioManager.playWhistle();
        rally.getState().popup(hadShield ? tr("🚔 ¡TE PARARON! El escudo pagó el comparendo", "🚔 PULLED OVER! The shield paid the fine") : tr("🚔 ¡TE PARARON! Comparendo por exceso de velocidad −1 ❤️", "🚔 PULLED OVER! Speeding ticket −1 ❤️"), COLORS.red, true);
      }
    }
    if (run.busted > 0) {
      run.busted -= dt;
      target = 0;
    }
    if (run.washing > 0) {
      run.washing -= dt;
      target = 0;
    }
    let easing = false;
    if (circ && !run.airborne && run.bullet <= 0) {
      const safe = 1.6 / Math.max(1e-5, Math.abs(bendAhead(run.z, 0, run.speed * 0.55)));
      easing = safe < run.speed && safe < target;
      target = Math.min(target, safe);
    }
    const rate = easing ? 3.5 : target > run.speed ? (run.nitroTime > 0 ? (circ ? 3.5 : 2.5) : 0.75 * car.accel) : 2.2;
    run.speed += (target - run.speed) * Math.min(1, rate * dt);

    /* --- handling ---
       Steering sets how fast you cross the road (m/s), the same at every speed, so a turbo or a hit
       never changes how the kart answers. Bends push you outward, always less than you can steer.
       run.vdir = direction of travel and run.rel = where the nose points, both relative to the road. */
    const s = run.busted > 0 || run.washing > 0 || run.bullet > 0 ? 0 : steerInput();
    run.steer += (s - run.steer) * Math.min(1, dt * (circ && car.race.tough ? 6 : 18)); // the chiva answers slowly
    const drifting = run.drift > 0;
    const v = Math.max(0, run.speed);
    const kappa = roadCurvature(run.z);
    // how far along the road one metre of travel takes you: the inside of a bend is shorter
    const along = circ ? 1 / Math.max(0.35, 1 - kappa * run.lat) : 1;
    const roadTurn = kappa * v * Math.cos(run.vdir) * along; // how fast the road itself turns under you (rad/s)
    const surface = run.offroad ? 0.7 : 1;
    const push = Math.sign(kappa) * Math.min(8, Math.abs(bendLoad) * 0.12) * (touch.active ? 0.7 : 1);
    const across = (run.steer * 13 * (0.82 + 0.18 * car.handling) * (circ && car.race.tough ? 0.8 : 1) - push) * surface;
    const aim = THREE.MathUtils.clamp(across / Math.max(v, 12), -0.6, 0.6);
    if (run.bullet > 0) {
      // Chiva Express: the chiva drives itself down the middle, much faster than anything else
      run.rel += (0 - run.rel) * Math.min(1, dt * 8);
      run.vdir += (0 - run.vdir) * Math.min(1, dt * 8);
      run.yaw = 0;
      run.lat += (0 - run.lat) * Math.min(1, dt * 2.5);
      run.speed += (top * 1.32 - run.speed) * Math.min(1, dt * 4);
    } else if (run.airborne && run.glide <= 0) {
      // in the air you can only twist the kart a little; it keeps flying where it was going
      run.rel += (run.steer * 1.1 - roadTurn * 0.4) * dt;
      run.vdir -= roadTurn * 0.4 * dt;
      run.yaw *= 0.9;
    } else {
      const before = run.vdir;
      run.vdir += (aim - run.vdir) * Math.min(1, dt * 8);
      run.yaw = roadTurn + (dt > 0 ? (run.vdir - before) / dt : 0);
      // the nose leads the steering a little, and swings into the corner in a drift
      const lead = run.steer * 0.1 + (drifting ? run.driftDir * 0.28 * Math.max(0, run.steer * run.driftDir) : 0);
      run.rel += (run.vdir + lead - run.rel) * Math.min(1, dt * 9);
    }
    run.vdir = THREE.MathUtils.clamp(run.vdir, -1.2, 1.2);
    run.rel = THREE.MathUtils.clamp(run.rel, run.vdir - 1.0, run.vdir + 1.0);
    run.latVel = run.speed * Math.sin(run.vdir);
    run.along = along;
    if (run.bullet <= 0) run.lat += run.latVel * dt;
    // tyre noise follows how much the kart is sliding
    const slideAmt = run.airborne ? 0 : drifting ? 0.55 + Math.min(0.45, run.drift * 0.15) : Math.max(0, Math.abs(run.rel - run.vdir) - 0.12) * 3;
    audioManager.setSkid(Math.min(1, slideAmt) * Math.min(1, v / 20));

    const wall = roadHalf() + (circ ? 3.85 : 3.2);
    if (Math.abs(run.lat) > wall) {
      const side = Math.sign(run.lat);
      const into = run.latVel * side; // how fast you went into the barrier
      const hard = circ && into > 6 && run.speed > 25;
      run.lat = side * wall;
      // bounce: the travel direction reflects off the rail (losing most of it), the nose follows
      if (into > 0) run.vdir = -run.vdir * 0.25;
      run.rel = run.vdir + (run.rel - run.vdir) * 0.4;
      run.yaw *= 0.3;
      if (run.drift > 0 && into > 4) run.drift = 0.01; // a wall ends the drift
      run.latVel = run.speed * Math.sin(run.vdir);
      run.speed *= hard ? 0.78 : into > 2 ? 0.95 : 0.985;
      if (hard) {
        run.shake = Math.max(run.shake, 0.5);
        if (run.time - gravelMsg.current > 0.8) {
          gravelMsg.current = run.time;
          audioManager.playSmash();
          toWorld(run.z, side * wall, 0.7, tmpV);
          burst(tmpV.x, tmpV.y, tmpV.z, ["#ffd23f", "#ffffff", "#ff9f43"], 18, 7, 5, 0.12);
          rally.getState().popup(tr("¡CONTRA LA BARRERA! 💥", "INTO THE BARRIER! 💥"), COLORS.orange);
        }
      } else if (into > 2 && circ) {
        // scraping along the rail: sparks
        toWorld(run.z, side * wall, 0.4, tmpV);
        burst(tmpV.x, tmpV.y, tmpV.z, ["#ffd23f", "#ffffff"], 3, 3, 2, 0.08);
      }
    }
    // world position + heading follow the track (used by the car, camera, friends online)
    {
      const f = frameAt(run.z);
      run.wx = f.x + f.nx * run.lat;
      run.wz = f.z + f.nz * run.lat;
      run.heading = f.heading;
    }
    run.offroad = Math.abs(run.lat) > roadHalf() + 0.2;

    /* --- jump physics --- */
    // the land: uphill costs speed, downhill gives it back; a crest taken on a turbo throws you into the air
    if (circ) {
      const vcurve = roadVerticalCurve(run.z);
      if (!run.airborne && run.bullet <= 0) {
        run.speed -= Math.sin(roadPitch(run.z)) * 9.8 * 0.45 * dt;
        if (run.nitroTime > 0 && run.speed * run.speed * vcurve < -27) {
          run.airborne = true;
          run.vy = 0.6;
          run.y = 0.02;
          run.jumps++;
          audioManager.playJump();
          if (run.time - crestMsg.current > 3) {
            crestMsg.current = run.time;
            rally.getState().popup(tr("⛰️ ¡A VOLAR! NITRO = PIRUETA", "⛰️ AIRTIME! NITRO = TRICK"), COLORS.cyan);
          }
        }
      }
      // in the air the road keeps curving away under you
      if (run.airborne) run.vy -= run.speed * run.speed * vcurve * dt;
    }
    if (run.glide > 0) {
      // Vuelo del Cóndor: hang in the air above everybody, steering as usual
      run.glide -= dt;
      run.airborne = true;
      run.vy = 0;
      run.y += (4.2 - run.y) * Math.min(1, dt * 5);
      run.airTime += dt;
    } else if (run.airborne) {
      run.vy -= 24 * dt;
      run.y += run.vy * dt;
      run.airTime += dt;
      if (run.y <= 0) {
        run.y = 0;
        run.airborne = false;
        audioManager.playLand();
        run.shake = Math.max(run.shake, 0.35);
        if (run.tricked) {
          run.tricked = false;
          turbo(1.1, 0.13);
          audioManager.playNitro();
          fxCar(FX.nitro, 18, 8, 3);
          rally.getState().popup(tr("🤸 ¡PIRUETA! TURBO", "🤸 TRICK! TURBO"), COLORS.orange, true);
        }
        if (run.airTime > 0.4) {
          const pts = award(Math.round(run.airTime * 120 * car.airBonus));
          run.totalAir += run.airTime;
          bumpCombo();
          rally.getState().popup(tr(`¡GRAN SALTO! +${pts}`, `BIG AIR +${pts}`), COLORS.cyan);
        }
        run.airTime = 0;
      }
    }

    /* --- move --- */
    const dz = run.speed * Math.cos(run.vdir) * run.along * dt;
    run.z += dz;
    if (session.mode === "timetrial" && race.finishedAt === null) recordGhost(run.time, run.z, run.lat, dt > 0 ? dz / dt : 0);
    run.score += dz * (run.speed * 3.6 / 100) * 0.5 * multiplierFor(run.combo) * (run.nitroTime > 0 ? 2 : 1);
    run.maxSpeedKmh = Math.max(run.maxSpeedKmh, run.speed * 3.6);

    if (run.combo > 0) {
      run.comboTimer -= dt;
      if (run.comboTimer <= 0) run.combo = 0;
    }
    if (run.invulnerable > 0) run.invulnerable -= dt;

    if (!circ && run.z >= run.nextMilestone) {
      const pts = award(250);
      const g = speedGear(run.nextMilestone);
      if (run.nextMilestone % 1000 === 0 && g > speedGear(run.nextMilestone - 1)) {
        rally.getState().popup(tr(`⚡ MARCHA ${g + 1} — ¡MÁS RÁPIDO!  +${pts}`, `⚡ GEAR ${g + 1} — FASTER!  +${pts}`), COLORS.orange, true);
        run.shake = Math.max(run.shake, 0.4);
        audioManager.playNitro();
      } else rally.getState().popup(`${run.nextMilestone} m!  +${pts}`, COLORS.gold, true);
      audioManager.playMilestone();
      run.nextMilestone += 500;
    }

    useBiome.getState().updateDistance(run.z);

    /* --- story goals --- */
    if (session.mode === "story") {
      const ch = chapterById(session.chapterId);
      if (ch.stage.kind === "endless") {
        if (goalProgress() >= ch.goal.value) {
          rally.getState().popup(tr("¡META CUMPLIDA!", "GOAL COMPLETE!"), COLORS.green, true);
          rally.getState().syncHud();
          rally.getState().finishRace();
          return;
        }
        if (run.z >= ch.stage.limit) {
          rally.getState().syncHud();
          rally.getState().finishRace();
          return;
        }
      }
    }

    /* --- laps (circuits) --- */
    if (circ) {
      const L = lapLength();
      const lapIdx = Math.floor(run.z / L);
      if (lapIdx > race.lap) {
        const lt = run.time - race.lapStart;
        race.lapTimes.push(lt);
        race.lap = lapIdx;
        race.lapStart = run.time;
        if (race.lap >= race.laps) {
          audioManager.playCrowd("roar");
          audioManager.setMusicRate(1);
          race.finishedAt = run.time;
          if (session.mode === "online") room.send({ t: "finish", id: myId, time: run.time });
          rally.getState().syncHud();
          // photo finish: 1.4 s of slow motion rolling past the flag before the results
          run.finishing = 1.4;
          run.timeScale = 0.3;
          const pos = playerPosition(run.z, run.time);
          rally.getState().popup(pos === 1 ? tr("🏁 ¡GANASTE!", "🏁 YOU WIN!") : pos <= 3 ? tr("🏁 ¡PODIO!", "🏁 PODIUM!") : tr("🏁 META", "🏁 FINISH"), COLORS.gold, true);
          return;
        }
        audioManager.playMilestone();
        if (race.lap === race.laps - 1) audioManager.setMusicRate(1.12);
        announceLap();
      }
      if (tickKnockout(dt)) return;
      if (run.finishing > 0) {
        run.finishing -= dt / run.timeScale;
        if (run.finishing <= 0) {
          run.timeScale = 1;
          rally.getState().finishRace();
          return;
        }
      }
      // rebufo (slipstream): sit close behind a rival to charge a slingshot
      if (race.finishedAt === null && !run.airborne && run.speed > 28 && run.nitroTime <= 0 && run.spin <= 0) {
        const tow = race.racers.some((r) => r.z - run.z > 3 && r.z - run.z < 26 && Math.abs(r.lat - run.lat) < 1.8);
        run.draft = Math.max(0, Math.min(1, run.draft + (tow ? (dt / 3) * (car.race.draft ?? 1) : -dt * 1.2)));
        if (tow && Math.random() < dt * 14) {
          toWorld(run.z + 2, run.lat + (Math.random() - 0.5) * 2.4, 0.6 + Math.random(), tmpV);
          burst(tmpV.x, tmpV.y, tmpV.z, ["#ffffff", "#bfe9ff"], 1, 1, 0.5, 0.07);
        }
        if (run.draft >= 1) {
          run.draft = 0;
          turbo(1.2, 0.09);
          run.shake = Math.max(run.shake, 0.25);
          audioManager.playNitro();
          rally.getState().popup(tr("💨 ¡REBUFO!", "💨 SLIPSTREAM!"), COLORS.cyan, true);
        }
      } else run.draft = Math.max(0, run.draft - dt * 1.5);
      // overtakes: tell the player when positions change
      if (race.finishedAt === null && race.racers.length) {
        const pos = playerPosition(run.z, null);
        if (run.lastPos && pos !== run.lastPos && run.time > 3) {
          if (pos < run.lastPos) {
            const passed = race.racers.filter((r) => r.z < run.z && r.z > run.z - 12).sort((a, b) => b.z - a.z)[0];
            rally.getState().popup(passed ? tr(`⬆️ ¡Pasaste a ${passed.name}!`, `⬆️ You passed ${passed.name}!`) : `⬆️ ${ordinal(pos)}`, COLORS.gold);
            run.cheer = 1.1;
            gainFlow(0.06);
            if (pos === 1) audioManager.playMilestone();
          } else {
            const by = race.racers.filter((r) => r.z > run.z && r.z < run.z + 12).sort((a, b) => a.z - b.z)[0];
            if (by) by.cheer = 1.4;
            const line = by && Math.random() < 0.6 ? taunt(by.name, "pass") : null;
            rally.getState().popup(by ? (line ? `${driverById(by.driver).emoji} ${by.name}: ${tr(`«${line}»`, `“${line}”`)}` : tr(`⬇️ ¡${by.name} te pasó!`, `⬇️ ${by.name} passed you!`)) : `⬇️ ${ordinal(pos)}`, COLORS.red);
          }
        }
        run.lastPos = pos;
      }
      if (run.hitsLanded > lastHits.current) gainFlow(0.15 * (run.hitsLanded - lastHits.current));
      lastHits.current = run.hitsLanded;
      const ready = isBattle() && run.flow >= 1;
      if (ready && !superReady.current) {
        audioManager.playNitroReady();
        if (navigator.vibrate) navigator.vibrate(40);
        const p = driverById(useProfile.getState().driver).power;
        rally.getState().popup(tr(`${p.emoji} ¡SÚPER LISTO!`, `${p.emoji} SUPER READY!`), "#ff7ad9", true);
      }
      superReady.current = ready;
      sendPos(dt);
    }

    /* --- spawn --- */
    if (circ) spawnCircuit();
    else
      while (nextRow.current < run.z + 210) {
        const z = nextRow.current;
        nextRow.current += spawnRow(z);
      }
    // checkpoint arches (every 500 m) or the start/finish line on circuits
    const step = circ ? lapLength() : 500;
    const nextArchZ = Math.ceil((run.z + 1) / step) * step;
    if (nextArchZ - run.z < 220 && !arches.current.some((a) => a.userData.z === nextArchZ)) {
      const lapN = Math.round(nextArchZ / step) + 1;
      const label = circ ? (lapN > race.laps ? tr("META", "FINISH") : lapN === race.laps ? tr("ÚLTIMA VUELTA", "FINAL LAP") : tr(`VUELTA ${lapN}`, `LAP ${lapN}`)) : `${nextArchZ} m`;
      const a = makeArch(label);
      a.userData.z = nextArchZ;
      toWorld(nextArchZ, 0, 0, a.position);
      a.rotation.y = headingAt(nextArchZ);
      if (circ) a.add(makeFinishLine());
      group.current?.add(a);
      arches.current.push(a);
    }
    arches.current = arches.current.filter((a) => {
      if (a.userData.z < run.z - 30) {
        a.parent?.remove(a);
        return false;
      }
      return true;
    });

    /* --- collisions --- */
    for (const e of ents.current) {
      if (e.done) continue;
      const dzE = e.z - run.z;
      if (e.kind === "semaforo") {
        semaforo(e, dzE, dt);
        continue;
      }
      if (e.kind === "fotomulta") {
        if (!e.passed && dzE < -CAR_HALF_L - 0.5) handlePass(e);
        continue;
      }
      if (dzE > 6 || dzE < -4) {
        if (!e.passed && dzE < -CAR_HALF_L - 0.5) handlePass(e);
        continue;
      }
      const dLat = Math.abs(e.lat - run.lat);
      if (e.pickup) {
        const heightOk = e.h === 0 ? run.y < 1.6 : Math.abs(run.y + 0.6 - e.h) < 1.6;
        if (Math.abs(dzE) < 1.9 * car.pickupRange && dLat < 1.6 * car.pickupRange && heightOk) collect(e);
        continue;
      }
      if (e.h > 1.5) continue; // still falling out of the sky
      const [hw, hl] = OBSTACLE_SIZE[e.kind as ObstacleKind];
      if (Math.abs(dzE) < CAR_HALF_L + hl && dLat < CAR_HALF_W + hw) {
        if (e.kind === "hueco") {
          if (run.airborne) continue; // jumped it
          e.done = true;
          run.speed *= 0.6;
          run.combo = 0;
          run.shake = Math.max(run.shake, 0.8);
          run.vy = 3; // a jolt
          run.airborne = true;
          run.y = 0.05;
          audioManager.playSmash();
          if (navigator.vibrate) navigator.vibrate(60);
          rally.getState().popup(tr("🕳️ ¡HUECO!", "🕳️ POTHOLE!"), COLORS.orange, true);
          continue;
        }
        if (e.kind === "limpiavidrios") {
          if (run.nitroTime > 0) {
            // on nitro he jumps out of the way
            e.done = true;
            e.obj.visible = false;
            rally.getState().popup(tr("🧽 ¡El mono se quitó!", "🧽 The window washer jumped aside!"), COLORS.cyan);
            continue;
          }
          if (run.busted > 0 || run.washing > 0) continue;
          e.done = true;
          e.obj.visible = false;
          if (run.shield) {
            // the shield keeps the water off
            rally.getState().popup(tr("🧽 El mono rebotó en el escudo", "🧽 The window washer bounced off the shield"), COLORS.cyan);
            continue;
          }
          // agua, rasqueta y "una monedita": you're stuck for a moment and it costs jars (not a life)
          run.washing = 2.0;
          run.combo = 0;
          run.speed *= 0.3;
          run.shake = Math.max(run.shake, 0.4);
          const tip = Math.min(run.jars, 25);
          run.jars -= tip;
          audioManager.playSplash();
          rally.getState().popup(`${tr("🧽 ¡EL MONO TE ECHÓ AGUA!", "🧽 THE WINDOW WASHER SOAKED YOU!")}${tip ? tr(` «Una monedita» −${tip} 🍯`, ` “Spare a coin?” −${tip} 🍯`) : tr(" «¿Y la monedita?»", " “Where's my coin?”")}`, COLORS.orange, true);
          continue;
        }
        if (e.kind === "ramp") {
          if (!run.airborne) {
            run.airborne = true;
            run.vy = 10 + run.speed * 0.06;
            run.y = 0.05;
            run.jumps++;
            audioManager.playJump();
            rally.getState().popup(circ ? tr("🚀 ¡NITRO = PIRUETA!", "🚀 NITRO = TRICK!") : tr("¡SALTO!", "JUMP!"), COLORS.cyan, circ);
          }
          e.done = true;
          continue;
        }
        if (e.kind === "boost") {
          if (!run.airborne) {
            run.speed = Math.min(run.speed + 9, top + 12);
            run.nitro = Math.min(1, run.nitro + (circ ? 0.05 * (car.race.fill ?? 1) : 0.15) * car.nitroFill);
            if (run.chain > 0) run.chainTime = 1.6; // a pad keeps the chain alive
            run.boosts++;
            run.shake = Math.max(run.shake, 0.25);
            audioManager.playNitroReady();
            rally.getState().popup(tr("¡TURBO!", "BOOST!"), COLORS.cyan);
          }
          e.done = true;
          continue;
        }
        if (run.airborne && run.y > 0.9) continue; // flew over it
        if (e.kind === "puddle" && car.puddleProof) {
          e.done = true;
          continue;
        }
        if (e.kind === "puddle") {
          run.slowTime = 0.7;
          e.done = true;
          audioManager.playSplash();
          rally.getState().popup(tr("¡SPLASH!", "SPLASH!"), COLORS.cyan);
          continue;
        }
        // solid hit
        if (run.nitroTime > 0) {
          smash(e, tr("¡PUM!", "SMASH!"));
        } else if (car.smashSmall && SMALL.includes(e.kind as ObstacleKind)) {
          smash(e, tr("¡CHIVAZO!", "CHIVA SMASH!"));
        } else if (run.invulnerable > 0) {
          e.passed = true;
        } else {
          const hadShield = run.shield;
          hurt();
          fling(e);
          if (hadShield) bumpCombo();
        }
      } else if (!e.passed && dzE < -CAR_HALF_L - 0.5) {
        handlePass(e);
      }
    }

    // recycle
    ents.current = ents.current.filter((e) => {
      if (e.z < run.z - 18 || (e.done && e.fly <= 0 && e.pickup)) {
        pool.release(e.obj);
        return false;
      }
      return true;
    });

    updateVisuals(dt, state.clock.elapsedTime);
    writeCar();

    hudTimer.current += dt;
    if (hudTimer.current > 0.08) {
      hudTimer.current = 0;
      rally.getState().syncHud();
    }
  });

  /** Spawn the fixed per-lap layout (jars + boost pads) ahead of the car. */
  function spawnCircuit() {
    const L = lapLength();
    const n = circuitNext.current;
    for (let guard = 0; guard < 50; guard++) {
      if (n.lap >= race.laps) return;
      const items = lapItems[n.lap];
      const item = items[n.idx];
      const z = n.lap * L + item.off;
      if (z > run.z + 210) return;
      if (item.kind === "jars") for (let i = 0; i < 5; i++) add("jar", z + i * 4, item.lat);
      else if (item.kind === "line") for (let i = 0; i < 5; i++) add("jar", z + i * 4, racingLine(z + i * 4));
      else if (item.kind === "ramp") {
        add("ramp", z, item.lat);
        // jars along the arc you fly
        for (let i = 0; i < 5; i++) {
          const t = 0.15 + i * 0.15;
          add("jar", z + t * 56, item.lat, 0.8 + 13.3 * t - 12 * t * t);
        }
      } else if (item.kind === "slide") {
        // rockslide: two lanes blocked, the open one has a boost
        for (const lat of lanes()) {
          if (lat === item.lat) add("boost", z, lat);
          else add("rock", z, lat, 16);
        }
      } else if (item.kind === "jarWall") {
        for (const lat of lanes()) for (let i = 0; i < 3; i++) add("jar", z + i * 4, lat);
      } else if (item.kind === "boostLine") {
        for (const lat of lanes()) add("boost", z, lat);
      } else if (item.kind === "chicane") {
        add("cone", z, item.lat);
        add("cone", z + 12, -item.lat || 4.5);
      } else if (item.kind === "animal") {
        add("animal", z, item.lat);
        if (hash(z) > 0.5) add("animal", z + 9, -item.lat);
      } else add(item.kind as Entity["kind"], z, item.lat);
      n.idx++;
      if (n.idx >= items.length) {
        n.idx = 0;
        n.lap++;
      }
    }
  }

  /** The semáforo just cycles (red → green → amber); the limpiavidrios around it are the hazard. */
  function semaforo(e: Entity, _dz: number, dt: number) {
    e.timer += dt;
    const phase = e.timer % 8;
    const want = phase < 3 ? "red" : phase < 7 ? "green" : "amber";
    for (const n of ["red", "amber", "green"] as const) {
      const l = e.obj.getObjectByName(n) as THREE.Mesh | undefined;
      if (l) (l.material as THREE.MeshStandardMaterial).emissiveIntensity = n === want ? 2.5 : 0.08;
    }
  }

  function handlePass(e: Entity) {
    e.passed = true;
    if (e.kind === "fotomulta") {
      const kmh = run.speed * 3.6;
      const gs = rally.getState();
      const flash = e.obj.getObjectByName("flash") as THREE.Mesh | undefined;
      if (flash) (flash.material as THREE.MeshStandardMaterial).emissiveIntensity = 6;
      run.camFlash = 1;
      if (kmh > 100 || run.nitroTime > 0) {
        run.fines++;
        const fine = Math.min(run.jars, 120);
        run.jars -= fine;
        run.score = Math.max(0, run.score - 300);
        run.combo = 0;
        audioManager.playShieldBreak();
        gs.popup(tr(`📸 ¡FOTOMULTA! COMPARENDO −${fine} 🍯`, `📸 SPEED CAMERA! FINE −${fine} 🍯`), COLORS.red, true);
      } else {
        run.cleanCams++;
        const pts = award(150);
        audioManager.playMilestone();
        gs.popup(tr(`📸 ¡LIMPIO! +${pts}`, `📸 CLEAN! +${pts}`), COLORS.gold, true);
      }
      return;
    }
    if (e.done || e.pickup || !SOLID.includes(e.kind as ObstacleKind)) return;
    const [hw] = OBSTACLE_SIZE[e.kind as ObstacleKind];
    const gap = Math.abs(e.lat - run.lat) - CAR_HALF_W - hw;
    if (gap < 0.9 && !run.airborne && run.speed > 20) {
      run.nearMisses++;
      bumpCombo();
      const pts = award(40);
      rally.getState().popup(tr(`¡RASPANDO! +${pts}`, `NEAR MISS +${pts}`), COLORS.pink);
      audioManager.playNearMiss();
    }
  }

  function collect(e: Entity) {
    e.done = true;
    e.obj.visible = false;
    const gs = rally.getState();
    fxCar(e.kind === "jar" ? FX.jar : FX.nitro, e.kind === "jar" ? 10 : 18, 4, 4);
    switch (e.kind) {
      case "jar": {
        run.jars++;
        if (race.active) run.coins = Math.min(10, run.coins + 1);
        bumpCombo();
        const pts = award(50);
        const wasReady = run.nitro >= 1;
        run.nitro = Math.min(1, run.nitro + (race.active ? 0.02 * (car.race.fill ?? 1) : 0.07) * car.nitroFill);
        audioManager.playPickup(run.combo);
        gs.popup(`+${pts}`, COLORS.gold);
        if (!wasReady && run.nitro >= 1) {
          audioManager.playNitroReady();
          gs.popup(tr("¡NITRO LISTO!", "NITRO READY!"), COLORS.orange, true);
        }
        break;
      }
      case "nitro":
        run.nitro = 1;
        award(100);
        audioManager.playNitroReady();
        gs.popup(tr("¡NITRO LISTO!", "NITRO READY!"), COLORS.orange, true);
        break;
      case "shield":
        run.shield = true;
        award(100);
        audioManager.playShield();
        gs.popup(tr("¡ESCUDO!", "SHIELD UP!"), COLORS.cyan, true);
        break;
      case "tunjo": {
        run.tunjos++;
        bumpCombo();
        const pts = award(500);
        audioManager.playShield();
        audioManager.playMilestone();
        gs.popup(tr(`¡TUNJO DE ORO! +${pts}`, `GOLDEN TUNJO! +${pts}`), COLORS.gold, true);
        break;
      }
      case "heart":
        run.hearts = Math.min(run.maxHearts, run.hearts + 1);
        audioManager.playHeart();
        gs.popup("+1 ♥", COLORS.red, true);
        break;
    }
  }

  function fling(e: Entity) {
    e.done = true;
    const mark = e.obj.getObjectByName("danger");
    if (mark) mark.visible = false;
    e.fly = 1.6;
    e.vx = (e.lat > run.lat ? 1 : -1) * (6 + Math.random() * 4);
    e.vy = 7 + Math.random() * 4;
    e.spin = (Math.random() - 0.5) * 14;
  }

  function smash(e: Entity, label: string) {
    fling(e);
    e.vy += 4;
    run.smashes++;
    toWorld(e.z, e.lat, 0.8, tmpV);
    burst(tmpV.x, tmpV.y, tmpV.z, FX.smash, 16, 7, 6);
    bumpCombo();
    const pts = award(75);
    run.shake = Math.max(run.shake, 0.5);
    audioManager.playSmash();
    rally.getState().popup(`${label} +${pts}`, COLORS.orange);
  }

  function updateVisuals(dt: number, t: number) {
    for (const e of ents.current) {
      const o = e.obj;
      if (e.fly > 0) {
        e.fly -= dt;
        e.lat += e.vx * dt;
        e.vy -= 22 * dt;
        e.h += e.vy * dt;
        e.z += run.speed * 0.6 * dt;
        o.rotation.x += e.spin * dt;
        o.rotation.z += e.spin * 0.7 * dt;
        if (e.fly <= 0) o.visible = false;
      } else if (!e.pickup && !e.done && e.h > 0 && e.z - run.z < 125) {
        e.vy -= 34 * dt;
        e.h = Math.max(0, e.h + e.vy * dt);
        if (e.h === 0) {
          toWorld(e.z, e.lat, 0.3, tmpV);
          burst(tmpV.x, tmpV.y, tmpV.z, ["#c9a46a", "#8b6b3e", "#e6d2a8"], 14, 7, 5, 0.25);
          run.shake = Math.max(run.shake, 0.35);
          audioManager.playLand();
        }
      }
      if (e.kind === "limpiavidrios" && !e.done) {
        const sq = o.getObjectByName("squeegee");
        if (sq) sq.rotation.z = Math.sin(t * 7 + e.seed) * 0.35; // scrubbing the air, waiting for a windshield
      }
      if (e.walk && !e.done) {
        e.lat += e.walk * dt;
        if (Math.abs(e.lat) > roadHalf() - 0.5) {
          e.lat = Math.sign(e.lat) * (roadHalf() - 0.5);
          e.walk = -e.walk;
        }
        o.rotation.y = headingAt(e.z) + (e.walk > 0 ? 0 : Math.PI);
      }
      const z = e.z;
      toWorld(z, e.lat, e.h + (e.walk ? Math.abs(Math.sin(t * 6 + e.seed)) * 0.06 : 0), o.position);
      if (e.pickup && !e.done) {
        const spin = o.getObjectByName("spin");
        if (spin) {
          spin.rotation.y = t * 2.5 + e.seed;
          spin.position.y = 1.0 + Math.sin(t * 3 + e.seed) * 0.15;
        }
        const ring = o.getObjectByName("ring");
        if (ring) ring.scale.setScalar(1 + Math.sin(t * 4 + e.seed) * 0.12);
        const beam = o.getObjectByName("beam");
        if (beam) beam.rotation.y = t;
      } else if (!e.pickup && e.fly <= 0 && !e.walk) {
        o.rotation.y = headingAt(z);
        if (e.kind === "animal") {
          // chewing, breathing, and a startled jump when you come flying at it
          const near = e.z - run.z;
          const scared = near > 0 && near < 30 && run.speed > 25 ? 1 - near / 30 : 0;
          o.rotation.z = Math.sin(t * 2 + e.seed) * 0.04;
          o.scale.y = 1 + Math.sin(t * 3 + e.seed) * 0.03 + scared * Math.abs(Math.sin(t * 16)) * 0.12;
          o.position.y += scared * Math.abs(Math.sin(t * 16)) * 0.25;
        } else if (e.kind === "cone" || e.kind === "barrier") {
          // wobble in the wind of passing cars
          const near = Math.abs(e.z - run.z);
          if (near < 14) o.rotation.z = Math.sin(t * 20 + e.seed) * 0.12 * (1 - near / 14) * Math.min(1, run.speed / 40);
        }
      }
    }
    run.camFlash = Math.max(0, run.camFlash - dt * 3);
    // feedback decay
    run.shake = Math.max(0, run.shake - dt * 2.2);
    run.flash = Math.max(0, run.flash - dt * 2.5);
  }

  function writeCar() {
    carPositionRef.current.set(run.wx, groundHeight() + run.y, run.wz);
    carSpeedRef.current = run.speed * 3.6;
    if (rally.getState().phase === "playing") {
      const accel = (run.speed - prevSpeed.current) / Math.max(1e-3, lastDt.current);
      prevSpeed.current = run.speed;
      const throttle = run.nitroTime > 0 ? 1 : input.down || input.touchBrake ? 0 : input.up || touch.active ? 1 : run.busted > 0 ? 0.1 : 0.55;
      audioManager.setMusicMood(run.spin > 0 || run.slowTime > 0 || run.blackout > 0 ? "muffled" : run.nitroTime > 0 ? "turbo" : "clear");
      audioManager.updateEngineSound(run.speed * 3.6, run.offroad && !run.airborne, run.nitroTime > 0, throttle, accel);
    }
  }

  return <group ref={group} />;
}

function circuitDef() {
  const c = sessionCircuit();
  return c ? circuitById(c.id) : null;
}
/** Which mini-turbo this much drift has earned: -1 none yet, then 0..2. */
const driftTier = (d: number) => (d > 2.4 ? 2 : d > 1.6 ? 1 : d > 0.95 ? 0 : -1);

/** The set piece (if any) covering this offset along the lap. */
function setPieceAt(off: number) {
  const def = circuitDef();
  if (!def?.setPieces) return null;
  const L = lapLength();
  for (const sp of def.setPieces) {
    const start = sp.at * L;
    if (off >= start && off < start + sp.length) return sp;
  }
  return null;
}

/** Scenery along both sides of the road, recycled as you drive. */
const SWAY = /palm|pine|ceiba|banana|fern|sugarcane|bush|frailejon|cactus/i;
const FLAP = /bunting|banner/i;
const HOUSES = /^house|^barrio/;

const seaP = { x: 0, y: 0, z: 0 };
export function Scenery() {
  const group = useRef<THREE.Group>(null);
  const pool = useMemo(() => new ModelPool(), []);
  const placed = useRef<{ z: number; obj: THREE.Object3D; rotY: number; sway: number; seed: number }[]>([]);
  const people = useRef<{ z: number; side: number; biome: BiomeType; bubble: THREE.Sprite; arm: THREE.Object3D; since: number }[]>([]);
  const doings = useRef<Doings>({ spin: 0, nitroUses: 0, hitsLanded: 0, lastPos: 0 });
  const quietUntil = useRef(0);
  const nextZ = useRef(isCircuit() ? 0 : -30);
  const cullTick = useRef(0);
  const { scene } = useThree();
  const idx = useRef(0);

  const batches = useRef<THREE.InstancedMesh[] | null>(null);
  useEffect(
    () => () => {
      placed.current.forEach((p) => pool.release(p.obj));
      batches.current?.forEach((b) => b.dispose());
    },
    [pool],
  );

  const place = (kind: string, z: number, lat: number, scale = 1, rotY = 0) => {
    const o = pool.acquire(kind);
    // water sits just above the infield ground, whatever height the bridge deck is at
    toWorld(z, lat, kind === "water" ? 0.3 - roadY(z) : kind === "mound" ? -2 : Math.abs(lat) > 12 ? 0.2 : -0.1, o.position);
    const land = currentTerrain();
    if (land && Math.abs(lat) > 12) {
      const ground = land.height(o.position.x, o.position.z) - 0.1;
      // houses have deep foundations: where the land drops away they still stand at street level
      o.position.y = HOUSES.test(kind) ? Math.max(ground, roadY(z) - 0.5) : ground;
    }
    o.rotation.set(0, rotY, 0);
    o.scale.setScalar(scale);
    group.current?.add(o);
    placed.current.push({ z, obj: o, rotY, sway: SWAY.test(kind) ? 1 : FLAP.test(kind) ? 2 : 0, seed: (z * 0.37 + lat * 1.3) % 6.28 });
  };

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    worldTime.value = t;
    // the crowd goes wild at the start, on the last lap and at the finish
    const wild = run.time < 4 || race.finishedAt !== null || (race.active && race.lap >= race.laps - 1);
    crowdHype.value += ((wild ? 1.5 : 0.8) - crowdHype.value) * 0.05;
    // wind: palms and trees sway, flags and bunting flap (only the ones near you)
    for (const p of placed.current) {
      if (!p.sway || !p.obj.visible) continue;
      const dx = p.obj.position.x - run.wx, dz = p.obj.position.z - run.wz;
      if (dx * dx + dz * dz > 150 * 150) continue;
      if (p.sway === 1) {
        p.obj.rotation.x = Math.sin(t * 1.3 + p.seed) * 0.035 + Math.sin(t * 3.1 + p.seed * 2) * 0.012;
        p.obj.rotation.z = Math.cos(t * 1.1 + p.seed * 1.7) * 0.04;
      } else {
        p.obj.rotation.x = Math.sin(t * 5 + p.seed) * 0.07;
        p.obj.scale.y = 1 + Math.sin(t * 7 + p.seed) * 0.04;
      }
    }
    // people by the road wave as you pass; do something worth it near one and they say something
    const L = lapLength(), ahead = (z: number) => (((z - run.z) % L) + L) % L;
    if (useRally.getState().phase === "playing") {
      audioManager.setPlace(biomeAt(run.z));
      const now = { spin: run.spin, nitroUses: run.nitroUses, hitsLanded: run.hitsLanded, lastPos: run.lastPos };
      const did = run.time > 4 ? feat(doings.current, now) : null;
      doings.current = now;
      if (did && t > quietUntil.current) {
        const p = people.current.filter((q) => ahead(q.z) > 12 && ahead(q.z) < 110).sort((x, y) => ahead(x.z) - ahead(y.z))[0];
        if (p) {
          quietUntil.current = t + 14;
          const says = STREET[p.biome]![did];
          p.bubble.material.map = bubbleTex(says[Math.floor(Math.random() * says.length)]);
          p.bubble.material.needsUpdate = true;
          p.since = t;
        }
      }
    }
    for (const p of people.current) {
      const gap = ahead(p.z), age = t - p.since;
      if (gap < 110) p.arm.rotation.z = Math.sin(t * 9 + p.z) * 0.35;
      p.bubble.visible = age < 4 && gap < 115;
      if (p.bubble.visible) {
        // pops up, and stays readable from far away
        const s = Math.min(1, age * 6 + 0.05) * (1 + gap / 32);
        p.bubble.scale.set(4.4 * s, 1.51 * s, 1);
      }
    }
    const circuitAll = isCircuit();
    const limit = circuitAll ? lapLength() : run.z + 250;
    while (nextZ.current < limit) {
      const z = nextZ.current;
      const i = idx.current++;
      const biome = biomeAt(z);
      const r1 = hash(i * 1.7);
      const r2 = hash(i * 3.3 + 1);
      const r3 = hash(i * 5.1 + 2);
      const heading = headingAt(z);

      // circuits: grandstands around the start/finish straight, tyre walls in the bends
      const circ = isCircuit();
      const off = circ ? ((z % lapLength()) + lapLength()) % lapLength() : 0;
      const nearStart = circ && (off < 150 || off > lapLength() - 60);
      // signature set pieces (tunnel, bridge...) take over their stretch of the lap
      const piece = circ ? setPieceAt(off) : null;
      if (piece) {
        if (piece.kind === "tunnel") {
          place(circuitDef()?.night ? "tunnelNeon" : "tunnelSeg", z, 0, 1, heading);
        } else if (piece.kind === "bridge") {
          place("bridgeRail", z, 0, 1, heading);
        }
        nextZ.current += 12;
        continue;
      }
      if (circ) {
        for (const side of [-1, 1]) {
          const away = heading + (side > 0 ? 0 : Math.PI);
          if (nearStart) place("grandstand", z, side * (roadHalf() + 4.5), 1, away);
          else if (i % 3 === 1) place("tireWall", z, side * (roadHalf() + 4.3), 1, heading);
        }
      }

      const crowd = STREET[biome], turn = Math.floor(i / 7);
      for (const side of [-1, 1]) {
        if (nearStart) break;
        if (circ && i % 7 === 3 && side === (turn % 2 ? 1 : -1)) {
          const away = heading + (side > 0 ? 0 : Math.PI), sight = SIGHTS[biome];
          if (sight && turn % 5 === 2) {
            place(sight[0], z, side * (roadHalf() + sight[1]), 1, away);
            continue;
          }
          if (crowd) {
            const n = turn % crowd.looks.length;
            place(`gente_${biome}_${n}`, z, side * (roadHalf() + 2.7), 1, away);
            const obj = placed.current[placed.current.length - 1].obj, bubble = obj.getObjectByName("bubble") as THREE.Sprite;
            bubble.material = bubble.material.clone(); // each says their own thing
            people.current.push({ z, side, biome, bubble, arm: obj.getObjectByName("arm")!, since: -99 });
            continue;
          }
        }
        const near = side * (roadHalf() + 3 + r1 * 3);
        const far = side * (16 + r2 * 22);
        const face = heading + (side > 0 ? Math.PI : 0); // doors look at the road
        if (biome === "coffee_hills") {
          if (r1 < 0.85) place(r1 < 0.6 ? "coffeeBush" : "banana", z + side * 2, near, 0.9 + r3 * 0.5, r2 * 6);
          else place("fence", z + side * 2, near, 1, heading);
          if (r2 > 0.45) place("waxPalm", z + 4, far, 0.8 + r3 * 0.6, 0);
          else place("coffeeBush", z + 4, far, 1.2 + r3, r1 * 6);
        } else if (biome === "andes_highland") {
          place(r1 < 0.6 ? "frailejon" : "boulder", z + side * 2, near + side * 0.5, 0.8 + r3 * 0.7, r2 * 6);
          place(r2 > 0.4 ? "pine" : "boulder", z + 4, far, 1 + r3 * 0.8, r1 * 6);
        } else if (biome === "comuna_13") {
          // night barrio: graffiti walls and neon by the road, houses up the hills
          const away = heading + (side > 0 ? 0 : Math.PI);
          if (r1 < 0.5) place(`graffiti${Math.floor(r3 * 8)}`, z, side * (roadHalf() + 3), 1, heading);
          else if (r1 < 0.75) place("neonPalm", z, side * (roadHalf() + 3 + r2 * 2), 0.9 + r3 * 0.3, r2 * 6);
          else place("lamp", z, side * (roadHalf() + 2.2), 1, heading + (side > 0 ? 0 : Math.PI));
          place(`barrio${Math.floor(r2 * 5)}`, z + 4, side * (roadHalf() + 9 + r3 * 6), 1, away);
          if (i % 7 === 3) place("escalator", z + 8, side * (roadHalf() + 5), 1, away);
          if (i % 6 === 2) place(`neonSign${Math.floor(r3 * 3)}`, z, side * (roadHalf() + 3.6), 1, heading + side * 0.3);
        } else if (biome === "tatacoa") {
          // red canyons, cacti and the observatory
          const away = heading + (side > 0 ? 0 : Math.PI);
          place("cactus", z + side * 2, near, 0.8 + r3 * 0.6, r2 * 6);
          if (r1 < 0.7) place("redRock", z + 4, far, 1 + r3 * 0.8, r2 * 6);
          if (i % 19 === 7 && side > 0) place("observatory", z, side * (roadHalf() + 16), 1, away);
        } else if (biome === "cali") {
          // sugar cane fields, fruit stands, salsa clubs, the cat by the river, Cristo Rey on the hill
          const away = heading + (side > 0 ? 0 : Math.PI);
          if (r1 < 0.45) place("sugarcane", z, side * (roadHalf() + 7 + r2 * 4), 1, r3 * 6);
          else if (r1 < 0.6) place("fruitStand", z, side * (roadHalf() + 3), 1, away);
          else place("coconutPalm", z, side * (roadHalf() + 3 + r2 * 2), 0.9 + r3 * 0.3, r2 * 6);
          if (r2 > 0.55) place("sugarcane", z + 4, far, 1.2, r1 * 6);
          else if (r2 < 0.2) place(`barrio${Math.floor(r3 * 5)}`, z + 4, side * (roadHalf() + 14 + r3 * 6), 1, away);
          if (i % 11 === 5 && side < 0) place("gato", z, side * (roadHalf() + 4), 1, away + Math.PI);
          if (i % 9 === 1 && side > 0) place("salsaSign", z, side * (roadHalf() + 3.6), 1, heading + 0.3);
        } else if (biome === "cartagena") {
          // the promenade: palms and the old wall on the sea side, colonial balconies on the other
          const land = currentTerrain();
          const away = heading + (side > 0 ? 0 : Math.PI);
          const wetAt = (s: number) => {
            toWorld(z, s * (roadHalf() + 45), 0, seaP);
            return !!land && land.height(seaP.x, seaP.z) < land.water!;
          };
          const sea = wetAt(1) || wetAt(-1); // on either hand: mirror mode flips the lap
          const inner = circuitDef()?.id.endsWith("_espejo") ? 1 : -1;
          if (sea ? wetAt(side) : side === inner) {
            if (sea && i % 6 < 2) place(i % 6 ? "garita" : "cityWall", z, side * (roadHalf() + 4.2), 1, away);
            else if (r1 < 0.75) place("caribePalm", z + 3, side * (roadHalf() + 4.6 + r2 * 2.5), 0.85 + r3 * 0.35, r2 * 6);
          } else {
            if (!sea && r1 < 0.25) place("cityWall", z, side * (roadHalf() + 4), 1, away);
            else place(`colonial${Math.floor(r3 * 7)}`, z, side * (roadHalf() + 5.4), 1, away);
            if (i % 23 === 11) place("clockTower", z + 4, side * (roadHalf() + 14), 1, away);
          }
        } else if (biome === "ciudad_perdida") {
          // dense jungle: ferns at the road, terraces, huts and giant ceibas behind
          place("fern", z + side * 2, near - side * 0.8, 0.9 + r3 * 0.6, r2 * 6);
          if (r1 < 0.3) place("hut", z + 3, side * (roadHalf() + 10 + r2 * 4), 1, face);
          else if (r1 < 0.55) place("terrace", z + 3, side * (roadHalf() + 11 + r2 * 3), 1, r3 * 6);
          else if (r1 < 0.65) place("stairs", z, side * (roadHalf() + 4.5), 1, heading + (side > 0 ? 0 : Math.PI)); // climbs away from the road
          place("ceiba", z + 6, far * 1.1, 0.8 + r3 * 0.5, r1 * 6);
        } else {
          if (r1 < 0.7) place(`house${Math.floor(r3 * 7)}`, z, side * (roadHalf() + 7 + r2 * 2), 1, face);
          else place("lamp", z, side * (roadHalf() + 2.2), 1, heading + (side > 0 ? 0 : Math.PI));
          if (r2 > 0.5) place(`house${Math.floor(r1 * 7)}`, z + 5, far, 1, face);
        }
      }
      // sponsor boards and bunting
      if (i % 9 === 4) {
        const side = i % 2 ? 1 : -1;
        place("banner", z, side * (roadHalf() + 2.6), 1, heading + side * 0.35);
      }
      if (biome === "pueblo" && i % 3 === 0) place("bunting", z + 3, 0, 1, heading);

      nextZ.current += circuitAll ? 12 : biome === "pueblo" ? 13 : 9;
    }
    if (circuitAll) {
      if (!batches.current) {
        const still = placed.current.filter((p) => !p.sway);
        const { batches: made, rest } = batchStill(still.map((p) => p.obj)), kept = new Set(rest);
        for (const p of still) if (!kept.has(p.obj)) pool.release(p.obj);
        placed.current = placed.current.filter((p) => p.sway || kept.has(p.obj));
        batches.current = made;
        group.current?.add(...made);
      }
      // the whole circuit stays dressed for every lap; only what's within sight (inside the fog) is drawn
      if (cullTick.current++ % 6 === 0) {
        const far = ((scene.fog as THREE.Fog | null)?.far ?? 300) + 30;
        const far2 = far * far;
        for (const p of placed.current) {
          const dx = p.obj.position.x - run.wx, dz = p.obj.position.z - run.wz;
          p.obj.visible = dx * dx + dz * dz < far2;
        }
        for (const b of batches.current) b.visible = Math.hypot(b.position.x - run.wx, b.position.z - run.wz) < far + b.userData.reach;
      }
      return;
    }
    placed.current = placed.current.filter((p) => {
      if (p.z < run.z - 40) {
        pool.release(p.obj);
        return false;
      }
      return true;
    });
  });

  return <group ref={group} />;
}
