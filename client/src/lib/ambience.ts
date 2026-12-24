import type { Feat } from "./game/street";
import type { BiomeType } from "./track";

/** The sound of each place, and the people by the road. All of it is made here: nothing to license. */

interface Out { ctx: BaseAudioContext; out: AudioNode; noise: AudioBuffer; clip?: (name: string, to: AudioNode, vol: number) => boolean }
type Glide = [at: number, hz: number][];

const pan = (o: Out, p: number) => {
  const n = o.ctx.createStereoPanner();
  n.pan.value = p;
  n.connect(o.out);
  return n;
};
/** One note that slides through `glide` (seconds, Hz). */
function note(o: Out, to: AudioNode, t: number, dur: number, vol: number, glide: Glide, type: OscillatorType = "sine") {
  const osc = o.ctx.createOscillator(), g = o.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(glide[0][1], t);
  for (const [at, hz] of glide.slice(1)) osc.frequency.linearRampToValueAtTime(hz, t + at);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.25));
  g.gain.setValueAtTime(vol, t + dur * 0.6);
  g.gain.linearRampToValueAtTime(0, t + dur);
  osc.connect(g).connect(to);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
/** A breath of filtered noise that swells and fades: waves, wind. */
function swell(o: Out, to: AudioNode, t: number, dur: number, vol: number, from: number, peak: number, q = 0.6) {
  const src = o.ctx.createBufferSource(), f = o.ctx.createBiquadFilter(), g = o.ctx.createGain();
  src.buffer = o.noise;
  src.loop = true;
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.linearRampToValueAtTime(peak, t + dur * 0.4);
  f.frequency.linearRampToValueAtTime(from, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + dur * 0.4);
  g.gain.linearRampToValueAtTime(0, t + dur);
  src.connect(f).connect(g).connect(to);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

type Call = (o: Out, to: AudioNode, t: number) => void;
const r = (a: number, b: number) => a + Math.random() * (b - a);

const bichofue: Call = (o, to, t) => {
  // the great kiskadee, on every wire in the country, saying its own name: "bi-cho-fué"
  if (o.clip?.("bichofue", to, 0.15)) return;
  note(o, to, t, 0.13, 0.13, [[0, 2500], [0.06, 3100], [0.13, 2700]], "triangle");
  note(o, to, t + 0.17, 0.1, 0.11, [[0, 2600], [0.1, 2300]], "triangle");
  note(o, to, t + 0.3, 0.3, 0.15, [[0, 2300], [0.12, 3400], [0.3, 2500]], "triangle");
};
const mirla: Call = (o, to, t) => {
  // the blackbird of the city gardens: a slow little tune
  for (let i = 0, at = t; i < 6; i++) {
    const hz = 1800 + Math.floor(r(0, 6)) * 260, d = r(0.12, 0.26);
    note(o, to, at, d, 0.1, [[0, hz], [d * 0.5, hz * r(1.03, 1.2)], [d, hz * r(0.85, 1)]]);
    at += d + r(0.04, 0.12);
  }
};
const azulejo: Call = (o, to, t) => {
  for (let i = 0; i < 9; i++) note(o, to, t + i * 0.085, 0.07, 0.07, [[0, 5200 + (i % 2) * 900], [0.07, 4300 + (i % 3) * 500]]);
};
const loros: Call = (o, to, t) => {
  // a flock of green parrots crossing overhead
  for (let i = 0; i < 9; i++) {
    const at = t + i * r(0.11, 0.16), hz = r(1300, 1900);
    note(o, to, at, 0.1, 0.045, [[0, hz], [0.04, hz * 1.5], [0.1, hz * 0.8]], "sawtooth");
  }
};
const gaviota: Call = (o, to, t) => {
  for (let i = 0; i < 4; i++) note(o, to, t + i * 0.34, 0.28, 0.07, [[0, 1100], [0.07, 1750], [0.28, 950]], "sawtooth");
};
const olas: Call = (o, to, t) => swell(o, to, t, r(3.5, 5), 0.32, 300, 900);
const viento: Call = (o, to, t) => swell(o, to, t, r(3, 5), 0.24, 260, r(500, 800), 2.5);
const ranas: Call = (o, to, t) => {
  for (let i = 0; i < 5; i++) {
    note(o, to, t + i * 0.42, 0.09, 0.09, [[0, 1250], [0.09, 1300]]);
    note(o, to, t + i * 0.42 + 0.12, 0.17, 0.11, [[0, 2050], [0.17, 2500]]);
  }
};
const grillos: Call = (o, to, t) => {
  for (let k = 0; k < 5; k++) for (let i = 0; i < 3; i++) note(o, to, t + k * 0.36 + i * 0.045, 0.034, 0.06, [[0, 4500], [0.034, 4400]]);
};
const chicharras: Call = (o, to, t) => swell(o, to, t, r(2.5, 4), 0.2, 4600, 5400, 14);
const campana: Call = (o, to, t) => {
  // the parish bell
  for (let i = 0; i < 3; i++) [1, 2.01, 2.76, 5.4].forEach((k, j) => bell(o, to, t + i * 1.1, 392 * k, 0.12 / (j + 1), 2.4 / (j + 1)));
};
function bell(o: Out, to: AudioNode, t: number, hz: number, vol: number, dur: number) {
  const osc = o.ctx.createOscillator(), g = o.ctx.createGain();
  osc.frequency.value = hz;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
  osc.connect(g).connect(to);
  osc.start(t);
  osc.stop(t + dur);
}
const afilador: Call = (o, to, t) => {
  // the knife grinder's pan pipe, up and down the street
  if (o.clip?.("afilador1", to, 0.15)) return;
  const scale = [784, 880, 988, 1175, 1319, 1568, 1760, 2093];
  [...scale, ...scale.slice(0, -1).reverse()].forEach((hz, i) => note(o, to, t + i * 0.07, 0.09, 0.07, [[0, hz], [0.09, hz * 1.01]], "triangle"));
};
const helados: Call = (o, to, t) => {
  // the ice cream cart's little bells
  for (let i = 0; i < 8; i++) bell(o, to, t + i * 0.13 + r(0, 0.02), 2637 + (i % 2) * 500, 0.05, 0.3);
};
const pito: Call = (o, to, t) => {
  // a bus says hello
  for (const [at, d] of [[0, 0.1], [0.16, 0.1], [0.32, 0.26]]) for (const hz of [440, 554]) note(o, to, t + at, d, 0.05, [[0, hz], [d, hz]], "square");
};

/** What you hear in each place; a sound listed twice comes twice as often. */
const PLACES: Partial<Record<BiomeType, Call[]>> = {
  andes_highland: [mirla, mirla, viento, viento, azulejo, helados],
  pueblo: [bichofue, azulejo, campana, mirla, afilador, loros],
  tatacoa: [viento, viento, chicharras, chicharras, grillos, bichofue],
  cartagena: [olas, olas, olas, gaviota, gaviota, helados, pito],
  cali: [bichofue, bichofue, loros, azulejo, chicharras, afilador, pito],
  comuna_13: [ranas, ranas, grillos, grillos, pito, afilador],
  coffee_hills: [bichofue, azulejo, mirla, loros],
  ciudad_perdida: [loros, ranas, chicharras, bichofue],
};
/** Play one sound of the place now. Returns how long to wait for the next one. */
export function playPlace(o: Out, biome: BiomeType) {
  const calls = PLACES[biome];
  if (!calls) return 5;
  calls[Math.floor(Math.random() * calls.length)](o, pan(o, r(-0.8, 0.8)), o.ctx.currentTime + 0.02);
  return r(1.4, 3.2);
}

/* ---------- people by the road ---------- */

/** A short piece of noise around one pitch. */
function puff(o: Out, to: AudioNode, t: number, dur: number, vol: number, glide: Glide, q: number) {
  const src = o.ctx.createBufferSource(), f = o.ctx.createBiquadFilter(), g = o.ctx.createGain();
  src.buffer = o.noise;
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(glide[0][1], t);
  for (const [at, hz] of glide.slice(1)) f.frequency.linearRampToValueAtTime(hz, t + at);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(to);
  src.start(t, Math.random());
  src.stop(t + dur + 0.01);
}
/** A whistle with two fingers in the mouth: a pure tone with some breath in it. */
function whistle(o: Out, to: AudioNode, t: number, dur: number, glide: Glide) {
  note(o, to, t, dur, 0.13, glide);
  puff(o, to, t, dur, 0.16, glide, 9);
}

/** Someone by the road reacts to what you did. No voices: a made-up one sounds like a robot. */
export function react(o: Out, what: Feat, side: number) {
  const to = pan(o, side), t = o.ctx.currentTime + 0.03;
  if (what === "hit") whistle(o, to, t, 0.75, [[0, 2500], [0.12, 2750], [0.75, 900]]); // "fiuuu": what a crash
  else if (what === "boost") {
    whistle(o, to, t, 0.2, [[0, 1500], [0.16, 2900], [0.2, 2900]]);
    whistle(o, to, t + 0.27, 0.42, [[0, 1700], [0.12, 3000], [0.42, 1500]]);
  } else for (let i = 0; i < 18; i++) puff(o, to, t + Math.floor(i / 2) * 0.15 + r(0, 0.06), 0.07, r(0.35, 0.5), [[0, r(950, 1500)]], 1.4); // two people clapping
}
