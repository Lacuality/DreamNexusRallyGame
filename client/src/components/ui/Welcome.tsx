import { switchLang, tr } from "@/lib/lang";
import { useEffect, useRef, useState } from "react";
import { asset } from "@/lib/env";
import { version } from "../../../../package.json";
import { audioManager } from "@/lib/audio";
import { PHRASES, PHRASE_MAX } from "@/lib/game/taunts";
import { isRude } from "@/lib/game/words";
import { AVATARS, avatarOf } from "@/lib/game/garage";
import { useProfile } from "@/lib/stores/useProfile";
import { useRally } from "@/lib/stores/useRally";
import { isTouchDevice } from "@/lib/input";
import { useCloud } from "@/lib/cloud";
import { supabase } from "@/lib/db";
import { CloudCard, EmailBox, EnterCode, PlayerCard, Results } from "./CloudCard";
import { BigButton, Tricolor, UI, inkText, panelStyle } from "./gameUi";

const label: React.CSSProperties = { fontFamily: UI.display, fontSize: 17, color: UI.cyanBright };
const field: React.CSSProperties = { minHeight: 54, minWidth: 0, fontFamily: UI.body, fontWeight: 800, fontSize: 20, padding: "0 14px", background: "rgba(255,255,255,0.1)", border: `3px solid ${UI.cyanBright}`, borderRadius: 14, color: UI.white, textAlign: "center" };

const half: React.CSSProperties = { display: "contents" };
const WRONG = tr("Esa palabra no se puede usar. Prueba otra.", "That word isn't allowed. Try another.");

