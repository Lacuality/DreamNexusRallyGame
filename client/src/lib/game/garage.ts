/**
 * Everything you can unlock and choose in the Garage.
 *
 * - Drivers (Colombian animals) unlock with achievements, and each has a perk.
 * - Cars are bought with arequipe jars and have their own stats.
 * - Paint jobs unlock by visiting regions of Colombia.
 */
import { tr } from "../lang";
import type { BiomeType } from "../track";

export type DriverId = "pixel" | "chiguiro" | "tucan" | "rana" | "oso" | "jaguar" | "condor" | "titi" | "nexi";
export type CarId = "rally7" | "cuatro" | "willys" | "taxi" | "chiva" | "dn";
export type PaintId = "dn" | "cafe" | "tricolor" | "esmeralda" | "oro" | "rosaNeon" | "desierto" | "caribe" | "campeon" | "plata";

/** What the player has done so far (stored on the device, see useProfile). */
export interface Progress {
  games: number;
  bestRunJars: number;
  maxSpeed: number;
  bestCleanDistance: number;
  bestDistance: number;
  bestNitroUses: number;
  storyComplete: boolean;
  regions: BiomeType[];
  onlineAchievements: string[]; // achievement names unlocked in the online database
  trophies: Record<string, string>; // `${cupId}:${cc}` -> gold | silver | bronze
}

/** Does the player hold a trophy of at least `min` on this cup/class (any cup when cupId is "*")? */
export function hasTrophy(p: Pick<Progress, "trophies">, cupId: string, cc: number | "*", min: "gold" | "silver" | "bronze" = "bronze") {
  const rank = { gold: 3, silver: 2, bronze: 1 } as const;
  return Object.entries(p.trophies || {}).some(([key, t]) => {
    const [c, k] = key.split(":");
    return (cupId === "*" || c === cupId) && (cc === "*" || Number(k) === cc) && rank[t as keyof typeof rank] >= rank[min];
  });
}

export interface Unlock {
  label: string; // shown to the player, e.g. "Achievement: Collector"
  achievement?: string; // achievement name that also unlocks it
  test: (p: Progress) => boolean;
}

export interface Driver {
  id: DriverId;
  name: string;
  species: string;
  emoji: string;
  perk: string;
  power: { emoji: string; name: string; hint: string; how: string; tip: string }; // the super move, see superMove() in Battle.tsx
  unlock: Unlock | null; // null = available from the start
}

