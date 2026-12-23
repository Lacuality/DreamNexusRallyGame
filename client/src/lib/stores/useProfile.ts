import { create } from "zustand";
import type { BiomeType } from "../track";
import { cleanPhrase } from "../game/taunts";
import {
  CARS,
  DRIVERS,
  PAINTS,
  carById,
  isUnlocked,
  type CarId,
  type DriverId,
  type PaintId,
  type Progress,
} from "../game/garage";

/**
 * The player's garage and progress, saved on this device; lib/cloud.ts keeps the online copy.
 */
export interface ProfileData {
  wallet: number; // arequipe jars to spend
  totalJarsEver: number;
  ownedCars: CarId[];
  car: CarId;
  driver: DriverId;
  paint: PaintId;
  avatar: string; // profile picture ("" = your driver)
  phrase: string; // what you say on the podium ("" = a random line)
  progress: Omit<Progress, "onlineAchievements" | "trophies">;
  story: Record<string, number>; // chapter id -> stars (0..3)
  bestLaps: Record<string, number>; // circuit id -> seconds
  circuitWins: Record<string, number>;
  trophies: Record<string, "gold" | "silver" | "bronze">; // `${cupId}:${cc}`
  bestTimes: Record<string, number>; // circuit id -> full race seconds (time trial)
  online: { races: number; wins: number; rivals: Record<string, { won: number; lost: number }> }; // against friends, by name
}

const KEY = "dreamNexusRallyProfile";

const fresh = (): ProfileData => ({
  wallet: 0,
  totalJarsEver: 0,
  ownedCars: ["rally7"],
  car: "rally7",
  driver: "chiguiro",
  paint: "dn",
  avatar: "",
  phrase: "",
  progress: {
    games: 0,
    bestRunJars: 0,
    maxSpeed: 0,
    bestCleanDistance: 0,
    bestDistance: 0,
    bestNitroUses: 0,
    storyComplete: false,
    regions: ["coffee_hills"],
  },
  story: {},
  bestLaps: {},
  circuitWins: {},
  trophies: {},
  bestTimes: {},
  online: { races: 0, wins: 0, rivals: {} },
});

/** A saved profile from this device or from online: anything missing or of the wrong type gets its start value. */
export function cleanProfile(d: any): ProfileData {
  const base = fresh();
  const fit = <T extends object>(start: T, from: any): T => {
    const out: any = { ...start };
    for (const k of Object.keys(start)) {
      const v = from?.[k];
      const s = out[k];
      if (v !== undefined && v !== null && typeof v === typeof s && Array.isArray(v) === Array.isArray(s)) out[k] = v;
    }
    return out;
  };
  const p = fit(base, d);
  return { ...p, phrase: cleanPhrase(p.phrase), progress: fit(base.progress, p.progress), online: fit(base.online, p.online) };
}

export function profileData(s: ProfileData): ProfileData {
  return {
    wallet: s.wallet,
    totalJarsEver: s.totalJarsEver,
    ownedCars: s.ownedCars,
    car: s.car,
    driver: s.driver,
    paint: s.paint,
    avatar: s.avatar,
    phrase: s.phrase,
    progress: s.progress,
    story: s.story,
    bestLaps: s.bestLaps,
    circuitWins: s.circuitWins,
    trophies: s.trophies,
    bestTimes: s.bestTimes,
    online: s.online,
  };
}

function load(): ProfileData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      // saves from before you could pick a driver first: the bunny was only the default
      if (d.phrase === undefined && d.driver === "pixel") d.driver = fresh().driver;
      return cleanProfile(d);
    }
  } catch {
    /* ignore */
  }
  return fresh();
}

export interface RunResult {
  jars: number;
  distance: number;
  maxSpeed: number;
  cleanDistance: number;
  nitroUses: number;
  bonusJars?: number; // rewards (circuit placing, story)
}

interface ProfileState extends ProfileData {
  onlineAchievements: string[];
  setOnlineAchievements: (names: string[]) => void;
  progressNow: () => Progress;
  recordRun: (r: RunResult) => number; // returns jars added to wallet
  visitRegion: (b: BiomeType) => boolean; // true if new
  buyCar: (id: CarId) => boolean;
  select: (p: Partial<Pick<ProfileData, "car" | "driver" | "paint">>) => void;
  setPhrase: (text: string) => void;
  setAvatar: (avatar: string) => void;
  setStoryStars: (chapter: string, stars: number, isFinal: boolean) => void;
  recordLap: (circuit: string, seconds: number) => boolean; // true if new best
  recordWin: (circuit: string) => void;
  recordTrophy: (key: string, trophy: "gold" | "silver" | "bronze") => void;
  recordTime: (circuit: string, seconds: number) => boolean;
  recordOnline: (won: boolean, friends: { name: string; beaten: boolean }[]) => void;
  restore: (d: ProfileData) => void; // the online copy
}

