import { tr } from "@/lib/lang";
import { useEffect, useRef, useState } from "react";
import { Flag } from "lucide-react";
import { cleanName } from "@/lib/game/words";
import { isBlocked, reportPlayer, setBlocked, useBlocked, type Reason } from "@/lib/moderation";
import { BigButton, UI, panelStyle } from "./gameUi";

const REASONS: [Reason, string][] = [
  ["words", tr("Nombre, frase o mensaje ofensivo", "Offensive name, phrase or message")],
  ["cheat", tr("Hace trampa", "Cheating")],
  ["other", tr("Otra cosa", "Something else")],
];
const row: React.CSSProperties = { minHeight: 48, padding: "0 14px", borderRadius: 14, border: "2px solid rgba(255,255,255,0.45)", background: "rgba(255,255,255,0.08)", color: UI.white, fontFamily: UI.body, fontWeight: 800, fontSize: 16, cursor: "pointer" };

/** The little flag next to another player: report or block them. */
export function ReportPlayer({ name, phrase = "", id, place }: { name: string; phrase?: string; id?: string; place: "room" | "board" }) {
  const [open, setOpen] = useState(false);
  const who = cleanName(name);
  return (
    <>
      <button type="button" aria-label={tr(`Reportar o bloquear a ${who}`, `Report or block ${who}`)} onClick={() => setOpen(true)} style={{ all: "unset", cursor: "pointer", width: 44, height: 44, display: "inline-flex", alignItems: "center", justifyContent: "center", opacity: 0.75 }}>
        <Flag size={18} />
      </button>
      {open && <Sheet {...{ name, phrase, id, place, who }} onClose={() => setOpen(false)} />}
    </>
  );
}

function Sheet({ name, phrase, id, place, who, onClose }: { name: string; phrase: string; id?: string; place: "room" | "board"; who: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<"" | "busy" | "sent" | "failed">("");
  useBlocked();
  const blocked = isBlocked(name, id);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    box.current?.showModal();
    // the menu behind must not hear any key; Escape is also the Android back button
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key !== "Escape") return;
      e.preventDefault();
      close.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  const report = async (reason: Reason) => {
    setState("busy");
    setState((await reportPlayer(name, phrase, reason, place)) ? "sent" : "failed");
  };
  return (
    <dialog ref={box} aria-label={who} onClick={(e) => { e.stopPropagation(); if (e.target === box.current) onClose(); }} style={{ ...panelStyle, background: UI.navy, padding: 0, margin: "auto", width: "min(420px, calc(100vw - 24px))", maxHeight: "calc(100dvh - 24px)", overflowY: "auto", color: UI.white, fontFamily: UI.body }}>
      <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontFamily: UI.display, fontSize: 22, color: UI.gold, overflowWrap: "anywhere" }}>{who}</div>
        {state === "sent" ? (
          <div role="status" style={{ fontWeight: 800 }}>{tr("✅ Gracias. Lo vamos a revisar.", "✅ Thank you. We'll look into it.")}</div>
        ) : (
          <>
            <div style={{ fontWeight: 800 }}>{tr("¿Qué pasó? Tu reporte es anónimo.", "What happened? Your report is anonymous.")}</div>
            {REASONS.map(([r, text]) => (
              <button key={r} type="button" disabled={state === "busy"} onClick={() => report(r)} style={row}>{text}</button>
            ))}
            {state === "failed" && <div role="alert" style={{ fontWeight: 800, color: UI.red }}>{tr("No se pudo enviar. Intenta más tarde.", "Couldn't send it. Try again later.")}</div>}
          </>
        )}
        <button type="button" aria-pressed={blocked} onClick={() => setBlocked(!blocked, name, id)} style={{ ...row, borderColor: UI.red }}>
          {blocked ? tr("Desbloquear", "Unblock") : tr("🚫 Bloquear a este jugador", "🚫 Block this player")}
        </button>
        <div style={{ fontWeight: 700, fontSize: 14, opacity: 0.85 }}>{tr("Si lo bloqueas, no ves su nombre, imagen, frase, mensajes ni burlas.", "If you block them, you won't see their name, picture, phrase, messages or teases.")}</div>
        <BigButton onClick={onClose} color={UI.gold}>{tr("LISTO", "DONE")}</BigButton>
      </div>
    </dialog>
  );
}
