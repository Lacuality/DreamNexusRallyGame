import { asset } from "@/lib/env";
import { useEffect, useState } from "react";
import { Volume2, VolumeX, Trophy, Maximize, Minimize, X, Medal, Car, Map as MapIcon, Pencil, Play, Music } from "lucide-react";
import { AchievementsPanel } from "./AchievementsPanel";
import { useRally } from "@/lib/stores/useRally";
import { useProfile } from "@/lib/stores/useProfile";
import { TitleScene3D } from "./TitleScene3D";
import { Leaderboard } from "./Leaderboard";
import { audioManager } from "@/lib/audio";
import { isTouchDevice } from "@/lib/input";
import { BigButton, IconButton, UI, panelStyle, useAudioSettings, Tricolor, inkText } from "./gameUi";
import { Garage } from "./menus/Garage";
import { ColombiaMap } from "./menus/ColombiaMap";
import { CircuitSelect, CircuitThumb } from "./menus/CircuitSelect";
import { CupSelect } from "./menus/CupSelect";
import { OnlineLobby } from "./menus/OnlineLobby";
import { StoryDialog } from "./menus/StoryDialog";
import { CHAPTERS, chapterById } from "@/lib/game/story";
import { circuitById } from "@/lib/game/circuits";
import { driverById } from "@/lib/game/garage";
import { challengeFromUrl } from "@/lib/game/ghost";
import { formatTime } from "@/lib/game/race";

interface TitleScreenImmersiveProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  isFullscreenSupported: boolean;
}

type Screen = "credits" | "home" | "garage" | "map" | "story" | "circuits" | "knockout" | "gp" | "timetrial" | "online" | "achievements" | "leaderboard";

/** Phone in landscape (short) or portrait (narrow)? Updates on rotate/resize. */
function useViewport() {
  const read = () => ({ narrow: window.innerWidth < 760, short: window.innerHeight < 520 });
  const [v, setV] = useState(read);
  useEffect(() => {
    const on = () => setV(read());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
    };
  }, []);
  return v;
}

function press(fn: () => void) {
  audioManager.unlock();
  audioManager.playClick();
  fn();
}

type MenuItem = { id: string; title: string; sub: string; emoji: string; color: string; info: string[]; badge?: string; go: () => void };

/** One line of the main menu: a slanted bar that lights up and slides out when selected. */
function MenuRow({ item, active, i, compact, onHover, onGo }: { item: MenuItem; active: boolean; i: number; compact: boolean; onHover: () => void; onGo: () => void }) {
  return (
    <button
      type="button"
      className="dnr-in"
      onMouseEnter={onHover}
      onFocus={onHover}
      onClick={onGo}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: compact ? 8 : 12,
        width: "100%",
        padding: compact ? "6px 14px" : "9px 22px",
        border: "none",
        cursor: "pointer",
        textAlign: "left",
        color: active ? UI.ink : UI.white,
        background: active
          ? `linear-gradient(90deg, ${item.color} 0%, ${item.color} 70%, rgba(255,255,255,0.0) 100%)`
          : "linear-gradient(90deg, rgba(10,12,34,0.72) 0%, rgba(10,12,34,0.45) 70%, rgba(10,12,34,0) 100%)",
        transform: `skewX(-12deg) translateX(${active ? (compact ? 10 : 22) : 0}px)`,
        transition: "transform 0.18s cubic-bezier(.2,.9,.3,1.3), background 0.15s, color 0.15s",
        borderLeft: `${active ? 8 : 4}px solid ${active ? UI.white : item.color}`,
        animationDelay: `${0.05 + i * 0.05}s`,
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: compact ? 8 : 12, transform: "skewX(12deg)", minWidth: 0 }}>
        <span style={{ fontSize: compact ? 20 : 28, lineHeight: 1, filter: active ? "none" : "saturate(0.8)" }}>{item.emoji}</span>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", fontFamily: UI.display, fontSize: compact ? 16 : 24, lineHeight: 1.05, letterSpacing: "0.02em", textShadow: active ? "none" : "0 3px 0 rgba(0,0,0,0.5)" }}>
            {item.title}
          </span>
          {!compact && (
            <span style={{ display: "block", fontWeight: 800, fontSize: 13, opacity: active ? 0.85 : 0.6, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.sub}</span>
          )}
        </span>
        {item.badge && (
          <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 900, padding: "1px 8px", borderRadius: 999, background: active ? UI.ink : item.color, color: active ? item.color : UI.ink, whiteSpace: "nowrap" }}>{item.badge}</span>
        )}
      </span>
      {active && !compact && (
        <span style={{ marginLeft: "auto", transform: "skewX(12deg)", fontFamily: UI.display, fontSize: 22, animation: "dnrNudge 0.8s ease-in-out infinite" }}>▶</span>
      )}
    </button>
  );
}

