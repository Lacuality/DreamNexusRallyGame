import { tr } from "@/lib/lang";
import { useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { FreeScreen } from "@/components/game/FreeScreen";
import { Lock, Play } from "lucide-react";
import { ShowcaseCar } from "../../game/Car";
import { DRIVERS, driverById, isUnlocked, type DriverId } from "@/lib/game/garage";
import { useProfile } from "@/lib/stores/useProfile";
import { audioManager } from "@/lib/audio";
import { MenuShell } from "./MenuShell";
import { CarSelect } from "./CarSelect";
import { BigButton, UI, panelStyle } from "../gameUi";
import { isTouchDevice } from "@/lib/input";

/** Before a race: meet the drivers, see their super move, pick one; then the car. */
export function DriverSelect({ onClose, onGo, go = tr("¡A CORRER!", "LET'S RACE!"), powers = true }: { onClose: () => void; onGo: () => void; go?: string; powers?: boolean }) {
  const profile = useProfile();
  const prog = profile.progressNow();
  const [seen, setSeen] = useState<DriverId>(profile.driver);
  const d = driverById(seen);
  const ok = isUnlocked(d.unlock, prog);
  const touch = isTouchDevice();
  const [step, setStep] = useState<"driver" | "car">("driver");

  const look = (id: DriverId) => {
    if (id === seen) return;
    setSeen(id);
    audioManager.playPickup(2);
    if (isUnlocked(driverById(id).unlock, prog)) profile.select({ driver: id });
  };
  const start = () => {
    if (!ok) return;
    audioManager.unlock();
    audioManager.playConfirm();
    setStep("car");
  };

  useEffect(() => {
    if (step === "car") return;
    const onKey = (e: KeyboardEvent) => {
      const dir = e.key === "ArrowRight" || e.key === "d" ? 1 : e.key === "ArrowLeft" || e.key === "a" ? -1 : 0;
      if (dir) look(DRIVERS[(DRIVERS.findIndex((x) => x.id === seen) + dir + DRIVERS.length) % DRIVERS.length].id);
      // on a focused button Enter already clicks it
      else if (e.key === "Enter" && !e.repeat && !(e.target instanceof HTMLButtonElement)) start();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (step === "car") return <CarSelect go={go} onBack={() => setStep("driver")} onGo={onGo} />;

  return (
    <MenuShell title={tr("Elige tu piloto", "Choose your driver")} onClose={onClose} column>
      <div className="dnr-look" style={{ ...panelStyle, padding: 0, overflow: "hidden", display: "flex", flexWrap: "wrap", marginBottom: 12 }}>
        <div style={{ flex: "1 1 280px", height: "clamp(150px, 27vh, 320px)", background: "radial-gradient(circle at 50% 70%, #ffd98a 0%, #ff8f5a 45%, #7a2f7a 100%)" }}>
          <Canvas dpr={touch ? [1, 1.5] : [1, 2]} camera={{ position: [0.9, 1.35, 3.9], fov: 36 }} onCreated={({ camera }) => camera.lookAt(0, 0.8, 0)}>
            <FreeScreen />
            <hemisphereLight intensity={1.3} color="#ffffff" groundColor="#a8607a" />
            <directionalLight position={[3, 6, 6]} intensity={1.9} />
            <mesh position={[0, -0.3, 0]}>
              <cylinderGeometry args={[0.62, 0.75, 0.6, 40]} />
              <meshToonMaterial color="#2a1f45" />
            </mesh>
            <ShowcaseCar driver={seen} demo solo />
          </Canvas>
        </div>
        <div style={{ flex: "1 1 280px", padding: "12px 16px 14px", minWidth: 0 }} aria-live="polite">
          <div style={{ fontFamily: UI.display, fontSize: 28, lineHeight: 1.05, color: UI.gold }}>{d.emoji} {d.name}</div>
          <div style={{ fontWeight: 800, fontSize: 13, opacity: 0.8 }}>{d.species}</div>
          <div style={{ fontWeight: 800, fontSize: 14, margin: "8px 0", color: UI.cyanBright }}>{tr("Siempre activo", "Always on")}: <span style={{ color: UI.white, fontWeight: 700 }}>{d.perk}</span></div>
          <div style={{ background: "rgba(255,122,217,0.16)", border: "2px solid #ff7ad9", borderRadius: 14, padding: "8px 12px", opacity: powers ? 1 : 0.55 }}>
            <div style={{ fontFamily: UI.display, fontSize: 17, color: "#ff9fe0" }}>{d.power.emoji} {d.power.name}</div>
            <div style={{ fontWeight: 800, fontSize: 14, lineHeight: 1.35 }}>{d.power.how}</div>
            <div style={{ fontWeight: 700, fontSize: 13, opacity: 0.85, marginTop: 2 }}>
              {powers ? `💡 ${d.power.tip}` : tr("Sin poderes contra el reloj: aquí solo cuenta lo que está “siempre activo”.", "No powers against the clock: only the “always on” part counts here.")}
            </div>
          </div>
          {!ok && d.unlock && <div style={{ fontWeight: 800, fontSize: 13, color: UI.warm, marginTop: 8 }}>🔒 {d.unlock.label}</div>}
        </div>
      </div>

      <div role="group" className="dnr-picks" aria-label={tr("Pilotos", "Drivers")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(56px, 1fr))", gap: 8, marginBottom: 12 }}>
        {DRIVERS.map((x) => {
          const open = isUnlocked(x.unlock, prog);
          const on = x.id === seen;
          return (
            <button
              key={x.id}
              type="button"
              className="dnr-press"
              aria-pressed={on}
              aria-label={`${x.name}, ${x.species}${open ? "" : tr(", bloqueado", ", locked")}`}
              onClick={() => look(x.id)}
              style={{ position: "relative", minHeight: 72, padding: "6px 2px", borderRadius: 16, cursor: "pointer", color: UI.white, border: `3px solid ${on ? UI.gold : "rgba(255,255,255,0.35)"}`, background: on ? "rgba(252,209,22,0.28)" : "rgba(14,18,44,0.7)" }}
            >
              <span style={{ display: "block", fontSize: 32, lineHeight: 1.1, filter: open ? "none" : "grayscale(1) brightness(0.6)" }}>{x.emoji}</span>
              <span style={{ display: "block", fontWeight: 900, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.name}</span>
              {!open && <Lock size={15} style={{ position: "absolute", top: 5, right: 5 }} />}
            </button>
          );
        })}
      </div>

      {powers && (
        <p style={{ fontWeight: 700, fontSize: 13, textAlign: "center", opacity: 0.85, margin: "0 0 10px" }}>
          {touch ? tr("Turbos, piruetas y adelantos llenan el anillo rosa. Cuando esté lleno, tócalo para usar el poder.", "Turbos, tricks and overtakes fill the pink ring. When it is full, tap it to use the power.") : tr("Turbos, piruetas y adelantos llenan el anillo rosa. Cuando esté lleno, pulsa F para usar el poder.", "Turbos, tricks and overtakes fill the pink ring. When it is full, press F to use the power.")}
        </p>
      )}
      <div style={{ position: "sticky", bottom: 0 }}>
        <BigButton onClick={start} disabled={!ok} color={UI.gold} style={{ width: "100%" }}>
          <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
            {ok ? <Play size={22} fill="currentColor" /> : <Lock size={20} />} {ok ? tr("AHORA TU CARRO", "NOW YOUR CAR") : tr("BLOQUEADO", "LOCKED")}
          </span>
        </BigButton>
      </div>
    </MenuShell>
  );
}
