import { tr } from "@/lib/lang";
import { ordinal } from "@/lib/game/race";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { FreeScreen } from "@/components/game/FreeScreen";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { audioManager } from "@/lib/audio";
import { isTouchDevice } from "@/lib/input";
import { avatarOf, type CarId, type DriverId, type PaintId } from "@/lib/game/garage";
import { animateRig, type RigPose } from "@/lib/game/rigAnim";
import { ceremonyLine } from "@/lib/game/taunts";
import { buildVehicle } from "@/lib/game/vehicles";
import { TeaseBar } from "./Tease";
import { Tricolor, UI, inkText } from "./gameUi";

export interface PodiumRow {
  id: string;
  name: string;
  driver: string;
  car: string;
  paint: string;
  isPlayer: boolean;
  avatar?: string;
  phrase?: string; // their own words, for the top three
}

interface Spot {
  row: PodiumRow;
  place: number;
  x: number;
  y: number;
  z: number;
}

const STEPS = [
  { x: 0, h: 1.7, color: UI.flagYellow },
  { x: -3.9, h: 1.15, color: "#cfd8e6" },
  { x: 3.9, h: 0.75, color: "#d58a4a" },
];

/** Top three on the steps; everyone else parked behind them. A player outside the top three is up front, where it hurts. */
function layout(rows: PodiumRow[]): Spot[] {
  const back = rows.filter((r, i) => i > 2 && !r.isPlayer);
  return rows.map((row, i) => {
    const place = i + 1;
    if (i < 3) return { row, place, x: STEPS[i].x, y: STEPS[i].h, z: 0 };
    if (row.isPlayer) return { row, place, x: 7.8, y: 0, z: 2 };
    return { row, place, x: (back.indexOf(row) - (back.length - 1) / 2) * 3.6, y: 0, z: -6 };
  });
}

function PodiumCar({ spot, active }: { spot: Spot; active: boolean }) {
  const rig = useMemo(
    () => buildVehicle(spot.row.car as CarId, spot.row.paint as PaintId, spot.row.driver as DriverId),
    [spot.row.car, spot.row.paint, spot.row.driver],
  );
  const pose = useMemo<RigPose>(() => ({ speed: 0, steer: 0, pitch: 0, air: false, vy: 0, offroad: false, nitro: false, drift: 0, dizzy: false, star: false, cheer: 0, throwing: 0 }), []);
  useFrame((st, dt) => {
    pose.cheer = spot.place <= 3 && (active || spot.place === 1) ? 1 : 0;
    pose.sad = spot.place > 3;
    animateRig(rig, pose, st.clock.elapsedTime, Math.min(dt, 0.05));
  });
  return <primitive object={rig.root} position={[spot.x, spot.y, spot.z]} rotation={[0, -spot.x * 0.05, 0]} />;
}

/** Glides from one racer to the next, then pulls back for everyone. */
function CeremonyCamera({ target }: { target: Spot | null }) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(0, 1.5, 0));
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const want = useMemo(() => new THREE.Vector3(), []);
  const wantLook = useMemo(() => new THREE.Vector3(), []);
  useFrame((st, dt) => {
    const aspect = size.width / size.height;
    const k = still ? 1 : 1 - Math.exp(-dt * 3.2);
    const sway = still ? 0 : Math.sin(st.clock.elapsedTime * 0.5) * 0.5;
    if (target) {
      const r = aspect < 1 ? 11 : 8;
      want.set(target.x + 1.4 + sway, target.y + 3, target.z + r);
      wantLook.set(target.x, target.y + 0.2, target.z);
    } else {
      want.set(sway * 2, 4.2, Math.max(15, 21 / aspect));
      wantLook.set(0, 0.6, 0);
    }
    camera.position.lerp(want, k);
    look.current.lerp(wantLook, k);
    camera.lookAt(look.current);
  });
  return null;
}

const STOP_MS = 2600;

