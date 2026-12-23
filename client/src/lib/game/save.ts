import type { ProfileData } from "../stores/useProfile";

/** Everything that goes online: the profile plus the name and the Rally Infinito record. */
export interface Save {
  name: string;
  highScore: number;
  profile: ProfileData;
}

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32, without I O 0 1 that people mix up

export function makePlayerCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => LETTERS[b % 32]).join("");
}
/** What someone typed or pasted -> the bare code, or null if it can't be one. */
export function readPlayerCode(text: string) {
  const c = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-HJ-NP-Z2-9]{12}$/.test(c) ? c : null;
}
export const showPlayerCode = (c: string) => c.replace(/(.{4})(?=.)/g, "$1-");

const best = <T extends number>(a: Record<string, T>, b: Record<string, T>, pick: (x: number, y: number) => number) => {
  const out = { ...a };
  for (const k of Object.keys(b)) out[k] = (k in out ? pick(out[k], b[k]) : b[k]) as T;
  return out;
};
const RANK = { bronze: 1, silver: 2, gold: 3 };

/**
 * Two devices moved on separately: keep the best of both, so nothing anyone earned disappears.
 * `main` decides the things with only one answer (name, chosen kart...).
 * shortcut: totals take the higher side instead of adding up, move to per-race rows if that matters.
 */
export function mergeSaves(main: Save, other: Save): Save {
  const a = main.profile;
  const b = other.profile;
  const p = a.progress;
  const q = b.progress;
  const trophies = { ...a.trophies };
  for (const [k, t] of Object.entries(b.trophies)) if (!trophies[k] || RANK[t] > RANK[trophies[k]]) trophies[k] = t;
  const rivals = { ...a.online.rivals };
  for (const [k, r] of Object.entries(b.online.rivals)) {
    const mine = rivals[k];
    rivals[k] = mine ? { won: Math.max(mine.won, r.won), lost: Math.max(mine.lost, r.lost) } : r;
  }
  return {
    name: main.name || other.name,
    highScore: Math.max(main.highScore, other.highScore),
    profile: {
      ...a,
      avatar: a.avatar || b.avatar,
      phrase: a.phrase || b.phrase,
      wallet: q.games > p.games ? b.wallet : a.wallet, // the one that kept playing
      totalJarsEver: Math.max(a.totalJarsEver, b.totalJarsEver),
      ownedCars: Array.from(new Set([...a.ownedCars, ...b.ownedCars])),
      progress: {
        games: Math.max(p.games, q.games),
        bestRunJars: Math.max(p.bestRunJars, q.bestRunJars),
        maxSpeed: Math.max(p.maxSpeed, q.maxSpeed),
        bestCleanDistance: Math.max(p.bestCleanDistance, q.bestCleanDistance),
        bestDistance: Math.max(p.bestDistance, q.bestDistance),
        bestNitroUses: Math.max(p.bestNitroUses, q.bestNitroUses),
        storyComplete: p.storyComplete || q.storyComplete,
        regions: Array.from(new Set([...p.regions, ...q.regions])),
      },
      story: best(a.story, b.story, Math.max),
      bestLaps: best(a.bestLaps, b.bestLaps, Math.min),
      bestTimes: best(a.bestTimes, b.bestTimes, Math.min),
      circuitWins: best(a.circuitWins, b.circuitWins, Math.max),
      trophies,
      online: { races: Math.max(a.online.races, b.online.races), wins: Math.max(a.online.wins, b.online.wins), rivals },
    },
  };
}