/** Your card, and what you can change on it. Whatever way you leave it (button, X, Escape), it is saved. */
export function ProfileForm({ title, button, required = false, onDone }: { title: string; button: string; required?: boolean; onDone: () => void }) {
  const [name, setName] = useState(useRally.getState().playerName);
  const [phrase, setPhrase] = useState(useProfile.getState().phrase);
  const avatar = useProfile((s) => s.avatar);
  const driver = useProfile((s) => s.driver);
  const unsaved = useCloud((s) => !!supabase && !s.email);
  const [tab, setTab] = useState<"profile" | "results" | "account">("profile");
  const [recover, setRecover] = useState(false);
  const [start, setStart] = useState({ name, phrase });
  const save = useRef(() => {});
  save.current = () => {
    const n = name.trim().slice(0, 20);
    // only what was edited here: the online copy may have arrived in the meantime
    if (n && n !== start.name && !isRude(n)) useRally.getState().setPlayerName(n);
    if (phrase !== start.phrase && !isRude(phrase)) useProfile.getState().setPhrase(phrase);
  };
  const restored = () => {
    const now = { name: useRally.getState().playerName, phrase: useProfile.getState().phrase };
    // saving a new account changes nothing here: keep what is being typed
    if (now.name !== start.name) setName(now.name);
    if (now.phrase !== start.phrase) setPhrase(now.phrase);
    setStart(now);
  };
  useEffect(() => () => save.current(), []);
  // only new text: an old name must not lock you out of your profile
  const rudeName = name !== start.name && isRude(name);
  const rudePhrase = phrase !== start.phrase && isRude(phrase);
  const ready = (!required || !!name.trim()) && !rudeName && !rudePhrase;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onDone();
      }}
      className="dnr-form"
      aria-label={title}
      style={{ ...panelStyle, padding: 16, display: "flex", flexDirection: "column", gap: 12, color: UI.white }}
    >
      <div className="dnr-half" style={half}>
        {required && <div style={{ fontFamily: UI.display, fontSize: 22, lineHeight: 1.1, color: UI.gold }}>{title}</div>}
        <PlayerCard name={name.trim()} phrase={phrase.trim()} />
        {required ? supabase && (
          <div style={{ borderRadius: 16, border: `3px solid ${UI.cyanBright}`, padding: recover ? "10px 14px" : 0 }}>
            {recover ? (
              <>
                <div style={label}>{tr("Recupera tu cuenta", "Recover your account")}</div>
                <EmailBox first open onRestored={restored} />
                <EnterCode onRestored={restored} />
              </>
            ) : (
              <button type="button" className="dnr-press" onClick={() => setRecover(true)} style={{ all: "unset", boxSizing: "border-box", width: "100%", minHeight: 50, padding: "6px 14px", cursor: "pointer", textAlign: "center", fontWeight: 800, fontSize: 15 }}>
                {tr("¿Ya tienes cuenta?", "Already have an account?")} <span style={{ color: UI.cyanBright, fontWeight: 900, textDecoration: "underline" }}>{tr("Recupérala", "Recover it")}</span>
              </button>
            )}
          </div>
        ) : (
          <div role="group" aria-label={title} style={{ display: "grid", gridTemplateColumns: "1fr 1.25fr 1fr", gap: 4, padding: 4, borderRadius: 16, background: "rgba(10,12,30,0.55)" }}>
            {([["profile", tr("PERFIL", "PROFILE")], ["results", tr("RESULTADOS", "RESULTS")], ["account", tr("CUENTA", "ACCOUNT")]] as const).map(([id, text]) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} style={{ position: "relative", minHeight: 46, padding: 0, border: 0, borderRadius: 12, cursor: "pointer", fontFamily: UI.display, fontSize: 13, background: tab === id ? UI.gold : "transparent", color: tab === id ? UI.ink : UI.white }}>
                {text}
                {id === "account" && unsaved && <span role="img" aria-label={tr("Sin guardar", "Not saved")} style={{ position: "absolute", top: 5, right: 6, width: 10, height: 10, borderRadius: 5, background: UI.red }} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="dnr-half" style={half}>
        {tab === "results" && <Results />}
        {tab === "account" && <CloudCard onRestored={restored} />}
        {tab === "profile" && (
          <>
            <label htmlFor="player-name-input" style={label}>{tr("Nombre", "Name")}</label>
            <input id="player-name-input" type="text" autoFocus={required && !isTouchDevice()} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Tu nombre", "Your name")} maxLength={20} autoComplete="off" aria-describedby="name-hint" style={{ ...field, marginTop: -6 }} />
            {rudeName ? <div role="alert" style={{ fontWeight: 800, color: UI.red, marginTop: -4 }}>{WRONG}</div> : <div id="name-hint" style={{ fontWeight: 700, fontSize: 13, opacity: 0.85, marginTop: -6 }}>{tr("Lo ven tus amigos y sale en la tabla de puntajes.", "Friends see it, and it shows on the leaderboard.")}</div>}
            <div style={label}>{tr("Imagen", "Picture")}</div>
            {/* two rows and a half, so you can see there are more below */}
            <div role="group" aria-label={tr("Imagen", "Picture")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(46px, 1fr))", gap: 6, marginTop: -6, maxHeight: 128, overflowY: "auto" }}>
              {["", ...AVATARS].map((x) => {
                const on = avatar === x;
                return (
                  <button key={x} type="button" aria-label={x || tr("La cara de tu piloto", "Your driver's face")} aria-pressed={on} onClick={() => useProfile.getState().setAvatar(x)} style={{ height: 46, padding: 0, fontSize: 26, lineHeight: 1, borderRadius: 12, cursor: "pointer", border: `3px solid ${on ? UI.gold : "transparent"}`, background: on ? "rgba(255,210,63,0.3)" : "rgba(255,255,255,0.1)" }}>
                    {avatarOf(x, driver)}
                  </button>
                );
              })}
            </div>
            <label htmlFor="podium-phrase" style={label}>{tr("Tu frase en el podio", "Your podium phrase")}</label>
            <div style={{ display: "flex", gap: 8, marginTop: -6 }}>
              <input id="podium-phrase" type="text" value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder={tr("Escribe tu frase…", "Type your phrase…")} maxLength={PHRASE_MAX} autoComplete="off" style={{ ...field, flex: 1, fontSize: 17 }} />
              <button type="button" className="dnr-press" aria-label={tr("Otra frase", "Another phrase")} title={tr("Otra frase", "Another phrase")} onClick={() => setPhrase(PHRASES[(PHRASES.indexOf(phrase) + 1) % PHRASES.length])} style={{ flex: "none", width: 54, minHeight: 54, padding: 0, fontSize: 26, borderRadius: 14, border: `3px solid ${UI.ink}`, background: UI.gold, cursor: "pointer" }}>🎲</button>
            </div>
            {rudePhrase && <div role="alert" style={{ fontWeight: 800, color: UI.red, marginTop: -4 }}>{WRONG}</div>}
          </>
        )}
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
      if (e.repeat || !["Enter", " "].includes(e.key) || (e.target as HTMLElement).closest?.("[data-lang]")) return;
      e.preventDefault();
      next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 60, overflowY: "auto", display: "flex", padding: 16, background: "radial-gradient(circle at 50% 35%, #53205f 0%, #1a1036 55%, #0d0b22 100%)", color: UI.white }}>
      {step === "intro" && (
        <button type="button" data-lang onClick={switchLang} style={{ position: "absolute", top: "max(12px, env(safe-area-inset-top))", right: 12, minHeight: 48, padding: "0 18px", borderRadius: 999, border: `3px solid ${UI.white}`, background: "rgba(14,18,44,0.7)", color: UI.white, fontFamily: UI.display, fontSize: 16, cursor: "pointer" }}>
          🌐 {tr("English", "Español")}
        </button>
      )}
      {step === "intro" ? (
        <button type="button" onClick={next} style={{ all: "unset", cursor: "pointer", margin: "auto", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <img src={asset("/dream-nexus-logo.png")} alt="Dream Nexus" style={{ width: "min(240px, 56vw, 36vh)", background: UI.white, borderRadius: 22, padding: "16px 22px", boxShadow: UI.drop, animation: "dnrRise 0.8s ease-out both" }} />
          <span style={{ fontWeight: 900, letterSpacing: "0.22em", fontSize: 14, opacity: 0.9, animation: "dnrRise 0.6s ease-out 0.5s both" }}>{tr("PRESENTA", "PRESENTS")}</span>
          <span style={{ fontFamily: UI.display, fontSize: "min(clamp(64px, 17vw, 130px), 26vh)", lineHeight: 0.9, color: UI.gold, WebkitTextStroke: `3px ${UI.ink}`, ...inkText(6), animation: "dnrRise 0.6s cubic-bezier(.2,.9,.3,1.3) 1s both" }}>RALLY</span>
          <span style={{ width: "min(320px, 70vw)", animation: "dnrRise 0.5s ease-out 1.2s both" }}><Tricolor height={8} radius={4} /></span>
          <span style={{ fontWeight: 800, fontSize: 15, animation: "dnrRise 0.5s ease-out 1.5s both" }}>{tr("Desarrollado por", "Developed by")} <span style={{ color: UI.cyanBright }}>dreamnexus.digital</span> · v{version}</span>
          <span style={{ marginTop: 14, fontFamily: UI.display, fontSize: 20, animation: "dnrPulse 1.2s ease-in-out infinite" }}>{isTouchDevice() ? tr("TOCA PARA EMPEZAR", "TAP TO START") : tr("PRESIONA ENTER PARA EMPEZAR", "PRESS ENTER TO START")}</span>
        </button>
      ) : (
        <div className="dnr-welcome" style={{ width: "min(520px, 100%)", margin: "auto" }}>
          <ProfileForm title={tr("¡BIENVENIDO A LA CARRERA!", "WELCOME TO THE RACE!")} button={tr("¡A JUGAR!", "LET'S PLAY!")} required onDone={onDone} />
        </div>
      )}
    </div>
  );
}
