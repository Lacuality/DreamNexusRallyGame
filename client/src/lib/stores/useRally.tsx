import { tr } from "../lang";
import { look } from "@/lib/game/toon";
import { submitScore } from "@/lib/db";
import { saveBests } from "@/lib/env";
import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import { audioManager } from "@/lib/audio";
import { useAchievements } from "./useAchievements";
import { run, resetRun, multiplierFor, MAX_HEARTS, speedGear } from "@/lib/game/run";
import type { BiomeType } from "@/lib/track";
import { lapLength, roadCurvature, cornerSpeed } from "@/lib/track";
import { applySession, car as carLoadout, session, sessionCircuit, isBattle, type Session } from "@/lib/game/session";
import { myId, room, type NetMessage } from "@/lib/game/net";
import { pickRace, type RaceKind } from "@/lib/game/vote";
import { isGone, race, resetRace, paceKnockout, endRaceState, playerPosition, standings, type Standing } from "@/lib/game/race";
import { chapterById, CHAPTERS } from "@/lib/game/story";
import { cup, recordCupRace, cupPlayerRank, trophyFor, cupById, startCup, clearCup, cupCircuit, POINTS, type EngineClass } from "@/lib/game/cup";
import { RIVALS, circuitById } from "@/lib/game/circuits";
import { useProfile } from "./useProfile";
import { jumpSpots, lapEventFor } from "@/lib/game/laps";
import { ghostRun, ghostTimeAt, savedGhost, saveGhost, type Ghost } from "@/lib/game/ghost";
import { DRIVERS, PAINTS, isUnlocked } from "@/lib/game/garage";
import { BLOCKED, isBlocked } from "../moderation";

export type RallyPhase = "menu" | "countdown" | "playing" | "paused" | "gameover";

export interface Popup {
  id: number;
  text: string;
  color: string;
  big?: boolean;
}

export interface HudSnapshot {
  distance: number;
  speed: number;
  score: number;
  jars: number;
  hearts: number;
  combo: number;
  multiplier: number;
  nitro: number;
  nitroActive: boolean;
  shield: boolean;
  offroad: boolean;
  maxHearts: number;
  mode: Session["mode"];
  item: string | null;
  battle: boolean;
  gear: number; // endless speed gear (1..7)
  cupLabel: string; // e.g. "COPA ANDINA · 2/3"
  coins: number; // jars carried in a race (0..10)
  draft: number; // slipstream charge 0..1
  itemCount: number;
  powered: number; // seconds of Panela / Chiva left
  chaseGap: number; // -1 = no police chase
  chaseGoal: number;
  copAhead: number;
  // next sharp corner on a circuit: 0 = none, 1..3 = how tight (+ left, - right)
  corner: number;
  cornerDist: number;
  // circuits
  lap: number;
  laps: number;
  position: number;
  racers: number;
  raceTime: number;
  lapTime: number;
  flow: number; // super meter 0..1
  chain: number; // boosts linked in a row
  cut: number; // elimination: seconds to the next cut (-1 = other races)
  ghostGap: number | null; // seconds behind (+) or ahead (-) of the ghost
  // story goal
  goalLabel: string;
  goalProgress: number;
  goalValue: number;
  limit: number;
}

export interface RunSummary {
  score: number;
  distance: number;
  jars: number;
  nearMisses: number;
  fines: number;
  smashes: number;
  jumps: number;
  bestCombo: number;
  maxSpeed: number;
  airTime: number;
  hits: number;
  mode: Session["mode"];
  success?: boolean; // story: goal reached
  title?: string;
  position?: number;
  standings?: Standing[];
  lapTimes?: number[];
  bestLap?: number;
  newBestLap?: boolean;
  raceTime?: number;
  stars?: number;
  chapterId?: string;
  // Grand Prix
  cup?: { cupId: string; cc: number; round: number; rounds: number; finished: boolean; rank: number; trophy: string | null; table: { id: string; name: string; driver: string; points: number; lastPos: number }[] };
  // time trial
  newBestTime?: boolean;
  bestTime?: number;
  myGhost?: Ghost; // your fastest run here, to send as a challenge
  reward: number; // jars added to the wallet
  newUnlocks: string[]; // drivers / paint jobs unlocked by this race
}

