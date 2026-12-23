import { useState } from "react";
import { supabase } from "@/lib/db";
import { deleteOnline, loadWithCode, saveOnlineAgain, useCloud } from "@/lib/cloud";
import { showPlayerCode } from "@/lib/game/save";
import { useProfile } from "@/lib/stores/useProfile";
import { BigButton, UI } from "./gameUi";

const link: React.CSSProperties = { all: "unset", cursor: "pointer", minHeight: 44, display: "inline-flex", alignItems: "center", fontWeight: 800, fontSize: 14, textDecoration: "underline" };
const box: React.CSSProperties = { borderTop: "2px solid rgba(255,255,255,0.2)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 6 };
const ERRORS = { bad: "Ese código no es válido. Son 12 letras y números.", missing: "No encontramos ese código.", error: "No hay conexión. Intenta otra vez." };

/** "I already have a code": bring your profile to this device. */
export function EnterCode({ onRestored }: { onRestored: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (!supabase) return null;
  const go = async () => {
    if (busy) return;
    setBusy(true);
    const r = await loadWithCode(text);
    setBusy(false);
    setMsg(r === "ok" ? "¡Listo! Tu progreso está aquí." : ERRORS[r]);
    if (r !== "ok") return;
    setText("");
    onRestored();
  };
  return (
    <div>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} style={link}>Ya tengo un código de jugador</button>
      ) : (
        <div style={{ display: "flex", gap: 8 }}>
          <input
            aria-label="Código de jugador"
            value={text}
            onChange={(e) => setText(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // Enter here loads the code, it doesn't close the form
              void go();
            }}
            placeholder="XXXX-XXXX-XXXX"
            maxLength={20}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            style={{ flex: 1, minWidth: 0, minHeight: 48, textAlign: "center", fontFamily: UI.body, fontWeight: 800, fontSize: 17, background: "rgba(255,255,255,0.1)", border: `3px solid ${UI.cyanBright}`, borderRadius: 14, color: UI.white }}
          />
          <BigButton onClick={go} disabled={busy || !text.trim()} color={UI.cyanBright} style={{ fontSize: 16 }}>{busy ? "…" : "CARGAR"}</BigButton>
        </div>
      )}
      <div role="status" style={{ fontWeight: 800, fontSize: 14, color: UI.gold }}>{msg}</div>
    </div>
  );
}

/** Your results, and the code that keeps them safe. */
export function CloudCard({ onRestored }: { onRestored: () => void }) {
  const { code, state, off, dirty } = useCloud();
  const online = useProfile((s) => s.online);
  const wins = useProfile((s) => Object.values(s.circuitWins).reduce((a, b) => a + b, 0));
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);
  const [failed, setFailed] = useState(false);
  const rivals = Object.entries(online.rivals).sort((a, b) => b[1].won + b[1].lost - a[1].won - a[1].lost).slice(0, 5);
  return (
    <>
      <div style={box}>
        <div style={{ fontFamily: UI.display, fontSize: 17, color: UI.cyanBright }}>Tus resultados</div>
        <div style={{ fontWeight: 800 }}>🏆 {wins} {wins === 1 ? "victoria" : "victorias"} en circuitos</div>
        <div style={{ fontWeight: 800 }}>👥 Con amigos: {online.races} {online.races === 1 ? "carrera" : "carreras"} · {online.wins} {online.wins === 1 ? "ganada" : "ganadas"}</div>
        {rivals.map(([name, r]) => (
          <div key={name} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontWeight: 700, fontSize: 14 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>Tú contra {name}</span>
            <span style={{ color: UI.gold, fontWeight: 900, whiteSpace: "nowrap" }}>{r.won} – {r.lost}</span>
          </div>
        ))}
      </div>
      {supabase && (
        <div style={box}>
          <div style={{ fontFamily: UI.display, fontSize: 17, color: UI.cyanBright }}>Tu código de jugador</div>
          {code ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 20, letterSpacing: "0.04em", color: UI.gold, userSelect: "all" }}>{showPlayerCode(code)}</span>
                <button type="button" style={link} onClick={() => navigator.clipboard?.writeText(showPlayerCode(code)).then(() => setCopied(true), () => {})}>{copied ? "¡Copiado!" : "Copiar"}</button>
              </div>
              <div style={{ fontWeight: 700, fontSize: 14, opacity: 0.85 }}>Write it down. With this code you get everything back on another phone. Don't share it: whoever has it can use your profile.</div>
              <div style={{ fontWeight: 800, fontSize: 14 }}>{state === "busy" ? "Guardando…" : dirty ? "⚠️ Sin conexión. Se guarda cuando vuelva." : "✅ Guardado en línea"}</div>
            </>
          ) : (
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              {off ? "Your progress is only on this device. " : "You get your code as soon as you have a name and a connection. "}
              {off && <button type="button" style={link} onClick={saveOnlineAgain}>Guardar en línea</button>}
            </div>
          )}
          <EnterCode onRestored={onRestored} />
          {code && (
            <button
              type="button"
              style={{ ...link, color: UI.red }}
              onClick={async () => {
                if (!sure) return setSure(true);
                setFailed(!(await deleteOnline()));
                setSure(false);
              }}
            >
              {failed ? "No se pudo borrar. Intenta otra vez" : sure ? "¿Seguro? Toca otra vez para borrarlo" : "Borrar mi perfil en línea"}
            </button>
          )}
        </div>
      )}
    </>
  );
}
