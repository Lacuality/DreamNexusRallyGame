import { tr } from "@/lib/lang";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/db";
import { checkEmailCode, deleteOnline, loadWithCode, saveOnlineAgain, sendEmailCode, useCloud } from "@/lib/cloud";
import { showPlayerCode } from "@/lib/game/save";
import { useProfile } from "@/lib/stores/useProfile";
import { cleanName } from "@/lib/game/words";
import { isBlocked, setBlocked, useBlocked } from "@/lib/moderation";
import { avatarOf } from "@/lib/game/garage";
import { useRally } from "@/lib/stores/useRally";
import { BigButton, Tricolor, UI, panelStyle } from "./gameUi";

const link: React.CSSProperties = { all: "unset", cursor: "pointer", minHeight: 44, display: "inline-flex", alignItems: "center", fontWeight: 800, fontSize: 14, textDecoration: "underline" };
const box: React.CSSProperties = { background: "rgba(255,255,255,0.08)", borderRadius: 16, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 };
const head: React.CSSProperties = { fontFamily: UI.display, fontSize: 17, lineHeight: 1.15 };
const fold: React.CSSProperties = { cursor: "pointer", minHeight: 44, lineHeight: "44px", fontWeight: 800, fontSize: 15 };
const ERRORS = { bad: tr("Ese código no es válido. Son 12 letras y números.", "That code isn't valid. It has 12 letters and numbers."), missing: tr("No encontramos ese código.", "We couldn't find that code."), error: tr("No hay conexión. Intenta otra vez.", "No connection. Try again.") };

const input: React.CSSProperties = { flex: 1, minWidth: 0, minHeight: 48, padding: "0 10px", textAlign: "center", fontFamily: UI.body, fontWeight: 800, fontSize: 17, background: "rgba(255,255,255,0.1)", border: `3px solid ${UI.cyanBright}`, borderRadius: 14, color: UI.white };
const EMAIL_ERRORS = {
  email: tr("Ese correo no es válido.", "That email isn't valid."),
  code: tr("Ese código no es correcto o ya venció. Revisa el correo o pide otro.", "That code is wrong or has expired. Check the email or ask for a new one."),
  wait: tr("Espera un minuto e intenta otra vez.", "Wait a minute and try again."),
  error: tr("No se pudo. Revisa tu conexión e intenta otra vez.", "That didn't work. Check your connection and try again."),
};

/** Save or recover your account with your email: no password, just a code we send you. */
export function EmailBox({ first = false, open = false, onRestored }: { first?: boolean; open?: boolean; onRestored: () => void }) {
  const connected = useCloud((s) => s.email);
  const [step, setStep] = useState<"closed" | "email" | "code">(open && !connected ? "email" : "closed");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (!supabase) return null;
  const ready = step === "code" ? code.length >= 6 : /^\S+@\S+\.\S+$/.test(email.trim());
  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setMsg("");
    await job();
    setBusy(false);
  };
  const send = () => run(async () => {
    const r = await sendEmailCode(email.trim());
    if (r !== "ok") return setMsg(EMAIL_ERRORS[r]);
    setCode("");
    setStep("code");
  });
  const check = () => run(async () => {
    const r = await checkEmailCode(email.trim(), code);
    if (r !== "found" && r !== "new") return setMsg(EMAIL_ERRORS[r]);
    setStep("closed");
    setMsg(r === "found" ? tr("¡Listo! Tu progreso está aquí.", "Done! Your progress is here.") : first ? tr("No había una cuenta con ese correo. La que crees ahora queda guardada con él.", "There was no account with that email. The one you make now is saved with it.") : tr("¡Listo! Tu cuenta queda guardada con este correo.", "Done! Your account is now saved with this email."));
    onRestored();
  });
  const go = step === "code" ? check : send;
  return (
    <div>
      {step === "closed" ? (
        <>
          {connected && <div style={{ fontWeight: 800, fontSize: 14, overflowWrap: "anywhere" }}>✅ {connected}</div>}
          <button type="button" onClick={() => { setStep("email"); setMsg(""); }} style={link}>📧 {connected ? tr("Usar otro correo", "Use another email") : tr("Guardar o recuperar mi cuenta", "Save or recover my account")}</button>
        </>
      ) : (
        <>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6, overflowWrap: "anywhere" }}>
            {step === "email" ? tr("Te enviamos un código. Sin contraseña. Un correo, una cuenta.", "We'll send you a code. No password. One email, one account.") : tr(`Escribe el código que enviamos a ${email.trim()}. Mira también en spam.`, `Type the code we sent to ${email.trim()}. Check your spam folder too.`)}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              key={step}
              autoFocus={!open || step === "code"} // the reminder must not pop up the phone's keyboard
              type={step === "code" ? "text" : "email"}
              inputMode={step === "code" ? "numeric" : "email"}
              autoComplete={step === "code" ? "one-time-code" : "email"}
              aria-label={step === "code" ? tr("Código del correo", "Code from the email") : tr("Tu correo", "Your email")}
              placeholder={step === "code" ? "12345678" : tr("tu@correo.com", "you@email.com")}
              maxLength={step === "code" ? 10 : 254}
              value={step === "code" ? code : email}
              onChange={(e) => (step === "code" ? setCode(e.target.value.replace(/\D/g, "")) : setEmail(e.target.value))}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault(); // it doesn't close the form around it
                if (ready) void go();
              }}
              style={input}
            />
            <BigButton onClick={go} disabled={busy || !ready} color={UI.cyanBright} style={{ fontSize: 15, padding: "0 14px" }}>{busy ? "…" : step === "code" ? tr("LISTO", "DONE") : tr("ENVIAR", "SEND")}</BigButton>
          </div>
          {step === "code" && <button type="button" style={link} onClick={() => { setStep("email"); setMsg(""); }}>{tr("No llegó, o es otro correo", "It didn't arrive, or use another email")}</button>}
        </>
      )}
      <div role="status" style={{ fontWeight: 800, fontSize: 14, color: UI.gold }}>{msg}</div>
    </div>
  );
}

