import { tr } from "../lang";
/**
 * What the rivals shout at you. Keyed by rival name; "pass" when they overtake
 * you, "hit" when they get you with an item or a shove, "ouch" when you get them.
 */
type Lines = { pass: string[]; hit: string[]; ouch: string[] };

const TAUNTS: Record<string, Lines> = {
  Juancho: {
    pass: [tr("¡Permiso, que voy tarde!", "Move over, I'm late!"), tr("¡Taxi libre, pero no para usted!", "Taxi's free, but not for you!"), tr("¡Nos vemos en la meta, parcero!", "See you at the finish, buddy!")],
    hit: [tr("¡Eso le pasa por atravesado!", "That's what you get for blocking!"), tr("¡Cóbrese y me da el cambio!", "Keep the change!")],
    ouch: [tr("¡Uy, qué fue eso, hermano!", "Whoa, what was that?"), tr("¡Me rayó el taxi!", "You scratched my taxi!")],
  },
  "La Mona": {
    pass: [tr("¡Chao, pescao!", "See you later, alligator!"), tr("¡Coja oficio!", "Find a hobby!"), tr("¡Ay, qué pena, voy de afán!", "So sorry, I'm in a hurry!")],
    hit: [tr("¡Sin llorar!", "No crying!"), tr("¡Quién lo manda!", "You asked for it!")],
    ouch: [tr("¡Oigan a este!", "The nerve of this one!"), tr("¡Atrevido!", "How dare you!")],
  },
  "El Flaco": {
    pass: [tr("¡Hágale, que usted puede... verme pasar!", "You can do it... watch me pass!"), tr("¡Suave, suave!", "Easy, easy!")],
    hit: [tr("¡De una!", "Right on!"), tr("¡Tome pa' que lleve!", "Here, take this home!")],
    ouch: [tr("¡Ay, juemadre!", "Oh, come on!"), tr("¡Me descuadró!", "You bent my kart!")],
  },
  "Doña Rosa": {
    pass: [tr("¡Con permiso, mijo!", "Excuse me, dear!"), tr("¡A mi edad y mire!", "At my age, look at me go!"), tr("¡Abríguese que hace viento!", "Wrap up, it's windy!")],
    hit: [tr("¡Qué pena con usted, mijo!", "So sorry, dear!"), tr("¡Eso es por no saludar!", "That's for not saying hello!")],
    ouch: [tr("¡Ave María, pues!", "Good heavens!"), tr("¡Respete a los mayores!", "Respect your elders!")],
  },
  Pibe: {
    pass: [tr("¡Todo bien, todo bien!", "All good, all good!"), tr("¡Tocala y pasala!", "Pass and move!"), tr("¡Golazo de adelantamiento!", "What a goal of an overtake!")],
    hit: [tr("¡Falta! ...mentiras, siga, siga.", "Foul! ...just kidding, play on."), tr("¡Eso fue un túnel!", "Right through your legs!")],
    ouch: [tr("¡Árbitro!", "Referee!"), tr("¡Eso es tarjeta roja!", "That's a red card!")],
  },
  Nexi: {
    pass: [tr("Bip bop. Adelantamiento calculado.", "Beep boop. Overtake calculated."), tr("Probabilidad de que me alcance: 3%.", "Chance of catching me: 3%.")],
    hit: [tr("Impacto confirmado. Lo siento. No lo siento.", "Impact confirmed. Sorry. Not sorry."), tr("Actualizando su posición: peor.", "Updating your position: worse.")],
    ouch: [tr("Error 404: dignidad no encontrada.", "Error 404: dignity not found."), tr("Recalculando... ¡auch!", "Recalculating... ouch!")],
  },
  Carmen: {
    pass: [tr("¡Quieto en primera!", "Hold it right there!"), tr("¡Wepa! ¡Ahí le voy!", "Woo! Here I come!"), tr("¡Sabrosura de curva!", "What a tasty corner!")],
    hit: [tr("¡Azúcar!", "Sweet!"), tr("¡Eso, pa' que baile!", "That'll make you dance!")],
    ouch: [tr("¡Epa, epa!", "Hey, hey!"), tr("¡No sea tan confianzudo!", "Not so close, mister!")],
  },
};

const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

export function taunt(name: string, kind: keyof Lines): string | null {
  const t = TAUNTS[name];
  return t ? pick(t[kind]) : null;
}

