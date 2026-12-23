import { tr } from "@/lib/lang";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, LogOut, Play, Send } from "lucide-react";
import { inviteUrl, myId, room, type Peer } from "@/lib/game/net";
import { CIRCUITS, MIRRORED } from "@/lib/game/circuits";
import { avatarOf, carById, driverById } from "@/lib/game/garage";
import { nextStarter } from "@/lib/game/vote";
import { PHRASE_MAX } from "@/lib/game/taunts";
import { CHAT_MAX, cleanChat, isRude } from "@/lib/game/words";
import { audioManager } from "@/lib/audio";
import { shareText } from "@/lib/native";
import { useProfile } from "@/lib/stores/useProfile";
import { MODES, startRoomRace, useRally } from "@/lib/stores/useRally";
import { shown, useBlocked } from "@/lib/moderation";
import { ReportPlayer } from "../ReportPlayer";
import { RoomStage } from "../RoomStage";
import { TeaseBar, TeaseFeed } from "../Tease";
import { BigButton, UI } from "../gameUi";
import { Card } from "./MenuShell";
import { CircuitThumb, MirrorToggle } from "./CircuitSelect";
import { DriverSelect } from "./DriverSelect";

const points = (p: Peer) => Math.max(0, Math.round(Number(p.points) || 0)); // from another phone: check it
const PATIENCE_MS = 15000;
const AWAY_MS = 5 * 60000; // nobody touched this device for so long: it doesn't race on by itself

let touchedAt = Date.now();
for (const e of ["pointerdown", "keydown"]) window.addEventListener(e, () => (touchedAt = Date.now()), true);

/**
 * After a race the next one starts by itself. Whoever is still here is in; seconds left, or null when nothing is planned.
 */
export function useNextRace(on: boolean): number | null {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      const late = room.nextAt ? Date.now() - room.nextAt : -1;
      if (late >= 0) {
        if (room.me?.state === "lobby" && !document.hidden && Date.now() - touchedAt < AWAY_MS) room.update({ state: "ready" });
        if (nextStarter(myId, Array.from(room.peers.values()), late)) startRoomRace();
        else if (late > 10000) room.planNext(true); // nobody to race with: count down again
      }
      tick((n) => n + 1);
    }, 500);
    return () => clearInterval(id);
  }, [on]);
  return on && room.nextAt ? Math.max(0, Math.ceil((room.nextAt - Date.now()) / 1000)) : null;
}

const field: React.CSSProperties = { boxSizing: "border-box", width: "100%", minWidth: 0, minHeight: 48, padding: "0 12px", fontFamily: UI.body, fontWeight: 800, fontSize: 16, background: "rgba(255,255,255,0.1)", border: `3px solid ${UI.gold}`, borderRadius: 14, color: UI.white };
const rudeText = tr("Esa palabra no se puede usar. Prueba otra.", "That word isn't allowed. Try another.");

function PhraseField() {
  const saved = useProfile((s) => s.phrase);
  const [text, setText] = useState(saved);
  const now = useRef(text);
  now.current = text;
  const save = () => {
    if (now.current !== useProfile.getState().phrase && !isRude(now.current)) useProfile.getState().setPhrase(now.current);
  };
  useEffect(() => save, []); // the race can start while you're still typing
  return (
    <label style={{ display: "block", fontWeight: 800, marginTop: 10 }}>
      💬 {tr("Tu frase en el podio", "Your podium phrase")}
      <input type="text" value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} placeholder={tr("Escribe tu frase…", "Type your phrase…")} maxLength={PHRASE_MAX} autoComplete="off" style={{ ...field, marginTop: 4 }} />
      {isRude(text) && <span role="alert" style={{ color: UI.red }}>{rudeText}</span>}
    </label>
  );
}