export const useProfile = create<ProfileState>((set, get) => {
  const save = () => {
    const s = get();
    const data = profileData(s);
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* ignore */
    }
  };

  return {
    ...load(),
    onlineAchievements: [],

    setOnlineAchievements: (names) => set({ onlineAchievements: names }),

    progressNow: () => ({ ...get().progress, onlineAchievements: get().onlineAchievements, trophies: get().trophies }),

    recordRun: (r) => {
      const s = get();
      const p = s.progress;
      const added = r.jars + (r.bonusJars || 0);
      set({
        wallet: s.wallet + added,
        totalJarsEver: s.totalJarsEver + r.jars,
        progress: {
          ...p,
          games: p.games + 1,
          bestRunJars: Math.max(p.bestRunJars, r.jars),
          maxSpeed: Math.max(p.maxSpeed, r.maxSpeed),
          bestCleanDistance: Math.max(p.bestCleanDistance, r.cleanDistance),
          bestDistance: Math.max(p.bestDistance, r.distance),
          bestNitroUses: Math.max(p.bestNitroUses, r.nitroUses),
        },
      });
      save();
      return added;
    },

    visitRegion: (b) => {
      const p = get().progress;
      if (p.regions.includes(b)) return false;
      set({ progress: { ...p, regions: [...p.regions, b] } });
      save();
      return true;
    },

    buyCar: (id) => {
      const s = get();
      const car = carById(id);
      if (s.ownedCars.includes(id) || s.wallet < car.price) return false;
      set({ wallet: s.wallet - car.price, ownedCars: [...s.ownedCars, id], car: id });
      save();
      return true;
    },

    select: (p) => {
      const s = get();
      const prog = s.progressNow();
      const next: Partial<ProfileData> = {};
      if (p.car && s.ownedCars.includes(p.car)) next.car = p.car;
      if (p.driver) {
        const d = DRIVERS.find((x) => x.id === p.driver);
        if (d && isUnlocked(d.unlock, prog)) next.driver = p.driver;
      }
      if (p.paint) {
        const pt = PAINTS.find((x) => x.id === p.paint);
        if (pt && isUnlocked(pt.unlock, prog)) next.paint = p.paint;
      }
      set(next);
      save();
    },

    recordOnline: (won, friends) => {
      const o = get().online;
      const rivals = { ...o.rivals };
      for (const f of friends) {
        const name = f.name.trim().slice(0, 20);
        if (!name) continue;
        const r = rivals[name] ?? { won: 0, lost: 0 };
        rivals[name] = f.beaten ? { ...r, won: r.won + 1 } : { ...r, lost: r.lost + 1 };
      }
      // keep the 50 you race most, so the save stays small
      const kept = Object.entries(rivals).sort((a, b) => b[1].won + b[1].lost - a[1].won - a[1].lost).slice(0, 50);
      set({ online: { races: o.races + 1, wins: o.wins + (won ? 1 : 0), rivals: Object.fromEntries(kept) } });
      save();
    },

    restore: (d) => {
      set(d);
      save();
    },

    setAvatar: (avatar) => {
      set({ avatar });
      save();
    },

    setPhrase: (text) => {
      set({ phrase: cleanPhrase(text) });
      save();
    },

    setStoryStars: (chapter, stars, isFinal) => {
      const s = get();
      const best = Math.max(s.story[chapter] || 0, stars);
      set({
        story: { ...s.story, [chapter]: best },
        progress: isFinal && stars > 0 ? { ...s.progress, storyComplete: true } : s.progress,
      });
      save();
    },

    recordLap: (circuit, seconds) => {
      const s = get();
      const prev = s.bestLaps[circuit];
      if (prev && prev <= seconds) return false;
      set({ bestLaps: { ...s.bestLaps, [circuit]: seconds } });
      save();
      return true;
    },

    recordTrophy: (key, trophy) => {
      const s = get();
      const rank = { gold: 3, silver: 2, bronze: 1 } as const;
      const prev = s.trophies[key];
      if (prev && rank[prev] >= rank[trophy]) return;
      set({ trophies: { ...s.trophies, [key]: trophy } });
      save();
    },

    recordTime: (circuit, seconds) => {
      const s = get();
      const prev = s.bestTimes[circuit];
      if (prev && prev <= seconds) return false;
      set({ bestTimes: { ...s.bestTimes, [circuit]: seconds } });
      save();
      return true;
    },

    recordWin: (circuit) => {
      const s = get();
      set({ circuitWins: { ...s.circuitWins, [circuit]: (s.circuitWins[circuit] || 0) + 1 } });
      save();
    },
  };
});

export const ALL_CARS = CARS;