/** Tips shown under the start lights. */
export const TIPS = [
  tr("DERRAPE: gira en la curva y mantén, el turbo sale al final", "DRIFT: steer into a corner and hold it, the turbo fires on the way out"),
  tr("REBUFO: pégate detrás de un rival para cargar un impulso", "SLIPSTREAM: sit right behind a rival to charge a slingshot boost"),
  tr("PIRUETA: pulsa NITRO en el aire y caes con turbo", "TRICK: hit NITRO in the air for a landing boost"),
  tr("TARROS: cada 🍯 te hace más rápido (máx 10). Un golpe te quita tres", "JARS: each 🍯 makes you faster (max 10). A hit scatters three"),
  tr("ARRANCÓN: acelera justo cuando la luz se pone verde", "ROCKET START: hold accelerate just as the light goes green"),
  tr("Los últimos reciben los mejores poderes: ⚡ Apagón, 🌟 Panela, 🚌 Chiva Express", "Last places get the best items: ⚡ Blackout, 🌟 Panela, 🚌 Chiva Express"),
  tr("SÚPER: turbos, piruetas y adelantos llenan el anillo rosa. ¿Lleno? Pulsa F (o tócalo)", "SUPER: turbos, tricks and overtakes fill the pink ring. Full? Press F (or tap it)"),
  tr("CADENA: gana otro turbo antes de que se acabe el anterior y se suman", "CHAIN: earn a new turbo before the last one ends and they add up"),
  tr("Mira atrás con B (o ATRÁS) antes de soltar una cáscara", "Look behind with B (or BACK) before you drop a banana"),
];

/** What each racer says on the podium. */
const CEREMONY: Record<string, string> = {
  Juancho: tr("¡La carrera se cobra en efectivo!", "This ride is cash only!"),
  "La Mona": tr("¡Divina, rápida y en el podio!", "Gorgeous, fast and on the podium!"),
  "El Flaco": tr("¡Flaco pero veloz, mijo!", "Skinny but speedy!"),
  "Doña Rosa": tr("¡Y todavía alcanzo a hacer el almuerzo!", "And I'll still be home in time to cook lunch!"),
  Pibe: tr("¡Todo bien, todo bien, todo muy bien!", "All good, all good, all very good!"),
  Nexi: tr("Bip bop. Victoria según lo calculado.", "Beep boop. Victory as calculated."),
  Carmen: tr("¡Esto se celebra bailando!", "Let's dance to celebrate!"),
};
const PLACE_LINES: string[][] = [
  [tr("¡Cómanse mi polvo!", "Eat my dust!"), tr("¡El que sabe, sabe!", "If you know, you know!"), tr("¡Vayan acostumbrándose!", "Get used to it!")],
  [tr("¡Casi, casi! La revancha es mía.", "So close! The rematch is mine."), tr("¡Me dejé ganar por educado!", "I let you win, I'm just polite!")],
  [tr("¡Podio es podio, parce!", "A podium is a podium!"), tr("¡Bronce, pero con estilo!", "Bronze, but with style!")],
];
const LOST_LINES = [tr("¡Es que me dolía la rodilla!", "My knee was hurting!"), tr("¡Yo venía disfrutando el paisaje!", "I was enjoying the view!"), tr("¡Ese carro tenía algo raro!", "Something was wrong with that kart!"), tr("¡La próxima sí es!", "Next time for sure!")];

export function ceremonyLine(name: string, place: number, isPlayer: boolean) {
  if (!isPlayer && CEREMONY[name] && place <= 3) return CEREMONY[name];
  return pick(PLACE_LINES[place - 1] ?? LOST_LINES);
}

/** One-tap teases for friends online. Order matters: only the index is sent. Add new ones at the end. */
export const TEASES = [
  { emoji: "😂", text: tr("¡Muy lento, parce!", "Too slow, buddy!") },
  { emoji: "🥱", text: tr("¿Ya llegaron?", "Are you there yet?") },
  { emoji: "😎", text: tr("¡Aprenda, mijo!", "Watch and learn!") },
  { emoji: "😭", text: tr("¡Eso fue trampa!", "That was cheating!") },
  { emoji: "🔥", text: tr("¡Revancha ya!", "Rematch now!") },
  { emoji: "👏", text: tr("¡Bien corrida!", "Good race!") },
];

/** Ideas for your own podium phrase. */
export const PHRASES = [tr("¡Cómanse mi polvo!", "Eat my dust!"), tr("¡Eso es todo, parce!", "That's how it's done!"), tr("¡Pa' que respeten!", "Show some respect!"), tr("¡Con toda, mi gente!", "Full throttle, everyone!"), tr("¡Mamá, gané!", "Mum, I won!"), tr("¡Nos vemos en la otra!", "See you next race!")];
export const PHRASE_MAX = 40;

/** Free text, also from friends online: one short line, no control or direction-changing characters. */
export function cleanPhrase(x: unknown): string {
  if (typeof x !== "string") return "";
  const line = x.slice(0, 400).replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ").replace(/\s+/g, " ").trim();
  return Array.from(line).slice(0, PHRASE_MAX).join("").trim();
}