// what was unlocked when the race started (to show "new driver!" at the end)
let unlockedAtStart = new Set<string>();
function unlockedNow() {
  const p = useProfile.getState().progressNow();
  const ids: string[] = [];
  DRIVERS.forEach((d) => isUnlocked(d.unlock, p) && ids.push(`${d.emoji} ${d.name}`));
  PAINTS.forEach((x) => isUnlocked(x.unlock, p) && ids.push(`🎨 ${x.name} paint`));
  return ids;
}

/** Look ahead for the next corner you have to slow down for. */
function nextCorner() {
  for (let d = 20; d <= 150; d += 3) {
    const c = roadCurvature(run.z + d);
    const v = cornerSpeed(c);
    if (v < 38) {
      // find the apex of this corner
      let apex = c;
      for (let e = d; e <= d + 30; e += 3) {
        const k = roadCurvature(run.z + e);
        if (Math.abs(k) > Math.abs(apex)) apex = k;
      }
      const va = cornerSpeed(apex);
      const level = va < 26 ? 3 : va < 32 ? 2 : 1;
      return { corner: Math.sign(apex) * level, cornerDist: d };
    }
  }
  return { corner: 0, cornerDist: 0 };
}

const emptyHud: HudSnapshot = {
  distance: 0,
  speed: 0,
  score: 0,
  jars: 0,
  hearts: MAX_HEARTS,
  combo: 0,
  multiplier: 1,
  nitro: 0.5,
  nitroActive: false,
  shield: false,
  offroad: false,
  maxHearts: MAX_HEARTS,
  mode: "endless",
  item: null,
  battle: false,
  gear: 1,
  cupLabel: "",
  coins: 0,
  draft: 0,
  itemCount: 0,
  powered: 0,
  chaseGap: -1,
  chaseGoal: 100,
  copAhead: -1,
  corner: 0,
  cornerDist: 0,
  lap: 1,
  laps: 0,
  position: 1,
  racers: 1,
  raceTime: 0,
  lapTime: 0,
  flow: 0,
  chain: 0,
  cut: -1,
  ghostGap: null,
  goalLabel: "",
  goalProgress: 0,
  goalValue: 0,
  limit: 0,
};

/** Progress toward the current story goal. */
export function goalProgress(): number {
  if (session.mode !== "story") return 0;
  const g = chapterById(session.chapterId).goal;
  switch (g.type) {
    case "jars":
      return run.jars;
    case "distance":
      return Math.floor(run.z);
    case "cleanDistance":
      return Math.floor(run.firstHitZ >= 0 ? run.firstHitZ : run.z);
    case "smashes":
      return run.smashes;
    case "jumps":
      return run.jumps;
    case "nearMisses":
      return run.nearMisses;
    case "combo":
      return run.bestCombo;
    default:
      return 0;
  }
}

interface RallyState {
  phase: RallyPhase;
  runId: number;
  countdown: number;
  hud: HudSnapshot;
  popups: Popup[];
  banner: { id: number; title: string; subtitle?: string; kicker?: string } | null;
  summary: RunSummary | null;
  highScore: number;
  isNewBest: boolean;
  playerName: string;
  scoreSubmitted: boolean;

  // kept for older components
  distance: number;
  speed: number;
  currentScore: number;
  collectiblesCount: number;

  session: Session;
  start: (s?: Session) => void;
  finishRace: () => void;
  beginRace: () => void;
  setCountdown: (n: number) => void;
  pause: () => void;
  resume: () => void;
  gameOver: () => void;
  restart: () => void;
  syncHud: () => void;
  startCup: (cupId: string, cc: EngineClass) => void;
  nextCupRound: () => void;
  popup: (text: string, color?: string, big?: boolean) => void;
  showBanner: (title: string, subtitle?: string, kicker?: string) => void;
  loadHighScore: () => void;
  setPlayerName: (name: string) => void;
  loadPlayerName: () => void;
  restoreSave: (name: string, highScore: number) => void; // the online copy
}

let popupId = 0;