export const DRIVERS: Driver[] = [
  { id: "pixel", name: "Pixel", species: tr("Conejo", "Bunny"), emoji: "🐰", perk: tr("Bueno en todo. El piloto original de Dream Nexus.", "All-rounder. The original Dream Nexus racer."), power: { emoji: "🌀", name: tr("Salto de Pixel", "Pixel Jump"), hint: tr("Te teletransportas 45 m adelante", "Teleport 45 m ahead"), how: tr("Saltas 45 m en un parpadeo y caes con turbo.", "You jump 45 m ahead in a blink and land with a turbo."), tip: tr("Guárdalo para la última recta.", "Save it for the last straight.") }, unlock: null },
  {
    id: "chiguiro",
    name: "Chigüi",
    species: "Capybara (chigüiro)",
    emoji: "🦫",
    perk: tr("Tranqui: los charcos nunca te frenan.", "Tranqui: puddles never slow you down."), power: { emoji: "😴", name: tr("Siesta General", "Group Nap"), hint: tr("A todos los de adelante les da sueño", "Everyone ahead gets sleepy"), how: tr("A todos los que van adelante les da sueño y frenan por 3 segundos.", "Everyone in front of you gets sleepy and slows down for 3 seconds."), tip: tr("Mejor cuando vas muy atrás.", "Best when you are far behind.") },
    unlock: null,
  },
  {
    id: "tucan",
    name: "Tuki",
    species: tr("Tucán", "Toucan"),
    emoji: "🦜",
    perk: tr("Pico grande: recoge cosas desde más lejos.", "Big beak: grabs pickups from further away."), power: { emoji: "🪶", name: tr("El Gran Robo", "The Big Heist"), hint: tr("Le quitas el poder a todos y te armas", "Steal every item and stock up"), how: tr("Le roba el poder a cada rival. Te quedas con 3 aguacates y los tarros llenos.", "Steals the item of every rival. You get 3 avocados and full jars."), tip: tr("Úsalo cuando los demás tengan algo bueno.", "Use it when the others are holding something big.") },
    unlock: { label: tr("Logro: Coleccionista — 20 tarros en una carrera", "Achievement: Collector — 20 jars in one run"), achievement: "Collector", test: (p) => p.bestRunJars >= 20 },
  },
  {
    id: "rana",
    name: "Dorada",
    species: tr("Rana dorada venenosa", "Golden poison frog"),
    emoji: "🐸",
    perk: tr("Rana turbo: el nitro se llena un 35% más rápido.", "Turbo frog: nitro fills 35% faster."), power: { emoji: "☠️", name: tr("Nube Dorada", "Golden Cloud"), hint: tr("Trompo para todo el que esté cerca", "Spins out everyone near you"), how: tr("Todo kart a menos de 24 m hace un trompo.", "Every kart within 24 m of you spins out."), tip: tr("Métete en el grupo y suéltala.", "Drive into the pack, then let go.") },
    unlock: { label: tr("Logro: Demonio de la Velocidad — llega a 180 km/h", "Achievement: Speed Demon — reach 180 km/h"), achievement: "Speed Demon", test: (p) => p.maxSpeed >= 180 },
  },
  {
    id: "oso",
    name: "Anteojos",
    species: tr("Oso de anteojos", "Spectacled bear"),
    emoji: "🐻",
    perk: tr("Resistente: +1 corazón.", "Tough: +1 heart."), power: { emoji: "💪", name: tr("Abrazo de Oso", "Bear Hug"), hint: tr("Gigante e invencible por 5 s", "Giant and invincible for 5 s"), how: tr("Te vuelves gigante y nada te hace daño por 5 segundos.", "You grow giant and nothing can hurt you for 5 seconds."), tip: tr("Pasa derecho por en medio del tráfico.", "Take the shortcut through the traffic.") },
    unlock: { label: tr("Logro: Sobreviviente — 2000 m sin chocar", "Achievement: Survivor — 2000 m without crashing"), achievement: "Survivor", test: (p) => p.bestCleanDistance >= 2000 },
  },
  {
    id: "jaguar",
    name: "Yaguar",
    species: "Jaguar",
    emoji: "🐆",
    perk: tr("Rápido: +6% de velocidad máxima.", "Fast: +6% top speed."), power: { emoji: "🔥", name: tr("Zarpazo", "Claw Strike"), hint: tr("3,5 s a velocidad máxima", "3.5 s at top speed"), how: tr("Turbo máximo por 3,5 segundos, el más largo de todos.", "Top turbo for 3.5 seconds, the longest burst of all."), tip: tr("Lánzalo en una recta, no en una curva.", "Fire it on a straight, not in a bend.") },
    unlock: {
      label: tr("Logro: Explorador de la Ciudad Perdida — llega a 2400 m", "Achievement: Lost City Explorer — reach 2400 m"),
      achievement: "Lost City Explorer",
      test: (p) => p.bestDistance >= 2400,
    },
  },
  {
    id: "titi",
    name: "Titi",
    species: tr("Tití cabeciblanco", "Cotton-top tamarin"),
    emoji: "🐒",
    perk: tr("Alma de la fiesta: los combos duran 2 s más.", "Party animal: combos last 2 s longer."), power: { emoji: "🍌", name: tr("Lluvia de Bananos", "Banana Rain"), hint: tr("Seis cáscaras a lo ancho de la pista", "Six peels across the whole road"), how: tr("Suelta seis cáscaras de banano a todo lo ancho detrás de ti.", "Drops six banana peels across the whole road behind you."), tip: tr("Perfecto cuando vas ganando y te pisan los talones.", "Perfect when you lead and they are close.") },
    unlock: { label: tr("Logro: Maestro del Nitro — 10 nitros en una carrera", "Achievement: Nitro Master — 10 nitros in one run"), achievement: "Nitro Master", test: (p) => p.bestNitroUses >= 10 },
  },
  {
    id: "condor",
    name: "Kuntur",
    species: tr("Cóndor de los Andes", "Andean condor"),
    emoji: "🦅",
    perk: tr("Volador: saltas más alto y los puntos en el aire valen doble.", "Flyer: jumps go higher and air points double."), power: { emoji: "🪽", name: tr("Vuelo del Cóndor", "Condor Flight"), hint: tr("Vuelas por encima de todos", "Fly over everyone"), how: tr("Despegas y vuelas sobre karts y trampas por 3 segundos.", "You take off and fly over karts and traps for 3 seconds."), tip: tr("Ideal justo antes de una curva llena de rivales.", "Great just before a bend full of rivals.") },
    unlock: { label: tr("Logro: Maratonista — 5000 m en una carrera", "Achievement: Marathon Runner — 5000 m in one run"), achievement: "Marathon Runner", test: (p) => p.bestDistance >= 5000 },
  },
  {
    id: "nexi",
    name: "NEXI",
    species: tr("Robot de Dream Nexus", "Dream Nexus robot"),
    emoji: "🤖",
    perk: tr("Escudo glitch: empiezas cada carrera con escudo.", "Glitch shield: every race starts with a shield."), power: { emoji: "💻", name: tr("Hackeo Total", "Total Hack"), hint: tr("Apagas a todos los rivales", "Shut down every rival"), how: tr("Hackea a todos los rivales: pierden su poder y se encogen un momento.", "Hacks every rival: they lose their item and shrink for a moment."), tip: tr("Sirve en cualquier puesto, hasta de último.", "Strong from any place, even last.") },
    unlock: { label: tr("Termina el modo historia (La Ruta de Pixel)", "Finish Story Mode (Pixel's Route)"), test: (p) => p.storyComplete },
  },
];

