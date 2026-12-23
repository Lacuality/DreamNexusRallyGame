import { tr } from "@/lib/lang";
import { useEffect, useRef, useState } from "react";
import { Check, Play, Users } from "lucide-react";
import { myId, room, type Peer } from "@/lib/game/net";
import { CIRCUITS, MIRRORED } from "@/lib/game/circuits";
import { avatarOf, carById, driverById } from "@/lib/game/garage";
import type { RaceKind } from "@/lib/game/vote";
import { PHRASE_MAX } from "@/lib/game/taunts";
import { isRude } from "@/lib/game/words";
import { useProfile } from "@/lib/stores/useProfile";
import { startRoomRace, useRally } from "@/lib/stores/useRally";
import { shown, useBlocked } from "@/lib/moderation";
import { ReportPlayer } from "../ReportPlayer";
import { BigButton, UI } from "../gameUi";
import { Card } from "./MenuShell";
import { CircuitThumb, MirrorToggle } from "./CircuitSelect";
import { DriverSelect } from "./DriverSelect";

const points = (p: Peer) => Math.max(0, Math.round(Number(p.points) || 0)); // from another phone: check it
const PATIENCE_MS = 15000;

const MODES: { id: RaceKind; icon: string; title: string; text: string }[] = [
  { id: "race", icon: "🏁", title: tr("Carrera", "Race"), text: tr("Carrera limpia. Gana el más rápido.", "Clean racing. Fastest driver wins.") },
  { id: "loco", icon: "🥑", title: tr("Rally Loco", "Crazy Rally"), text: tr("¡Con poderes! Aguacates, cáscaras, voladores…", "Items on! Avocados, bananas, rockets…") },
  { id: "knockout", icon: "❌", title: tr("Eliminación", "Elimination"), text: tr("Con poderes. Cuando el reloj llega a cero, el último queda fuera. Gana uno.", "Items on. When the clock hits zero, last place is out. One wins.") },
];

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
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        placeholder={tr("Escribe tu frase…", "Type your phrase…")}
        maxLength={PHRASE_MAX}
        autoComplete="off"
        style={{ boxSizing: "border-box", width: "100%", minHeight: 48, marginTop: 4, padding: "0 12px", fontFamily: UI.body, fontWeight: 800, fontSize: 16, background: "rgba(255,255,255,0.1)", border: `3px solid ${UI.gold}`, borderRadius: 14, color: UI.white }}
      />
      {isRude(text) && <span role="alert" style={{ color: UI.red }}>{tr("Esa palabra no se puede usar. Prueba otra.", "That word isn't allowed. Try another.")}</span>}
    </label>
  );
}