const REMIND = "dreamNexusRallyEmailAsk"; // the day we last asked
const today = () => new Date().toDateString();
/** Once a day, until the account has an email. Not for someone who deleted their online account. */
export function emailDue() {
  const { email, off } = useCloud.getState();
  if (!supabase || email || off) return false;
  try {
    return localStorage.getItem(REMIND) !== today();
  } catch {
    return false; // nothing to remember "later" with: don't ask every time
  }
}

/** How others know you: picture, name, phrase and what you've won. */
export function PlayerCard({ name, phrase }: { name: string; phrase: string }) {
  const { wallet, avatar, driver, circuitWins } = useProfile();
  const wins = Object.values(circuitWins).reduce((a, b) => a + b, 0);
  return (
    <div style={{ borderRadius: 18, overflow: "hidden", border: `3px solid ${UI.ink}`, background: "linear-gradient(105deg, #6d2478 0%, #3a2a8c 60%, #2456d6 100%)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 14px" }}>
        <span style={{ flex: "none", width: 72, height: 72, display: "grid", placeItems: "center", fontSize: 44, lineHeight: 1, borderRadius: 18, background: UI.gold, border: `3px solid ${UI.ink}` }}>{avatarOf(avatar, driver)}</span>
        <span style={{ minWidth: 0, flex: 1 }}>
          <span style={{ display: "block", fontFamily: UI.display, fontSize: 22, lineHeight: 1.1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: name ? 1 : 0.6 }}>{name || tr("Tu nombre", "Your name")}</span>
          {phrase && <span style={{ display: "block", fontWeight: 700, fontStyle: "italic", fontSize: 14, overflowWrap: "anywhere" }}>“{phrase}”</span>}
          <span style={{ display: "flex", gap: 6, marginTop: 6, fontWeight: 900, fontSize: 13 }}>
            <span style={{ padding: "2px 10px", borderRadius: 999, background: "rgba(14,18,44,0.6)" }}>🍯 {wallet.toLocaleString()}</span>
            <span style={{ padding: "2px 10px", borderRadius: 999, background: "rgba(14,18,44,0.6)" }}>🏆 {wins}</span>
          </span>
        </span>
      </div>
      <Tricolor height={7} />
    </div>
  );
}

