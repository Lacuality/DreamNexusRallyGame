import { tr } from "../lang";
import { SITE } from "../site";
import { CARS, DRIVERS, PAINTS } from "./garage";
import { ALL_CIRCUITS } from "./circuits";
import { loopData } from "../track";
import { cleanName } from "./words";

/**
 * Time-trial ghosts: a whole race as a position every STEP seconds, packed
 * small enough to travel inside a link ("race my ghost").
 * shortcut: height is not recorded, so a ghost hugs the road over crests; add a third byte if it matters.
 */
export interface Ghost {
  circuitId: string;
  name: string;
  car: string;
  driver: string;
  paint: string;
  time: number; // finish time, seconds
  z: number[];
  lat: number[];
}

const STEP = 0.25;
const KEY = "dreamNexusRallyGhosts";

/** This race: what is being recorded, and the ghost you are chasing. */
export const ghostRun = { z: [] as number[], lat: [] as number[], rival: null as Ghost | null };

/** Called every frame of a time trial; keeps one sample per STEP. */
export function recordGhost(time: number, z: number, lat: number, speed: number) {
  while (ghostRun.z.length * STEP <= time) {
    ghostRun.z.push(Math.max(0, z - speed * (time - ghostRun.z.length * STEP)));
    ghostRun.lat.push(lat);
  }
}

const raceLength = (circuitId: string) => {
  const c = ALL_CIRCUITS.find((x) => x.id === circuitId)!;
  return loopData(c.shape).length * c.laps;
};

/** Where the ghost is at race time t. */
export function ghostAt(g: Ghost, t: number) {
  const i = Math.min(g.z.length - 1, Math.floor(t / STEP));
  const last = i === g.z.length - 1;
  const z1 = last ? raceLength(g.circuitId) : g.z[i + 1];
  const span = last ? Math.max(0.01, g.time - i * STEP) : STEP;
  const k = Math.min(1, (t - i * STEP) / span);
  return { z: g.z[i] + (z1 - g.z[i]) * k, lat: g.lat[i] + ((last ? g.lat[i] : g.lat[i + 1]) - g.lat[i]) * k };
}

/** When the ghost passed track position z. */
export function ghostTimeAt(g: Ghost, z: number) {
  const n = g.z.findIndex((v) => v > z);
  if (n === 0) return 0;
  const i = n < 0 ? g.z.length - 1 : n - 1;
  const z1 = n < 0 ? raceLength(g.circuitId) : g.z[n];
  const t1 = n < 0 ? g.time : n * STEP;
  return i * STEP + (t1 - i * STEP) * Math.min(1, (z - g.z[i]) / Math.max(0.01, z1 - g.z[i]));
}

const toB64 = (b: Uint8Array) => btoa(Array.from(b, (c) => String.fromCharCode(c)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function encodeGhost(g: Ghost) {
  const head = new TextEncoder().encode(JSON.stringify([g.circuitId, g.name, g.car, g.driver, g.paint, Math.round(g.time * 1000)]));
  const body = new Uint8Array(g.z.length * 2);
  let at = 0;
  g.z.forEach((z, i) => {
    const step = Math.max(0, Math.min(255, Math.round((z - at) * 10))); // decimetres since the last sample
    at += step / 10;
    body[i * 2] = step;
    body[i * 2 + 1] = Math.max(0, Math.min(255, Math.round(g.lat[i] * 10) + 128));
  });
  return `${toB64(head)}.${toB64(body)}`;
}

/** Links come from anyone: returns null unless every part makes sense for a track in this game. */
export function decodeGhost(code: string): Ghost | null {
  try {
    if (code.length > 20000) return null;
    const [h, b] = code.split(".");
    const [circuitId, name, car, driver, paint, ms] = JSON.parse(new TextDecoder().decode(fromB64(h)));
    const time = ms / 1000;
    const known = (list: readonly { id: string }[], id: unknown) => list.some((x) => x.id === id);
    if (!known(ALL_CIRCUITS, circuitId) || !known(CARS, car) || !known(DRIVERS, driver) || !known(PAINTS, paint)) return null;
    if (typeof name !== "string" || !Number.isFinite(time)) return null;
    const body = fromB64(b);
    const z: number[] = [], lat: number[] = [];
    let at = 0;
    for (let i = 0; i + 1 < body.length; i += 2) {
      at += body[i] / 10;
      z.push(at);
      lat.push((body[i + 1] - 128) / 10);
    }
    // the samples must cover the whole race and end at the flag
    if (z.length < 20 || Math.abs(z.length * STEP - time) > 1 || Math.abs(raceLength(circuitId) - at) > 60) return null;
    return { circuitId, name: cleanName(name, tr("Un amigo", "A friend")), car, driver, paint, time, z, lat };
  } catch {
    return null;
  }
}

function saved(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

/** Your own best run on this circuit. */
export function savedGhost(circuitId: string) {
  const code = saved()[circuitId];
  return code ? decodeGhost(code) : null;
}

/** Keep this run if it is your fastest recorded one; returns the fastest. */
export function saveGhost(g: Ghost) {
  const best = savedGhost(g.circuitId);
  if (best && best.time <= g.time) return best;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...saved(), [g.circuitId]: encodeGhost(g) }));
  } catch {
    /* ignore */
  }
  return g;
}

/** The challenge in the page address (#reto=…): a ghost, "bad" if the link is broken, null if there is none. */
export function challengeFromUrl(): Ghost | "bad" | null {
  const m = location.hash.match(/^#reto=(.+)$/);
  return m ? decodeGhost(m[1]) ?? "bad" : null;
}

export const challengeUrl = (g: Ghost) => `${SITE}#reto=${encodeGhost(g)}`;

// shared live state: a hot patch would leave two copies running, so reload instead
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