export interface CarStats {
  top: number; // top-speed multiplier
  accel: number;
  handling: number;
  hearts: number;
  nitro: number; // nitro duration multiplier
  offroad: number; // speed kept off the road (0..1)
  smashSmall: boolean; // plough through cones and sacks without nitro
}

export interface Car {
  id: CarId;
  emoji: string;
  name: string;
  desc: string;
  price: number; // arequipe jars
  stats: CarStats;
  /** On circuits, where hearts don't count: speeds are close, and each car is good at one thing. */
  race: { top: number; perk: string; fill?: number; miniTurbo?: number; draft?: number; mud?: boolean; tough?: boolean };
  defaultPaint: PaintId;
  unlock?: Unlock; // besides the price: a trophy you need first
}

export const CARS: Car[] = [
  {
    id: "rally7",
    emoji: "🚗",
    name: "Rally 7",
    desc: tr("El fiel carro de rally de Pixel. Equilibrado en todo.", "Pixel's trusty rally hatch. Balanced at everything."),
    price: 0,
    race: { top: 1.02, fill: 1.4, perk: tr("El nitro se le llena mucho más rápido.", "Its nitro fills up much faster.") },
    defaultPaint: "dn",
    stats: { top: 1, accel: 1, handling: 1, hearts: 3, nitro: 1, offroad: 0.62, smashSmall: false },
  },
  {
    id: "cuatro",
    emoji: "🚘",
    name: "El Cuatro",
    desc: tr("El clásico carrito familiar de las carreteras de Colombia. Súper ágil.", "The classic little family car of every Colombian road. Super nimble."),
    price: 250,
    race: { top: 1.01, miniTurbo: 1.5, perk: tr("Los turbos que ganas en las curvas duran mucho más.", "The turbos you earn in bends last much longer.") },
    defaultPaint: "cafe",
    stats: { top: 0.92, accel: 1.1, handling: 1.3, hearts: 3, nitro: 1, offroad: 0.62, smashSmall: false },
  },
  {
    id: "willys",
    emoji: "🚙",
    name: "Willys Cafetero",
    desc: tr("El jeep de las fincas cafeteras. Fuerte, y el barro no le importa.", "The coffee-farm jeep. Tough, and doesn't care about mud."),
    price: 500,
    race: { top: 1.01, mud: true, perk: tr("El pasto y la grava casi no lo frenan: corta las curvas por dentro.", "Grass and gravel barely slow it: cut the corners.") },
    defaultPaint: "esmeralda",
    stats: { top: 0.94, accel: 0.95, handling: 0.95, hearts: 4, nitro: 1, offroad: 0.95, smashSmall: false },
  },
  {
    id: "taxi",
    emoji: "🚕",
    name: tr("Taxi Amarillo", "Yellow Taxi"),
    desc: tr("La leyenda amarilla de Bogotá. Arranca rápido y se cuela en el tráfico.", "Bogotá's yellow legend. Quick off the line and slips through traffic."),
    price: 900,
    race: { top: 1.02, draft: 2, perk: tr("Pégate detrás de un rival: el rebufo carga el doble de rápido.", "Tuck in behind a rival: the slipstream charges twice as fast.") },
    defaultPaint: "tricolor",
    stats: { top: 1.05, accel: 1.25, handling: 1.12, hearts: 3, nitro: 1, offroad: 0.62, smashSmall: false },
  },
  {
    id: "chiva",
    emoji: "🚌",
    unlock: { label: tr("Gana cualquier trofeo en la Copa Tropical", "Win any trophy in the Tropical Cup"), test: (p) => hasTrophy(p, "tropical", "*") },
    name: tr("La Chiva Rumbera", "Party Chiva"),
    desc: tr("¡El bus de la rumba! Grande, pesada y se lleva por delante conos y bultos.", "The party bus! Big, heavy, and it ploughs through cones and sacks."),
    price: 1500,
    race: { top: 1, tough: true, perk: tr("Los golpes la frenan menos, no pierde frascos y empuja a todos. Pero gira pesada.", "Hits slow it less, it keeps its jars and shoves everyone. But it turns heavily.") },
    defaultPaint: "caribe",
    stats: { top: 0.86, accel: 0.8, handling: 0.82, hearts: 5, nitro: 1.2, offroad: 0.75, smashSmall: true },
  },
  {
    id: "dn",
    emoji: "🏎️",
    unlock: { label: tr("Oro en la Copa Dream Nexus (cualquier cilindraje)", "Gold in the Dream Nexus Cup (any class)"), test: (p) => hasTrophy(p, "nexus", "*", "gold") },
    name: tr("Prototipo DN", "DN Prototype"),
    desc: tr("El superdeportivo neón de Dream Nexus. El más rápido de Colombia, con nitro más largo.", "Dream Nexus' neon hypercar. Fastest car in Colombia, longer nitro."),
    price: 3000,
    race: { top: 1.05, perk: tr("El más rápido en recta, con el nitro más largo. Un golpe le cuesta caro.", "Fastest on the straights, with the longest nitro. A hit costs it dearly.") },
    defaultPaint: "rosaNeon",
    stats: { top: 1.15, accel: 1.18, handling: 1.12, hearts: 3, nitro: 1.35, offroad: 0.62, smashSmall: false },
  },
];

