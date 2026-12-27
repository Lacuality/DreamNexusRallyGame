import { Html } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { FreeScreen } from "@/components/game/FreeScreen";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ShowcaseCar } from "../game/Car";
import { tr } from "@/lib/lang";
import { isTouchDevice } from "@/lib/input";
import { avatarOf, type CarId, type DriverId, type PaintId } from "@/lib/game/garage";
import { myId, room, type Peer } from "@/lib/game/net";
import { cleanChat } from "@/lib/game/words";
import { shown } from "@/lib/moderation";
import { Showroom } from "./TitleScene3D";
import { UI } from "./gameUi";

const GAP = 3.8;
const BUBBLE_MS = 6000;
const MAX_CARS = 8; // shortcut: a bigger room shows the rest as "+N", more rows if rooms ever get that big

/** One friend's kart: rolls in from the side when they join, shows off once they're ready. */
function Parked({ peer, x, z, leader, small }: { peer: Peer; x: number; z: number; leader: boolean; small: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const still = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = still ? 1 : 1 - Math.exp(-dt * 3);
    g.position.x += (x - g.position.x) * k;
    g.position.z += (z - g.position.z) * k;
  });
  const look = shown(peer);
  const ready = peer.state === "ready";
  const mine = peer.id === myId;
  const said = room.chat.filter((c) => c.peer.id === peer.id && Date.now() - c.at < BUBBLE_MS).at(-1);
  const color = ready ? "#7bd389" : mine ? UI.gold : "#5fd8ff";
  // the spot it starts from: only used once, the frames above take over
  const from = useMemo<[number, number, number]>(() => [still ? x : x + 16, 0, z], []);
  return (
    <group ref={ref} position={from}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[1.75, 1.95, 48]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <ShowcaseCar car={peer.car as CarId} paint={peer.paint as PaintId} driver={peer.driver as DriverId} demo={ready} rotation={[0, 0.35, 0]} />
      <Html position={[0, 2.75 - z * 0.28, 0]} center zIndexRange={[100, 0]} style={{ pointerEvents: "none" }}>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", fontFamily: UI.body, color: UI.white }}>
          {said && !look.blocked && (
            <div style={{ position: "absolute", bottom: "calc(100% + 5px)", width: "max-content", maxWidth: small ? 100 : 150, background: UI.white, color: UI.ink, border: `3px solid ${UI.ink}`, borderRadius: 14, padding: "3px 9px", fontWeight: 900, fontSize: 13, lineHeight: 1.2, overflowWrap: "anywhere", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: small ? 1 : 3, overflow: "hidden", animation: "dnrPop 0.3s ease-out" }}>{cleanChat(said.text)}</div>
          )}
          <div style={{ width: "max-content", maxWidth: small ? 88 : 116, padding: small ? "1px 7px" : "3px 10px", borderRadius: 12, border: `2px solid ${color}`, background: "rgba(14,18,44,0.88)", textAlign: "center", fontWeight: 900, fontSize: small ? 11 : 13, lineHeight: 1.25 }}>
            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {small && ready && "✅"}{leader && "👑"}{!small && avatarOf(look.avatar, peer.driver)} {mine ? tr("Tú", "You") : look.name}
            </div>
            {!small && <div style={{ color, fontSize: 12 }}>{ready ? tr("✅ Listo", "✅ Ready") : peer.state === "racing" ? tr("🏎️ Corriendo", "🏎️ Racing") : tr("⏳ Falta", "⏳ Not yet")}</div>}
          </div>
        </div>
      </Html>
    </group>
  );
}

function Cars({ peers, leader }: { peers: Peer[]; leader: (p: Peer) => boolean }) {
  const { camera, size } = useThree();
  const aspect = size.width / size.height;
  const cars = peers.slice(0, MAX_CARS);
  const cols = Math.min(cars.length, aspect < 1.2 ? 3 : 4);
  useFrame((st, dt) => {
    // far enough back to fit the whole row
    const d = Math.min(19, Math.max(8, ((cols * GAP) / 2 + 0.4) / (0.384 * aspect) + 1));
    const k = 1 - Math.exp(-dt * 4);
    camera.position.lerp(new THREE.Vector3(Math.sin(st.clock.elapsedTime * 0.25) * 0.7, 2.6 + d * 0.1, d), k);
    camera.lookAt(0, 1.9, 0); // karts low, room for names and chat above them
  });
  return (
    <>
      {cars.map((p, i) => {
        // rows of 4, 3, 4... so everyone looks out between the karts in front
        let row = 0, first = 0, len = cols;
        while (i >= first + len) {
          first += len;
          len = Math.max(1, ++row % 2 ? cols - 1 : cols);
        }
        const inRow = Math.min(len, cars.length - first);
        return <Parked key={p.id} peer={p} leader={leader(p)} small={cars.length > 4} x={(i - first - (inRow - 1) / 2) * GAP + (inRow % 2 !== len % 2 ? GAP / 2 : 0)} z={row * -5} />;
      })}
    </>
  );
}

/** The room as a showroom: you see who is here by their kart. */
export function RoomStage({ peers, leader }: { peers: Peer[]; leader: (p: Peer) => boolean }) {
  const touch = isTouchDevice();
  return (
    <>
      <Canvas shadows={!touch} dpr={touch ? [1, 1.5] : [1, 2]} camera={{ position: [0, 3.4, 9], fov: 42 }} gl={{ toneMapping: THREE.ACESFilmicToneMapping }}>
        <FreeScreen />
        <Showroom>
          <directionalLight position={[3, 8, 9]} intensity={1.6} color="#fff3dc" />
          <Cars peers={peers} leader={leader} />
        </Showroom>
      </Canvas>
      {peers.length > MAX_CARS && <div style={{ position: "absolute", right: 10, bottom: 8, fontFamily: UI.display, color: UI.gold }}>+{peers.length - MAX_CARS}</div>}
    </>
  );
}
