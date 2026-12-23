import { shareText } from "@/lib/native";
import { tr } from "@/lib/lang";
import { useEffect, useRef, useState } from "react";
import { Copy, LogOut, Wifi } from "lucide-react";
import { room, inviteUrl, lastRoom, makeRoomCode, myId, type Peer } from "@/lib/game/net";
import { useProfile } from "@/lib/stores/useProfile";
import { useRally } from "@/lib/stores/useRally";
import { MenuShell, Card } from "./MenuShell";
import { RoomPanel } from "./RoomPanel";
import { BigButton, UI } from "../gameUi";

/** Race with friends: create or join a room with a 4-letter code. With an invite it goes straight in. */
export function OnlineLobby({ invite = "", onClose }: { invite?: string; onClose: () => void }) {
  const playerName = useRally((s) => s.playerName);
  const profile = useProfile();
  const [code, setCode] = useState(room.code);
  const [joinCode, setJoinCode] = useState(invite);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => room.onPeers(() => setCode(room.code)), []);

  const me = (): Peer => ({
    id: myId,
    name: playerName || tr("Piloto", "Racer"),
    car: profile.car,
    driver: profile.driver,
    paint: profile.paint,
    avatar: profile.avatar,
    phrase: profile.phrase,
  });

  const join = async (c: string) => {
    setBusy(true);
    setError("");
    try {
      await room.join(c, me());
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
    void join(invite);
  }, [invite]);

  const old = code ? null : lastRoom();
  return (
    <MenuShell title={tr("👥 Corre con amigos", "👥 Race with Friends")} onClose={onClose}>
      {!playerName && <p style={{ color: UI.warm, fontWeight: 800 }}>{tr("Consejo: toca tu nombre arriba a la izquierda en el inicio para que tus amigos sepan quién eres.", "Tip: tap your name at the top-left of the start screen so friends know who you are.")}</p>}
      {!room.online && (
        <p style={{ fontWeight: 800, opacity: 0.85, display: "flex", gap: 8, alignItems: "center" }}>
          <Wifi size={16} style={{ flexShrink: 0 }} /> {tr("Sin conexión al servidor: las salas solo funcionan entre pestañas de este dispositivo.", "Online database not connected — rooms only work between tabs on this device.")}
        </p>
      )}

      {!code ? (
        <div className="dnr-two" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }}>
          <Card>
            <div style={{ fontFamily: UI.display, fontSize: 20, marginBottom: 8 }}>{tr("Crear una sala", "Create a room")}</div>
            <p style={{ margin: "0 0 10px", fontWeight: 700 }}>{tr("Recibes un enlace para mandar a tus amigos (¡por WhatsApp!). Todos corren en vivo en el mismo circuito.", "You get a link to send to your friends (WhatsApp it!). Everyone races the same circuit live.")}</p>
            <BigButton onClick={() => join(makeRoomCode())} disabled={busy} color={UI.gold} style={{ width: "100%" }}>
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
              <BigButton onClick={() => join(joinCode)} disabled={busy || joinCode.length !== 4} color={UI.cyanBright}>
                {tr("ENTRAR", "JOIN")}
              </BigButton>
            </div>
          </Card>
          {old && (
            <BigButton onClick={() => join(old.code)} disabled={busy} color={UI.warm} style={{ gridColumn: "1 / -1" }}>
              {tr(`VOLVER A LA SALA ${old.code}`, `BACK TO ROOM ${old.code}`)}{old.points > 0 && ` · ${old.points} pts`}
            </BigButton>
          )}
          {busy && <p role="status" style={{ fontWeight: 800 }}>{tr("Entrando a la sala…", "Joining the room…")}</p>}
          {error && <p style={{ color: UI.red, fontWeight: 800 }}>{error}</p>}
        </div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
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

          <RoomPanel />
        </div>
      )}
    </MenuShell>
  );
}