/** When the game opens: save your account with your email, so nobody loses theirs. */
export function SaveReminder({ onClose }: { onClose: () => void }) {
  const saved = useCloud((s) => !!s.email);
  const name = useRally((s) => s.playerName);
  const phrase = useProfile((s) => s.phrase);
  useEffect(() => {
    try {
      localStorage.setItem(REMIND, today());
    } catch {
      /* ignore */
    }
  }, []);
  return (
    <div role="dialog" aria-labelledby="save-title" style={{ ...panelStyle, padding: "14px 18px", display: "flex", flexDirection: "column", gap: "min(12px, 2vh)", color: UI.white }}>
      <div id="save-title" style={{ fontFamily: UI.display, fontSize: 24, lineHeight: 1.1, color: UI.gold }}>{saved ? tr("¡CUENTA GUARDADA!", "ACCOUNT SAVED!") : tr("¡NO PIERDAS TU CUENTA!", "DON'T LOSE YOUR ACCOUNT!")}</div>
      <PlayerCard name={name} phrase={phrase} />
      {!saved && <div style={{ fontWeight: 700, fontSize: 15 }}>{tr("Guárdala gratis con tu correo. ¿Ya tienes cuenta? Usa el mismo correo y la recuperas.", "Save it free with your email. Already have an account? Use the same email to recover it.")}</div>}
      <EmailBox open onRestored={() => {}} />
      <BigButton onClick={onClose} color={saved ? UI.gold : UI.white} style={{ fontSize: 16 }}>{saved ? tr("¡A JUGAR!", "LET'S PLAY!") : tr("MÁS TARDE", "LATER")}</BigButton>
    </div>
  );
}

/** "I already have a code": bring your account to this device. */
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
        <button type="button" onClick={() => setOpen(true)} style={link}>{tr("Recuperar con un código de cuenta", "Recover with an account code")}</button>
      ) : (
        <div style={{ display: "flex", gap: 8 }}>
          <input
            aria-label={tr("Código de cuenta", "Account code")}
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
            style={input}
          />
          <BigButton onClick={go} disabled={busy || !text.trim()} color={UI.cyanBright} style={{ fontSize: 16 }}>{busy ? "…" : tr("CARGAR", "LOAD")}</BigButton>
        </div>
      )}
      <div role="status" style={{ fontWeight: 800, fontSize: 14, color: UI.gold }}>{msg}</div>
    </div>
  );
}

