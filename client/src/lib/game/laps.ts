import { tr } from "../lang";
import { hash, lanes, roadCurvature, roadHalf, type BiomeType } from "../track";
import type { Circuit } from "./circuits";

/**
 * Laps that change: every lap of a race brings its own event, and the sun goes down on the last one.
 * Decided by the circuit and the lap only, so friends online all get the same race.
 */
export type LapEvent = "none" | "lluvia" | "fiesta" | "derrumbe" | "salto";

export const EVENT_INFO: Record<Exclude<LapEvent, "none">, { title: string; hint: string }> = {
  lluvia: { title: tr("🌧️ ¡LLUVIA!", "🌧️ RAIN!"), hint: tr("Piso mojado: los derrapes cargan más rápido", "Wet road: drifts charge faster") },
  fiesta: { title: tr("🎉 ¡FIESTA!", "🎉 PARTY!"), hint: tr("Turbos y tarros por toda la pista", "Turbos and jars all over the track") },
  derrumbe: { title: tr("🪨 ¡DERRUMBE!", "🪨 ROCKSLIDE!"), hint: tr("Caen rocas: busca el carril libre", "Falling rocks: find the free lane") },
  salto: { title: tr("🚀 ¡MEGASALTO!", "🚀 MEGA JUMP!"), hint: tr("Toma la rampa y pulsa NITRO en el aire", "Take the ramp and hit NITRO in the air") },
};

const PLAN: Partial<Record<BiomeType, LapEvent[]>> = {
  andes_highland: ["lluvia", "salto"],
  pueblo: ["fiesta", "lluvia"],
  tatacoa: ["derrumbe", "salto"],
  cartagena: ["lluvia", "fiesta"],
  cali: ["salto", "fiesta"],
  comuna_13: ["derrumbe", "salto"],
};

export function lapEventFor(biome: BiomeType, lap: number): LapEvent {
  const plan = PLAN[biome] ?? ["fiesta", "salto"];
  return lap === 0 ? "none" : plan[(lap - 1) % plan.length];
}

/** Where the mega ramps go: up to two spots where the road stays straight for the whole flight. */
export function jumpSpots(L: number, blocked: (off: number) => boolean): number[] {
  const all: { off: number; bend: number }[] = [];
  for (let off = 160; off < L - 160; off += 10) {
    let bend = 0;
    let free = true;
    for (let d = -20; d <= 90; d += 5) {
      bend = Math.max(bend, Math.abs(roadCurvature(off + d)));
      if (blocked(off + d)) free = false;
    }
    if (free) all.push({ off, bend });
  }
  all.sort((a, b) => a.bend - b.bend);
  const second = all.find((s) => s.bend < 0.006 && Math.abs(s.off - all[0].off) > 220);
  return [all[0], second].filter((s) => !!s).map((s) => s.off);
}

/** The fast way round: hug the inside of every bend (+ = left, same side as a left bend). */
export function racingLine(z: number) {
  const edge = roadHalf() - 2.6;
  const k = (roadCurvature(z - 8) + roadCurvature(z) + roadCurvature(z + 8)) / 3;
  return Math.max(-edge, Math.min(edge, k * 450));
}

export interface Bend {
  from: number;
  to: number;
  side: number; // +1 left, -1 right
  peak: number; // sharpest curvature
}

/** The real corners of the lap, in order. */
export function bends(L: number): Bend[] {
  const out: Bend[] = [];
  let cur: Bend | null = null;
  for (let off = 0; off < L; off += 2) {
    const k = roadCurvature(off);
    const side = Math.abs(k) > 0.009 ? Math.sign(k) : 0;
    if (cur && side === cur.side) {
      cur.to = off;
      cur.peak = Math.max(cur.peak, Math.abs(k));
    } else if (side) {
      if (cur) out.push(cur);
      cur = { from: off, to: off, side, peak: Math.abs(k) };
    } else if (cur && off - cur.to > 12) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out.filter((b) => b.to - b.from >= 24);
}

/** Where the rows of surprise boxes stand (lap fraction): clear of the ramps and of anything on the straights. */
export const BOX_ROWS = [0.22, 0.42, 0.62, 0.9];

/** The mega ramp fills one lane only: jump it or drive past. */
export const rampLat = (i: number) => (i % 2 ? -4.5 : 4.5);

export interface LapItem {
  off: number;
  kind: string;
  lat: number;
}

/**
 * What stands on the road for a lap with this event (deterministic, so online races match).
 * Corners: jars on the inside line, and a speed pad on the way out of the two sharpest.
 * Straights: one thing at a time, always in plain sight.
 */
export function circuitLayout(L: number, event: LapEvent, biome: BiomeType, jumps: number[], setPieces: Circuit["setPieces"] = []): LapItem[] {
  const items: LapItem[] = [];
  const corners = bends(L);
  const inPiece = (off: number) => setPieces.some((s) => off >= s.at * L - 10 && off < s.at * L + s.length);
  const nearBox = (off: number) => BOX_ROWS.some((f) => Math.abs(off - f * L) < 14);
  const nearJump = (off: number) => event === "salto" && jumps.some((j) => off > j - 50 && off < j + 90);

  for (const b of corners) {
    const mid = (b.from + b.to) / 2;
    if (!nearJump(mid)) items.push({ off: mid - 8, kind: "line", lat: 0 });
  }
  const exits = corners.filter((b) => b.to + 8 < L - 20 && !inPiece(b.to + 8) && !nearJump(b.to + 8));
  for (const b of [...exits].sort((x, y) => y.peak - x.peak).slice(0, 2)) items.push({ off: b.to + 8, kind: "boost", lat: b.side * 4.2 });

  const hazard = biome === "tatacoa" ? "rock" : biome === "comuna_13" ? "chicane" : biome === "pueblo" ? "sacks" : "puddle";
  let i = 0;
  let free = 90; // the grid stays clean
  for (const next of [...corners, { from: L - 40, to: L }]) {
    for (let off = free; off < next.from - 25; off += 65) {
      const n = i++;
      if (inPiece(off) || nearJump(off) || nearBox(off)) continue;
      const lat = lanes()[Math.floor(hash(n * 5.3 + 1) * 3)];
      const clear = off < 200;
      if (event === "fiesta") items.push({ off, kind: n % 3 === 1 ? "boostLine" : "jarWall", lat });
      else if (event === "derrumbe" && !clear && n % 2 === 0) items.push({ off, kind: "slide", lat });
      else if (!clear && n % 2 === 1) items.push({ off, kind: hash(n * 7.9) < 0.4 ? "animal" : hazard, lat });
      else items.push({ off, kind: "jars", lat });
      if (event === "lluvia" && !clear && !nearBox(off + 28)) items.push({ off: off + 28, kind: "puddle", lat: lanes()[(n + 1) % 3] });
    }
    free = Math.max(free, next.to + 30);
  }

  if (event === "salto") jumps.forEach((off, n) => items.push({ off, kind: "ramp", lat: rampLat(n) }));
  for (const sp of setPieces) {
    const start = Math.round(sp.at * L);
    for (let k = 20; k < sp.length - 20; k += 35) items.push({ off: start + k, kind: "line", lat: 0 });
  }
  return items.sort((a, b) => a.off - b.off);
}

/** The sky right now: 0..1 sunset and 0..1 rain (eased by Weather.tsx, read by blendedBiome). */
export const mood = { dusk: 0, rain: 0 };
