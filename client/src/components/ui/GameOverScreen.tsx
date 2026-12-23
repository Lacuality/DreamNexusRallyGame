import { tr } from "@/lib/lang";
import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Home, Trophy, Star, Play, Timer } from "lucide-react";
import { onlineRows, settleOnline, useRally } from "@/lib/stores/useRally";
import { Leaderboard } from "./Leaderboard";
import { achievementText, useAchievements } from "@/lib/stores/useAchievements";
import { useProfile } from "@/lib/stores/useProfile";
import { AchievementsPanel } from "./AchievementsPanel";
import { BigButton, UI, panelStyle } from "./gameUi";
import { StoryDialog } from "./menus/StoryDialog";
import { RoomScreen, useNextRace } from "./menus/RoomScreen";
import { CHAPTERS, chapterById } from "@/lib/game/story";
import { avatarOf, driverById } from "@/lib/game/garage";
import { formatTime, isGone, ordinal, race } from "@/lib/game/race";
import { shown, useBlocked } from "@/lib/moderation";
import { ReportPlayer } from "./ReportPlayer";
import { PodiumCeremony, type PodiumRow } from "./PodiumCeremony";
import { TeaseFeed } from "./Tease";
import { room } from "@/lib/game/net";
import { session } from "@/lib/game/session";
import { circuitById } from "@/lib/game/circuits";
import { challengeUrl } from "@/lib/game/ghost";
import { shareText } from "@/lib/native";
import { isTouchDevice } from "@/lib/input";
import { cupById, TROPHY_EMOJI, TROPHY_NAME, type Trophy as TrophyKind } from "@/lib/game/cup";

function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