/** Who made the things you see and hear. */
function Credits() {
  const h: React.CSSProperties = { fontFamily: UI.display, fontSize: 15, color: UI.gold, margin: "12px 0 4px" };
  const a: React.CSSProperties = { color: UI.cyanBright, fontWeight: 800 };
  return (
    <div style={{ ...panelStyle, padding: 18, color: UI.white, maxHeight: "min(78vh, 620px)", overflowY: "auto", fontWeight: 700, fontSize: 14, lineHeight: 1.45 }}>
      <Tricolor height={8} radius={4} />
      <div style={{ fontFamily: UI.display, fontSize: 24, marginTop: 10 }}>CRÉDITOS</div>
      <div style={h}>EL JUEGO</div>
      <div>
        Dream Nexus Rally, hecho con cariño por{" "}
        <a href="https://dreamnexus.digital" target="_blank" rel="noreferrer" style={a}>
          dreamnexus.digital
        </a>
      </div>
      <div style={h}>MÚSICA</div>
      <div>
        Kevin MacLeod (
        <a href="https://incompetech.com" target="_blank" rel="noreferrer" style={a}>
          incompetech.com
        </a>
        ), licensed under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" style={a}>
          Creative Commons: By Attribution 4.0
        </a>
        :
      </div>
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        <li>“Cumbia No Frills” (menú) · “Cumbia No Frills Faster” (Eje Cafetero, Cartagena)</li>
        <li>“No Frills Salsa” (Cali) · “Notanico Merengue” (Tatacoa, Ciudad Perdida)</li>
        <li>“Arroz Con Pollo” (los Andes) · “Peppy Pepe” (Guatapé) · “Latin Industries” (Comuna 13)</li>
      </ul>
      <div style={h}>EFECTOS DE SONIDO</div>
      <div>
        <a href="https://kenney.nl" target="_blank" rel="noreferrer" style={a}>
          Kenney
        </a>{" "}
        (CC0), con efectos sintetizados propios.
      </div>
      <div style={h}>MODELOS 3D</div>
      <div>
        <a href="https://kenney.nl" target="_blank" rel="noreferrer" style={a}>
          Kenney
        </a>{" "}
        y{" "}
        <a href="https://quaternius.com" target="_blank" rel="noreferrer" style={a}>
          Quaternius
        </a>{" "}
        (CC0). Pilotos, objetos y pistas: propios.
      </div>
      <div style={h}>TIPOGRAFÍAS</div>
      <div>Bungee y Nunito (SIL Open Font License).</div>
    </div>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(14,18,40,0.82)", zIndex: 30, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ position: "relative", width: "min(520px, 100%)" }}>
        <IconButton label="Close" onClick={onClose} size={52} style={{ position: "absolute", top: -18, right: -10, zIndex: 2 }}>
          <X size={28} strokeWidth={3} />
        </IconButton>
        {children}
      </div>
    </div>
  );
}

