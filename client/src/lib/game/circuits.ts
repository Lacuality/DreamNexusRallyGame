import { tr } from "../lang";
import type { BiomeType, CircuitShape } from "../track";

/** Closed-loop race tracks around Colombia. */
export interface Circuit {
  id: string;
  name: string;
  place: string;
  biome: BiomeType;
  laps: number;
  shape: CircuitShape;
  blurb: string;
  night?: boolean;
  /** Signature set pieces: where along the lap (0..1) and how long (m). */
  setPieces?: { kind: "tunnel" | "bridge"; at: number; length: number }[];
}

export const CIRCUITS: Circuit[] = [
  {
    id: "tocancipa",
    name: tr("Autódromo de Tocancipá", "Tocancipá Raceway"),
    place: tr("Cundinamarca, cerca de Bogotá", "Cundinamarca, near Bogotá"),
    biome: "andes_highland",
    laps: 3,
    blurb: tr("El autódromo clásico de Colombia, en la sabana de Bogotá. Rápido y fluido.", "Colombia's classic race track on the high plains outside Bogotá. Fast and flowing."),
    shape: {
      loop: [[0, -90, 0], [0, 0, 0], [0, 150, 0], [0, 280, 1], [-30, 360, 2], [-100, 390, 3], [-160, 350, 3], [-170, 270, 2], [-130, 210, 1], [-175, 150, 0], [-215, 80, 0], [-200, 0, 0], [-150, -60, 0], [-70, -110, 0]],
      crests: [[0.24, 60, 3.5], [0.8, 60, 4]],
    },
    setPieces: [
      { kind: "tunnel", at: 0.66, length: 110 },
    ],
  },
  {
    id: "guatape",
    name: tr("Circuito de Guatapé", "Streets of Guatapé"),
    place: "Antioquia",
    biome: "pueblo",
    laps: 3,
    blurb: tr("Carrera callejera entre las casas de zócalos del pueblo más colorido de Colombia.", "A tight street race between the zócalo houses of Colombia's most colourful town."),
    shape: {
      loop: [[0, -80, 0], [0, 0, 0], [0, 110, 2], [-15, 190, 6], [-80, 230, 12], [-150, 200, 16], [-150, 130, 14], [-100, 100, 10], [-70, 40, 6], [-120, 0, 4], [-200, 10, 2], [-250, -50, 0], [-220, -130, -1.5], [-150, -150, 0], [-90, -120, 2], [-40, -110, 1]],
      crests: [[0.745, 50, 3]],
    },
  },
  {
    id: "tatacoa",
    name: tr("Gran Premio Tatacoa", "Grand Prix Tatacoa"),
    place: "Huila",
    biome: "tatacoa",
    laps: 3,
    blurb: tr("Curvas largas entre cañones rojos. A fondo bajo el cielo de las estrellas.", "Long desert sweepers through red canyons. Flat out under the stars' observatory."),
    shape: {
      loop: [[0, -120, 0], [0, 0, 0], [0, 200, 3], [-20, 340, 7], [-90, 420, 9], [-200, 400, 7], [-260, 300, 5], [-230, 200, 3], [-150, 160, 1], [-130, 80, 0], [-200, 0, 0], [-260, -80, 2], [-200, -170, 3], [-90, -170, 1]],
      crests: [[0.37, 70, 5], [0.69, 80, 5], [0.89, 70, 4]],
    },
  },
  {
    id: "cartagena",
    name: tr("Cartagena Murallas", "The Walls of Cartagena"),
    place: tr("Bolívar, costa Caribe", "Bolívar, Caribbean coast"),
    biome: "cartagena",
    laps: 3,
    blurb: tr("Circuito junto al mar por las murallas de la ciudad vieja. ¡Ojo con las chicanas!", "A seaside street circuit along the old city walls. Watch the chicanes!"),
    shape: {
      loop: [[0, -80, 0], [0, 0, 0], [0, 120, 0], [10, 180, 0], [-10, 240, 0], [0, 300, 0], [-50, 340, 0], [-110, 320, 0], [-130, 260, 2], [-120, 200, 5.5], [-150, 150, 5.5], [-180, 100, 2], [-170, 40, 0], [-200, -20, 0], [-170, -80, 0], [-100, -110, 0], [-40, -100, 0]],
      crests: [[0.85, 55, 3]],
    },
    setPieces: [{ kind: "bridge", at: 0.56, length: 150 }],
  },
  {
    id: "cali",
    name: tr("Sucursal del Cielo", "Streets of Cali"),
    place: "Cali, Valle del Cauca",
    biome: "cali",
    laps: 3,
    blurb: tr("Salsa en la radio, caña en los campos y Cristo Rey en el cerro. ¡Oiga, mire, vea!", "Salsa on the radio, sugar cane in the fields and the Cristo Rey statue on the hill."),
    shape: {
      loop: [[0, -100, 0], [0, 0, 0], [0, 130, 1.5], [-40, 220, 5], [-120, 240, 7], [-170, 190, 5], [-160, 120, 3], [-110, 90, 1], [-120, 30, 1], [-180, 0, 3], [-230, -50, 5], [-210, -130, 3], [-140, -170, 1], [-60, -150, 0]],
      crests: [[0.81, 50, 3], [0.88, 70, 4]],
    },
  },
  {
    id: "nexus",
    name: "Nexus Neon Night",
    place: "Medellín · Dream Nexus Arena",
    biome: "comuna_13",
    laps: 3,
    night: true,
    blurb: tr("La carrera nocturna de Dream Nexus por la Comuna 13: neón, grafiti y synthwave.", "Dream Nexus' night race through Comuna 13: neon, graffiti and synthwave."),
    shape: {
      loop: [[0, -100, 0], [0, 0, 0], [0, 120, 6], [-10, 210, 15], [-80, 260, 21], [-160, 230, 18], [-190, 150, 13], [-150, 90, 9], [-80, 80, 6], [-60, 20, 4], [-110, -30, 6], [-190, -30, 11], [-240, -110, 9], [-190, -190, 4], [-90, -180, 0]],
      crests: [[0.24, 50, 3.5], [0.37, 55, 4], [0.86, 70, 5]],
    },
    setPieces: [
      { kind: "tunnel", at: 0.78, length: 100 },
    ],
  },
];

