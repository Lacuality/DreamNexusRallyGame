import { SITE } from "@/lib/site";
import { lang, switchLang, tr } from "@/lib/lang";
import { asset } from "@/lib/env";
import { version } from "../../../../package.json";
import { useEffect, useState } from "react";
import { Volume2, VolumeX, Trophy, Maximize, Minimize, X, Medal, Car, Map as MapIcon, Pencil, Play, Music, Smartphone } from "lucide-react";
import { AchievementsPanel } from "./AchievementsPanel";
import { useRally } from "@/lib/stores/useRally";
import { useProfile } from "@/lib/stores/useProfile";
import { TitleScene3D } from "./TitleScene3D";
import { Leaderboard } from "./Leaderboard";
import { audioManager } from "@/lib/audio";
import { isTouchDevice } from "@/lib/input";
import { isTurned, turnSideways } from "@/lib/native";
import { BigButton, IconButton, UI, panelStyle, useAudioSettings, Tricolor, inkText } from "./gameUi";
import { Garage } from "./menus/Garage";
import { ColombiaMap } from "./menus/ColombiaMap";
import { CircuitSelect, CircuitThumb } from "./menus/CircuitSelect";
import { CupSelect } from "./menus/CupSelect";
import { DriverSelect } from "./menus/DriverSelect";
import { ProfileForm, Welcome } from "./Welcome";
import { SaveReminder, emailDue } from "./CloudCard";
import { useCloud } from "@/lib/cloud";
import { supabase } from "@/lib/db";
import { OnlineLobby } from "./menus/OnlineLobby";
import { StoryDialog } from "./menus/StoryDialog";
import { CHAPTERS, chapterById } from "@/lib/game/story";
import { circuitById } from "@/lib/game/circuits";
import { avatarOf, driverById } from "@/lib/game/garage";
import { challengeFromUrl } from "@/lib/game/ghost";
import { inviteFromUrl } from "@/lib/game/net";
import { formatTime } from "@/lib/game/race";

interface TitleScreenImmersiveProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  isFullscreenSupported: boolean;
}

type Screen = "credits" | "home" | "garage" | "map" | "story" | "circuits" | "knockout" | "gp" | "timetrial" | "online" | "achievements" | "leaderboard";

