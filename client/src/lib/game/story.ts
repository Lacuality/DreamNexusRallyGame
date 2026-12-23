import { tr } from "../lang";
import type { BiomeType } from "../track";

/**
 * Story Mode: "La Ruta de Pixel" — a road trip across Colombia.
 * Each chapter is one stage with a goal; finishing it unlocks the next.
 */

export type GoalType = "jars" | "distance" | "cleanDistance" | "smashes" | "jumps" | "nearMisses" | "combo" | "position";

export interface Line {
  who: string; // name
  emoji: string;
  text: string;
}

export interface Chapter {
  id: string;
  num: number;
  title: string;
  region: string;
  biome: BiomeType;
  // endless stage (one region) or a circuit race
  stage: { kind: "endless"; limit: number } | { kind: "circuit"; circuitId: string; laps: number };
  goal: { type: GoalType; value: number; label: string };
  stars: [number, number]; // score (endless) needed for 2 and 3 stars
  reward: number; // arequipe jars
  intro: Line[];
  win: Line[];
  lose: Line[];
  map: { lon: number; lat: number };
}

const PIXEL = { who: "Pixel", emoji: "🐰" };
const ABUELA = { who: tr("Abuela Carmen", "Grandma Carmen"), emoji: "👵" };
const OSO = { who: "Anteojos", emoji: "🐻" };
const TUKI = { who: "Tuki", emoji: "🦜" };
const YAGUAR = { who: "Yaguar", emoji: "🐆" };
const TITI = { who: "Titi", emoji: "🐒" };
const KUNTUR = { who: "Kuntur", emoji: "🦅" };
const NEXI = { who: "NEXI", emoji: "🤖" };
const GATA = { who: tr("La Gata del Río", "The River Cat"), emoji: "🐈" };