/** Mario Kart style prize giving: third, second, first, then everyone. Tap, Enter or the button skips it. */
export function PodiumCeremony({ title, rows, online, onDone }: { title: string; rows: PodiumRow[]; online: boolean; onDone: () => void }) {
  const touch = isTouchDevice();
  const spots = useMemo(() => layout(rows), [rows]);
  // a player who missed the podium goes first, then 3rd, 2nd, 1st and the group shot (null)
  const stops = useMemo<(Spot | null)[]>(() => {
    const top = spots.slice(0, 3).reverse();
    const me = spots.find((s) => s.row.isPlayer && s.place > 3);
    return [...(me ? [me] : []), ...top, null];
  }, [spots]);
  const lines = useMemo(() => spots.map((s) => (s.place <= 3 && s.row.phrase) || ceremonyLine(s.row.name, s.place, s.row.isPlayer)), [spots]);
  const [i, setI] = useState(0);
  const stop = stops[i];

  useEffect(() => {
    const s = stops[i];
    if (!s || s.place === 1) audioManager.playCrowd("roar");
    else if (s.place <= 3) audioManager.playSuccess();
    else audioManager.playGameOver();
    if (i >= stops.length - 1) return; // the group shot stays until you continue
    const t = setTimeout(() => setI(i + 1), STOP_MS + (s?.place === 1 ? 1200 : 0));
    return () => clearTimeout(t);
  }, [i, stops]);
  useEffect(() => {
    audioManager.setMusicTheme("merengue"); // the party track
    audioManager.duckMusic(0.9);
    return () => {
      audioManager.playCrowd("stop");
      audioManager.duckMusic(0.5);
    };
  }, []);

  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!["Enter", "Escape"].includes(e.key) || e.repeat) return;
      e.preventDefault();
      done.current();
    };
    // a key still held from the race must not skip it
    const t = setTimeout(() => window.addEventListener("keydown", onKey), 700);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1001, background: "linear-gradient(180deg, #1a1036 0%, #53205f 55%, #c4563f 100%)", fontFamily: UI.body, color: UI.white }}>
      <Canvas dpr={touch ? [1, 1.5] : [1, 2]} camera={{ position: [0, 5, 16], fov: 42 }} shadows={!touch} style={{ position: "absolute", inset: 0 }}>
        <FreeScreen />
        <hemisphereLight intensity={1.6} color="#fff1dc" groundColor="#7a5a8a" />
        <directionalLight position={[3, 7, 12]} intensity={2.2} color="#fff3dc" />
        <spotLight position={[3, 13, 9]} angle={0.5} penumbra={0.7} intensity={420} castShadow={!touch} color="#fff3dc" />
        <pointLight position={[-8, 4, -4]} intensity={70} color="#ff4f9a" />
        <pointLight position={[8, 4, -4]} intensity={70} color="#24A0CE" />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[26, 48]} />
          <meshStandardMaterial color="#241a3f" roughness={0.8} />
        </mesh>
        {STEPS.slice(0, Math.min(3, rows.length)).map((s) => (
          <mesh key={s.x} position={[s.x, s.h / 2, 0]} receiveShadow castShadow>
            <boxGeometry args={[3.7, s.h, 4.6]} />
            <meshStandardMaterial color={s.color} roughness={0.5} />
          </mesh>
        ))}
        {spots.map((s) => (
          <PodiumCar key={s.row.id} spot={s} active={stop === s || !stop} />
        ))}
        <CeremonyCamera target={stop} />
      </Canvas>

      <div style={{ position: "absolute", top: "max(16px, env(safe-area-inset-top))", left: 0, right: 0, textAlign: "center", pointerEvents: "none", fontFamily: UI.display, fontSize: "clamp(18px, 4vw, 30px)", ...inkText(2) }}>{title}</div>

      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "0 14px max(14px, env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        {stop && (
          <div key={i} aria-live="polite" style={{ width: "min(560px, 100%)", background: UI.panel, border: `4px solid ${stop.place === 1 ? UI.gold : UI.white}`, borderRadius: 20, boxShadow: UI.drop, overflow: "hidden", animation: "dnrPop 0.35s ease-out" }}>
            <Tricolor height={6} />
            <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 16px" }}>
              <span style={{ fontFamily: UI.display, fontSize: 46, lineHeight: 1, color: stop.place === 1 ? UI.gold : UI.white }}>{ordinal(stop.place)}</span>
              <span style={{ fontSize: 40, lineHeight: 1 }}>{avatarOf(stop.row.avatar, stop.row.driver)}</span>
              <span style={{ minWidth: 0, textAlign: "left" }}>
                <span style={{ display: "block", fontFamily: UI.display, fontSize: 20, color: stop.row.isPlayer ? UI.gold : UI.cyanBright, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{stop.row.name}</span>
                <span style={{ fontWeight: 800 }}>“{lines[stop.place - 1]}”</span>
              </span>
            </div>
          </div>
        )}
        {online && <TeaseBar />}
        <button type="button" onClick={onDone} style={{ minHeight: 48, padding: "0 26px", borderRadius: 999, border: `3px solid ${UI.ink}`, background: stop ? "rgba(255,255,255,0.85)" : UI.gold, color: UI.ink, fontFamily: UI.display, fontSize: 17, cursor: "pointer" }}>
          {stop ? tr("SALTAR", "SKIP") : tr("CONTINUAR", "CONTINUE")}
        </button>
      </div>
    </div>
  );
}
