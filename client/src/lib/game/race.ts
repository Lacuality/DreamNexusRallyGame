import { lang, tr } from "../lang";
import type { LapEvent } from "./laps";

/**
 * Circuit race state: laps, lap times and the other cars (AI rivals or
 * friends online). The player's own car is `run` (see run.ts).
 */
export interface Racer {
  id: string;
  name: string;
  car: string;
  driver: string;
  paint: string;
  z: number; // total distance driven (all laps)
  lat: number;
  y: number;
  vy?: number; // vertical speed while flying off a crest
  speed: number; // m/s
  skill: number;
  seed: number;
  finishedAt: number | null; // race time (s) when they crossed the line
  remote: boolean; // a friend online
  lastSeen: number; // for remote cars (ms timestamp)
  nitro: number; // seconds of boost left (AI)
  // Rally Loco (items)
  spin: number; // seconds of spin-out left
  slow: number; // seconds slowed by an aguacero
  shield: boolean;
  item: string | null;
  itemCd: number;
  heading?: number; // online friends: which way their car is pointing
  immune?: number; // seconds of immunity after being hit
  tiny?: number; // seconds left shrunk by an apagón
  splat?: number; // seconds left blinded by an arepa (weaving about)
  cheer?: number; // seconds of celebrating left
  throwT?: number; // seconds left of the throwing gesture
  flow?: number; // AI: super meter 0..1
  giant?: number; // seconds left as a giant
  star?: number; // seconds of Panela Power / Chiva Express left (untouchable and fast)
}

export const race = {
  active: false,
  laps: 3,
  length: 1000,
  lap: 0, // laps completed by the player
  lapStart: 0,
  lapTimes: [] as number[],
  racers: [] as Racer[],
  finishedAt: null as number | null,
  events: [] as LapEvent[], // what each lap brings (empty in time trials)
  jumps: [] as number[], // where the mega ramps stand along the lap (m)
  knockout: false, // elimination: whoever is last when `cut` runs out is gone
  cut: 0,
  out: [] as Racer[], // eliminated, first one first
  gap: 11, // seconds between eliminations
  outAt: null as number | null, // how many were out before you were
  settled: null as Standing[] | null, // online: the final order, once nobody is left to wait for
};

export const FIRST_CUT = 18; // seconds
export const NEXT_CUT = 11;

export function resetRace(laps: number, length: number) {
  race.active = true;
  race.laps = laps;
  race.length = length;
  race.lap = 0;
  race.lapStart = 0;
  race.lapTimes = [];
  race.racers = [];
  race.finishedAt = null;
  race.events = [];
  race.jumps = [];
  race.knockout = false;
  race.cut = FIRST_CUT;
  race.out = [];
  race.gap = NEXT_CUT;
  race.outAt = null;
  race.settled = null;
}

export const GONE_MS = 6000; // a friend we haven't heard from for this long has lost the connection
export const isGone = (r: Racer) => r.remote && r.finishedAt === null && Date.now() - r.lastSeen > GONE_MS;

/**
 * How old a friend's position is, by the race clocks (the same ones that decide the result).
 * shortcut: clocks more than half a second apart (slow start, a pause) can't be compared, send real start times if that matters.
 */
export function posAge(mine: number, theirs: number | undefined) {
  const d = mine - (theirs ?? NaN);
  return Math.abs(d) < 0.5 ? d : 0;
}

/** Elimination with friends: a small group gets more time, so two players don't just race for 18 seconds. */
export function paceKnockout(players: number) {
  race.gap = Math.max(NEXT_CUT, Math.round(50 / Math.max(1, players - 1)));
  race.cut = race.gap + FIRST_CUT - NEXT_CUT;
}

/**
 * Elimination with friends: one game keeps the clock and says who is out: the first by id
 * who is still in and has been heard from.
 */
export function referee(me: string, now: number) {
  return [me, ...race.racers.filter((r) => now - r.lastSeen < 3000).map((r) => r.id)].sort()[0];
}

export function endRaceState() {
  race.active = false;
  race.racers = [];
}

/** Player's current position (1 = leading). */
export function playerPosition(playerZ: number, playerFinishedAt: number | null) {
  let pos = 1;
  for (const r of race.racers) {
    if (r.finishedAt !== null) {
      if (playerFinishedAt === null || r.finishedAt < playerFinishedAt) pos++;
    } else if (playerFinishedAt === null && r.z > playerZ) pos++;
  }
  return pos;
}

export interface Standing {
  id: string; // "me" or the racer id
  name: string;
  time: number | null; // finish time, null = did not finish
  isPlayer: boolean;
  driver: string;
}

/** Final order. Cars still racing get a projected time. */
export function standings(playerName: string, playerDriver: string, playerTime: number, now: number, playerFinished = true): Standing[] {
  if (race.knockout) {
    // no finish line: survivors by distance, then the eliminated, last one out first
    const row = (r: Racer): Standing => ({ id: r.id, name: r.name, time: null, isPlayer: false, driver: r.driver });
    const me: Standing = { id: "me", name: playerName || tr("Tú", "You"), time: playerFinished ? playerTime : null, isPlayer: true, driver: playerDriver };
    const mine = race.outAt ?? race.out.length; // online you keep watching: those who went after you rank above you
    return [...[...race.racers].sort((a, b) => b.z - a.z), ...race.out.slice(mine).reverse()].map(row).concat(me, race.out.slice(0, mine).reverse().map(row));
  }
  const total = race.laps * race.length;
  const rows: (Standing & { sortKey: number })[] = [
    // a player who didn't finish is classified last, with no time
    { id: "me", name: playerName || tr("Tú", "You"), time: playerFinished ? playerTime : null, isPlayer: true, driver: playerDriver, sortKey: playerFinished ? playerTime : 1e12 },
  ];
  for (const r of race.racers) {
    if (r.finishedAt !== null) rows.push({ id: r.id, name: r.name, time: r.finishedAt, isPlayer: false, driver: r.driver, sortKey: r.finishedAt });
    else {
      const left = Math.max(0, total - r.z);
      const eta = now + left / Math.max(10, r.speed || 30);
      rows.push({ id: r.id, name: r.name, time: r.remote ? null : eta, isPlayer: false, driver: r.driver, sortKey: r.remote ? 1e9 - r.z : eta });
    }
  }
  return rows.sort((a, b) => a.sortKey - b.sortKey).map(({ sortKey, ...s }) => s);
}

export function formatTime(t: number) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(2)}`;
}

export function ordinal(n: number) {
  if (lang === "es") return `${n}º`;
  return n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`;
}