export const CHAPTERS: Chapter[] = [
  {
    id: "c1",
    num: 1,
    title: tr("El Arequipe de la Abuela", "Grandma's Arequipe"),
    region: tr("Eje Cafetero · Salento", "Coffee Triangle · Salento"),
    biome: "coffee_hills",
    stage: { kind: "endless", limit: 1400 },
    goal: { type: "jars", value: 25, label: tr("Recoge 25 tarros de arequipe", "Collect 25 arequipe jars") },
    stars: [2500, 4000],
    reward: 150,
    map: { lon: -75.57, lat: 4.64 },
    intro: [
      { ...ABUELA, text: tr("¡Mijo! ¡Vas a correr por Dream Nexus en el Gran Rally de Colombia, hasta la final en Cartagena!", "My boy! You're racing for Dream Nexus in the Great Rally of Colombia — all the way to the final in Cartagena!") },
      { ...ABUELA, text: tr("Pero primero ayúdale a tu abuela: ¡se me cayeron todos los tarros de arequipe por la carretera del café!", "But first, help your grandma: I dropped all my arequipe jars along the coffee road!") },
      { ...PIXEL, text: tr("¡Dale, abuela! 25 tarros antes de que se acabe el valle. Fácil.", "You got it, Grandma! 25 jars before the end of the valley. Easy.") },
    ],
    win: [{ ...ABUELA, text: tr("¡Qué berraquera! Toma, llévate unos tarros para el viaje. ¡Y ahora corre, que Cartagena espera!", "That was amazing! Here, take some jars for the trip. Now go, Cartagena is waiting!") }],
    lose: [{ ...ABUELA, text: tr("Ay, mijo, faltaron tarros... inténtalo otra vez, despacito y con amor.", "Oh dear, not enough jars... try again, slowly and with love.") }],
  },
  {
    id: "c2",
    num: 2,
    title: tr("Frío en el Páramo", "Cold on the Páramo"),
    region: "Boyacá · Páramo",
    biome: "andes_highland",
    stage: { kind: "endless", limit: 1500 },
    goal: { type: "cleanDistance", value: 1200, label: tr("Maneja 1200 m sin chocar", "Drive 1200 m without crashing") },
    stars: [2500, 4200],
    reward: 200,
    map: { lon: -72.9, lat: 5.6 },
    intro: [
      { ...OSO, text: tr("Hola, conejito. El páramo es frágil: los frailejones crecen un centímetro al año.", "Hey, little bunny. The páramo is fragile — the frailejones grow one centimetre a year.") },
      { ...OSO, text: tr("Cruza mis montañas sin golpear nada y te dejo pasar.", "Cross my mountains without hitting anything and I'll let you pass.") },
    ],
    win: [{ ...OSO, text: tr("Respeto. Ni un rasguño. Cuenta conmigo: ¡yo también voy a Cartagena!", "Respect. Not a scratch. You can count on me — I'm coming to Cartagena too!") }],
    lose: [{ ...OSO, text: tr("Muchos golpes. Respira el aire de la montaña e inténtalo otra vez.", "Too many bumps. Breathe the mountain air and try again.") }],
  },
  {
    id: "c3",
    num: 3,
    title: tr("Fiesta en Guatapé", "Party in Guatapé"),
    region: "Antioquia · Guatapé",
    biome: "pueblo",
    stage: { kind: "circuit", circuitId: "guatape", laps: 2 },
    goal: { type: "position", value: 3, label: tr("Termina en el podio (los 3 primeros)", "Finish on the podium (top 3)") },
    stars: [0, 0],
    reward: 250,
    map: { lon: -75.16, lat: 6.23 },
    intro: [
      { ...TUKI, text: tr("¡Bienvenido a Guatapé! ¡Hoy son las fiestas del pueblo y hay carrera callejera!", "Welcome to Guatapé! Today is the town festival and there's a street race!") },
      { ...TUKI, text: tr("Gánales a los del pueblo entre los zócalos. ¡Podio o nada, parce!", "Beat the locals around the painted houses. Podium or nothing, my friend!") },
    ],
    win: [{ ...TUKI, text: tr("¡Qué chimba! Corriste como uno de aquí. Yo vuelo adelante y te guardo puesto en la costa.", "Awesome! You raced like a local. I'll fly ahead and save you a spot on the coast.") }],
    lose: [{ ...TUKI, text: tr("Ay, no... ellos se saben todas las curvas. ¿Otra vuelta?", "Oh no... the locals know every corner. Another round?") }],
  },
  {
    id: "c4",
    num: 4,
    title: tr("La Ciudad Perdida", "The Lost City"),
    region: "Sierra Nevada · Magdalena",
    biome: "ciudad_perdida",
    stage: { kind: "endless", limit: 1800 },
    goal: { type: "jumps", value: 4, label: tr("Salta 4 rampas por la selva", "Jump 4 ramps through the jungle") },
    stars: [3000, 5000],
    reward: 300,
    map: { lon: -73.93, lat: 11.04 },
    intro: [
      { ...YAGUAR, text: tr("Psst. El camino a Teyuna está cerrado por raíces y rocas. Solo los valientes las saltan.", "Psst. The road to Teyuna is closed by roots and rocks. Only the brave jump over them.") },
      { ...YAGUAR, text: tr("Vuela por 4 rampas y te muestro el atajo a la costa.", "Fly over 4 ramps and I'll show you the shortcut to the coast.") },
    ],
    win: [{ ...YAGUAR, text: tr("¡Ja! Te mueves como un jaguar. La Ciudad Perdida te saluda.", "Ha! You move like a jaguar. The Lost City says hi.") }],
    lose: [{ ...YAGUAR, text: tr("Esta vez ganó la selva. ¡Busca las rampas amarillas!", "The jungle wins this time. Look for the yellow ramps!") }],
  },
  {
    id: "c5",
    num: 5,
    title: tr("Noche en la Comuna", "Night in the Comuna"),
    region: "Medellín · Comuna 13",
    biome: "comuna_13",
    stage: { kind: "endless", limit: 1600 },
    goal: { type: "smashes", value: 8, label: tr("Destroza 8 obstáculos con nitro", "Smash 8 obstacles with nitro") },
    stars: [3500, 6000],
    reward: 350,
    map: { lon: -75.62, lat: 6.25 },
    intro: [
      { ...TITI, text: tr("¡Wepa! Bienvenido a la Comuna 13: grafiti, música y la mejor vista de Medellín.", "Hey hey! Welcome to Comuna 13 — graffiti, music and the best views of Medellín.") },
      { ...TITI, text: tr("Esta noche hay rumba: llena el nitro y destroza 8 obstáculos. ¡Que suene!", "Tonight we party: fill your nitro and smash 8 obstacles. Turn it up!") },
    ],
    win: [{ ...TITI, text: tr("¡Eso! Todo el barrio estaba gritando. ¡Nos vemos en Cartagena!", "That's it! The whole neighbourhood was cheering. See you in Cartagena!") }],
    lose: [{ ...TITI, text: tr("¡Más nitro, más rumba! Recoge tarros para llenarlo.", "More nitro, more party! Collect jars to fill it up.") }],
  },
  {
    id: "c6",
    num: 6,
    title: tr("Estrellas de la Tatacoa", "Stars over the Tatacoa"),
    region: tr("Huila · Desierto de la Tatacoa", "Huila · Tatacoa Desert"),
    biome: "tatacoa",
    stage: { kind: "endless", limit: 1600 },
    goal: { type: "nearMisses", value: 10, label: tr("Pasa rozando 10 obstáculos", "Get 10 near misses") },
    stars: [3500, 6000],
    reward: 400,
    map: { lon: -75.17, lat: 3.23 },
    intro: [
      { ...KUNTUR, text: tr("Desde aquí arriba lo veo todo. La Tatacoa no es un desierto: es un bosque seco.", "From up here I see everything. The Tatacoa isn't really a desert — it's a dry forest.") },
      { ...KUNTUR, text: tr("Muéstrame tu valor: pasa 10 obstáculos tan cerca como te atrevas.", "Show me courage: pass 10 obstacles as close as you dare.") },
    ],
    win: [{ ...KUNTUR, text: tr("Valiente. Te guiaré hasta Cartagena desde el cielo.", "Brave one. I'll guide you to Cartagena from the sky.") }],
    lose: [{ ...KUNTUR, text: tr("Más cerca, pequeño. ¡Pásales rozando!", "Closer, little one. Brush past them!") }],
  },
  {
    id: "c7cali",
    num: 7,
    title: tr("Salsa en Cali", "Salsa in Cali"),
    region: "Valle del Cauca · Cali",
    biome: "cali",
    stage: { kind: "endless", limit: 1600 },
    goal: { type: "combo", value: 20, label: tr("Baila un combo de 20 (tarros, roces y saltos)", "Dance a 20 combo (jars, near misses, jumps)") },
    stars: [3500, 6000],
    reward: 450,
    map: { lon: -76.53, lat: 3.45 },
    intro: [
      { ...GATA, text: tr("¡Oiga, mire, vea! Bienvenido a Cali, la sucursal del cielo. Aquí hasta los carros bailan salsa.", "Look who's here! Welcome to Cali, heaven's branch office. Here even the cars dance salsa.") },
      { ...GATA, text: tr("Muéstrame tu ritmo: haz un combo de 20 sin parar. Un, dos, tres... ¡azúcar!", "Show me your flow: keep a 20 combo without stopping. One, two, three... go!") },
    ],
    win: [{ ...GATA, text: tr("¡Eso es salsa! Cali es Cali, lo demás es loma. ¡Ahora ve y gana en Cartagena!", "Now that's salsa! There is only one Cali. Now go win in Cartagena!") }],
    lose: [{ ...GATA, text: tr("Perdiste el ritmo, mi amor. Encadena tarros y roces. ¡No pares de bailar!", "You lost the rhythm, my love. Chain jars and near misses — don't stop dancing!") }],
  },
  {
    id: "c7",
    num: 8,
    title: tr("Gran Premio de Cartagena", "Cartagena Grand Prix"),
    region: "Bolívar · Cartagena de Indias",
    biome: "cartagena",
    stage: { kind: "circuit", circuitId: "cartagena", laps: 3 },
    goal: { type: "position", value: 1, label: tr("¡Gana el Gran Premio!", "Win the Grand Prix!") },
    stars: [0, 0],
    reward: 1000,
    map: { lon: -75.51, lat: 10.39 },
    intro: [
      { ...NEXI, text: tr("¡Bip! Base Dream Nexus en línea. Pixel, esta es la final: el Gran Premio de Cartagena.", "Beep! Dream Nexus HQ online. Pixel, this is the final: the Cartagena Grand Prix.") },
      { ...PIXEL, text: tr("Todos mis amigos están aquí. El arequipe de la abuela va atrás. ¡Vamos con toda!", "All my friends are here. Grandma's arequipe in the back. Let's do this!") },
      { ...NEXI, text: tr("Solo el primer puesto gana el trofeo. Buena suerte. Bip.", "Only first place wins the trophy. Good luck. Beep.") },
    ],
    win: [
      { ...NEXI, text: tr("VICTORIA DETECTADA. ¡Pixel es campeón de Colombia! Me uno a tu equipo como piloto.", "VICTORY DETECTED. Pixel is champion of Colombia! I'm joining your team as a driver.") },
      { ...ABUELA, text: tr("¡Ese es mi conejo! Ahora vuelve a casa, que se enfría el arequipe.", "That's my bunny! Now come home, the arequipe is getting cold.") },
    ],
    lose: [{ ...NEXI, text: tr("Casi, casi. Recalculando... inténtalo otra vez, campeón.", "So close. Recalculating... try again, champion.") }],
  },
];

export const chapterById = (id: string) => CHAPTERS.find((c) => c.id === id) ?? CHAPTERS[0];
