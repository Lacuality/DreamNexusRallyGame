import { shareText } from "@/lib/native";
import { tr } from "@/lib/lang";
import { useEffect, useRef, useState } from "react";
import { Users, Copy, Play, LogOut, Wifi } from "lucide-react";
import { room, inviteUrl, makeRoomCode, myId, type Peer } from "@/lib/game/net";
import { CIRCUITS, MIRRORED, circuitById } from "@/lib/game/circuits";
import { avatarOf, driverById, carById } from "@/lib/game/garage";
import { useProfile } from "@/lib/stores/useProfile";
import { useRally } from "@/lib/stores/useRally";
import { shown, useBlocked } from "@/lib/moderation";
import { ReportPlayer } from "../ReportPlayer";
import { MenuShell, Card } from "./MenuShell";
import { DriverSelect } from "./DriverSelect";
import { CircuitThumb, MirrorToggle } from "./CircuitSelect";
import { BigButton, UI } from "../gameUi";

/** Race with friends: create or join a room with a 4-letter code. With an invite it goes straight in. */
export function OnlineLobby({ invite = "", onClose }: { invite?: string; onClose: () => void }) {
  const playerName = useRally((s) => s.playerName);
  const profile = useProfile();
  useBlocked();
  const [code, setCode] = useState(room.code);
  const [joinCode, setJoinCode] = useState(invite);
  const [copied, setCopied] = useState(false);
  const [peers, setPeers] = useState<Peer[]>(Array.from(room.peers.values()));
  const [circuit, setCircuit] = useState("tocancipa");
  const [kind, setKind] = useState<"race" | "loco" | "knockout">("race");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);

  useEffect(() => room.onPeers(() => setPeers(Array.from(room.peers.values()))), []);

  const me = (host: boolean): Peer => ({
    id: myId,
    name: playerName || tr("Piloto", "Racer"),
    car: profile.car,
    driver: profile.driver,
    paint: profile.paint,
    avatar: profile.avatar,
    phrase: profile.phrase,
    host,
  });

  // you can change driver while everyone waits: tell the room
  useEffect(() => {
    room.update({ name: playerName || tr("Piloto", "Racer"), car: profile.car, driver: profile.driver, paint: profile.paint, avatar: profile.avatar, phrase: profile.phrase });
  }, [playerName, profile.car, profile.driver, profile.paint, profile.avatar, profile.phrase]);

  const join = async (c: string, host: boolean) => {
    setBusy(true);
    setError("");
    try {
      await room.join(c, me(host));
      setCode(room.code);
    } catch (e: any) {
      setError(e?.message || tr("No se pudo conectar", "Could not connect"));
    } finally {
      setBusy(false);
    }
  };

  const invited = useRef("");
  useEffect(() => {
    if (!invite || invited.current === invite || room.code === invite) return;
    invited.current = invite;
    setJoinCode(invite);
    void join(invite, false);
  }, [invite]);

  const start = () => {
    const def = circuitById(circuit);
    // elimination ends when one is left; nine laps is far more than anyone gets to drive
    const how = { circuitId: def.id, laps: kind === "knockout" ? 9 : def.laps, battle: kind !== "race", knockout: kind === "knockout" };
    room.send({ t: "start", at: Date.now(), ...how });
    useRally.getState().start({ mode: "online", room: room.code, ...how });
  };

  const isHost = room.isHost();
  if (picking) return <DriverSelect go={tr("¡LISTO!", "DONE!")} onClose={() => setPicking(false)} onGo={() => setPicking(false)} />;

  return (
    <MenuShell title={tr("👥 Corre con amigos", "👥 Race with Friends")} onClose={onClose}>
      {!playerName && <p style={{ color: UI.warm, fontWeight: 800 }}>{tr("Consejo: toca tu nombre arriba a la izquierda en el inicio para que tus amigos sepan quién eres.", "Tip: tap your name at the top-left of the start screen so friends know who you are.")}</p>}
      {!room.online && (
        <p style={{ fontWeight: 800, opacity: 0.85, display: "flex", gap: 8, alignItems: "center" }}>
          <Wifi size={16} style={{ flexShrink: 0 }} /> {tr("Sin conexión al servidor: las salas solo funcionan entre pestañas de este dispositivo.", "Online database not connected — rooms only work between tabs on this device.")}
        </p>
      )}

      <Card onClick={() => setPicking(true)} style={{ marginBottom: 12 }}>
        <button type="button" style={{ all: "unset", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", width: "100%" }}>
          <span style={{ fontSize: 36, lineHeight: 1 }}>{driverById(profile.driver).emoji}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontFamily: UI.display, fontSize: 17 }}>{driverById(profile.driver).name} · {carById(profile.car).emoji} {carById(profile.car).name}</span>
            <span style={{ display: "block", fontWeight: 700, fontSize: 13, opacity: 0.85 }}>{driverById(profile.driver).power.emoji} {driverById(profile.driver).power.how}</span>
          </span>
          <span style={{ fontFamily: UI.display, fontSize: 14, color: UI.gold }}>{tr("CAMBIAR", "CHANGE")}</span>
        </button>
      </Card>

      {!code ? (
        <div className="dnr-two" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }}>
          <Card>
            <div style={{ fontFamily: UI.display, fontSize: 20, marginBottom: 8 }}>{tr("Crear una sala", "Create a room")}</div>
            <p style={{ margin: "0 0 10px", fontWeight: 700 }}>{tr("Recibes un enlace para mandar a tus amigos (¡por WhatsApp!). Todos corren en vivo en el mismo circuito.", "You get a link to send to your friends (WhatsApp it!). Everyone races the same circuit live.")}</p>
            <BigButton onClick={() => join(makeRoomCode(), true)} disabled={busy} color={UI.gold} style={{ width: "100%" }}>
              {tr("CREAR SALA", "CREATE ROOM")}
            </BigButton>
          </Card>
          <Card>
            <div style={{ fontFamily: UI.display, fontSize: 20, marginBottom: 8 }}>{tr("Entrar a una sala", "Join a room")}</div>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
                placeholder={tr("CÓDIGO", "CODE")}
                aria-label={tr("Código de la sala", "Room code")}
                size={4}
                autoCapitalize="characters"
                autoComplete="off"
                style={{
                  flex: 1,
                  width: "100%",
                  minWidth: 0,
                  minHeight: 60,
                  fontFamily: UI.display,
                  fontSize: 28,
                  letterSpacing: "0.3em",
                  textAlign: "center",
                  background: "rgba(255,255,255,0.1)",
                  border: `3px solid ${UI.cyanBright}`,
                  borderRadius: 16,
                  color: UI.white,
                }}
              />
              <BigButton onClick={() => join(joinCode, false)} disabled={busy || joinCode.length !== 4} color={UI.cyanBright}>
                {tr("ENTRAR", "JOIN")}
              </BigButton>
            </div>
          </Card>
          {busy && <p role="status" style={{ fontWeight: 800 }}>{tr("Entrando a la sala…", "Joining the room…")}</p>}
          {error && <p style={{ color: UI.red, fontWeight: 800 }}>{error}</p>}
        </div>
      ) : (
        <div className="dnr-two" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }}>
          <Card active>
            <div className="dnr-row" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 800, color: UI.warm }}>{tr("CÓDIGO DE LA SALA", "ROOM CODE")}</div>
                <div className="dnr-code" style={{ fontFamily: UI.display, fontSize: 44, letterSpacing: "0.2em", color: UI.gold }}>{code}</div>
              </div>
              <BigButton
                onClick={() => {
                  const text = tr(`¡Corre contra mí en Dream Nexus Rally! 🏁 Toca el enlace y entras a mi sala (código ${code}): ${inviteUrl(code)}`, `Race me in Dream Nexus Rally! 🏁 Tap the link to join my room (code ${code}): ${inviteUrl(code)}`);
                  void shareText(text).then(setCopied, () => {});
                }}
                color={UI.cyanBright}
                style={{ fontSize: 16 }}
              >
                <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                  <Copy size={18} /> {copied ? tr("¡COPIADO!", "COPIED!") : tr("INVITAR", "INVITE")}
                </span>
              </BigButton>
              <BigButton onClick={() => room.leave().then(() => setCode(""))} color={UI.warm} style={{ fontSize: 16 }}>
                <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                  <LogOut size={18} /> {tr("SALIR", "LEAVE")}
                </span>
              </BigButton>
            </div>
          </Card>

          <Card>
            <div style={{ fontFamily: UI.display, fontSize: 18, display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
              <Users size={20} /> {tr("Pilotos", "Racers")} ({peers.length})
            </div>
            {peers.map((p) => (
              <div key={p.id} style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 800, padding: "4px 0" }}>
                <span style={{ fontSize: 24 }}>{avatarOf(shown(p).avatar, p.driver)}</span>
                <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                  {p.id === myId ? p.name : shown(p).name} {p.id === myId && tr("(tú)", "(you)")} {p.host && "👑"}
                </span>
                <span style={{ fontSize: 13, opacity: 0.8 }}>{carById(p.car).name}</span>
                {p.id !== myId && <ReportPlayer name={p.name} phrase={p.phrase} id={p.id} place="room" />}
              </div>
            ))}
            {peers.length < 2 && <div style={{ opacity: 0.7, fontWeight: 700 }}>{tr("Esperando a que entren tus amigos…", "Waiting for friends to join…")}</div>}
          </Card>

          {isHost ? (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
                {[
                  { on: "race" as const, icon: "🏁", title: tr("Carrera", "Race"), text: tr("Carrera limpia. Gana el más rápido.", "Clean racing. Fastest driver wins.") },
                  { on: "loco" as const, icon: "🥑", title: tr("Rally Loco", "Crazy Rally"), text: tr("¡Con poderes! Aguacates, cáscaras, voladores…", "Items on! Avocados, bananas, rockets…") },
                  { on: "knockout" as const, icon: "❌", title: tr("Eliminación", "Elimination"), text: tr("Con poderes. Cuando el reloj llega a cero, el último queda fuera. Gana uno.", "Items on. When the clock hits zero, last place is out. One wins.") },
                ].map((o) => (
                  <Card key={o.title} active={kind === o.on} onClick={() => setKind(o.on)} style={{ padding: 10 }}>
                    <div style={{ fontFamily: UI.display, fontSize: 18 }}>
                      {o.icon} {o.title}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.85 }}>{o.text}</div>
                  </Card>
                ))}
              </div>
              <MirrorToggle
                on={circuit.endsWith("_espejo")}
                onChange={(m) => setCircuit(circuit.replace("_espejo", "") + (m ? "_espejo" : ""))}
              />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
                {(circuit.endsWith("_espejo") ? MIRRORED : CIRCUITS).map((c) => (
                  <Card key={c.id} active={circuit === c.id} onClick={() => setCircuit(c.id)} style={{ padding: 8, textAlign: "center" }}>
                    <div style={{ display: "flex", justifyContent: "center" }}>
                      <CircuitThumb c={c} size={70} />
                    </div>
                    <div style={{ fontWeight: 900, fontSize: 13, marginTop: 4 }}>{c.name}</div>
                  </Card>
                ))}
              </div>
              <BigButton onClick={start} disabled={kind === "knockout" && peers.length < 2} color={UI.gold}>
                <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                  <Play size={24} fill="currentColor" /> {kind === "loco" ? tr("EMPEZAR RALLY LOCO", "START CRAZY RALLY") : kind === "race" ? tr("EMPEZAR LA CARRERA PARA TODOS", "START RACE FOR EVERYONE") : peers.length < 2 ? tr("PARA ESTA NECESITAS UN AMIGO", "YOU NEED A FRIEND FOR THIS ONE") : tr("EMPEZAR ELIMINACIÓN", "START ELIMINATION")}
                </span>
              </BigButton>
            </>
          ) : (
            <p style={{ textAlign: "center", fontWeight: 800 }}>{tr("El anfitrión 👑 elige el circuito y empieza la carrera. ¡Prepárate!", "The host 👑 picks the circuit and starts the race. Get ready!")}</p>
          )}
        </div>
      )}
    </MenuShell>
  );
}