function Chat() {
  const [text, setText] = useState("");
  const [rude, setRude] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const lines = room.chat.filter((c) => !shown(c.peer).blocked && cleanChat(c.text));
  room.seen = room.heard; // on screen, so read
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" }); // in braces: newer browsers return a promise here
  }, [room.heard]);
  const send = () => {
    setRude(isRude(text));
    if (room.say(text)) setText("");
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, minHeight: "100%" }}>
      <div role="log" aria-label={tr("Chat de la sala", "Room chat")} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 6 }}>
        {!lines.length && <div style={{ fontWeight: 700, opacity: 0.8 }}>{tr("Saluda a la sala 👋 No compartas tu teléfono, dirección ni claves.", "Say hi to the room 👋 Don't share your phone number, address or passwords.")}</div>}
        {lines.map((c) => {
          const mine = c.peer.id === myId;
          return (
            <div key={c.key} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "88%", display: "flex", alignItems: "center" }}>
              <div style={{ background: mine ? "rgba(255,210,63,0.24)" : "rgba(255,255,255,0.12)", borderRadius: 14, padding: "5px 11px", fontWeight: 700, overflowWrap: "anywhere" }}>
                {!mine && <b style={{ color: UI.cyanBright }}>{avatarOf(shown(c.peer).avatar, c.peer.driver)} {shown(c.peer).name}: </b>}
                {cleanChat(c.text)}
              </div>
              {!mine && <ReportPlayer name={c.peer.name} phrase={c.text} id={c.peer.id} place="room" />}
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <div style={{ position: "sticky", bottom: 0, background: "#141a3c", paddingTop: 4 }}>
        {rude && <div role="alert" style={{ color: UI.red, fontWeight: 800 }}>{rudeText}</div>}
        <form onSubmit={(e) => { e.preventDefault(); send(); }} style={{ display: "flex", gap: 8 }}>
          <input type="text" value={text} onChange={(e) => { setText(e.target.value); setRude(false); }} onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()} maxLength={CHAT_MAX} enterKeyHint="send" autoComplete="off" placeholder={tr("Escribe al grupo…", "Write to the group…")} aria-label={tr("Mensaje", "Message")} style={field} />
          <button type="submit" aria-label={tr("Enviar", "Send")} disabled={!text.trim()} className="dnr-press" style={{ width: 52, flexShrink: 0, borderRadius: 14, border: `3px solid ${UI.ink}`, background: UI.gold, color: UI.ink, cursor: "pointer", opacity: text.trim() ? 1 : 0.5 }}><Send size={22} /></button>
        </form>
      </div>
      <TeaseBar />
    </div>
  );
}

type Tab = "vote" | "chat" | "table" | "car";