function safeGet(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

/**
 * Everything that happens when a race ends (crash-out, circuit finish or story stage end).
 * `completed` = the player reached the finish / goal rather than losing all hearts.
 */
function endRun(completed: boolean) {
  const state = useRally.getState();
  const set = useRally.setState;
  const sess = session;
  const finalScore = Math.floor(run.score);
  const profile = useProfile.getState();
  look.rich = false; // the podium and the garage keep the classic look for now

  audioManager.stopEngineSound();
  audioManager.duckMusic(0.5);

  const summary: RunSummary = {
    score: finalScore,
    distance: Math.floor(run.z),
    jars: run.jars,
    nearMisses: run.nearMisses,
    fines: run.fines,
    smashes: run.smashes,
    jumps: run.jumps,
    bestCombo: run.bestCombo,
    maxSpeed: Math.floor(run.maxSpeedKmh),
    airTime: Math.round(run.totalAir * 10) / 10,
    hits: run.hitsLanded,
    mode: sess.mode,
    reward: 0,
    newUnlocks: [],
  };
  let bonus = run.tunjos * 25;

  // circuit results
  const c = sessionCircuit();
  if (c) {
    const time = race.finishedAt ?? run.time; // run.time keeps going through the slow-motion finish
    const pos = completed ? playerPosition(run.z, time) : race.racers.length + 1;
    summary.position = pos;
    summary.raceTime = time;
    summary.lapTimes = [...race.lapTimes];
    summary.standings = standings(state.playerName, profile.driver, time, run.time, completed);
    if (race.lapTimes.length) {
      const best = Math.min(...race.lapTimes);
      summary.bestLap = best;
      summary.newBestLap = profile.recordLap(c.id, best);
    }
    if ((completed || race.knockout) && sess.mode !== "online" && sess.mode !== "timetrial") {
      bonus += [0, 150, 100, 70, 50, 40, 30][Math.min(pos, 6)] ?? 30;
      if (pos === 1) profile.recordWin(c.id);
    }
    // the points and records against friends wait until everyone is in: settleOnline
    if (sess.mode === "online") room.update({ state: "lobby", fin: completed && !race.knockout ? { race: room.race, time } : undefined });
    if (sess.mode === "timetrial" && completed) {
      summary.newBestTime = profile.recordTime(c.id, time);
      summary.myGhost = saveGhost({ circuitId: c.id, name: state.playerName, car: profile.car, driver: profile.driver, paint: profile.paint, time, z: ghostRun.z, lat: ghostRun.lat });
      summary.bestTime = useProfile.getState().bestTimes[c.id];
      bonus += 40;
    }
    // Grand Prix: add this round's points to the cup table
    if (sess.mode === "gp" && cup) {
      if (completed) recordCupRace(cup, summary.standings.map((s) => s.id));
      else recordCupRace(cup, [...summary.standings.filter((s) => !s.isPlayer).map((s) => s.id), "me"]);
      const rank = cupPlayerRank(cup);
      const trophy = cup.finished ? trophyFor(rank) : null;
      if (trophy) {
        profile.recordTrophy(`${cup.cupId}:${cup.cc}`, trophy);
        bonus += trophy === "gold" ? 400 : trophy === "silver" ? 250 : 150;
      }
      summary.cup = { cupId: cup.cupId, cc: cup.cc, round: cup.round, rounds: cupById(cup.cupId).circuits.length, finished: cup.finished, rank, trophy, table: cup.table.map((r) => ({ ...r })) };
    }
  }

  // story results
  if (sess.mode === "story") {
    const ch = chapterById(sess.chapterId);
    summary.chapterId = ch.id;
    summary.title = ch.title;
    let success = false;
    let stars = 0;
    if (ch.stage.kind === "circuit") {
      success = completed && (summary.position ?? 99) <= ch.goal.value;
      stars = !success ? 0 : summary.position === 1 ? 3 : summary.position === 2 ? 2 : 1;
    } else {
      success = completed && goalProgress() >= ch.goal.value;
      stars = !success ? 0 : finalScore >= ch.stars[1] ? 3 : finalScore >= ch.stars[0] ? 2 : 1;
    }
    summary.success = success;
    summary.stars = stars;
    if (success) {
      const first = !(profile.story[ch.id] > 0);
      if (first) bonus += ch.reward;
      profile.setStoryStars(ch.id, stars, ch.id === CHAPTERS[CHAPTERS.length - 1].id);
    }
  }

  summary.reward = profile.recordRun({
    jars: run.jars,
    distance: Math.floor(run.z),
    maxSpeed: Math.floor(run.maxSpeedKmh),
    cleanDistance: Math.floor(run.firstHitZ >= 0 ? run.firstHitZ : run.z),
    nitroUses: run.nitroUses,
    bonusJars: bonus,
  });

  summary.newUnlocks = unlockedNow().filter((x) => !unlockedAtStart.has(x));

  // only the endless rally counts for the high score + online leaderboard
  let isNewBest = false;
  let highScore = state.highScore;
  if (sess.mode === "endless") {
    isNewBest = finalScore > state.highScore;
    highScore = Math.max(finalScore, state.highScore);
    if (isNewBest) safeSet("dreamNexusRallyHighScore", String(highScore));
    if (finalScore > 0) {
      submitScore(state.playerName, finalScore, Math.floor(run.z))
        .then((ok) => ok && set({ scoreSubmitted: true }))
        .catch((err) => console.warn("Could not save score:", err));
    }
  }

  const good = sess.mode === "story" ? summary.success : c ? (summary.position ?? 9) <= 3 : isNewBest;
  if (good) audioManager.playMilestone();
  else audioManager.playGameOver();

  set({
    phase: "gameover",
    summary,
    currentScore: finalScore,
    highScore,
    isNewBest,
    scoreSubmitted: false,
  });

  saveBests({
    distance: Math.floor(run.z),
    jars: run.jars,
    nitroUses: run.nitroUses,
    cleanDistance: Math.floor(run.firstHitZ >= 0 ? run.firstHitZ : run.z),
    maxSpeed: Math.floor(run.maxSpeedKmh),
  });

  if (state.playerName) {
    useAchievements.getState().finishRun(state.playerName, {
      distance: Math.floor(run.z),
      maxSpeed: Math.floor(run.maxSpeedKmh),
      jars: run.jars,
      nitroUses: run.nitroUses,
      cleanDistance: Math.floor(run.firstHitZ >= 0 ? run.firstHitZ : run.z),
      playtime: Math.floor(run.time),
      tunjos: run.tunjos,
      circuitWins: Object.values(useProfile.getState().circuitWins).reduce((a, b) => a + b, 0),
      regions: useProfile.getState().progress.regions.length,
    });
  }
}

/** The order with friends: it keeps changing until everyone is in. */
export function onlineRows(): Standing[] {
  const { summary, playerName } = useRally.getState();
  if (race.settled || !summary?.standings) return race.settled ?? [];
  const time = summary.raceTime ?? 0;
  return standings(playerName, useProfile.getState().driver, time, time, summary.standings.some((s) => s.isPlayer && s.time !== null));
}

/** Everyone is in (or gone): fix the order, give the points and count who beat whom. Once per race. */
export function settleOnline() {
  if (session.mode !== "online" || race.settled || !useRally.getState().summary) return;
  const rows = (race.settled = onlineRows());
  const place = rows.findIndex((s) => s.isPlayer);
  if (rows.length < 2) return; // nobody else ever made it to the start
  room.award(POINTS[place] ?? 0);
  if (!room.nextAt) room.planNext(true); // whoever is still driving after a minute can join later
  const friends = rows.filter((f) => {
    if (f.isPlayer || f.name === BLOCKED || isBlocked(f.name, f.id)) return false;
    const r = race.racers.find((x) => x.id === f.id);
    return !r || !isGone(r); // losing the connection is not losing the race
  });
  if (friends.length) useProfile.getState().recordOnline(place === 0, friends.map((f) => ({ name: f.name, beaten: rows.indexOf(f) > place })));
}

export const MODES: { id: RaceKind; icon: string; title: string; text: string }[] = [
  { id: "race", icon: "🏁", title: tr("Carrera", "Race"), text: tr("Limpia. Gana el más rápido.", "Clean. Fastest wins.") },
  { id: "loco", icon: "🥑", title: tr("Rally Loco", "Crazy Rally"), text: tr("¡Con poderes!", "Items on!") },
  { id: "knockout", icon: "❌", title: tr("Eliminación", "Elimination"), text: tr("El último queda fuera.", "Last place is out.") },
];

/** The room's race begins. Everyone who said they're ready is in it. */
export function onStartMessage(m: Extract<NetMessage, { t: "start" }>) {
  if (!room.begin(m)) return;
  audioManager.unlock();
  const knockout = m.kind === "knockout";
  // elimination ends when one is left; nine laps is far more than anyone gets to drive
  useRally.getState().start({ mode: "online", room: room.code, circuitId: m.circuitId, laps: knockout ? 9 : circuitById(m.circuitId).laps, battle: m.kind !== "race", knockout });
}
export function startRoomRace() {
  const peers = Array.from(room.peers.values());
  const who = peers.filter((p) => p.state === "ready").map((p) => p.id);
  if (who.length < 2 || !who.includes(myId)) return;
  const m = { t: "start" as const, race: Math.random().toString(36).slice(2, 10), by: myId, who, ...pickRace(peers.filter((p) => who.includes(p.id)), room.last) };
  room.send(m);
  onStartMessage(m);
}

export const useRally = create<RallyState>()(
  subscribeWithSelector((set, get) => ({
    phase: "menu",
    runId: 0,
    countdown: 3,
    hud: emptyHud,
    popups: [],
    banner: null,
    summary: null,
    highScore: 0,
    isNewBest: false,
    playerName: "",
    scoreSubmitted: false,
    distance: 0,
    speed: 0,
    currentScore: 0,
    collectiblesCount: 0,
    session: { mode: "endless" },

    start: (s?: Session) => {
      const next = s ?? get().session;
      applySession(next);
      unlockedAtStart = new Set(unlockedNow());
      resetRun(carLoadout.hearts, carLoadout.startShield);
      const c = sessionCircuit();
      look.rich = !!c;
      if (c) {
        const L = lapLength();
        const def = circuitById(c.id);
        resetRace(c.laps, L);
        // time trials stay the same every lap, so times can be compared
        if (next.mode !== "timetrial") race.events = Array.from({ length: c.laps }, (_, i) => lapEventFor(def.biome, i));
        race.jumps = jumpSpots(L, (off) => !!def.setPieces?.some((s) => off >= s.at * L && off < s.at * L + s.length));
        race.knockout = (next.mode === "circuit" || next.mode === "online") && !!next.knockout;
        if (race.knockout && next.mode === "online") paceKnockout(room.who.length);
      }
      else endRaceState();
      ghostRun.z = [];
      ghostRun.lat = [];
      const mine = next.mode === "timetrial" ? savedGhost(next.circuitId) : null;
      ghostRun.rival = next.mode === "timetrial" ? next.rival ?? (mine && { ...mine, name: tr("Tú", "You") }) : null;
      audioManager.setMusicTheme("default");
      audioManager.setMusicRate(1);
      useAchievements.getState().clearLastRun();
      audioManager.playBackgroundMusic();
      audioManager.duckMusic(1);
      set((st) => ({
        session: next,
        phase: "countdown",
        runId: st.runId + 1,
        countdown: 3,
        hud: emptyHud,
        popups: [],
        banner: null,
        summary: null,
        isNewBest: false,
        scoreSubmitted: false,
        distance: 0,
        speed: 0,
        currentScore: 0,
        collectiblesCount: 0,
      }));
      get().syncHud(); // so the right HUD shows from the first frame of the countdown
    },

    startCup: (cupId, cc) => {
      const p = useProfile.getState();
      const c = startCup(cupId, cc, { name: get().playerName || tr("Tú", "You"), driver: p.driver }, RIVALS.map((r, i) => ({ id: `ai${i}`, name: r.name, driver: r.driver })));
      const def = cupCircuit(c)!;
      get().start({ mode: "gp", circuitId: def.id, laps: def.laps, cc, cupId, round: 0 });
    },

    nextCupRound: () => {
      if (!cup || cup.finished) return;
      cup.round++;
      const def = cupCircuit(cup);
      if (!def) return;
      get().start({ mode: "gp", circuitId: def.id, laps: def.laps, cc: cup.cc, cupId: cup.cupId, round: cup.round });
    },

    beginRace: () => {
      if (get().phase === "countdown") set({ phase: "playing" });
    },

    setCountdown: (n) => set({ countdown: n }),

    pause: () => {
      const p = get().phase;
      if (p === "countdown" && get().session.mode === "online" && run.time === 0) return; // everyone starts together
      if (p === "playing" || p === "countdown") {
        audioManager.duckMusic(0.4);
        audioManager.stopEngineSound();
        set({ phase: "paused" });
      }
    },

    resume: () => {
      if (get().phase === "paused") {
        audioManager.duckMusic(1);
        // resume into a short countdown so nobody crashes instantly
        set({ phase: "countdown", countdown: 3 });
      }
    },

    gameOver: () => {
      if (get().phase !== "playing") return;
      endRun(false);
    },

    finishRace: () => {
      if (get().phase !== "playing") return;
      endRun(true);
    },

    restart: () => {
      if (session.mode === "online") room.quit();
      look.rich = false;
      endRaceState();
      audioManager.setMusicRate(1);
      run.timeScale = 1;
      audioManager.setMusicTheme("default");
      audioManager.stopEngineSound();
      audioManager.duckMusic(1);
      audioManager.playBackgroundMusic();
      clearCup();
      set({ phase: "menu", popups: [], banner: null });
    },

    syncHud: () => {
      const bend = race.active ? nextCorner() : { corner: 0, cornerDist: 0 };
      const hud: HudSnapshot = {
        ...bend,
        distance: Math.floor(run.z),
        speed: Math.floor(run.speed * 3.6),
        score: Math.floor(run.score),
        jars: run.jars,
        hearts: run.hearts,
        maxHearts: run.maxHearts,
        mode: session.mode,
        item: run.item,
        battle: isBattle(),
        gear: speedGear(run.z) + 1,
        cupLabel: session.mode === "gp" && cup ? `${cupById(cup.cupId).name.toUpperCase()} · ${cup.round + 1}/${cupById(cup.cupId).circuits.length} · ${cup.cc}cc` : session.mode === "timetrial" ? tr("CONTRARRELOJ", "TIME TRIAL") : "",
        coins: run.coins,
        draft: run.draft,
        itemCount: run.itemCount,
        powered: Math.max(run.star, run.bullet),
        chaseGap: run.chaseGap,
        chaseGoal: run.chaseGoal,
        copAhead: run.copAhead,
        lap: Math.min(race.laps, race.lap + 1),
        laps: race.active ? race.laps : 0,
        position: race.active ? playerPosition(run.z, null) : 1,
        racers: race.active ? race.racers.length + 1 : 1,
        raceTime: run.time,
        lapTime: run.time - race.lapStart,
        flow: run.flow,
        chain: run.chain,
        cut: race.knockout ? Math.max(0, race.cut) : -1,
        ghostGap: ghostRun.rival && run.time > 1 ? run.time - ghostTimeAt(ghostRun.rival, run.z) : null,
        goalLabel: session.mode === "story" ? chapterById(session.chapterId).goal.label : "",
        goalProgress: goalProgress(),
        goalValue: session.mode === "story" ? chapterById(session.chapterId).goal.value : 0,
        limit: session.mode === "story" && chapterById(session.chapterId).stage.kind === "endless" ? (chapterById(session.chapterId).stage as any).limit : 0,
        combo: run.combo,
        multiplier: multiplierFor(run.combo),
        nitro: run.nitro,
        nitroActive: run.nitroTime > 0,
        shield: run.shield,
        offroad: run.offroad,
      };
      set({
        hud,
        distance: hud.distance,
        speed: hud.speed,
        currentScore: hud.score,
        collectiblesCount: hud.jars,
      });
    },

    popup: (text, color = "#FFFFFF", big = false) => {
      const id = ++popupId;
      set((s) => ({ popups: [...s.popups.slice(-5), { id, text, color, big }] }));
      setTimeout(() => {
        set((s) => ({ popups: s.popups.filter((p) => p.id !== id) }));
      }, 1000);
    },

    showBanner: (title, subtitle, kicker) => {
      const id = ++popupId;
      set({ banner: { id, title, subtitle, kicker } });
      setTimeout(() => {
        if (get().banner?.id === id) set({ banner: null });
      }, 2600);
    },

    loadHighScore: () => {
      const saved = safeGet("dreamNexusRallyHighScore");
      set({ highScore: saved ? parseInt(saved, 10) || 0 : 0 });
    },

    setPlayerName: (name: string) => {
      set({ playerName: name });
      safeSet("dreamNexusRallyPlayerName", name);
    },

    restoreSave: (name, highScore) => {
      set({ playerName: name, highScore });
      safeSet("dreamNexusRallyPlayerName", name);
      safeSet("dreamNexusRallyHighScore", String(highScore));
    },

    loadPlayerName: () => {
      const saved = safeGet("dreamNexusRallyPlayerName");
      if (saved) set({ playerName: saved });
    },
  })),
);

export type { BiomeType };