/** The room itself, before and after every race: who's in, who's winning, who's ready and what to race next. */
export function RoomPanel({ busy = false }: { busy?: boolean }) {
  const playerName = useRally((s) => s.playerName);
  const profile = useProfile();
  useBlocked();
  const [, redraw] = useState(0);
  const [picking, setPicking] = useState(false);
  const [patient, setPatient] = useState(true);
  useEffect(() => room.onPeers(() => redraw((n) => n + 1)), []);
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
  const raced = !!room.last; // a race has been run in this room
  const best = Math.max(...peers.map(points));
  const readyCount = peers.filter((p) => p.state === "ready").length;
  const face = (p: Peer) => avatarOf(shown(p).avatar, p.driver);
  const voters = (pick: (p: Peer) => boolean) => peers.filter(pick).map(face).join("");
  const status = (p: Peer) =>
    p.state === "ready" ? { text: raced ? tr("✅ ¡Revancha!", "✅ Rematch!") : tr("✅ Listo", "✅ Ready"), color: "#7bd389" }
    : p.state === "racing" ? { text: tr("🏎️ Corriendo", "🏎️ Racing"), color: UI.cyanBright }
    : { text: raced ? tr("🤔 Pensando", "🤔 Deciding") : tr("⏳ Falta", "⏳ Not ready"), color: UI.warm };

  return (
    <div className="dnr-two" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, textAlign: "left" }}>
      <Card>
        <div style={{ fontFamily: UI.display, fontSize: 18, display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
          <Users size={20} /> {tr("Tabla de la sala", "Room table")}
        </div>
        <div aria-live="polite">
          {peers.map((p) => {
            const rec = p.id !== myId && !shown(p).blocked ? profile.online.rivals[p.name.trim().slice(0, 20)] : undefined;
            const st = status(p);
            return (
              <div key={p.id} style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 800, padding: "5px 0" }}>
                <span style={{ fontSize: 24 }}>{face(p)}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", overflowWrap: "anywhere" }}>
                    {p.id === myId ? `${p.name} ${tr("(tú)", "(you)")}` : shown(p).name} {best > 0 && points(p) === best && "👑"}
                  </span>
                  <span style={{ display: "block", fontSize: 13 }}>
                    <span style={{ color: st.color }}>{st.text}</span>
                    {rec && <span style={{ opacity: 0.85 }}> · {tr("Tú", "You")} {rec.won} – {rec.lost}</span>}
                  </span>
                </span>
                {Number(p.gain) > 0 && <span style={{ color: "#7bd389", fontSize: 14 }}>+{Math.round(Number(p.gain))}</span>}
                <span style={{ fontFamily: UI.display, color: UI.gold }}>{points(p)} pts</span>
                {p.id !== myId && <ReportPlayer name={p.name} phrase={p.phrase} id={p.id} place="room" />}
              </div>
            );
          })}
          {Array.from(room.left.values()).map(({ peer, said }) => (
            <div key={peer.id} style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 800, padding: "5px 0", opacity: 0.7 }}>
              <span style={{ fontSize: 24 }}>{face(peer)}</span>
              <span>{shown(peer).name}: {said ? (raced ? tr("👋 Sin revancha, se fue", "👋 No rematch, left") : tr("👋 Se fue", "👋 Left")) : tr("📵 Perdió la conexión", "📵 Lost connection")}</span>
            </div>
          ))}
        </div>
        {peers.length < 2 && <div style={{ opacity: 0.8, fontWeight: 700 }}>{tr("Esperando a que entren tus amigos…", "Waiting for friends to join…")}</div>}
      </Card>

      <Card>
        <button type="button" onClick={() => setPicking(true)} style={{ all: "unset", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", width: "100%", minHeight: 44 }}>
          <span style={{ fontSize: 32, lineHeight: 1 }}>{driverById(profile.driver).emoji}</span>
          <span style={{ flex: 1, minWidth: 0, fontFamily: UI.display, fontSize: 16 }}>{driverById(profile.driver).name} · {carById(profile.car).emoji} {carById(profile.car).name}</span>
          <span style={{ fontFamily: UI.display, fontSize: 14, color: UI.gold }}>{tr("CAMBIAR", "CHANGE")}</span>
        </button>
        <PhraseField />
      </Card>

      <div>
        <div style={{ fontFamily: UI.display, fontSize: 18, marginBottom: 2 }}>🗳️ {raced ? tr("¿Qué corremos ahora?", "What do we race next?") : tr("¿Qué corremos?", "What do we race?")}</div>
        <div style={{ fontWeight: 700, fontSize: 14, opacity: 0.85, marginBottom: 8 }}>{tr("Toca para votar. Gana lo más votado; si hay empate, se sortea.", "Tap to vote. Most votes wins; a tie is drawn by lot.")}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, marginBottom: 12 }}>
          {MODES.map((o) => (
            <Card key={o.id} active={me.kind === o.id} onClick={() => room.update({ kind: me.kind === o.id ? undefined : o.id })} style={{ padding: 10 }}>
              <div style={{ fontFamily: UI.display, fontSize: 17 }}>{o.icon} {o.title}</div>
              <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.85 }}>{o.text}</div>
              <div aria-label={tr("Votos", "Votes")} style={{ fontSize: 18, minHeight: 24 }}>{voters((p) => p.kind === o.id)}</div>
            </Card>
          ))}
        </div>
        <MirrorToggle on={mirror} onChange={setMirror} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 8 }}>
          {(mirror ? MIRRORED : CIRCUITS).map((c) => {
            const flat = c.id.replace("_espejo", "");
            const flipped = voters((p) => p.map === `${flat}_espejo`);
            return (
              <Card key={c.id} active={me.map === c.id} onClick={() => room.update({ map: me.map === c.id ? undefined : c.id })} style={{ padding: 8, textAlign: "center" }}>
                <div style={{ display: "flex", justifyContent: "center" }}><CircuitThumb c={c} size={60} /></div>
                <div style={{ fontWeight: 900, fontSize: 13, marginTop: 4 }}>{c.name}</div>
                <div aria-label={tr("Votos", "Votes")} style={{ fontSize: 18, minHeight: 24 }}>{voters((p) => p.map === flat)}{flipped && ` 🪞${flipped}`}</div>
              </Card>
            );
          })}
        </div>
      </div>

      <div className="dnr-ready" style={{ position: "sticky", bottom: -24, zIndex: 2, display: "grid", gap: 8, padding: "10px 0 14px", background: "linear-gradient(rgba(14, 18, 44, 0), #0e122c 35%)" }}>
        {ready && !patient && readyCount > 1 && (
          <BigButton onClick={startRoomRace} color={UI.cyanBright} style={{ width: "100%", fontSize: 16 }}>
            {tr("EMPEZAR SIN LOS QUE FALTAN", "START WITHOUT THE REST")}
          </BigButton>
        )}
        <BigButton onClick={() => room.update({ state: ready ? "lobby" : "ready" })} disabled={busy} color={ready ? "#7bd389" : UI.gold} style={{ width: "100%" }}>
          <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
            {ready ? <Check size={24} strokeWidth={4} /> : <Play size={24} fill="currentColor" />}
            {busy ? tr("ESPERA A QUE LLEGUEN…", "WAIT FOR THE OTHERS…") : ready ? (peers.length < 2 ? tr("LISTO · FALTA UN AMIGO", "READY · YOU NEED A FRIEND") : tr(`LISTO · ${readyCount} DE ${peers.length}`, `READY · ${readyCount} OF ${peers.length}`)) : raced ? tr("¡REVANCHA!", "REMATCH!") : tr("ESTOY LISTO", "I'M READY")}
          </span>
        </BigButton>
      </div>
    </div>
  );
}
