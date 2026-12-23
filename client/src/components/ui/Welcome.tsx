import { useEffect, useRef, useState } from "react";
import { asset } from "@/lib/env";
import { version } from "../../../../package.json";
import { audioManager } from "@/lib/audio";
import { PHRASES, PHRASE_MAX } from "@/lib/game/taunts";
import { useProfile } from "@/lib/stores/useProfile";
import { useRally } from "@/lib/stores/useRally";
import { isTouchDevice } from "@/lib/input";
import { BigButton, Tricolor, UI, inkText, panelStyle } from "./gameUi";

const label: React.CSSProperties = { fontFamily: UI.display, fontSize: 17, color: UI.cyanBright };
const field: React.CSSProperties = { minHeight: 54, minWidth: 0, fontFamily: UI.body, fontWeight: 800, fontSize: 20, padding: "0 14px", background: "rgba(255,255,255,0.1)", border: `3px solid ${UI.cyanBright}`, borderRadius: 14, color: UI.white, textAlign: "center" };

/** Name and podium phrase. Whatever way you leave it (button, X, Escape), it is saved. */
export function ProfileForm({ title, button, required = false, onDone }: { title: string; button: string; required?: boolean; onDone: () => void }) {
  const [name, setName] = useState(useRally.getState().playerName);
  const [phrase, setPhrase] = useState(useProfile.getState().phrase);
  const save = useRef(() => {});
  save.current = () => {
    const n = name.trim().slice(0, 20);
    if (n && n !== useRally.getState().playerName) useRally.getState().setPlayerName(n);
    useProfile.getState().setPhrase(phrase);
  };
  useEffect(() => () => save.current(), []);
  const ready = !required || !!name.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onDone();
      }}
      style={{ ...panelStyle, padding: 18, display: "flex", flexDirection: "column", gap: 12, color: UI.white }}
    >
      <div style={{ fontFamily: UI.display, fontSize: 24, color: UI.gold }}>{title}</div>
      <label htmlFor="player-name-input" style={label}>¿Cómo te llamas?</label>
      <div style={{ fontWeight: 700, opacity: 0.85, marginTop: -6 }}>Your name shows on the leaderboard and to friends online.</div>
      <input id="player-name-input" type="text" autoFocus={!isTouchDevice()} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" maxLength={20} autoComplete="off" style={field} />
      <label htmlFor="podium-phrase" style={label}>Tu frase en el podio</label>
      <div style={{ fontWeight: 700, opacity: 0.85, marginTop: -6 }}>You say this when you finish in the top 3. Friends online see it too.</div>
      <input id="podium-phrase" type="text" value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="Escribe tu frase…" maxLength={PHRASE_MAX} autoComplete="off" style={{ ...field, fontSize: 18, borderColor: UI.gold }} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
        {PHRASES.map((x) => (
          <button key={x} type="button" aria-pressed={phrase === x} onClick={() => setPhrase(x)} style={{ minHeight: 44, padding: "0 12px", borderRadius: 999, border: `2px solid ${phrase === x ? UI.gold : "rgba(255,255,255,0.45)"}`, background: "rgba(255,255,255,0.08)", color: UI.white, fontFamily: UI.body, fontWeight: 800, fontSize: 13, cursor: "pointer" }}>
            {x}
          </button>
        ))}
      </div>
      <BigButton onClick={onDone} disabled={!ready} color={UI.gold}>
        {button}
      </BigButton>
    </form>
  );
}

/** The very first start: who made this, who are you. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<"intro" | "profile">("intro");
  const next = () => {
    audioManager.unlock();
    audioManager.playConfirm();
    setStep("profile");
  };
  useEffect(() => {
    if (step !== "intro") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !["Enter", " "].includes(e.key)) return;
      e.preventDefault();
      next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 60, overflowY: "auto", display: "flex", padding: 16, background: "radial-gradient(circle at 50% 35%, #53205f 0%, #1a1036 55%, #0d0b22 100%)", color: UI.white }}>
      {step === "intro" ? (
        <button type="button" onClick={next} style={{ all: "unset", cursor: "pointer", margin: "auto", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <img src={asset("/dream-nexus-logo.png")} alt="Dream Nexus" style={{ width: "min(240px, 56vw, 36vh)", background: UI.white, borderRadius: 22, padding: "16px 22px", boxShadow: UI.drop, animation: "dnrRise 0.8s ease-out both" }} />
          <span style={{ fontWeight: 900, letterSpacing: "0.22em", fontSize: 14, opacity: 0.9, animation: "dnrRise 0.6s ease-out 0.5s both" }}>PRESENTA</span>
          <span style={{ fontFamily: UI.display, fontSize: "clamp(64px, 17vw, 130px)", lineHeight: 0.9, color: UI.gold, WebkitTextStroke: `3px ${UI.ink}`, ...inkText(6), animation: "dnrRise 0.6s cubic-bezier(.2,.9,.3,1.3) 1s both" }}>RALLY</span>
          <span style={{ width: "min(320px, 70vw)", animation: "dnrRise 0.5s ease-out 1.2s both" }}><Tricolor height={8} radius={4} /></span>
          <span style={{ fontWeight: 800, fontSize: 15, animation: "dnrRise 0.5s ease-out 1.5s both" }}>Desarrollado por <span style={{ color: UI.cyanBright }}>dreamnexus.digital</span> · v{version}</span>
          <span style={{ marginTop: 14, fontFamily: UI.display, fontSize: 20, animation: "dnrPulse 1.2s ease-in-out infinite" }}>{isTouchDevice() ? "TOCA" : "PRESIONA ENTER"} PARA EMPEZAR</span>
        </button>
      ) : (
        <div style={{ width: "min(520px, 100%)", margin: "auto" }}>
          <ProfileForm title="¡BIENVENIDO A LA CARRERA!" button="¡A JUGAR!" required onDone={onDone} />
        </div>
      )}
    </div>
  );
}