/** Phone in landscape (short) or portrait (narrow)? Updates on rotate/resize. */
function useViewport() {
  const read = () => {
    const short = window.innerHeight < 520;
    return { narrow: window.innerWidth < (short ? 560 : 760), short }; // a small phone on its side is short, not narrow
  };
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
function MenuRow({ item, active, picked, i, compact, fill, onHover, onGo }: { item: MenuItem; active: boolean; picked: boolean; i: number; compact: boolean; fill: boolean; onHover: () => void; onGo: () => void }) {
  return (
    <button
      type="button"
      className="dnr-in"
      onMouseEnter={onHover}
      onPointerDown={compact ? onHover : undefined} // phones: lights up under the finger
      onFocus={onHover}
      onClick={onGo}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: compact ? 8 : 12,
        width: "100%",
        padding: fill ? "0 14px" : compact ? "6px 14px" : "9px 22px",
        ...(fill && { flex: "1 0 26px", maxHeight: 40 }), // all the modes share the height
        border: "none",
        cursor: "pointer",
        textAlign: "left",
        color: active ? UI.ink : UI.white,
        background: active
          ? `linear-gradient(90deg, ${item.color} 0%, ${item.color} 70%, rgba(255,255,255,0.0) 100%)`
          : `linear-gradient(90deg, ${item.color}${compact ? "66" : "00"} 0%, transparent 60%), linear-gradient(90deg, rgba(10,12,34,0.72) 0%, rgba(10,12,34,0.45) 70%, rgba(10,12,34,0) 100%)`,
        transform: `skewX(-12deg) translateX(${active ? (compact ? 10 : 22) : 0}px)`,
        transition: "transform 0.18s cubic-bezier(.2,.9,.3,1.3), background 0.15s, color 0.15s",
        borderLeft: `${active ? 8 : 4}px solid ${active ? UI.white : item.color}`,
        animationDelay: `${0.05 + i * 0.05}s`,
      }}
    >
      {picked && <span style={{ position: "absolute", inset: 0, background: UI.white, animation: "dnrFlash 0.2s ease-out both" }} />}
      <span style={{ position: "relative", display: "flex", alignItems: "center", gap: compact ? 8 : 12, transform: "skewX(12deg)", minWidth: 0 }}>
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

/** Upright phones: the game also works sideways, and this turns it. */
function TurnHint() {
  const [byHand, setByHand] = useState(false);
  return (
    <button
      type="button"
      className="dnr-press dnr-in"
      onClick={() => press(() => void turnSideways(true).then((ok) => setByHand(!ok)))}
      style={{ alignSelf: "center", display: "flex", alignItems: "center", gap: 10, minHeight: 46, marginBottom: 8, padding: "4px 18px", borderRadius: 999, border: `3px solid ${UI.white}`, background: "rgba(26, 33, 68, 0.95)", color: UI.white, fontFamily: UI.body, fontWeight: 900, fontSize: 14, lineHeight: 1.2, textAlign: "left", cursor: "pointer", animationDelay: "0.5s" }}
    >
      <Smartphone size={24} strokeWidth={2.5} color={UI.gold} style={{ flex: "none", animation: "dnrTurn 3s ease-in-out infinite" }} />
      <span role="status">{byHand ? tr("Gira el celular. ¿No cambia? Quita el bloqueo de rotación.", "Turn your phone. Nothing happens? Switch off the rotation lock.") : tr("También se juega de lado. Toca para girar", "It plays sideways too. Tap to turn")}</span>
    </button>
  );
}

/** Who made the things you see and hear. */
const STREET_VOICES = [
  ["Vendor of hormigas culonas, Bogotá Colombia", "DoeRoo", 659210],
  ["Avocado Seller (voceador de aguacate)", "_VvVA", 515118],
  ["knife sharpener", "noisradio", 379351],
] as const;
function Credits() {
  const h: React.CSSProperties = { fontFamily: UI.display, fontSize: 15, color: UI.gold, margin: "12px 0 4px" };
  const a: React.CSSProperties = { color: UI.cyanBright, fontWeight: 800 };
  return (
    <div style={{ ...panelStyle, padding: 18, color: UI.white, maxHeight: "min(78vh, 620px)", overflowY: "auto", fontWeight: 700, fontSize: 14, lineHeight: 1.45 }}>
      <Tricolor height={8} radius={4} />
      <div style={{ fontFamily: UI.display, fontSize: 24, marginTop: 10 }}>{tr("CRÉDITOS", "CREDITS")} <span style={{ fontFamily: UI.body, fontWeight: 800, fontSize: 14, opacity: 0.8 }}>v{version}</span></div>
      <div style={h}>{tr("EL JUEGO", "THE GAME")}</div>
      <div>
        {tr("Dream Nexus Rally, hecho con cariño por", "Dream Nexus Rally, made with love by")}{" "}
        <a href="https://dreamnexus.digital" target="_blank" rel="noreferrer" style={a}>
          dreamnexus.digital
        </a>
      </div>
      <div style={h}>{tr("MÚSICA", "MUSIC")}</div>
      <div>
        Kevin MacLeod (
        <a href="https://incompetech.com" target="_blank" rel="noreferrer" style={a}>
          incompetech.com
        </a>
        {tr("), con licencia", "), licensed under")}{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" style={a}>
          Creative Commons: By Attribution 4.0
        </a>
        :
      </div>
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        <li>{tr("“Cumbia No Frills” (menú) · “Cumbia No Frills Faster” (Eje Cafetero, Cartagena)", "“Cumbia No Frills” (menu) · “Cumbia No Frills Faster” (Coffee Triangle, Cartagena)")}</li>
        <li>{tr("“No Frills Salsa” (Cali) · “Notanico Merengue” (Tatacoa, Ciudad Perdida)", "“No Frills Salsa” (Cali) · “Notanico Merengue” (Tatacoa, Lost City)")}</li>
        <li>{tr("“Arroz Con Pollo” (los Andes) · “Peppy Pepe” (Guatapé) · “Latin Industries” (Comuna 13)", "“Arroz Con Pollo” (the Andes) · “Peppy Pepe” (Guatapé) · “Latin Industries” (Comuna 13)")}</li>
      </ul>
      <div style={h}>{tr("EFECTOS DE SONIDO", "SOUND EFFECTS")}</div>
      <div>
        <a href="https://kenney.nl" target="_blank" rel="noreferrer" style={a}>
          Kenney
        </a>{" "}
        {tr("(CC0), con efectos sintetizados propios.", "(CC0), plus our own synthesised effects.")}
      </div>
      <div style={h}>{tr("VOCES DE LA CALLE", "STREET VOICES")}</div>
      <div>
        {tr("Grabaciones reales de Colombia en freesound.org, recortadas y limpiadas. Con licencia", "Real recordings from Colombia on freesound.org, trimmed and cleaned up. Licensed under")}{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" style={a}>
          Creative Commons: By Attribution 4.0
        </a>
        :
      </div>
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        {STREET_VOICES.map(([title, by, id]) => (
          <li key={id}>
            <a href={`https://freesound.org/people/${by}/sounds/${id}/`} target="_blank" rel="noreferrer" style={a}>
              “{title}”
            </a>{" "}
            {tr("de", "by")} {by}
          </li>
        ))}
      </ul>
      <div>{tr("Y con licencia CC0: nicotep, Terrorplayero, paolacruz84 y guanescape.", "And under CC0: nicotep, Terrorplayero, paolacruz84 and guanescape.")}</div>
      <div style={h}>{tr("MODELOS 3D", "3D MODELS")}</div>
      <div>
        <a href="https://kenney.nl" target="_blank" rel="noreferrer" style={a}>
          Kenney
        </a>{" "}
        {tr("y", "and")}{" "}
        <a href="https://quaternius.com" target="_blank" rel="noreferrer" style={a}>
          Quaternius
        </a>{" "}
        {tr("(CC0). Pilotos, objetos y pistas: propios.", "(CC0). Drivers, items and tracks: our own.")}
      </div>
      <div style={h}>{tr("TIPOGRAFÍAS", "FONTS")}</div>
      <div>{tr("Bungee y Nunito (SIL Open Font License).", "Bungee and Nunito (SIL Open Font License).")}</div>
      <div style={h}>{tr("PRIVACIDAD", "PRIVACY")}</div>
      <a href={`${SITE}privacy.html#${lang}`} target="_blank" rel="noreferrer" style={a}>
        {tr("Qué datos guarda el juego y cómo borrarlos", "What the game saves and how to delete it")}
      </a>
    </div>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(14,18,40,0.82)", zIndex: 30, display: "flex", overflowY: "auto", padding: "26px 16px" }}>
      <div className="dnr-modal" onClick={(e) => e.stopPropagation()} style={{ position: "relative", width: "min(520px, 100%)", margin: "auto" }}>
        <IconButton label={tr("Cerrar", "Close")} onClick={onClose} size={52} style={{ position: "absolute", top: -18, right: -10, zIndex: 2 }}>
          <X size={28} strokeWidth={3} />
        </IconButton>
        {children}
      </div>
    </div>
  );
}

/** Nobody has given a name on this device yet. */
function firstStart() {
  if (useRally.getState().playerName) return false;
  try {
    return !localStorage.getItem("dreamNexusRallyPlayerName");
  } catch {
    return true;
  }
}

export function TitleScreenImmersive({ isFullscreen, onToggleFullscreen, isFullscreenSupported }: TitleScreenImmersiveProps) {
  const start = useRally((s) => s.start);
  const highScore = useRally((s) => s.highScore);
  const loadHighScore = useRally((s) => s.loadHighScore);
  const playerName = useRally((s) => s.playerName);
  const loadPlayerName = useRally((s) => s.loadPlayerName);
  const wallet = useProfile((s) => s.wallet);
  const story = useProfile((s) => s.story);
  const driver = useProfile((s) => s.driver);
  const avatar = useProfile((s) => s.avatar);
  const askEmail = useCloud((s) => !!supabase && !s.email);
  const [screen, setScreen] = useState<Screen>("home");
  const [dialog, setDialog] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [welcome, setWelcome] = useState(firstStart);
  const [due, setDue] = useState(emailDue);
  // the race that starts once you've picked your driver
  const [race, setRace] = useState<{ powers: boolean; go: () => void } | null>(null);
  const [challenge, setChallenge] = useState(challengeFromUrl);
  const [invite, setInvite] = useState(inviteFromUrl);
  useEffect(() => {
    const on = () => {
      setChallenge(challengeFromUrl());
      setInvite(inviteFromUrl());
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const clearLink = () => history.replaceState(null, "", location.pathname + location.search);
  const closeChallenge = () => {
    clearLink();
    setChallenge(null);
  };
  // invited to a room: straight there, once you have a name
  useEffect(() => {
    if (!invite || welcome) return;
    clearLink(); // so coming back to the menu later doesn't join again
    setDialog(null);
    setEditingName(false);
    setRace(null);
    setScreen("online");
  }, [invite, welcome]);
  const remind = due && !!playerName && screen === "home" && !dialog && !editingName && !challenge && !invite && !race && !welcome;
  const { narrow, short } = useViewport();
  const audio = useAudioSettings();
  const touch = isTouchDevice();

  useEffect(() => {
    loadHighScore();
    loadPlayerName();
    audioManager.playBackgroundMusic();
  }, [loadHighScore, loadPlayerName]);


  const pickDriver = (go: () => void, powers = true) => {
    audioManager.unlock();
    audioManager.playClick();
    setRace({ go, powers });
  };
  useEffect(() => {
    audioManager.setMusicTheme(race ? "pepe" : "default");
  }, [race]);
  const open = (s: Screen) => {
    setScreen(s);
  };

  const startEndless = () => {
    audioManager.unlock();
    start({ mode: "endless" });
  };
  const startCup = useRally((s) => s.startCup);
  const trophies = useProfile((s) => s.trophies);
  const trophyCount = Object.keys(trophies).length;

  const starCount = CHAPTERS.reduce((n, c) => n + (story[c.id] ?? 0), 0);
  const chaptersDone = CHAPTERS.filter((c) => (story[c.id] ?? 0) > 0).length;

  const MENU: MenuItem[] = [
    { id: "gp", title: "GRAND PRIX", sub: tr("4 copas · 8 karts · poderes", "4 cups · 8 karts · items"), emoji: "🏆", color: UI.gold, badge: trophyCount ? `🏆 ${trophyCount}` : undefined, info: [tr("Cuatro copas por Colombia contra 7 rivales.", "Four cups across Colombia against 7 rivals."), tr("Puntos 9 · 6 · 3 · 1 por carrera.", "Points per race: 9 · 6 · 3 · 1."), tr("Gana el oro para desbloquear 150cc y karts nuevos.", "Win gold to unlock 150cc and new karts.")], go: () => open("gp") },
    { id: "circuits", title: tr("CARRERA", "RACE"), sub: tr("Una carrera, tu pista, tu cilindraje", "One race, your track, your engine class"), emoji: "🏎️", color: UI.cyanBright, info: [tr("Elige circuito y cilindraje.", "Pick a circuit and an engine class."), tr("7 rivales, cajas de poderes en la pista.", "7 rivals, item boxes on the track."), tr("Derrapa en las curvas para cargar el turbo.", "Drift through the corners to charge your turbo.")], go: () => open("circuits") },
    { id: "knockout", title: tr("ELIMINACIÓN", "ELIMINATION"), sub: tr("El último se va. Queda uno.", "Last place is out. One remains."), emoji: "❌", color: UI.red, info: [tr("8 karts. Cada 11 segundos el último queda fuera.", "8 karts. Every 11 seconds last place is out."), tr("La pista cambia en cada vuelta.", "The track changes every lap."), tr("Maneja con estilo y suelta tu súper.", "Drive with style and unleash your super.")], go: () => open("knockout") },
    { id: "timetrial", title: tr("CONTRARRELOJ", "TIME TRIAL"), sub: tr("Tú contra el reloj", "You against the clock"), emoji: "⏱️", color: UI.orange, info: [tr("Sin rivales ni poderes: solo la línea perfecta.", "No rivals, no items: just the perfect line."), tr("La curva por dentro es más corta.", "The inside of a corner is shorter."), tr("Persigue tu fantasma y reta a tus amigos con un enlace.", "Chase your ghost and challenge friends with a link.")], go: () => open("timetrial") },
    { id: "online", title: tr("AMIGOS", "FRIENDS"), sub: tr("Corre con tus amigos en línea", "Race your friends online"), emoji: "👥", color: UI.pink, info: [tr("Crea una sala y comparte el código.", "Create a room and share the code."), tr("Carreras, Rally Loco o Eliminación.", "Races, Crazy Rally or Elimination."), tr("Hasta 8 jugadores.", "Up to 8 players.")], go: () => open("online") },
    { id: "endless", title: tr("RALLY INFINITO", "ENDLESS RALLY"), sub: highScore > 0 ? tr(`Récord ${highScore.toLocaleString()}`, `Best ${highScore.toLocaleString()}`) : tr("Tombos, huecos, fotomultas", "Cops, potholes, speed cameras"), emoji: "🚔", color: UI.green, info: [tr("Una carretera sin fin por toda Colombia.", "A never-ending road across Colombia."), tr("Esquiva huecos, el mono de los vidrios y la policía.", "Dodge potholes, the window washer and the police."), tr("Cada kilómetro, más rápido.", "Faster with every kilometre.")], go: startEndless },
    { id: "story", title: tr("HISTORIA", "STORY"), sub: tr(`${chaptersDone}/${CHAPTERS.length} capítulos · ⭐ ${starCount}`, `${chaptersDone}/${CHAPTERS.length} chapters · ⭐ ${starCount}`), emoji: "📖", color: "#8fa8ff", info: [tr(`${CHAPTERS.length} capítulos por las regiones de Colombia.`, `${CHAPTERS.length} chapters across the regions of Colombia.`), tr("Retos con estrellas en cada uno.", "Challenges with stars in each one."), tr("Los pilotos te cuentan la historia.", "The drivers tell you the story.")], go: () => open("story") },
    { id: "garage", title: tr("GARAJE", "GARAGE"), sub: tr("Karts, pilotos y pinturas", "Karts, drivers and paint"), emoji: "🔧", color: "#ffb38a", info: [tr("Cambia de kart, piloto y pintura.", "Change your kart, driver and paint."), tr("Gasta tus tarros de arequipe.", "Spend your arequipe jars."), tr("Los trofeos desbloquean la chiva y el DN.", "Trophies unlock the chiva and the DN.")], go: () => open("garage") },
  ];
  const [sel, setSel] = useState(0);
  const item = MENU[Math.min(sel, MENU.length - 1)];
  const move = (dir: number) => {
    setSel((i) => (i + dir + MENU.length) % MENU.length);
    audioManager.unlock();
    audioManager.playClick();
  };
  const [picked, setPicked] = useState("");
  const go = (it: MenuItem) => {
    if (picked) return;
    audioManager.unlock();
    audioManager.playConfirm();
    // long enough to see your choice light up
    setPicked(it.id);
    setTimeout(() => {
      setPicked("");
      it.go();
    }, 180);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (remind) setDue(false);
        else if (editingName) setEditingName(false);
        else if (dialog) setDialog(null);
        else if (challenge) closeChallenge();
        else if (race) setRace(null);
        else if (screen !== "home") {
          setInvite("");
          setScreen("home");
        }
        else return; // nothing to close: Android's back button leaves the app
        e.preventDefault();
        return;
      }
      if (screen !== "home" || dialog || editingName || challenge || race || welcome || remind) return;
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
      {screen !== "online" && <TitleScene3D />} {/* the room has its own showroom */}

      {/* top bar */}
      <div style={{ position: "absolute", top: "max(12px, env(safe-area-inset-top))", right: "max(12px, env(safe-area-inset-right))", display: "flex", flexWrap: "wrap", width: narrow ? 166 : undefined, gap: 8, zIndex: 20 }}>
        <IconButton label={tr("Switch to English", "Cambiar a español")} onClick={switchLang} size={touch ? 50 : 56}>
          <span style={{ fontFamily: UI.display, fontSize: 18 }}>{tr("EN", "ES")}</span>
        </IconButton>
        <IconButton label={tr("Mapa de Colombia", "Map of Colombia")} onClick={() => open("map")} size={touch ? 50 : 56}>
          <MapIcon size={26} strokeWidth={2.5} />
        </IconButton>
        <IconButton label={tr("Créditos", "Credits")} onClick={() => open("credits")} size={touch ? 50 : 56}>
          <Music size={26} strokeWidth={2.5} />
        </IconButton>
        <IconButton label={tr("Logros", "Achievements")} onClick={() => open("achievements")} size={touch ? 50 : 56}>
          <Medal size={28} strokeWidth={2.5} />
        </IconButton>
        <IconButton label={tr("Tabla de puntajes", "Leaderboard")} onClick={() => open("leaderboard")} size={touch ? 50 : 56}>
          <Trophy size={28} strokeWidth={2.5} />
        </IconButton>
        <IconButton label={audio.muted ? tr("Activar sonido", "Unmute") : tr("Silenciar", "Mute")} onClick={() => audioManager.toggleMute()} active={audio.muted} size={touch ? 50 : 56}>
          {audio.muted ? <VolumeX size={28} strokeWidth={2.5} /> : <Volume2 size={28} strokeWidth={2.5} />}
        </IconButton>
        {touch && !narrow && isTurned() && (
          <IconButton label={tr("Volver a poner vertical", "Back to upright")} onClick={() => void turnSideways(false)} size={50}>
            <Smartphone size={26} strokeWidth={2.5} />
          </IconButton>
        )}
        {isFullscreenSupported && !touch && (
          <IconButton label={isFullscreen ? tr("Salir de pantalla completa", "Exit fullscreen") : tr("Pantalla completa", "Fullscreen")} onClick={onToggleFullscreen}>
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
          left: "max(12px, env(safe-area-inset-left))",
          zIndex: 20,
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: short ? "4px 12px 4px 6px" : "6px 14px 6px 8px",
          color: UI.white,
          cursor: "pointer",
          maxWidth: narrow ? "calc(100vw - 202px)" : "min(46vw, 320px)", // phones: two rows of buttons sit next to it
          animationDelay: "0.05s",
        }}
        aria-label={tr("Tu perfil: nombre, imagen, frase del podio y resultados", "Your profile: name, picture, podium phrase and results")}
      >
        <span style={{ fontSize: short ? 26 : 34, lineHeight: 1, background: UI.gold, border: `2px solid ${UI.ink}`, borderRadius: 12, padding: 4 }}>{avatarOf(avatar, driver)}</span>
        <span style={{ minWidth: 0, textAlign: "left" }}>
          <span style={{ display: "block", fontFamily: UI.display, fontSize: short ? 14 : 17, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {playerName || tr("Tu nombre", "Your name")} <Pencil size={13} style={{ display: "inline", verticalAlign: "-1px", opacity: 0.7 }} />
          </span>
          <span style={{ display: "block", fontWeight: 900, fontSize: 13, color: UI.gold, whiteSpace: "nowrap" }}>🍯 {wallet.toLocaleString()}{askEmail && ` · 📧${narrow ? "" : " " + tr("Guárdalo", "Save it")}`}</span>
        </span>
      </button>

      {/* left: logo + the menu (phones: logo on top, menu at the bottom) */}
      <div
        style={{
          position: "absolute",
          zIndex: 10,
          ...(narrow
            ? { left: 0, right: 0, bottom: "max(10px, env(safe-area-inset-bottom))", padding: "0 10px" }
            : { left: "max(18px, env(safe-area-inset-left))", top: short ? "calc(max(12px, env(safe-area-inset-top)) + 60px)" : 84, bottom: short ? "max(8px, env(safe-area-inset-bottom))" : 18, width: short ? 300 : "min(470px, 42vw)" }),
          display: "flex",
          flexDirection: "column",
          justifyContent: narrow ? "flex-end" : "flex-start",
          gap: short ? 4 : 6,
        }}
      >
        {!narrow && !short && (
          <div className="dnr-title" style={{ marginBottom: 14, transform: "rotate(-2deg)", transformOrigin: "left", pointerEvents: "none" }}>
            <div style={{ display: "inline-block", fontFamily: UI.display, fontSize: 14, letterSpacing: "0.24em", color: UI.ink, background: UI.white, border: `3px solid ${UI.ink}`, borderRadius: 999, padding: "1px 14px", boxShadow: `0 4px 0 ${UI.ink}` }}>
              DREAM NEXUS
            </div>
            <div className="dnr-shine" style={{ fontFamily: UI.display, fontSize: "clamp(64px, 7vw, 104px)", lineHeight: 0.86, marginTop: -4, color: UI.gold, WebkitTextStroke: `3px ${UI.ink}`, ...inkText(6) }}>
              RALLY
            </div>
            <Tricolor height={9} radius={6} style={{ width: "min(330px, 30vw)", border: `3px solid ${UI.ink}`, marginTop: 6, boxShadow: `0 4px 0 ${UI.ink}` }} />
          </div>
        )}
        {touch && narrow && !short && <TurnHint />}
        <div style={{ display: "flex", flexDirection: "column", flex: short && !narrow ? 1 : undefined, minHeight: 0, gap: narrow ? 4 : short ? 3 : 5, overflowY: "auto", scrollbarWidth: "none", maxHeight: narrow ? "52vh" : undefined, paddingRight: 26, paddingBottom: 6 }}>
          {MENU.map((it, i) => (
            <MenuRow key={it.id} item={it} i={i} compact={narrow || short} fill={short && !narrow} active={i === sel} picked={it.id === picked} onHover={() => sel !== i && setSel(i)} onGo={() => (narrow || i === sel ? go(it) : setSel(i))} />
          ))}
        </div>
      </div>

      {/* phones: the logo over the showroom (sideways: under it) */}
      {(narrow || short) && (
        <div className="dnr-title" style={{ position: "absolute", ...(narrow ? { top: "calc(max(12px, env(safe-area-inset-top)) + 120px)", left: 0 } : { bottom: 14, left: 320 }), right: 0, textAlign: "center", zIndex: 10, pointerEvents: "none" }}>
          <div style={{ display: "inline-block", transform: "rotate(-2deg)" }}>
            <div style={{ display: "inline-block", fontFamily: UI.display, fontSize: 12, letterSpacing: "0.22em", color: UI.ink, background: UI.white, border: `3px solid ${UI.ink}`, borderRadius: 999, padding: "0 12px", boxShadow: `0 3px 0 ${UI.ink}` }}>DREAM NEXUS</div>
            <div style={{ fontFamily: UI.display, fontSize: narrow ? "clamp(56px, 18vw, 86px)" : 52, lineHeight: 0.86, marginTop: -3, color: UI.gold, WebkitTextStroke: `2px ${UI.ink}`, ...inkText(5) }}>RALLY</div>
          </div>
        </div>
      )}

      <div style={{ position: "absolute", right: "max(12px, env(safe-area-inset-right))", bottom: "max(8px, env(safe-area-inset-bottom))", zIndex: 10, fontWeight: 800, fontSize: 13, opacity: 0.75, pointerEvents: "none" }}>v{version}</div>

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
            {tr("¡VAMOS!", "LET'S GO!")} <span style={{ fontSize: 14, opacity: 0.7 }}>ENTER ↵</span>
          </button>
          {!touch && <div style={{ marginTop: 10, fontSize: 12, fontWeight: 800, opacity: 0.6, textAlign: "center" }}>{tr("↑ ↓ elegir · ENTER jugar · ESC volver", "↑ ↓ choose · ENTER play · ESC back")}</div>}
        </div>
      )}

      {editingName && (
        <Modal onClose={() => setEditingName(false)}>
          <ProfileForm title={tr("TU PERFIL", "YOUR PROFILE")} button={tr("¡LISTO!", "DONE!")} onDone={() => setEditingName(false)} />
        </Modal>
      )}
      {remind && (
        <Modal onClose={() => setDue(false)}>
          <SaveReminder onClose={() => setDue(false)} />
        </Modal>
      )}

      {challenge && (
        <Modal onClose={closeChallenge}>
          <div style={{ ...panelStyle, padding: 20, textAlign: "center" }}>
            {challenge === "bad" ? (
              <div style={{ fontFamily: UI.display, fontSize: 20 }}>{tr("Este reto no se puede abrir. Pide que te manden el enlace otra vez.", "This challenge can't be opened. Ask your friend to send the link again.")}</div>
            ) : (
              <>
                <div style={{ fontSize: 60, lineHeight: 1 }}>{driverById(challenge.driver).emoji}</div>
                <div style={{ fontFamily: UI.display, fontSize: 26, color: UI.gold, margin: "8px 0", overflowWrap: "anywhere" }}>{tr(`¡${challenge.name} te reta!`, `${challenge.name} challenges you!`)}</div>
                <div style={{ display: "flex", justifyContent: "center" }}><CircuitThumb c={circuitById(challenge.circuitId)} size={120} /></div>
                <div style={{ fontWeight: 800, margin: "6px 0 14px" }}>
                  {circuitById(challenge.circuitId).name} · 👻 {formatTime(challenge.time)}
                </div>
                <BigButton
                  color={UI.gold}
                  onClick={() => {
                    const c = circuitById(challenge.circuitId);
                    closeChallenge();
                    pickDriver(() => start({ mode: "timetrial", circuitId: c.id, laps: c.laps, rival: challenge }), false);
                  }}
                >
                  {tr("¡ACEPTO!", "I ACCEPT!")}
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
            pickDriver(() => startCup(cupId, cc));
          }}
        />
      )}
      {screen === "circuits" && (
        <CircuitSelect
          classes
          onClose={() => setScreen("home")}
          onRace={(id, cc) => {
            const c = circuitById(id);
            pickDriver(() => start({ mode: "circuit", circuitId: c.id, laps: c.laps, cc }));
          }}
        />
      )}
      {screen === "knockout" && (
        <CircuitSelect
          title={tr("❌ Eliminación", "❌ Elimination")}
          intro={tr("8 karts, sin meta. A los 18 segundos sale el último, y luego otro cada 11 segundos. Sé el último en pie.", "8 karts, no finish line. After 18 seconds the last kart is out, then another one every 11 seconds. Be the last one standing.")}
          classes
          onClose={() => setScreen("home")}
          onRace={(id, cc) => {
            // it ends on eliminations; nine laps is far more than anyone gets to drive
            pickDriver(() => start({ mode: "circuit", circuitId: id, laps: 9, cc, knockout: true }));
          }}
        />
      )}
      {screen === "timetrial" && (
        <CircuitSelect
          title={tr("⏱️ Contrarreloj", "⏱️ Time Trial")}
          timeTrial
          onClose={() => setScreen("home")}
          onRace={(id) => {
            const c = circuitById(id);
            pickDriver(() => start({ mode: "timetrial", circuitId: c.id, laps: c.laps }), false);
          }}
        />
      )}
      {screen === "online" && <OnlineLobby invite={invite} onClose={() => { setInvite(""); setScreen("home"); }} />}
      {race && <DriverSelect powers={race.powers} onClose={() => setRace(null)} onGo={race.go} />}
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
      {welcome && <Welcome onDone={() => { setDue(emailDue()); setWelcome(false); }} />}
      {dialog && (
        <StoryDialog
          title={chapterById(dialog).title}
          subtitle={tr(`CAPÍTULO ${chapterById(dialog).num} · ${chapterById(dialog).region}`, `CHAPTER ${chapterById(dialog).num} · ${chapterById(dialog).region}`)}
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