export interface Paint {
  id: PaintId;
  name: string;
  main: string;
  accent: string;
  trim: string;
  unlock: Unlock | null;
}

const visited = (b: BiomeType, label: string): Unlock => ({ label: tr(`Visita ${label}`, `Visit ${label}`), test: (p) => p.regions.includes(b) });

/** Karts on the way: shown in the garage, not playable. Our own designs, no real teams or brands. */
export const COMING_SOON = [
  { id: "hincha", emoji: "🚗", name: tr("El Hincha Tricolor", "The Tricolour Fan"), desc: tr("Amarillo, azul y rojo, con bandera en el techo y pito de estadio.", "Yellow, blue and red, with a flag on the roof and a stadium horn.") },
  { id: "carroza", emoji: "🎭", name: tr("La Carroza de Carnaval", "The Carnival Float"), desc: tr("Directo de la fiesta de Barranquilla, con música y confeti.", "Straight from Barranquilla's party, with music and confetti.") },
  { id: "silletero", emoji: "🌻", name: tr("El Silletero", "The Flower Carrier"), desc: tr("Cubierto de flores de Santa Elena, en Medellín.", "Covered in flowers from Santa Elena, in Medellín.") },
  { id: "mototaxi", emoji: "🛺", name: tr("Mototaxi Costeño", "Coastal Mototaxi"), desc: tr("Tres ruedas, cero miedo. El más chiquito de la pista.", "Three wheels, zero fear. The smallest one on the track.") },
];
export const COMING_YEAR = 2027;

