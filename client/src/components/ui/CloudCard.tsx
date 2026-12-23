import { tr } from "@/lib/lang";
import { useState } from "react";
import { supabase } from "@/lib/db";
import { deleteOnline, loadWithCode, saveOnlineAgain, useCloud } from "@/lib/cloud";
import { showPlayerCode } from "@/lib/game/save";
import { useProfile } from "@/lib/stores/useProfile";
import { cleanName } from "@/lib/game/words";
import { isBlocked, setBlocked, useBlocked } from "@/lib/moderation";
import { BigButton, UI } from "./gameUi";

const link: React.CSSProperties = { all: "unset", cursor: "pointer", minHeight: 44, display: "inline-flex", alignItems: "center", fontWeight: 800, fontSize: 14, textDecoration: "underline" };
const box: React.CSSProperties = { borderTop: "2px solid rgba(255,255,255,0.2)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 6 };
const ERRORS = { bad: tr("Ese código no es válido. Son 12 letras y números.", "That code isn't valid. It has 12 letters and numbers."), missing: tr("No encontramos ese código.", "We couldn't find that code."), error: tr("No hay conexión. Intenta otra vez.", "No connection. Try again.") };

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
    setMsg(r === "ok" ? tr("¡Listo! Tu progreso está aquí.", "Done! Your progress is here.") : ERRORS[r]);
    if (r !== "ok") return;
    setText("");
    onRestored();
  };
  return (
    <div>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} style={link}>{tr("Ya tengo un código de jugador", "I already have a player code")}</button>
      ) : (
        <div style={{ display: "flex", gap: 8 }}>
          <input
            aria-label={tr("Código de jugador", "Player code")}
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
          <BigButton onClick={go} disabled={busy || !text.trim()} color={UI.cyanBright} style={{ fontSize: 16 }}>{busy ? "…" : tr("CARGAR", "LOAD")}</BigButton>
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
  const blocked = useBlocked((s) => s.names);
  const rivals = Object.entries(online.rivals).filter(([n]) => !isBlocked(n)).sort((a, b) => b[1].won + b[1].lost - a[1].won - a[1].lost).slice(0, 5);
  return (
    <>
      <div style={box}>
        <div style={{ fontFamily: UI.display, fontSize: 17, color: UI.cyanBright }}>{tr("Tus resultados", "Your results")}</div>
        <div style={{ fontWeight: 800 }}>🏆 {wins} {wins === 1 ? tr("victoria en circuitos", "circuit win") : tr("victorias en circuitos", "circuit wins")}</div>
        <div style={{ fontWeight: 800 }}>👥 {tr("Con amigos", "With friends")}: {online.races} {online.races === 1 ? tr("carrera", "race") : tr("carreras", "races")} · {online.wins} {online.wins === 1 ? tr("ganada", "won") : tr("ganadas", "won")}</div>
        {rivals.map(([name, r]) => (
          <div key={name} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontWeight: 700, fontSize: 14 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{tr("Tú contra", "You vs")} {cleanName(name)}</span>
            <span style={{ color: UI.gold, fontWeight: 900, whiteSpace: "nowrap" }}>{r.won} – {r.lost}</span>
          </div>
        ))}
      </div>
      {blocked.length > 0 && (
        <div style={box}>
          <div style={{ fontFamily: UI.display, fontSize: 17, color: UI.cyanBright }}>{tr("Jugadores bloqueados", "Blocked players")}</div>
          {blocked.map((n) => (
            <div key={n} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontWeight: 700, fontSize: 14 }}>
              <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{cleanName(n)}</span>
              <button type="button" style={link} onClick={() => setBlocked(false, n)}>{tr("Desbloquear", "Unblock")}</button>
            </div>
          ))}
        </div>
      )}
      {supabase && (
        <div style={box}>
          <div style={{ fontFamily: UI.display, fontSize: 17, color: UI.cyanBright }}>{tr("Tu código de jugador", "Your player code")}</div>
          {code ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 20, letterSpacing: "0.04em", color: UI.gold, userSelect: "all" }}>{showPlayerCode(code)}</span>
                <button type="button" style={link} onClick={() => navigator.clipboard?.writeText(showPlayerCode(code)).then(() => setCopied(true), () => {})}>{copied ? tr("¡Copiado!", "Copied!") : tr("Copiar", "Copy")}</button>
              </div>
              <div style={{ fontWeight: 700, fontSize: 14, opacity: 0.85 }}>{tr("Anótalo. Con este código recuperas todo en otro celular. No lo compartas: quien lo tenga puede usar tu perfil.", "Write it down. With this code you get everything back on another phone. Don't share it: whoever has it can use your profile.")}</div>
              <div style={{ fontWeight: 800, fontSize: 14 }}>{state === "busy" ? tr("Guardando…", "Saving…") : dirty ? tr("⚠️ Sin conexión. Se guarda cuando vuelva.", "⚠️ Offline. It saves when you're back online.") : tr("✅ Guardado en línea", "✅ Saved online")}</div>
            </>
          ) : (
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              {off ? tr("Tu progreso solo está en este dispositivo. ", "Your progress is only on this device. ") : tr("Recibes tu código cuando tengas nombre y conexión. ", "You get your code as soon as you have a name and a connection. ")}
              {off && <button type="button" style={link} onClick={saveOnlineAgain}>{tr("Guardar en línea", "Save online")}</button>}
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
              {failed ? tr("No se pudo borrar. Intenta otra vez", "Couldn't delete it. Try again") : sure ? tr("¿Seguro? Toca otra vez para borrarlo", "Sure? Tap again to delete it") : tr("Borrar mi perfil en línea", "Delete my online profile")}
            </button>
          )}
        </div>
      )}
    </>
  );
}