export function GameOverScreen() {
  const summary = useRally((s) => s.summary);
  const highScore = useRally((s) => s.highScore);
  const isNewBest = useRally((s) => s.isNewBest);
  const start = useRally((s) => s.start);
  const restart = useRally((s) => s.restart);
  const wallet = useProfile((s) => s.wallet);
  const driver = useProfile((s) => s.driver);
  const avatar = useProfile((s) => s.avatar);
  useBlocked();
  const [showBoard, setShowBoard] = useState(false);
  const [showAch, setShowAch] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nextDialog, setNextDialog] = useState<string | null>(null);
  const score = useCountUp(summary?.score ?? 0);
  const unlocks = useAchievements((s) => s.lastRunUnlocks);

  const mode = summary?.mode ?? "endless";
  const online = mode === "online";
  const chapter = summary?.chapterId ? chapterById(summary.chapterId) : null;
  const nextChapter = chapter && summary?.success ? CHAPTERS.find((c) => c.num === chapter.num + 1) : undefined;

  // online, friends are still driving when you finish: follow them in, then hold the podium together
  const [, tick] = useState(0);
  // (not for whoever lost the connection, and never longer than a minute)
  const [since] = useState(Date.now);
  const waiting = online && !race.settled && Date.now() - since < 60000 && (!race.knockout || race.racers.length > 1) && race.racers.some((r) => r.finishedAt === null && !isGone(r));
  useEffect(() => {
    if (online && !waiting) settleOnline();
  }, [online, waiting]);
  const rows = online ? onlineRows() : summary?.standings;
  const [podium, setPodium] = useState(() => mode !== "timetrial" && (rows?.length ?? 0) > 1);
  useEffect(() => {
    if (!online) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [online]);
  const onPodium = podium && !waiting;
  const next = useNextRace(online && onPodium); // the room does it once the podium is closed
  const ceremony = useMemo<PodiumRow[]>(() => {
    if (!onPodium) return [];
    const order = summary?.cup?.finished ? summary.cup.table.map((r) => ({ ...r, isPlayer: r.id === "me" })) : rows ?? [];
    const mine = useProfile.getState();
    return order.map((r) => {
      const look = r.isPlayer ? mine : [...race.racers, ...race.out].find((x) => x.id === r.id);
      const them = online && !r.isPlayer ? shown(room.peers.get(r.id), r.name) : null;
      return { id: r.id, name: them?.name ?? (r.name || tr("Tú", "You")), driver: r.driver, car: look?.car ?? "rally7", paint: look?.paint ?? "dn", isPlayer: r.isPlayer, avatar: r.isPlayer ? mine.avatar : them?.avatar, phrase: r.isPlayer ? mine.phrase : them?.phrase };
    });
    // the order is fixed once the ceremony starts
  }, [onPodium]);

  const nextCupRound = useRally((s) => s.nextCupRound);
  const gp = summary?.cup;
  const again = () => {
    if (gp && !gp.finished) {
      nextCupRound();
      return;
    }
    if (gp) {
      useRally.getState().startCup(gp.cupId, gp.cc as 50 | 100 | 150);
      return;
    }
    start();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (nextDialog || onPodium) return;
      if (e.key === "Enter" && !online) {
        e.preventDefault();
        if (nextChapter) setNextDialog(nextChapter.id);
        else again();
      }
      if (e.key === "Escape" && !online) restart();
    };
    // small delay so a held key from the crash doesn't instantly restart
    const t = setTimeout(() => window.addEventListener("keydown", onKey), 700);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  });

  if (!summary) return null;

  const circuit = summary.position !== undefined;
  const d = driverById(driver);

  let headline = isNewBest ? tr("¡NUEVO RÉCORD!", "NEW RECORD!") : tr("FIN DE LA CARRERA", "RACE OVER");
  if (circuit) headline = summary.position === 1 ? tr("¡PRIMER PUESTO! 🏆", "1ST PLACE! 🏆") : tr(`${ordinal(summary.position!)} PUESTO`, `${ordinal(summary.position!).toUpperCase()} PLACE`);
  if (mode === "timetrial") headline = summary.newBestTime ? tr("¡NUEVO RÉCORD! ⏱️", "NEW RECORD! ⏱️") : tr("CONTRARRELOJ", "TIME TRIAL");
  const rival = session.mode === "timetrial" ? session.rival : undefined;
  const beatRival = !!rival && (summary.raceTime ?? 0) < rival.time;
  if (rival) headline = beatRival ? tr(`¡LE GANASTE A ${rival.name.toUpperCase()}! 👻`, `YOU BEAT ${rival.name.toUpperCase()}! 👻`) : tr(`${rival.name.toUpperCase()} SIGUE ADELANTE 👻`, `${rival.name.toUpperCase()} IS STILL AHEAD 👻`);
  const shareGhost = async () => {
    const g = summary.myGhost!;
    const text = tr(`¡Te reto en ${circuitById(g.circuitId).name}! Mi tiempo: ${formatTime(g.time)}. ¿Le ganas a mi fantasma? 👻🏁 ${challengeUrl(g)}`, `I challenge you on ${circuitById(g.circuitId).name}! My time: ${formatTime(g.time)}. Can you beat my ghost? 👻🏁 ${challengeUrl(g)}`);
    if (await shareText(text)) setCopied(true);
  };
  if (gp?.finished) headline = gp.trophy ? `${TROPHY_EMOJI[gp.trophy as TrophyKind]} ${tr("¡TROFEO DE ", "")}${TROPHY_NAME[gp.trophy as TrophyKind]}${tr("!", " TROPHY!")}` : tr(`${ordinal(gp.rank)} EN LA COPA`, `${ordinal(gp.rank).toUpperCase()} IN THE CUP`);
  if (chapter) headline = summary.success ? tr("¡CAPÍTULO COMPLETO!", "CHAPTER COMPLETE!") : tr("¡CASI!", "SO CLOSE!");

  const stats: [string, string | number][] = circuit
    ? [
        [tr("Tiempo", "Race time"), formatTime(summary.raceTime ?? 0)],
        [tr("Mejor vuelta", "Best lap"), summary.bestLap ? formatTime(summary.bestLap) + (summary.newBestLap ? " ★" : "") : "—"],
        mode === "battle" || (online && session.mode === "online" && session.battle) ? [tr("Golpes dados 🥑", "Hits landed 🥑"), summary.hits] : [tr("Tarros", "Jars"), summary.jars],
        [tr("Velocidad máxima", "Top speed"), `${summary.maxSpeed} km/h`],
      ]
    : [
        [tr("Distancia", "Distance"), `${summary.distance.toLocaleString()} m`],
        [tr("Tarros de arequipe", "Arequipe jars"), summary.jars],
        [tr("Roces", "Near misses"), summary.nearMisses],
        [tr("Comparendos 📸", "Speeding fines 📸"), summary.fines],
        [tr("Mejor combo", "Best combo"), summary.bestCombo],
        [tr("Saltos", "Jumps"), summary.jumps],
        [tr("Velocidad máxima", "Top speed"), `${summary.maxSpeed} km/h`],
      ];

  if (nextDialog) {
    const ch = chapterById(nextDialog);
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 1000 }}>
        <StoryDialog
          title={ch.title}
          subtitle={tr(`CAPÍTULO ${ch.num} · ${ch.region}`, `CHAPTER ${ch.num} · ${ch.region}`)}
          lines={ch.intro}
          onDone={() => {
            setNextDialog(null);
            start({ mode: "story", chapterId: ch.id });
          }}
        />
      </div>
    );
  }

  if (onPodium)
    return (
      <>
        {online && <TeaseFeed />}
        <PodiumCeremony
          title={gp?.finished ? `${cupById(gp.cupId).emoji} ${cupById(gp.cupId).name.toUpperCase()}` : next !== null ? tr(`🏁 PODIO · NUEVA CARRERA EN ${next}`, `🏁 PODIUM · NEW RACE IN ${next}`) : tr("🏁 PODIO", "🏁 PODIUM")}
          rows={ceremony}
          online={online}
          onDone={() => setPodium(false)}
        />
      </>
    );

  const table = circuit && rows && !gp && mode !== "timetrial" && (
            <div style={{ display: "grid", gap: 4, marginBottom: 10 }}>
              {rows.map((s, i) => (
                <div
                  key={s.name + i}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "44px 32px 1fr auto auto",
                    alignItems: "center",
                    gap: 8,
                    padding: "6px 10px",
                    borderRadius: 10,
                    background: s.isPlayer ? "rgba(255,210,63,0.2)" : "rgba(255,255,255,0.06)",
                    border: s.isPlayer ? "2px solid rgba(255,210,63,0.7)" : "2px solid transparent",
                    fontWeight: 900,
                  }}
                >
                  <span style={{ fontFamily: UI.display, color: i === 0 ? UI.gold : UI.white }}>{i + 1}</span>
                  <span style={{ fontSize: 22 }}>{avatarOf(s.isPlayer ? avatar : shown(room.peers.get(s.id)).avatar, s.driver)}</span>
                  <span style={{ textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{online && !s.isPlayer ? shown(room.peers.get(s.id), s.name).name : s.name}</span>
                  <span style={{ opacity: 0.85 }}>{s.time !== null ? formatTime(s.time) : race.knockout ? (!race.racers.some((r) => r.id === s.id) ? "❌" : race.racers.length > 1 ? tr("corriendo…", "racing…") : "👑") : race.racers.some((r) => r.id === s.id && isGone(r)) ? "📵" : s.isPlayer ? "—" : tr("corriendo…", "racing…")}</span>
                  {online && !s.isPlayer && <ReportPlayer name={room.peers.get(s.id)?.name ?? s.name} phrase={room.peers.get(s.id)?.phrase} id={s.id} place="room" />}
                </div>
              ))}
            </div>
          );
  const unlocked = (summary.newUnlocks.length > 0 || unlocks.length > 0) && (
          <div style={{ ...panelStyle, padding: "12px 14px", marginTop: 12, animation: "dnrFadeIn 0.4s ease-out", borderColor: UI.gold }}>
            <div style={{ fontFamily: UI.display, fontSize: 16, color: UI.cyanBright, marginBottom: 8 }}>{tr("🎉 DESBLOQUEASTE", "🎉 NEW UNLOCKS")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
              {summary.newUnlocks.map((u) => (
                <div key={u} style={{ background: "rgba(95,216,255,0.15)", border: "2px solid rgba(95,216,255,0.6)", borderRadius: 14, padding: "6px 12px", fontWeight: 900 }}>
                  {u} <span style={{ fontSize: 12, opacity: 0.8 }}>{tr("· en el Garaje", "· in the Garage")}</span>
                </div>
              ))}
              {unlocks.map((a) => (
                <div key={a.id} title={achievementText(a).description} style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(255,210,63,0.15)", border: "2px solid rgba(255,210,63,0.6)", borderRadius: 14, padding: "6px 12px" }}>
                  <span style={{ fontSize: 24 }}>{a.icon}</span>
                  <span style={{ textAlign: "left" }}>
                    <span style={{ display: "block", fontWeight: 900, color: UI.gold }}>{achievementText(a).name}</span>
                    <span style={{ display: "block", fontSize: 13, opacity: 0.85 }}>{achievementText(a).description}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
  if (online)
    return (
      <div style={{ position: "fixed", inset: 0, zIndex: 1000 }}>
        <RoomScreen
          busy={waiting}
          results={<><div style={{ fontFamily: UI.display, fontSize: 20, color: UI.cyanBright, marginBottom: 6 }}>{headline} <span style={{ fontSize: 14, color: UI.gold }}>+{summary.reward} 🍯</span></div>{table}{unlocked}</>}
          onLeave={() => {
            settleOnline(); // leaving before the last ones are in still counts
            void room.leave();
            restart();
          }}
        />
      </div>
    );

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(14, 27, 36, 0.86)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        zIndex: 1000,
        fontFamily: UI.body,
        color: UI.white,
        overflowY: "auto",
        padding: "24px 16px",
      }}
    >
      {(isNewBest || (summary.position === 1 && (!rival || beatRival)) || (chapter && summary.success) || gp?.trophy || summary.newBestTime) && <ConfettiRain />}
      <div className="dnr-results" style={{ width: "min(540px, 100%)", textAlign: "center", animation: "dnrFadeIn 0.35s ease-out", margin: "auto 0", position: "relative" }}>
        <div style={{ fontSize: 72, lineHeight: 1, animation: "dnrFloat 2s ease-in-out infinite" }}>{d.emoji}</div>
        {chapter && <div style={{ fontWeight: 800, color: UI.warm, marginTop: 6 }}>{tr("CAPÍTULO", "CHAPTER")} {chapter.num} · {chapter.title}</div>}
        <h1 style={{ fontFamily: UI.display, fontSize: "clamp(34px, 8vw, 60px)", color: summary.success === false ? UI.warm : UI.cyanBright, margin: "4px 0 6px", textShadow: "0 5px 0 rgba(0,0,0,0.4)" }}>
          {headline}
        </h1>

        {chapter && (
          <>
            <div style={{ display: "flex", justifyContent: "center", gap: 6, marginBottom: 8 }}>
              {[0, 1, 2].map((i) => (
                <Star key={i} size={40} color={UI.gold} fill={i < (summary.stars ?? 0) ? UI.gold : "transparent"} strokeWidth={2.5} style={{ animation: i < (summary.stars ?? 0) ? `dnrHeart 0.5s ease-out ${i * 0.2}s both` : undefined }} />
              ))}
            </div>
            {(() => {
              const line = (summary.success ? chapter.win : chapter.lose)[0];
              return (
                <div style={{ ...panelStyle, padding: "10px 14px", display: "flex", gap: 10, alignItems: "center", textAlign: "left", marginBottom: 10 }}>
                  <span style={{ fontSize: 38 }}>{line.emoji}</span>
                  <span>
                    <span style={{ display: "block", fontFamily: UI.display, color: UI.gold, fontSize: 15 }}>{line.who}</span>
                    <span style={{ fontWeight: 800 }}>{line.text}</span>
                  </span>
                </div>
              );
            })()}
            {!summary.success && <div style={{ fontWeight: 800, marginBottom: 8 }}>🎯 {chapter.goal.label}</div>}
          </>
        )}

        <div style={{ ...panelStyle, padding: "16px 18px", marginTop: 6 }}>
          {!circuit && (
            <>
              <div style={{ fontWeight: 800, letterSpacing: "0.15em", color: UI.warm }}>{tr("PUNTOS", "SCORE")}</div>
              <div style={{ fontFamily: UI.display, fontSize: "clamp(44px, 11vw, 74px)", color: UI.gold, lineHeight: 1.05, textShadow: "0 5px 0 rgba(0,0,0,0.35)" }}>
                {score.toLocaleString()}
              </div>
              {mode === "endless" && (
                <div style={{ fontWeight: 800, fontSize: 18, display: "flex", gap: 8, justifyContent: "center", alignItems: "center" }}>
                  <Trophy size={20} color={UI.gold} /> {tr("Récord", "Best")}: {highScore.toLocaleString()}
                </div>
              )}
            </>
          )}

          {gp && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontFamily: UI.display, fontSize: 15, color: UI.warm, marginBottom: 6 }}>
                {cupById(gp.cupId).emoji} {cupById(gp.cupId).name.toUpperCase()} · {gp.cc}cc · {gp.finished ? tr("TABLA FINAL", "FINAL STANDINGS") : tr(`TRAS LA CARRERA ${gp.round + 1}/${gp.rounds}`, `AFTER RACE ${gp.round + 1}/${gp.rounds}`)}
              </div>
              <div style={{ display: "grid", gap: 3 }}>
                {gp.table.map((r, i) => (
                  <div
                    key={r.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "34px 28px 1fr auto auto",
                      alignItems: "center",
                      gap: 8,
                      padding: "4px 10px",
                      borderRadius: 10,
                      background: r.id === "me" ? "rgba(255,210,63,0.2)" : "rgba(255,255,255,0.06)",
                      border: r.id === "me" ? "2px solid rgba(255,210,63,0.7)" : "2px solid transparent",
                      fontWeight: 900,
                      fontSize: 14,
                    }}
                  >
                    <span style={{ fontFamily: UI.display, color: i === 0 ? UI.gold : UI.white }}>{i + 1}</span>
                    <span style={{ fontSize: 20 }}>{avatarOf(r.id === "me" ? avatar : "", r.driver)}</span>
                    <span style={{ textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
                    <span style={{ opacity: 0.7, fontSize: 12 }}>{r.lastPos ? ordinal(r.lastPos) : ""}</span>
                    <span style={{ color: UI.gold }}>{r.points} pts</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {mode === "timetrial" && summary.bestTime !== undefined && (
            <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 8 }}>
              ⏱️ {tr("Carrera", "Race")} {formatTime(summary.raceTime ?? 0)} · {tr("Récord", "Best")} {formatTime(summary.bestTime)} {summary.newBestTime && <span style={{ color: UI.gold }}>{tr("★ ¡nuevo!", "★ new!")}</span>}
              {rival && <div>👻 {rival.name} {formatTime(rival.time)} ({beatRival ? "−" : "+"}{Math.abs((summary.raceTime ?? 0) - rival.time).toFixed(2)} s)</div>}
            </div>
          )}
          {table}

          <div className="dnr-stats" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
            {stats.map(([k, v]) => (
              <div key={k} style={{ background: "rgba(255,255,255,0.07)", borderRadius: 12, padding: "8px 6px" }}>
                <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.75 }}>{k}</div>
                <div style={{ fontFamily: UI.display, fontSize: 20, color: UI.white }}>{v}</div>
              </div>
            ))}
          </div>
          {circuit && summary.lapTimes && summary.lapTimes.length > 0 && (
            <div style={{ marginTop: 8, fontWeight: 800, fontSize: 13, opacity: 0.85, display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <Timer size={15} /> {summary.lapTimes.map((t, i) => `${tr("V", "L")}${i + 1} ${formatTime(t)}`).join(" · ")}
            </div>
          )}
          <div style={{ marginTop: 12, fontFamily: UI.display, fontSize: 18, color: UI.gold }}>
            +{summary.reward} 🍯 {tr("tarros", "jars")} <span style={{ fontFamily: UI.body, fontWeight: 800, fontSize: 14, color: UI.white, opacity: 0.8 }}>({tr("tienes", "you have")} {wallet.toLocaleString()} — {tr("gástalos en el Garaje", "spend them in the Garage")})</span>
          </div>
        </div>

        {unlocked}

        {summary.myGhost && (
          <BigButton onClick={shareGhost} color={UI.pink} style={{ marginTop: 14, width: "100%" }}>
            {copied ? tr("✅ ¡ENLACE COPIADO!", "✅ LINK COPIED!") : rival && beatRival ? tr("👻 DEVOLVER EL RETO", "👻 CHALLENGE THEM BACK") : tr("👻 RETAR A UN AMIGO", "👻 CHALLENGE A FRIEND")}
          </BigButton>
        )}
        <div className="dnr-actions" style={{ display: "flex", gap: 12, marginTop: 18, flexWrap: "wrap", justifyContent: "center" }}>
          {nextChapter ? (
            <BigButton onClick={() => setNextDialog(nextChapter.id)} color={UI.gold} style={{ flex: "1 1 220px" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <Play size={26} fill="currentColor" /> {tr("SIGUIENTE CAPÍTULO", "NEXT CHAPTER")}
              </span>
            </BigButton>
          ) : (
            <BigButton onClick={again} color={UI.gold} style={{ flex: "1 1 220px" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                {gp && !gp.finished ? <Play size={28} fill="currentColor" /> : <RotateCcw size={28} strokeWidth={3} />}{" "}
                {gp && !gp.finished ? `${tr("SIGUE", "NEXT")}: ${circuitById(cupById(gp.cupId).circuits[gp.round + 1]).name.split(" ").slice(-1)[0].toUpperCase()}` : gp ? tr("REPETIR LA COPA", "RACE CUP AGAIN") : chapter && !summary.success ? tr("INTENTAR OTRA VEZ", "TRY AGAIN") : tr("CORRER OTRA VEZ", "RACE AGAIN")}
              </span>
            </BigButton>
          )}
          {nextChapter && (
            <BigButton onClick={() => start()} color={UI.cyanBright} style={{ flex: "0 1 140px" }}>
              <RotateCcw size={26} strokeWidth={3} />
            </BigButton>
          )}
          <BigButton
            onClick={restart}
            color={UI.warm}
            style={{ flex: "0 1 160px" }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
              <Home size={26} strokeWidth={3} /> {tr("MENÚ", "MENU")}
            </span>
          </BigButton>
        </div>
        {!isTouchDevice() && <p style={{ opacity: 0.7, fontWeight: 700, marginTop: 10 }}>{tr("Pulsa Enter para continuar", "Press Enter to continue")}</p>}

        {mode === "endless" && (
          <button type="button" onClick={() => setShowBoard((v) => !v)} style={{ marginTop: 6, background: "none", border: "none", color: UI.cyanBright, fontWeight: 800, fontSize: 18, cursor: "pointer", padding: 10 }}>
            {showBoard ? tr("Ocultar la tabla ▲", "Hide leaderboard ▲") : tr("Ver la tabla de puntajes ▼", "Show leaderboard ▼")}
          </button>
        )}
        <button type="button" onClick={() => setShowAch((v) => !v)} style={{ marginTop: 0, background: "none", border: "none", color: UI.gold, fontWeight: 800, fontSize: 18, cursor: "pointer", padding: 10 }}>
          {showAch ? tr("Ocultar logros ▲", "Hide achievements ▲") : tr("🏅 Todos los logros ▼", "🏅 All achievements ▼")}
        </button>
        {showAch && (
          <div style={{ marginTop: 8, textAlign: "left" }}>
            <AchievementsPanel />
          </div>
        )}
        {showBoard && (
          <div style={{ display: "flex", justifyContent: "center", marginTop: 8 }}>
            <Leaderboard />
          </div>
        )}
      </div>
    </div>
  );
}

/** Celebration: Colombian-flag confetti falling over the results. */
function ConfettiRain() {
  const pieces = Array.from({ length: 70 }, (_, i) => i);
  const colors = ["#FCD116", "#003893", "#CE1126", "#ffffff", "#5fd8ff", "#ff9f43"];
  return (
    <div aria-hidden style={{ position: "fixed", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 0 }}>
      <style>{`
        @keyframes dnrConfetti {
          0% { transform: translate3d(0, -10vh, 0) rotate(0deg); opacity: 1; }
          100% { transform: translate3d(var(--dx), 110vh, 0) rotate(var(--rot)); opacity: 0.9; }
        }
        @media (prefers-reduced-motion: reduce) { .dnr-confetti { display: none; } }
      `}</style>
      {pieces.map((i) => {
        const left = (i * 37) % 100;
        const delay = (i % 14) * 0.18;
        const dur = 2.6 + ((i * 13) % 10) / 6;
        const w = 6 + (i % 3) * 3;
        return (
          <span
            key={i}
            className="dnr-confetti"
            style={{
              position: "absolute",
              top: 0,
              left: `${left}%`,
              width: w,
              height: w * 1.6,
              background: colors[i % colors.length],
              borderRadius: 2,
              animation: `dnrConfetti ${dur}s linear ${delay}s ${i < 40 ? "infinite" : "1"} both`,
              ["--dx" as any]: `${((i * 53) % 120) - 60}px`,
              ["--rot" as any]: `${360 + ((i * 97) % 720)}deg`,
            }}
          />
        );
      })}
    </div>
  );
}
