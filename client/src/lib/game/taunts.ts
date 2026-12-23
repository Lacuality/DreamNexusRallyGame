/**
 * What the rivals shout at you. Keyed by rival name; "pass" when they overtake
 * you, "hit" when they get you with an item or a shove, "ouch" when you get them.
 */
type Lines = { pass: string[]; hit: string[]; ouch: string[] };

const TAUNTS: Record<string, Lines> = {
  Juancho: {
    pass: ["¡Permiso, que voy tarde!", "¡Taxi libre, pero no para usted!", "¡Nos vemos en la meta, parcero!"],
    hit: ["¡Eso le pasa por atravesado!", "¡Cóbrese y me da el cambio!"],
    ouch: ["¡Uy, qué fue eso, hermano!", "¡Me rayó el taxi!"],
  },
  "La Mona": {
    pass: ["¡Chao, pescao!", "¡Coja oficio!", "¡Ay, qué pena, voy de afán!"],
    hit: ["¡Sin llorar!", "¡Quién lo manda!"],
    ouch: ["¡Oigan a este!", "¡Atrevido!"],
  },
  "El Flaco": {
    pass: ["¡Hágale, que usted puede... verme pasar!", "¡Suave, suave!"],
    hit: ["¡De una!", "¡Tome pa\' que lleve!"],
    ouch: ["¡Ay, juemadre!", "¡Me descuadró!"],
  },
  "Doña Rosa": {
    pass: ["¡Con permiso, mijo!", "¡A mi edad y mire!", "¡Abríguese que hace viento!"],
    hit: ["¡Qué pena con usted, mijo!", "¡Eso es por no saludar!"],
    ouch: ["¡Ave María, pues!", "¡Respete a los mayores!"],
  },
  Pibe: {
    pass: ["¡Todo bien, todo bien!", "¡Tocala y pasala!", "¡Golazo de adelantamiento!"],
    hit: ["¡Falta! ...mentiras, siga, siga.", "¡Eso fue un túnel!"],
    ouch: ["¡Árbitro!", "¡Eso es tarjeta roja!"],
  },
  Nexi: {
    pass: ["Bip bop. Adelantamiento calculado.", "Probabilidad de que me alcance: 3%."],
    hit: ["Impacto confirmado. Lo siento. No lo siento.", "Actualizando su posición: peor."],
    ouch: ["Error 404: dignidad no encontrada.", "Recalculando... ¡auch!"],
  },
  Carmen: {
    pass: ["¡Quieto en primera!", "¡Wepa! ¡Ahí le voy!", "¡Sabrosura de curva!"],
    hit: ["¡Azúcar!", "¡Eso, pa\' que baile!"],
    ouch: ["¡Epa, epa!", "¡No sea tan confianzudo!"],
  },
};

const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

export function taunt(name: string, kind: keyof Lines): string | null {
  const t = TAUNTS[name];
  return t ? pick(t[kind]) : null;
}

/** Tips shown under the start lights. */
export const TIPS = [
  "DRIFT: steer into a corner and hold it, the turbo fires on the way out",
  "REBUFO: sit right behind a rival to charge a slingshot boost",
  "PIRUETA: hit NITRO in the air for a trick and a landing boost",
  "JARS: each 🍯 makes you faster (max 10). A hit scatters three",
  "ROCKET START: hold accelerate just as the light goes green",
  "Last places get the best items: ⚡ Apagón, 🌟 Panela, 🚌 Chiva Express",
  "SÚPER: turbos, tricks and overtakes fill the pink ring. Full? Press F (or tap it)",
  "CADENA: earn a new turbo before the last one ends and they add up",
  "Look behind with B (or ATRÁS) before you drop a banana",
];

/** What each racer says on the podium. */
const CEREMONY: Record<string, string> = {
  Juancho: "¡La carrera se cobra en efectivo!",
  "La Mona": "¡Divina, rápida y en el podio!",
  "El Flaco": "¡Flaco pero veloz, mijo!",
  "Doña Rosa": "¡Y todavía alcanzo a hacer el almuerzo!",
  Pibe: "¡Todo bien, todo bien, todo muy bien!",
  Nexi: "Bip bop. Victoria según lo calculado.",
  Carmen: "¡Esto se celebra bailando!",
};
const PLACE_LINES: string[][] = [
  ["¡Cómanse mi polvo!", "¡El que sabe, sabe!", "¡Vayan acostumbrándose!"],
  ["¡Casi, casi! La revancha es mía.", "¡Me dejé ganar por educado!"],
  ["¡Podio es podio, parce!", "¡Bronce, pero con estilo!"],
];
const LOST_LINES = ["¡Es que me dolía la rodilla!", "¡Yo venía disfrutando el paisaje!", "¡Ese carro tenía algo raro!", "¡La próxima sí es!"];

export function ceremonyLine(name: string, place: number, isPlayer: boolean) {
  if (!isPlayer && CEREMONY[name] && place <= 3) return CEREMONY[name];
  return pick(PLACE_LINES[place - 1] ?? LOST_LINES);
}

/** One-tap teases for friends online. Order matters: only the index is sent. Add new ones at the end. */
export const TEASES = [
  { emoji: "😂", text: "¡Muy lento, parce!" },
  { emoji: "🥱", text: "¿Ya llegaron?" },
  { emoji: "😎", text: "¡Aprenda, mijo!" },
  { emoji: "😭", text: "¡Eso fue trampa!" },
  { emoji: "🔥", text: "¡Revancha ya!" },
  { emoji: "👏", text: "¡Bien corrida!" },
];

/** Ideas for your own podium phrase. */
export const PHRASES = ["¡Cómanse mi polvo!", "¡Eso es todo, parce!", "¡Pa' que respeten!", "¡Con toda, mi gente!", "¡Mamá, gané!", "¡Nos vemos en la otra!"];
export const PHRASE_MAX = 40;

/** Free text, also from friends online: one short line, no control or direction-changing characters. */
export function cleanPhrase(x: unknown): string {
  if (typeof x !== "string") return "";
  const line = x.slice(0, 400).replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ").replace(/\s+/g, " ").trim();
  return Array.from(line).slice(0, PHRASE_MAX).join("").trim();
}
