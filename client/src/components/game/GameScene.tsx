import { tr } from "@/lib/lang";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { FreeScreen } from "@/components/game/FreeScreen";
import { frameAt } from "@/lib/track";
import { Terrain } from "./Terrain";
import { Grass } from "./Grass";
import { SkidMarks } from "./SkidMarks";
import { Suspense, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { World } from "./World";
import { Car } from "./Car";
import { Camera } from "./Camera";
import { RaceSystem, Scenery } from "./RaceSystem";
import { Rivals } from "./Rivals";
import { GhostCar } from "./GhostCar";
import { Battle } from "./Battle";
import { Bursts } from "./Bursts";
import { Police } from "./Police";
import { StartLine } from "./StartLine";
import { Effects } from "./Effects";
import { session, isBattle } from "@/lib/game/session";
import { NitroParticles, DustTrail, ExhaustSmoke } from "./ParticleEffects";
import { AtmosphericParticles } from "./AtmosphericParticles";
import { SpeedLines } from "./SpeedLines";
import { Weather } from "./Weather";
import { useRally } from "@/lib/stores/useRally";
import { useSettings } from "@/lib/stores/useSettings";
import { GameHUD } from "../ui/GameHUD";
import { PauseMenu } from "../ui/PauseMenu";
import { MobileControls } from "../ui/MobileControls";
import { input, installKeyboard, isTouchDevice } from "@/lib/input";
import { run } from "@/lib/game/run";
import { race } from "@/lib/game/race";
import { placeOnTrack } from "@/lib/game/physics";
import { isCircuit } from "@/lib/track";
import { look } from "@/lib/game/toon";

interface GameSceneProps {
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

function NitroFx({ carPositionRef }: { carPositionRef: React.MutableRefObject<THREE.Vector3> }) {
  const nitroActive = useRally((s) => s.hud.nitroActive);
  return <NitroParticles active={nitroActive} carPositionRef={carPositionRef} />;
}

/** Pixels drawn per screen pixel, at most. A phone that stays under 40 fps gets a little less each time, and keeps it for the next race. */
let sharpest = isTouchDevice() ? 1.5 : 2;

export function GameScene({ isFullscreen = false, onToggleFullscreen }: GameSceneProps = {}) {
  const carPositionRef = useRef(new THREE.Vector3(0, 0, 0));
  const carSpeedRef = useRef(0);
  const phase = useRally((s) => s.phase);
  const runId = useRally((s) => s.runId);
  const showPhotoMode = useSettings((s) => s.showPhotoMode);
  const touch = isTouchDevice();

  useEffect(() => {
    installKeyboard();
  }, []);

  // keyboard shortcuts: P / Esc pause, F2 photo mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { phase, pause, resume } = useRally.getState();
      if (e.code === "KeyP" || e.code === "Escape") {
        if (phase === "playing" || phase === "countdown") pause();
        else if (phase === "paused") resume();
      }
      if (e.key === "F2") {
        e.preventDefault();
        useSettings.getState().togglePhotoMode();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // auto-pause when the tab is hidden or the phone locks
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) useRally.getState().pause();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  const [sharp, setSharp] = useState(sharpest);
  const inRace = phase === "playing" || phase === "countdown";

  return (
    <>
      <Canvas
        camera={{ position: [0, 4, -9], fov: 62, near: 0.1, far: 900 }}
        dpr={[Math.min(1, sharp), sharp]}
        gl={{ antialias: !touch, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping }}
        frameloop={phase === "gameover" ? "never" : "always"} // the podium has its own scene; phones can't draw both
        shadows={{ type: THREE.PCFSoftShadowMap }}
        style={{ position: "fixed", inset: 0 }}
        onCreated={({ gl }) => ((window as any).__gl = gl)}
      >
        <FreeScreen />
        <PerformanceMonitor bounds={() => [40, 60]} onDecline={() => setSharp((sharpest = Math.max(0.75, Math.min(sharp, window.devicePixelRatio) * 0.85)))} />
        <Suspense fallback={null}>
          <group key={runId}>
            <World />
            {isCircuit() && <Terrain />}
            {isCircuit() && <Grass />}
            <SkidMarks />
            <Scenery />
            <Car />
            <Rivals />
            {session.mode === "timetrial" && <GhostCar />}
            {isCircuit() && <StartLine />}
            {isCircuit() && <Weather />}
            {isBattle() && <Battle />}
            {(session.mode === "endless" || session.mode === "story") && <Police />}
            <RaceSystem carPositionRef={carPositionRef} carSpeedRef={carSpeedRef} />
            <NitroFx carPositionRef={carPositionRef} />
            <DustTrail carPositionRef={carPositionRef} speedRef={carSpeedRef} />
            <ExhaustSmoke carPositionRef={carPositionRef} speedRef={carSpeedRef} />
            {!look.rich && <AtmosphericParticles carPositionRef={carPositionRef} />}
            <SpeedLines carPositionRef={carPositionRef} speedRef={carSpeedRef} />
            <Bursts />
            <Camera />
          </group>
          <Effects />
        </Suspense>
      </Canvas>

      {!showPhotoMode && (inRace || phase === "paused") && (
        <GameHUD isFullscreen={isFullscreen} onToggleFullscreen={onToggleFullscreen} />
      )}
      {!showPhotoMode && inRace && <MobileControls />}
      {!showPhotoMode && phase === "paused" && <PauseMenu />}

      {showPhotoMode && (
        <div
          style={{
            position: "fixed",
            bottom: 20,
            left: "50%",
            transform: "translateX(-50%)",
            background: "rgba(14, 27, 36, 0.9)",
            padding: "12px 22px",
            borderRadius: 12,
            color: "#24A0CE",
            fontWeight: 800,
            fontSize: 18,
            zIndex: 1000,
          }}
        >
          {tr("Modo foto — pulsa F2 para salir", "Photo Mode — press F2 to exit")}
        </div>
      )}
    </>
  );
}

// Handy for debugging in the browser console
if (typeof window !== "undefined") {
  (window as any).__rally = run;
  (window as any).__race = race;
  (window as any).__place = placeOnTrack;
  (window as any).__frame = (z: number) => ({ ...frameAt(z) });
  (window as any).__input = input;
}
