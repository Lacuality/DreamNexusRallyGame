import { tr } from "../lang";
import { create } from "zustand";
import { biomeAt, type BiomeType } from "@/lib/track";
import { mood } from "@/lib/game/laps";
import { look } from "@/lib/game/toon";

export type { BiomeType };

export function lerpColor(color1: string, color2: string, t: number): string {
  const c1 = parseInt(color1.replace("#", ""), 16);
  const c2 = parseInt(color2.replace("#", ""), 16);
  const r = Math.round(((c1 >> 16) & 255) + ((((c2 >> 16) & 255) - ((c1 >> 16) & 255)) * t));
  const g = Math.round(((c1 >> 8) & 255) + ((((c2 >> 8) & 255) - ((c1 >> 8) & 255)) * t));
  const b = Math.round((c1 & 255) + (((c2 & 255) - (c1 & 255)) * t));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

export function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface BiomeConfig {
  name: string;
  subtitle: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunIntensity: number;
  sunColor: string;
  ambientIntensity: number;
  terrainColor: string;
  shoulderColor: string;
  mountainColor: string;
}

export const BIOME_CONFIGS: Record<BiomeType, BiomeConfig> = {
  coffee_hills: {
    name: tr("Colinas del Café", "Coffee Hills"),
    subtitle: tr("Eje Cafetero", "Colombia's Coffee Triangle"),
    skyTop: "#2f8fee",
    skyHorizon: "#bfe6f5",
    fogColor: "#bfe6f5",
    fogNear: 60,
    fogFar: 230,
    sunIntensity: 1.6,
    sunColor: "#fff3d6",
    ambientIntensity: 0.55,
    terrainColor: "#58b83e",
    shoulderColor: "#9b7a4a",
    mountainColor: "#3f7f5a",
  },
  andes_highland: {
    name: tr("Altiplano Andino", "Andes Highland"),
    subtitle: tr("Páramo de los Frailejones", "Páramo of the Frailejones"),
    skyTop: "#3f86e0",
    skyHorizon: "#cfe9fb",
    fogColor: "#cfe9fb",
    fogNear: 45,
    fogFar: 190,
    sunIntensity: 1.3,
    sunColor: "#eef4ff",
    ambientIntensity: 0.6,
    terrainColor: "#7fb24c",
    shoulderColor: "#8a8274",
    mountainColor: "#5f7fb0",
  },
  pueblo: {
    name: tr("Pueblo", "Painted Village"),
    subtitle: tr("Pueblo de colores en la montaña", "Colorful mountain village"),
    skyTop: "#f47a3c",
    skyHorizon: "#ffd9a8",
    fogColor: "#ffd9a8",
    fogNear: 55,
    fogFar: 220,
    sunIntensity: 1.5,
    sunColor: "#ffd2a0",
    ambientIntensity: 0.6,
    terrainColor: "#93b032",
    shoulderColor: "#b0703f",
    mountainColor: "#9a6a5a",
  },
  ciudad_perdida: {
    name: tr("Ciudad Perdida", "Lost City"),
    subtitle: "Teyuna · Sierra Nevada de Santa Marta",
    skyTop: "#3fb0a8",
    skyHorizon: "#cfe3d6",
    fogColor: "#c4dccd",
    fogNear: 30,
    fogFar: 150,
    sunIntensity: 1.15,
    sunColor: "#fff6dc",
    ambientIntensity: 0.7,
    terrainColor: "#2f9a3e",
    shoulderColor: "#6b5a3e",
    mountainColor: "#2e6a45",
  },
  comuna_13: {
    name: "Comuna 13",
    subtitle: tr("Medellín de noche · graffiti & neon", "Medellín by night · graffiti & neon"),
    skyTop: "#140a2e",
    skyHorizon: "#ff4f9a",
    fogColor: "#3b1c55",
    fogNear: 45,
    fogFar: 190,
    sunIntensity: 0.6,
    sunColor: "#ff9ad0",
    ambientIntensity: 0.5,
    terrainColor: "#3d2f66",
    shoulderColor: "#4a3d5e",
    mountainColor: "#2a1840",
  },
  tatacoa: {
    name: tr("Desierto de la Tatacoa", "Tatacoa Desert"),
    subtitle: tr("Huila · cañones rojos y cielo estrellado", "Huila · red canyons & starry skies"),
    skyTop: "#2a78e6",
    skyHorizon: "#f6d7a7",
    fogColor: "#f0cfa0",
    fogNear: 70,
    fogFar: 260,
    sunIntensity: 1.8,
    sunColor: "#fff0d0",
    ambientIntensity: 0.55,
    terrainColor: "#dd7f44",
    shoulderColor: "#a85a35",
    mountainColor: "#9c4a2e",
  },
  cali: {
    name: "Cali",
    subtitle: tr("Valle del Cauca · capital mundial de la salsa", "Valle del Cauca · world capital of salsa"),
    skyTop: "#5a55d6",
    skyHorizon: "#ffb36b",
    fogColor: "#f4b27e",
    fogNear: 60,
    fogFar: 230,
    sunIntensity: 1.5,
    sunColor: "#ffd9a0",
    ambientIntensity: 0.6,
    terrainColor: "#62b23a",
    shoulderColor: "#8a6a3a",
    mountainColor: "#3d6a5a",
  },
  cartagena: {
    name: "Cartagena de Indias",
    subtitle: tr("Bolívar · ciudad amurallada del Caribe", "Bolívar · walled city on the Caribbean"),
    skyTop: "#1596ee",
    skyHorizon: "#bfefff",
    fogColor: "#c6f0ff",
    fogNear: 70,
    fogFar: 250,
    sunIntensity: 1.7,
    sunColor: "#fff3d0",
    ambientIntensity: 0.6,
    terrainColor: "#ecd58a",
    shoulderColor: "#c9b48a",
    mountainColor: "#5a9a8a",
  },
};

/** New-look skies: Guatapé gets a clear morning over the reservoir, Medellín a moonlit blue night. */
const RICH: Partial<Record<BiomeType, BiomeConfig>> = {
  pueblo: { ...BIOME_CONFIGS.pueblo, skyTop: "#2b86e2", skyHorizon: "#d8eefa", fogColor: "#cfe6ee", fogNear: 70, fogFar: 250, sunIntensity: 1.65, sunColor: "#fff0d2" },
  andes_highland: { ...BIOME_CONFIGS.andes_highland, fogNear: 65, fogFar: 240, sunIntensity: 1.6, sunColor: "#fff6e6" },
  comuna_13: { ...BIOME_CONFIGS.comuna_13, skyTop: "#0c1340", skyHorizon: "#8a4aa8", fogColor: "#3a2f68", fogNear: 70, fogFar: 250, sunIntensity: 1, sunColor: "#b4c2ff", terrainColor: "#6a72a8" },
};

interface BiomeState {
  currentBiome: BiomeType;
  previousBiome: BiomeType | null;
  transitionProgress: number;
  isTransitioning: boolean;

  updateDistance: (distance: number) => void;
  updateTransition: (delta: number) => void;
  reset: (start?: BiomeType) => void;
  getCurrentConfig: () => BiomeConfig;
  getPreviousConfig: () => BiomeConfig | null;
}

const TRANSITION_DURATION = 2.5; // seconds

export const useBiome = create<BiomeState>((set, get) => ({
  currentBiome: "coffee_hills",
  previousBiome: null,
  transitionProgress: 1.0,
  isTransitioning: false,

  updateDistance: (distance: number) => {
    const state = get();
    const newBiome = biomeAt(distance);
    if (newBiome !== state.currentBiome) {
      set({
        previousBiome: state.currentBiome,
        currentBiome: newBiome,
        transitionProgress: 0.0,
        isTransitioning: true,
      });
    }
  },

  updateTransition: (delta: number) => {
    const state = get();
    if (!state.isTransitioning) return;
    const p = Math.min(1.0, state.transitionProgress + delta / TRANSITION_DURATION);
    if (p >= 1.0) set({ transitionProgress: 1, isTransitioning: false, previousBiome: null });
    else set({ transitionProgress: p });
  },

  reset: (start: BiomeType = "coffee_hills") =>
    set({ currentBiome: start, previousBiome: null, transitionProgress: 1, isTransitioning: false }),

  getCurrentConfig: () => BIOME_CONFIGS[get().currentBiome],

  getPreviousConfig: () => {
    const prev = get().previousBiome;
    return prev ? BIOME_CONFIGS[prev] : null;
  },
}));

/** Blended config for the current moment of a biome transition. */
/** The region's colours with the race's weather and sunset painted over them. */
export function blendedBiome(): BiomeConfig {
  const b = regionColors();
  // Comuna 13 is night already
  const dusk = Math.round((useBiome.getState().currentBiome === "comuna_13" ? 0 : mood.dusk) * 50) / 50;
  const rain = Math.round(mood.rain * 50) / 50;
  if (!dusk && !rain) return b;
  if (moodCache && moodCache.b === b && moodCache.dusk === dusk && moodCache.rain === rain) return moodCache.out;
  const c = (from: string, wet: string, sunset: string) => lerpColor(lerpColor(from, wet, rain * 0.95), sunset, dusk * 0.85);
  const out = {
    ...b,
    skyTop: c(b.skyTop, "#56687c", "#2a1a5e"),
    skyHorizon: c(b.skyHorizon, "#a3b4c2", "#ff7f4d"),
    fogColor: c(b.fogColor, "#a3b4c2", "#b5597a"),
    sunColor: c(b.sunColor, "#cfdcec", "#ff9a5e"),
    sunIntensity: b.sunIntensity * (1 - rain * 0.5) * (1 - dusk * 0.35),
    ambientIntensity: b.ambientIntensity * (1 - dusk * 0.2),
  };
  moodCache = { b, dusk, rain, out };
  return out;
}
let moodCache: { b: BiomeConfig; dusk: number; rain: number; out: BiomeConfig } | null = null;

function regionColors(): BiomeConfig {
  const s = useBiome.getState();
  const cur = (look.rich && RICH[s.currentBiome]) || BIOME_CONFIGS[s.currentBiome];
  const prev = s.previousBiome ? BIOME_CONFIGS[s.previousBiome] : null;
  if (!prev || !s.isTransitioning) return cur;
  const t = s.transitionProgress;
  return {
    ...cur,
    skyTop: lerpColor(prev.skyTop, cur.skyTop, t),
    skyHorizon: lerpColor(prev.skyHorizon, cur.skyHorizon, t),
    fogColor: lerpColor(prev.fogColor, cur.fogColor, t),
    fogNear: lerpNumber(prev.fogNear, cur.fogNear, t),
    fogFar: lerpNumber(prev.fogFar, cur.fogFar, t),
    sunIntensity: lerpNumber(prev.sunIntensity, cur.sunIntensity, t),
    sunColor: lerpColor(prev.sunColor, cur.sunColor, t),
    ambientIntensity: lerpNumber(prev.ambientIntensity, cur.ambientIntensity, t),
    terrainColor: lerpColor(prev.terrainColor, cur.terrainColor, t),
    shoulderColor: lerpColor(prev.shoulderColor, cur.shoulderColor, t),
    mountainColor: lerpColor(prev.mountainColor, cur.mountainColor, t),
  };
}