export const PAINTS: Paint[] = [
  { id: "dn", name: "Dream Nexus", main: "#24A0CE", accent: "#FDC6B5", trim: "#0E1B24", unlock: null },
  { id: "cafe", name: tr("Café con Leche", "Coffee with Milk"), main: "#6b4226", accent: "#f2e3c9", trim: "#2a1a10", unlock: null },
  { id: "tricolor", name: "Tricolor", main: "#FCD116", accent: "#003893", trim: "#CE1126", unlock: visited("andes_highland", tr("los Andes", "the Andes")) },
  { id: "esmeralda", name: tr("Esmeralda", "Emerald"), main: "#0f8a4a", accent: "#ffd23f", trim: "#0a3d22", unlock: visited("andes_highland", tr("los Andes", "the Andes")) },
  { id: "oro", name: tr("Oro Muisca", "Muisca Gold"), main: "#d4a017", accent: "#1a1a1a", trim: "#6b4a00", unlock: visited("ciudad_perdida", "Ciudad Perdida") },
  { id: "rosaNeon", name: tr("Neón Comuna", "Comuna Neon"), main: "#ff4f9a", accent: "#5fd8ff", trim: "#1a0b2e", unlock: visited("comuna_13", "Comuna 13") },
  { id: "desierto", name: "Tatacoa", main: "#c1572f", accent: "#f2c48d", trim: "#4a2a1a", unlock: visited("tatacoa", tr("el desierto de la Tatacoa", "the Tatacoa Desert")) },
  { id: "caribe", name: tr("Caribe", "Caribbean"), main: "#1fb5c9", accent: "#ffffff", trim: "#f7b32b", unlock: visited("cartagena", "Cartagena") },
  { id: "campeon", name: tr("Campeón 150cc", "150cc Champion"), main: "#ffd23f", accent: "#0E1B24", trim: "#c8772e", unlock: { label: tr("Trofeo de oro en cualquier copa de 150cc", "Gold trophy in any 150cc cup"), test: (p) => hasTrophy(p, "*", 150, "gold") } },
  { id: "plata", name: tr("Plata Andina", "Andean Silver"), main: "#d9dde3", accent: "#24A0CE", trim: "#5b6470", unlock: { label: tr("Cualquier trofeo en la Copa Andina", "Any trophy in the Andean Cup"), test: (p) => hasTrophy(p, "andina", "*") } },
];

export function isUnlocked(u: Unlock | null, p: Progress) {
  if (!u) return true;
  if (u.achievement && p.onlineAchievements.includes(u.achievement)) return true;
  return u.test(p);
}

export const driverById = (id: string) => DRIVERS.find((d) => d.id === id) ?? DRIVERS[0];
export const carById = (id: string) => CARS.find((c) => c.id === id) ?? CARS[0];
export const paintById = (id: string) => PAINTS.find((c) => c.id === id) ?? PAINTS[0];

/** Final numbers the physics uses for a car + driver combo. */
export function loadout(carId: string, driverId: string) {
  const c = carById(carId).stats;
  const d = driverById(driverId).id;
  return {
    top: c.top * (d === "jaguar" ? 1.06 : 1),
    raceTop: carById(carId).race.top * (d === "jaguar" ? 1.06 : 1),
    race: carById(carId).race,
    accel: c.accel,
    handling: c.handling,
    hearts: c.hearts + (d === "oso" ? 1 : 0),
    nitroTime: c.nitro,
    nitroFill: d === "rana" ? 1.35 : 1,
    offroad: c.offroad,
    smashSmall: c.smashSmall,
    puddleProof: d === "chiguiro",
    pickupRange: d === "tucan" ? 1.6 : 1,
    jump: d === "condor" ? 1.3 : 1,
    airBonus: d === "condor" ? 2 : 1,
    comboTime: d === "titi" ? 2 : 0,
    startShield: d === "nexi",
  };
}
export type Loadout = ReturnType<typeof loadout>;

/** Pictures for your profile. A fixed set, so nobody has to check uploaded photos. */
export const AVATARS = ["😎", "🤠", "🥳", "😈", "👻", "💀", "👽", "🦄", "🐶", "🐱", "🦋", "🐊", "☕", "🥑", "🌽", "🥭", "🌺", "🌴", "🎺", "🪇", "⚽", "🏁", "🔥", "👑"];
/** The chosen picture (also from friends online, so check it), or else the driver's face. */
export const avatarOf = (avatar: unknown, driver: string) => (AVATARS.includes(avatar as string) ? (avatar as string) : driverById(driver as DriverId).emoji);