/** Mirror mode: every circuit flipped left to right, with its own records. */
export const MIRRORED: Circuit[] = CIRCUITS.map((c) => ({
  ...c,
  id: `${c.id}_espejo`,
  name: `🪞 ${c.name}`,
  shape: { ...c.shape, loop: c.shape.loop.map(([x, z, y]) => [-x, z, y]) },
}));
export const ALL_CIRCUITS = [...CIRCUITS, ...MIRRORED];

export const circuitById = (id: string) => ALL_CIRCUITS.find((c) => c.id === id) ?? CIRCUITS[0];

/** Fun rival names, each with a driver + car + paint. */
export const RIVALS = [
  { name: "Juancho", driver: "jaguar", car: "taxi", paint: "tricolor", skill: 1.0 },
  { name: "La Mona", driver: "tucan", car: "rally7", paint: "caribe", skill: 0.97 },
  { name: "El Flaco", driver: "condor", car: "cuatro", paint: "cafe", skill: 0.94 },
  { name: "Doña Rosa", driver: "oso", car: "willys", paint: "esmeralda", skill: 0.95 },
  { name: "Pibe", driver: "titi", car: "dn", paint: "rosaNeon", skill: 0.99 },
  { name: "Nexi", driver: "nexi", car: "chiva", paint: "dn", skill: 0.96 },
  { name: "Carmen", driver: "rana", car: "cuatro", paint: "tricolor", skill: 0.98 },
] as const;