export function TitleScreenImmersive({ isFullscreen, onToggleFullscreen, isFullscreenSupported }: TitleScreenImmersiveProps) {
  const start = useRally((s) => s.start);
  const highScore = useRally((s) => s.highScore);
  const loadHighScore = useRally((s) => s.loadHighScore);
  const playerName = useRally((s) => s.playerName);
  const setPlayerName = useRally((s) => s.setPlayerName);
  const loadPlayerName = useRally((s) => s.loadPlayerName);
  const wallet = useProfile((s) => s.wallet);
  const story = useProfile((s) => s.story);
  const driver = useProfile((s) => s.driver);
  const [nameInput, setNameInput] = useState("");
  const [screen, setScreen] = useState<Screen>("home");
  const [dialog, setDialog] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [challenge, setChallenge] = useState(challengeFromUrl);
  useEffect(() => {
    const on = () => setChallenge(challengeFromUrl());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const closeChallenge = () => {
    history.replaceState(null, "", location.pathname + location.search);
    setChallenge(null);
  };
  const { narrow, short } = useViewport();
  const audio = useAudioSettings();
  const touch = isTouchDevice();

  useEffect(() => {
    loadHighScore();
    loadPlayerName();
    audioManager.setMusicTheme("default");
    audioManager.playBackgroundMusic();
  }, [loadHighScore, loadPlayerName]);

  useEffect(() => {
    if (playerName) setNameInput(playerName);
  }, [playerName]);

  const saveName = () => {
    const trimmed = nameInput.trim().slice(0, 20);
    if (trimmed && trimmed !== playerName) setPlayerName(trimmed);
  };
  const open = (s: Screen) => {
    saveName();
    setScreen(s);
  };

  const startEndless = () => {
    saveName();
    audioManager.unlock();
    start({ mode: "endless" });
  };
  const startCup = useRally((s) => s.startCup);
  const trophies = useProfile((s) => s.trophies);
  const trophyCount = Object.keys(trophies).length;

  const starCount = CHAPTERS.reduce((n, c) => n + (story[c.id] ?? 0), 0);
  const chaptersDone = CHAPTERS.filter((c) => (story[c.id] ?? 0) > 0).length;

  const MENU: MenuItem[] = [
    { id: "gp", title: "GRAND PRIX", sub: "4 copas · 8 karts · poderes", emoji: "🏆", color: UI.gold, badge: trophyCount ? `🏆 ${trophyCount}` : undefined, info: ["Cuatro copas por Colombia contra 7 rivales.", "Puntos 9 · 6 · 3 · 1 por carrera.", "Gana el oro para desbloquear 150cc y karts nuevos."], go: () => open("gp") },
    { id: "circuits", title: "CARRERA", sub: "Una carrera, tu pista, tu cilindraje", emoji: "🏎️", color: UI.cyanBright, info: ["Elige circuito y cilindraje.", "7 rivales, cajas de poderes en la pista.", "Derrapa en las curvas para cargar el turbo."], go: () => open("circuits") },
    { id: "knockout", title: "ELIMINACIÓN", sub: "El último se va. Queda uno.", emoji: "❌", color: UI.red, info: ["8 karts. Cada 11 segundos el último queda fuera.", "La pista cambia en cada vuelta.", "Maneja con estilo y suelta tu súper."], go: () => open("knockout") },
    { id: "timetrial", title: "CONTRARRELOJ", sub: "Tú contra el reloj", emoji: "⏱️", color: UI.orange, info: ["Sin rivales ni poderes: solo la línea perfecta.", "La curva por dentro es más corta.", "Persigue tu fantasma y reta a tus amigos con un enlace."], go: () => open("timetrial") },
    { id: "online", title: "AMIGOS", sub: "Corre con tus amigos en línea", emoji: "👥", color: UI.pink, info: ["Crea una sala y comparte el código.", "Carreras o Rally Loco con poderes.", "Hasta 8 jugadores."], go: () => open("online") },
    { id: "endless", title: "RALLY INFINITO", sub: highScore > 0 ? `Récord ${highScore.toLocaleString()}` : "Tombos, huecos, fotomultas", emoji: "🚔", color: UI.green, info: ["Una carretera sin fin por toda Colombia.", "Esquiva huecos, el mono de los vidrios y la policía.", "Cada kilómetro, más rápido."], go: startEndless },
    { id: "story", title: "HISTORIA", sub: `${chaptersDone}/${CHAPTERS.length} capítulos · ⭐ ${starCount}`, emoji: "📖", color: "#8fa8ff", info: [`${CHAPTERS.length} capítulos por las regiones de Colombia.`, "Retos con estrellas en cada uno.", "Pixel y sus amigos te cuentan la historia."], go: () => open("story") },
    { id: "garage", title: "GARAJE", sub: "Karts, pilotos y pinturas", emoji: "🔧", color: "#ffb38a", info: ["Cambia de kart, piloto y pintura.", "Gasta tus tarros de arequipe.", "Los trofeos desbloquean la chiva y el DN."], go: () => open("garage") },
  ];
  const [sel, setSel] = useState(0);
  const item = MENU[Math.min(sel, MENU.length - 1)];
  const move = (dir: number) => {
    setSel((i) => (i + dir + MENU.length) % MENU.length);
    audioManager.unlock();
    audioManager.playClick();
  };
  const go = (it: MenuItem) => {
    audioManager.unlock();
    audioManager.playConfirm();
    it.go();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && screen !== "home") setScreen("home");
      if (screen !== "home" || dialog || editingName || challenge) return;
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") move(1);
      else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") move(-1);
      else if (e.key === "Enter" || e.key === " ") go(item);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0d0b22", color: UI.white, zIndex: 1000, overflow: "hidden", fontFamily: UI.body }}>
      <TitleScene3D />

      {/* top bar */}
      <div style={{ position: "absolute", top: "max(12px, env(safe-area-inset-top))", right: 12, display: "flex", gap: 8, zIndex: 20 }}>
        <IconButton label="Mapa de Colombia" onClick={() => open("map")} size={touch ? 50 : 56}>
          <MapIcon size={26} strokeWidth={2.5} />
        </IconButton>
        <IconButton label="Créditos" onClick={() => open("credits")} size={touch ? 50 : 56}>
          <Music size={26} strokeWidth={2.5} />
        </IconButton>
        <IconButton label="Achievements" onClick={() => open("achievements")} size={touch ? 50 : 56}>
          <Medal size={28} strokeWidth={2.5} />
        </IconButton>
        <IconButton label="Leaderboard" onClick={() => open("leaderboard")} size={touch ? 50 : 56}>
          <Trophy size={28} strokeWidth={2.5} />
        </IconButton>
        <IconButton label={audio.muted ? "Unmute" : "Mute"} onClick={() => audioManager.toggleMute()} active={audio.muted} size={touch ? 50 : 56}>
          {audio.muted ? <VolumeX size={28} strokeWidth={2.5} /> : <Volume2 size={28} strokeWidth={2.5} />}
        </IconButton>
        {isFullscreenSupported && !touch && (
          <IconButton label={isFullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={onToggleFullscreen}>
            {isFullscreen ? <Minimize size={28} strokeWidth={2.5} /> : <Maximize size={28} strokeWidth={2.5} />}
          </IconButton>
        )}
      </div>

      {/* profile chip (top-left): your driver + name, tap to rename */}
      <button
        type="button"
        className="dnr-press dnr-in"
        onClick={() => setEditingName(true)}
        style={{
          ...panelStyle,
          position: "absolute",
          top: "max(12px, env(safe-area-inset-top))",
          left: 12,
          zIndex: 20,
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: short ? "4px 12px 4px 6px" : "6px 14px 6px 8px",
          color: UI.white,
          cursor: "pointer",
          maxWidth: "min(46vw, 320px)",
          animationDelay: "0.05s",
        }}
        aria-label="Change your racer name"
      >
        <span style={{ fontSize: short ? 26 : 34, lineHeight: 1, background: UI.gold, border: `2px solid ${UI.ink}`, borderRadius: 12, padding: 4 }}>{driverById(driver).emoji}</span>
        <span style={{ minWidth: 0, textAlign: "left" }}>
          <span style={{ display: "block", fontFamily: UI.display, fontSize: short ? 14 : 17, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {playerName || "Tu nombre"} <Pencil size={13} style={{ display: "inline", verticalAlign: "-1px", opacity: 0.7 }} />
          </span>
          <span style={{ display: "block", fontWeight: 900, fontSize: 13, color: UI.gold }}>🍯 {wallet.toLocaleString()}</span>
        </span>
      </button>

      {/* left: logo + the menu (phones: logo on top, menu at the bottom) */}
      <div
        style={{
          position: "absolute",
          zIndex: 10,
          ...(narrow
            ? { left: 0, right: 0, bottom: "max(10px, env(safe-area-inset-bottom))", padding: "0 10px" }
            : { left: "max(18px, env(safe-area-inset-left))", top: short ? 56 : 84, bottom: 18, width: short ? 300 : "min(470px, 42vw)" }),
          display: "flex",
          flexDirection: "column",
          justifyContent: narrow ? "flex-end" : "flex-start",
          gap: short ? 4 : 6,
        }}
      >
        {!narrow && (
          <div className="dnr-title" style={{ marginBottom: short ? 4 : 14, transform: "rotate(-2deg)", transformOrigin: "left", pointerEvents: "none" }}>
            <div style={{ display: "inline-block", fontFamily: UI.display, fontSize: short ? 11 : 14, letterSpacing: "0.24em", color: UI.ink, background: UI.white, border: `3px solid ${UI.ink}`, borderRadius: 999, padding: "1px 14px", boxShadow: `0 4px 0 ${UI.ink}` }}>
              DREAM NEXUS
            </div>
            <div className="dnr-shine" style={{ fontFamily: UI.display, fontSize: short ? 44 : "clamp(64px, 7vw, 104px)", lineHeight: 0.86, marginTop: -4, color: UI.gold, WebkitTextStroke: `3px ${UI.ink}`, ...inkText(6) }}>
              RALLY
            </div>
            <Tricolor height={short ? 6 : 9} radius={6} style={{ width: short ? 170 : "min(330px, 30vw)", border: `3px solid ${UI.ink}`, marginTop: 6, boxShadow: `0 4px 0 ${UI.ink}` }} />
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: narrow ? 4 : short ? 3 : 5, overflowY: "auto", maxHeight: narrow ? "52vh" : undefined, paddingRight: 26, paddingBottom: 6 }}>
          {MENU.map((it, i) => (
            <MenuRow key={it.id} item={it} i={i} compact={narrow || short} active={i === sel} onHover={() => sel !== i && setSel(i)} onGo={() => (narrow || i === sel ? go(it) : setSel(i))} />
          ))}
        </div>
      </div>

      {/* phones: the logo over the showroom */}
      {narrow && (
        <div className="dnr-title" style={{ position: "absolute", top: "calc(max(12px, env(safe-area-inset-top)) + 62px)", left: 0, right: 0, textAlign: "center", zIndex: 10, pointerEvents: "none" }}>
          <div style={{ display: "inline-block", transform: "rotate(-2deg)" }}>
            <div style={{ display: "inline-block", fontFamily: UI.display, fontSize: 12, letterSpacing: "0.22em", color: UI.ink, background: UI.white, border: `3px solid ${UI.ink}`, borderRadius: 999, padding: "0 12px", boxShadow: `0 3px 0 ${UI.ink}` }}>DREAM NEXUS</div>
            <div style={{ fontFamily: UI.display, fontSize: "clamp(56px, 18vw, 86px)", lineHeight: 0.86, marginTop: -3, color: UI.gold, WebkitTextStroke: `2px ${UI.ink}`, ...inkText(5) }}>RALLY</div>
          </div>
        </div>
      )}

      {/* right: what the selected mode is */}
      {!narrow && !short && (
        <div
          key={item.id}
          style={{
            position: "absolute",
            right: 22,
            top: 92,
            width: "min(360px, 28vw)",
            zIndex: 10,
            ...panelStyle,
            padding: "16px 18px",
            borderColor: item.color,
            animation: "dnrRise 0.3s cubic-bezier(.2,.9,.3,1.2) both",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 44, lineHeight: 1 }}>{item.emoji}</span>
            <div>
              <div style={{ fontFamily: UI.display, fontSize: 24, color: item.color, lineHeight: 1 }}>{item.title}</div>
              <div style={{ fontWeight: 800, fontSize: 13, opacity: 0.8 }}>{item.sub}</div>
            </div>
          </div>
          <Tricolor height={4} radius={2} style={{ margin: "12px 0 10px" }} />
          {item.info.map((l, i) => (
            <div key={i} style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.45, opacity: 0.92 }}>
              • {l}
            </div>
          ))}
          <button
            type="button"
            className="dnr-press"
            onClick={() => go(item)}
            style={{ marginTop: 14, width: "100%", minHeight: 50, fontFamily: UI.display, fontSize: 20, borderRadius: 16, border: `3px solid ${UI.ink}`, background: item.color, color: UI.ink, boxShadow: `0 5px 0 ${UI.ink}`, cursor: "pointer" }}
          >
            ¡VAMOS! <span style={{ fontSize: 14, opacity: 0.7 }}>ENTER ↵</span>
          </button>
          {!touch && <div style={{ marginTop: 10, fontSize: 12, fontWeight: 800, opacity: 0.6, textAlign: "center" }}>↑ ↓ elegir · ENTER jugar · ESC volver</div>}
        </div>
      )}

      {editingName && (
        <Modal onClose={() => { saveName(); setEditingName(false); }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveName();
              setEditingName(false);
            }}
            style={{ ...panelStyle, padding: 18, display: "flex", flexDirection: "column", gap: 12, color: UI.white }}
          >
            <div style={{ fontFamily: UI.display, fontSize: 22, color: UI.cyanBright }}>¿Cómo te llamas?</div>
            <div style={{ fontWeight: 700, opacity: 0.85 }}>Your name shows on the leaderboard and to friends online.</div>
            <input
              id="player-name-input"
              type="text"
              autoFocus
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Your racer name"
              maxLength={20}
              aria-label="Your racer name"
              autoComplete="off"
              style={{
                minHeight: 56,
                fontFamily: UI.body,
                fontWeight: 800,
                fontSize: 22,
                padding: "0 14px",
                background: "rgba(255,255,255,0.1)",
                border: `3px solid ${UI.cyanBright}`,
                borderRadius: 14,
                color: UI.white,
                outline: "none",
                textAlign: "center",
              }}
            />
            <BigButton onClick={() => { saveName(); setEditingName(false); }} color={UI.gold}>
              ¡LISTO!
            </BigButton>
          </form>
        </Modal>
      )}

      {challenge && (
        <Modal onClose={closeChallenge}>
          <div style={{ ...panelStyle, padding: 20, textAlign: "center" }}>
            {challenge === "bad" ? (
              <div style={{ fontFamily: UI.display, fontSize: 20 }}>Este reto no se puede abrir. Pide que te manden el enlace otra vez.</div>
            ) : (
              <>
                <div style={{ fontSize: 60, lineHeight: 1 }}>{driverById(challenge.driver).emoji}</div>
                <div style={{ fontFamily: UI.display, fontSize: 26, color: UI.gold, margin: "8px 0", overflowWrap: "anywhere" }}>¡{challenge.name} te reta!</div>
                <div style={{ display: "flex", justifyContent: "center" }}><CircuitThumb c={circuitById(challenge.circuitId)} size={120} /></div>
                <div style={{ fontWeight: 800, margin: "6px 0 14px" }}>
                  {circuitById(challenge.circuitId).name} · 👻 {formatTime(challenge.time)}
                </div>
                <BigButton
                  color={UI.gold}
                  onClick={() => {
                    const c = circuitById(challenge.circuitId);
                    closeChallenge();
                    audioManager.unlock();
                    start({ mode: "timetrial", circuitId: c.id, laps: c.laps, rival: challenge });
                  }}
                >
                  ¡ACEPTO!
                </BigButton>
              </>
            )}
          </div>
        </Modal>
      )}
      {screen === "garage" && <Garage onClose={() => setScreen("home")} />}
      {(screen === "map" || screen === "story") && (
        <ColombiaMap
          mode={screen === "story" ? "story" : "atlas"}
          onClose={() => setScreen("home")}
          onPlayChapter={(id) => {
            setScreen("home");
            setDialog(id);
          }}
        />
      )}
      {screen === "gp" && (
        <CupSelect
          onClose={() => setScreen("home")}
          onStart={(cupId, cc) => {
            saveName();
            audioManager.unlock();
            startCup(cupId, cc);
          }}
        />
      )}
      {screen === "circuits" && (
        <CircuitSelect
          classes
          onClose={() => setScreen("home")}
          onRace={(id, cc) => {
            audioManager.unlock();
            const c = circuitById(id);
            start({ mode: "circuit", circuitId: c.id, laps: c.laps, cc });
          }}
        />
      )}
      {screen === "knockout" && (
        <CircuitSelect
          title="❌ Eliminación"
          intro="8 karts, no finish line. After 18 seconds the last kart is out, then another one every 11 seconds. Be the last one standing."
          classes
          onClose={() => setScreen("home")}
          onRace={(id, cc) => {
            audioManager.unlock();
            // it ends on eliminations; nine laps is far more than anyone gets to drive
            start({ mode: "circuit", circuitId: id, laps: 9, cc, knockout: true });
          }}
        />
      )}
      {screen === "timetrial" && (
        <CircuitSelect
          title="⏱️ Contrarreloj"
          timeTrial
          onClose={() => setScreen("home")}
          onRace={(id) => {
            audioManager.unlock();
            const c = circuitById(id);
            start({ mode: "timetrial", circuitId: c.id, laps: c.laps });
          }}
        />
      )}
      {screen === "online" && <OnlineLobby onClose={() => setScreen("home")} />}
      {screen === "credits" && (
        <Modal onClose={() => setScreen("home")}>
          <Credits />
        </Modal>
      )}
      {screen === "achievements" && (
        <Modal onClose={() => setScreen("home")}>
          <AchievementsPanel />
        </Modal>
      )}
      {screen === "leaderboard" && (
        <Modal onClose={() => setScreen("home")}>
          <Leaderboard />
        </Modal>
      )}
      {dialog && (
        <StoryDialog
          title={chapterById(dialog).title}
          subtitle={`CHAPTER ${chapterById(dialog).num} · ${chapterById(dialog).region}`}
          lines={chapterById(dialog).intro}
          onDone={() => {
            const id = dialog;
            setDialog(null);
            audioManager.unlock();
            start({ mode: "story", chapterId: id });
          }}
        />
      )}
    </div>
  );
}
