import { roadCurvature, type BiomeType } from "../track";

/**
 * Laps that change: every lap of a race brings its own event, and the sun goes down on the last one.
 * Decided by the circuit and the lap only, so friends online all get the same race.
 */
export type LapEvent = "none" | "lluvia" | "fiesta" | "derrumbe" | "salto";

export const EVENT_INFO: Record<Exclude<LapEvent, "none">, { title: string; hint: string }> = {
  lluvia: { title: "🌧️ ¡LLUVIA!", hint: "Piso mojado: los derrapes cargan más rápido" },
  fiesta: { title: "🎉 ¡FIESTA!", hint: "Turbos y tarros por toda la pista" },
  derrumbe: { title: "🪨 ¡DERRUMBE!", hint: "Caen rocas: busca el carril libre" },
  salto: { title: "🚀 ¡MEGASALTO!", hint: "NITRO en el aire = pirueta" },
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

/** The sky right now: 0..1 sunset and 0..1 rain (eased by Weather.tsx, read by blendedBiome). */
export const mood = { dusk: 0, rain: 0 };