/** What you've won, and who beats whom among your friends. */
export function Results() {
  const online = useProfile((s) => s.online);
  const wins = useProfile((s) => Object.values(s.circuitWins).reduce((a, b) => a + b, 0));
  const cups = useProfile((s) => Object.keys(s.trophies).length);
  useBlocked((s) => s.names);
  const rivals = Object.entries(online.rivals).filter(([n]) => !isBlocked(n)).sort((a, b) => b[1].won + b[1].lost - a[1].won - a[1].lost).slice(0, 5);
  const tiles: [string, number, string][] = [
    ["🏁", wins, tr("Circuitos ganados", "Circuits won")],
    ["🏆", cups, tr("Trofeos de copa", "Cup trophies")],
    ["👥", online.races, tr("Carreras con amigos", "Races with friends")],
    ["🥇", online.wins, tr("Ganadas a amigos", "Won against friends")],
  ];
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {tiles.map(([icon, n, text]) => (
          <div key={text} style={{ ...box, gap: 0, padding: "10px 12px" }}>
            <span style={{ fontFamily: UI.display, fontSize: 26, lineHeight: 1.2, color: UI.gold }}>{icon} {n}</span>
            <span style={{ fontWeight: 800, fontSize: 13 }}>{text}</span>
          </div>
        ))}
      </div>
      <div style={{ ...box, gap: 10 }}>
        <div style={head}>{tr("Tú contra tus amigos", "You vs your friends")}</div>
        {!rivals.length && <div style={{ fontWeight: 700, fontSize: 14 }}>{tr("Corre en una sala de amigos y aquí ves quién le gana a quién.", "Race in a friends' room and see here who beats whom.")}</div>}
        {rivals.map(([name, r]) => (
          <div key={name} style={{ fontWeight: 800, fontSize: 15 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{cleanName(name)}</span>
              <span style={{ fontFamily: UI.display, whiteSpace: "nowrap" }}><span style={{ color: UI.gold }}>{r.won}</span> – {r.lost}</span>
            </div>
            <div aria-hidden style={{ height: 8, marginTop: 3, borderRadius: 4, overflow: "hidden", background: "rgba(255,255,255,0.25)" }}><div style={{ height: "100%", width: `${(100 * r.won) / (r.won + r.lost || 1)}%`, background: UI.gold }} /></div>
          </div>
        ))}
      </div>
    </>
  );
}

/** Your account: is it saved, how to recover it, how to delete it. */
export function CloudCard({ onRestored }: { onRestored: () => void }) {
  const { code, state, off, dirty, email } = useCloud();
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);
  const [failed, setFailed] = useState(false);
  const blocked = useBlocked((s) => s.names);
  return (
    <>
      {supabase && (
        <div style={{ ...box, border: `3px solid ${email ? UI.green : UI.gold}` }}>
          <div style={{ ...head, color: email ? UI.green : UI.gold }}>{email ? tr("Cuenta guardada", "Account saved") : tr("⚠️ Guarda tu cuenta", "⚠️ Save your account")}</div>
          {!email && <div style={{ fontWeight: 700, fontSize: 14 }}>{tr("Pon tu correo y no pierdes nada si cambias de celular. ¿Ya tienes cuenta? Usa el mismo correo y la recuperas.", "Add your email and you lose nothing if you change phones. Already have an account? Use the same email to recover it.")}</div>}
          <EmailBox open onRestored={onRestored} />
          {code && <div style={{ fontWeight: 700, fontSize: 13, opacity: 0.9 }}>{state === "busy" ? tr("Guardando tu progreso…", "Saving your progress…") : dirty ? tr("Sin conexión: tu progreso se guarda cuando vuelva.", "Offline: your progress saves when you're back online.") : tr("Tu progreso está al día.", "Your progress is up to date.")}</div>}
        </div>
      )}
      {supabase && (
        <details style={{ ...box, display: "block", padding: "4px 14px" }}>
          <summary style={fold}>🔑 {tr("Código de tu cuenta", "Your account code")}</summary>
          {code ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 20, letterSpacing: "0.04em", color: UI.gold, userSelect: "all" }}>{showPlayerCode(code)}</span>
                <button type="button" style={link} onClick={() => navigator.clipboard?.writeText(showPlayerCode(code)).then(() => setCopied(true), () => {})}>{copied ? tr("¡Copiado!", "Copied!") : tr("Copiar", "Copy")}</button>
              </div>
              <div style={{ fontWeight: 700, fontSize: 14, opacity: 0.85 }}>{tr("Otra forma de recuperar tu cuenta, sin correo. No lo compartas: quien lo tenga puede usarla.", "Another way to recover your account, without email. Don't share it: whoever has it can use it.")}</div>
            </>
          ) : (
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              {off ? tr("Tu progreso solo está en este dispositivo. ", "Your progress is only on this device. ") : tr("Recibes tu código cuando tengas nombre y conexión. ", "You get your code as soon as you have a name and a connection. ")}
              {off && <button type="button" style={link} onClick={saveOnlineAgain}>{tr("Guardar en línea", "Save online")}</button>}
            </div>
          )}
          <EnterCode onRestored={onRestored} />
        </details>
      )}
      {blocked.length > 0 && (
        <details style={{ ...box, display: "block", padding: "4px 14px" }}>
          <summary style={fold}>🚫 {tr("Jugadores bloqueados", "Blocked players")} ({blocked.length})</summary>
          {blocked.map((n) => (
            <div key={n} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontWeight: 700, fontSize: 14 }}>
              <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{cleanName(n)}</span>
              <button type="button" style={link} onClick={() => setBlocked(false, n)}>{tr("Desbloquear", "Unblock")}</button>
            </div>
          ))}
        </details>
      )}
          {code && (
            <button
              type="button"
              style={{ ...link, alignSelf: "center", color: "#ff9aa2" }}
              onClick={async () => {
                if (!sure) return setSure(true);
                setFailed(!(await deleteOnline()));
                setSure(false);
              }}
            >
              {failed ? tr("No se pudo borrar. Intenta otra vez", "Couldn't delete it. Try again") : sure ? tr("¿Seguro? Toca otra vez para borrarla", "Sure? Tap again to delete it") : tr("Borrar mi cuenta en línea", "Delete my online account")}
            </button>
          )}
    </>
  );
}