/** The room, before and after every race: everyone's karts, the votes, the chat, the points. `results` = the race that just ended. */
export function RoomScreen({ busy = false, results, onLeave }: { busy?: boolean; results?: ReactNode; onLeave: () => void }) {
  const playerName = useRally((s) => s.playerName);
  const profile = useProfile();
  useBlocked();
  const [, redraw] = useState(0);
  const [tab, setTab] = useState<Tab>(results ? "table" : "vote");
  const [picking, setPicking] = useState(false);
  const [patient, setPatient] = useState(true);
  const [copied, setCopied] = useState(false);
  const next = useNextRace(true); // also redraws twice a second, so bubbles go away
  useEffect(() => room.onPeers(() => redraw((n) => n + 1)), []);
  useEffect(() => room.onMessage((m) => m.t === "chat" && audioManager.playClick()), []);
  useEffect(() => {
    room.update({ name: playerName || tr("Piloto", "Racer"), car: profile.car, driver: profile.driver, paint: profile.paint, avatar: profile.avatar, phrase: profile.phrase });
  }, [playerName, profile.car, profile.driver, profile.paint, profile.avatar, profile.phrase]);

  const me = room.me;
  const ready = me?.state === "ready";
  useEffect(() => {
    setPatient(true);
    if (!ready) return;
    const t = setTimeout(() => setPatient(false), PATIENCE_MS);
    return () => clearTimeout(t);
  }, [ready]);

  const [mirror, setMirror] = useState(!!me?.map?.endsWith("_espejo"));
  if (!me) return null;
  if (picking)
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 1003, textAlign: "left" }}>
        <DriverSelect go={tr("¡LISTO!", "DONE!")} onClose={() => setPicking(false)} onGo={() => setPicking(false)} />
      </div>
    );

  const peers = Array.from(room.peers.values()).sort((a, b) => points(b) - points(a) || a.id.localeCompare(b.id));
  const parked = [...peers].sort((a, b) => a.id.localeCompare(b.id)); // karts keep their place
  const best = Math.max(...peers.map(points));
  const leader = (p: Peer) => best > 0 && points(p) === best;
  const readyCount = peers.filter((p) => p.state === "ready").length;
  const racing = peers.some((p) => p.state === "racing");
  const face = (p: Peer) => avatarOf(shown(p).avatar, p.driver);
  const voters = (pick: (p: Peer) => boolean) => peers.filter(pick).map(face).join("");
  const unread = tab === "chat" ? 0 : room.heard - room.seen;
  const TABS: [Tab, string, string][] = [
    ["vote", "🗳️", tr("Votar", "Vote")],
    ["chat", "💬", "Chat"],
    ["table", "🏆", tr("Tabla", "Table")],
    ["car", "🔧", tr("Mi carro", "My car")],
  ];
  const invite = () => {
    const text = tr(`¡Corre contra mí en Dream Nexus Rally! 🏁 Toca el enlace y entras a mi sala (código ${room.code}): ${inviteUrl(room.code)}`, `Race me in Dream Nexus Rally! 🏁 Tap the link to join my room (code ${room.code}): ${inviteUrl(room.code)}`);
    void shareText(text).then(setCopied, () => {});
  };

  return (
    <div className="dnr-room" style={{ position: "fixed", inset: 0, zIndex: 45, background: "#141029", fontFamily: UI.body, color: UI.white, textAlign: "left" }}>
      <TeaseFeed />
      <div className="dnr-room-stage" style={{ position: "relative", minHeight: 0, overflow: "hidden", isolation: "isolate" }}>
        <RoomStage peers={parked} leader={leader} />
        <div aria-live="polite" style={{ position: "absolute", left: 8, right: 8, bottom: 8, textAlign: "center", pointerEvents: "none", fontFamily: UI.display, fontSize: "clamp(15px, 3.4vw, 22px)", textShadow: "0 3px 0 #0a0c1e, 0 0 10px #0a0c1e" }}>
          {peers.length < 2 ? tr("Invita a tus amigos para correr", "Invite your friends to race")
            : next !== null ? <>{tr("NUEVA CARRERA EN", "NEW RACE BEGINS IN")} <span style={{ color: UI.gold, fontSize: "1.5em" }}>{next}</span></>
            : racing && !ready ? tr("Hay una carrera en marcha…", "A race is under way…")
            : tr(`${readyCount} de ${peers.length} listos`, `${readyCount} of ${peers.length} ready`)}
        </div>
      </div>

      <div className="dnr-room-top" style={{ display: "flex", alignItems: "center", gap: 8, zIndex: 6 }}>
        <div style={{ flex: 1, minWidth: 0, textShadow: "0 3px 0 #0a0c1e" }}>
          <div style={{ fontWeight: 800, fontSize: 12, color: UI.warm }}>{tr("SALA", "ROOM")}</div>
          <div className="dnr-code" style={{ fontFamily: UI.display, fontSize: 28, lineHeight: 1, letterSpacing: "0.12em", color: UI.gold }}>{room.code}</div>
        </div>
        <BigButton onClick={invite} color={UI.cyanBright} style={{ fontSize: 14, minHeight: 44, padding: "6px 12px" }}>
          <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><Copy size={16} /> {copied ? tr("¡COPIADO!", "COPIED!") : tr("INVITAR", "INVITE")}</span>
        </BigButton>
        <BigButton onClick={onLeave} color={UI.warm} style={{ fontSize: 14, minHeight: 44, padding: "6px 12px" }}>
          <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><LogOut size={16} /> {tr("SALIR", "LEAVE")}</span>
        </BigButton>
      </div>

      <div className="dnr-room-panel" style={{ minHeight: 0, display: "flex", flexDirection: "column", background: "#141a3c", borderTop: `3px solid ${UI.gold}` }}>
        <div role="tablist" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 4, padding: 6 }}>
          {TABS.map(([id, icon, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { audioManager.playClick(); setTab(id); }} style={{ position: "relative", minHeight: 46, padding: 0, borderRadius: 12, border: "none", cursor: "pointer", background: tab === id ? UI.gold : "rgba(255,255,255,0.1)", color: tab === id ? UI.ink : UI.white, fontFamily: UI.body, fontWeight: 900, fontSize: 13, lineHeight: 1.15 }}>
              <span style={{ display: "block", fontSize: 17 }}>{icon}</span>{label}
              {id === "chat" && unread > 0 && <span aria-label={tr(`${unread} sin leer`, `${unread} unread`)} style={{ position: "absolute", top: 3, right: 6, minWidth: 20, borderRadius: 10, background: UI.red, color: UI.white, fontSize: 12, padding: "2px 4px" }}>{Math.min(unread, 99)}</span>}
            </button>
          ))}
        </div>
        <div role="tabpanel" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "6px 12px 10px" }}>
          {tab === "vote" && (
            <>
              <div style={{ fontWeight: 700, fontSize: 14, opacity: 0.85, marginBottom: 8 }}>{tr("Toca para votar. Gana lo más votado; si hay empate, se sortea.", "Tap to vote. Most votes wins; a tie is drawn by lot.")}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginBottom: 12 }}>
                {MODES.map((o) => (
                  <Card key={o.id} active={me.kind === o.id} onClick={() => room.update({ kind: me.kind === o.id ? undefined : o.id })} style={{ padding: 8 }}>
                    <div style={{ fontFamily: UI.display, fontSize: "clamp(10px, 1.25vmax, 14px)", lineHeight: 1.2 }}><span style={{ display: "block", fontSize: 18 }}>{o.icon}</span>{o.title}</div>
                    <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.85 }}>{o.text}</div>
                    <div aria-label={tr("Votos", "Votes")} style={{ fontSize: 18, minHeight: 24 }}>{voters((p) => p.kind === o.id)}</div>
                  </Card>
                ))}
              </div>
              <MirrorToggle on={mirror} onChange={setMirror} />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(105px, 1fr))", gap: 8 }}>
                {(mirror ? MIRRORED : CIRCUITS).map((c) => {
                  const flat = c.id.replace("_espejo", "");
                  const flipped = voters((p) => p.map === `${flat}_espejo`);
                  return (
                    <Card key={c.id} active={me.map === c.id} onClick={() => room.update({ map: me.map === c.id ? undefined : c.id })} style={{ padding: 8, textAlign: "center" }}>
                      <div style={{ display: "flex", justifyContent: "center" }}><CircuitThumb c={c} size={52} /></div>
                      <div style={{ fontWeight: 900, fontSize: 12, marginTop: 4 }}>{c.name}</div>
                      <div aria-label={tr("Votos", "Votes")} style={{ fontSize: 18, minHeight: 24 }}>{voters((p) => p.map === flat)}{flipped && ` 🪞${flipped}`}</div>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
          {tab === "chat" && <Chat />}
          {tab === "table" && (
            <>
              {results}
              <div style={{ fontFamily: UI.display, fontSize: 16, margin: "4px 0" }}>{tr("Puntos de la sala", "Room points")}</div>
              {peers.map((p) => {
                const rec = p.id !== myId && !shown(p).blocked ? profile.online.rivals[p.name.trim().slice(0, 20)] : undefined;
                return (
                  <div key={p.id} style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 800, padding: "4px 0" }}>
                    <span style={{ fontSize: 24 }}>{face(p)}</span>
                    <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                      {p.id === myId ? `${p.name} ${tr("(tú)", "(you)")}` : shown(p).name} {leader(p) && "👑"}
                      {rec && <span style={{ display: "block", fontSize: 13, opacity: 0.85 }}>{tr("Tú", "You")} {rec.won} – {rec.lost}</span>}
                    </span>
                    {Number(p.gain) > 0 && <span style={{ color: "#7bd389", fontSize: 14 }}>+{Math.round(Number(p.gain))}</span>}
                    <span style={{ fontFamily: UI.display, color: UI.gold }}>{points(p)} pts</span>
                    {p.id !== myId && <ReportPlayer name={p.name} phrase={p.phrase} id={p.id} place="room" />}
                  </div>
                );
              })}
              {Array.from(room.left.values()).map(({ peer, said }) => (
                <div key={peer.id} style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 800, padding: "4px 0", opacity: 0.7 }}>
                  <span style={{ fontSize: 24 }}>{face(peer)}</span>
                  <span>{shown(peer).name}: {said ? tr("👋 Se fue", "👋 Left") : tr("📵 Perdió la conexión", "📵 Lost connection")}</span>
                </div>
              ))}
            </>
          )}
          {tab === "car" && (
            <>
              <Card onClick={() => setPicking(true)}>
                <div style={{ display: "flex", gap: 12, alignItems: "center", minHeight: 44 }}>
                  <span style={{ fontSize: 32, lineHeight: 1 }}>{driverById(profile.driver).emoji}</span>
                  <span style={{ flex: 1, minWidth: 0, fontFamily: UI.display, fontSize: 16 }}>{driverById(profile.driver).name} · {carById(profile.car).emoji} {carById(profile.car).name}</span>
                  <span style={{ fontFamily: UI.display, fontSize: 14, color: UI.gold }}>{tr("CAMBIAR", "CHANGE")}</span>
                </div>
              </Card>
              <PhraseField />
            </>
          )}
        </div>
      </div>

      <div className="dnr-room-go" style={{ display: "grid", gap: 6, background: "#141a3c" }}>
        {ready && !patient && next === null && readyCount > 1 && (
          <BigButton onClick={startRoomRace} color={UI.cyanBright} style={{ width: "100%", fontSize: 15, minHeight: 44 }}>{tr("EMPEZAR SIN LOS QUE FALTAN", "START WITHOUT THE REST")}</BigButton>
        )}
        <BigButton onClick={() => room.update({ state: ready ? "lobby" : "ready" })} disabled={busy} color={ready ? "#7bd389" : UI.gold} style={{ width: "100%" }}>
          <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
            {ready ? <Check size={24} strokeWidth={4} /> : <Play size={24} fill="currentColor" />}
            {busy ? tr("ESPERA A QUE LLEGUEN…", "WAIT FOR THE OTHERS…") : ready ? (peers.length < 2 ? tr("LISTO · FALTA UN AMIGO", "READY · YOU NEED A FRIEND") : tr(`LISTO · ${readyCount} DE ${peers.length}`, `READY · ${readyCount} OF ${peers.length}`)) : next !== null ? tr("¡LISTO, VAMOS YA!", "READY, GO NOW!") : tr("ESTOY LISTO", "I'M READY")}
          </span>
        </BigButton>
      </div>
    </div>
  );
}
