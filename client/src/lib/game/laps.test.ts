// Self-check: node --import tsx client/src/lib/game/laps.test.ts
import assert from "node:assert";
import { ALL_CIRCUITS } from "./circuits";
import { CARS } from "./garage";
import { BOX_ROWS, bends, circuitLayout, jumpSpots, lapEventFor, racingLine } from "./laps";
import { race, posAge, referee, resetRace, standings, type Racer } from "./race";
import { setTrack, lapLength, roadCurvature } from "../track";
import { PHRASES, PHRASE_MAX, TEASES, cleanPhrase } from "./taunts";
import { CHAT_MAX, cleanChat, cleanName, isRude } from "./words";

// no car is hopeless on a circuit: top speeds stay close, and each has its own strength
assert(Math.max(...CARS.map((c) => c.race.top)) / Math.min(...CARS.map((c) => c.race.top)) < 1.06);
assert.equal(new Set(CARS.map((c) => c.race.perk)).size, CARS.length);

for (const c of ALL_CIRCUITS) {
  setTrack({ kind: "circuit", biome: c.biome, shape: c.shape, laps: c.laps });
  const L = lapLength();
  const spots = jumpSpots(L, (off) => !!c.setPieces?.some((s) => off >= s.at * L && off < s.at * L + s.length));
  assert(spots.length >= 1, `${c.id}: no place for a mega ramp`);
  // you can't steer in the air, so the flight must be nearly straight
  const bend = Math.max(...spots.flatMap((s) => Array.from({ length: 90 }, (_, d) => Math.abs(roadCurvature(s + d)))));
  console.log(c.id, Math.round(L), "m", spots, "max bend", bend.toFixed(4));
  if ([1, 2].some((lap) => lapEventFor(c.biome, lap) === "salto")) assert(bend < 0.008, `${c.id}: the mega ramp flies into a bend`);
  assert.equal(lapEventFor(c.biome, 0), "none");
  assert.notEqual(lapEventFor(c.biome, 1), "none");

  // a corner has its reward on the inside, and nothing nasty hides in it
  const corners = bends(L);
  assert(corners.length >= 4, `${c.id}: only ${corners.length} corners`);
  for (const b of corners) assert(racingLine((b.from + b.to) / 2) * b.side > 0, `${c.id}: the racing line runs outside a bend`);
  for (const ev of ["none", "lluvia", "derrumbe", "salto"] as const) {
    const items = circuitLayout(L, ev, c.biome, spots, c.setPieces);
    assert(items.filter((i) => i.kind === "boost").length <= 2, `${c.id} ${ev}: too many pads`);
    assert(!items.some((i) => i.kind === "boostLine"), `${c.id} ${ev}: a turbo nobody can miss`);
    assert.equal(items.filter((i) => i.kind === "ramp").length, ev === "salto" ? spots.length : 0);
    for (const i of items) if (/rock|chicane|sacks|animal|slide|ramp|puddle/.test(i.kind)) assert(!BOX_ROWS.some((f) => Math.abs(f * L - i.off) < 14), `${c.id} ${ev}: ${i.kind} under the boxes`);
    for (const i of items) if (/rock|chicane|sacks|animal|slide/.test(i.kind)) assert(!corners.some((b) => i.off > b.from - 20 && i.off < b.to), `${c.id} ${ev}: ${i.kind} hidden in a bend`);
  }
}

// elimination order: survivors by distance, me, then the eliminated with the last one out first
resetRace(9, 1000);
race.knockout = true;
const r = (id: string, z: number) => ({ id, name: id, driver: "pixel", z }) as Racer;
race.racers = [r("b", 50), r("a", 90)];
race.out = [r("first-out", 5), r("second-out", 20)];
assert.deepEqual(standings("yo", "pixel", 40, 40, false).map((s) => s.id), ["a", "b", "me", "second-out", "first-out"]);
// with friends: you went out second, two more after you while you watched
race.outAt = 1;
assert.deepEqual(standings("yo", "pixel", 40, 40, false).map((s) => s.id), ["a", "b", "second-out", "me", "first-out"]);
// every game picks the same referee: the first by id who is still connected
const seen = (id: string, lastSeen: number) => ({ id, z: 0, lastSeen }) as Racer;
race.racers = [seen("b", 9000), seen("c", 9000)];
assert.equal(referee("a", 10000), "a");
race.racers = [seen("b", 1000), seen("c", 9000)];
assert.equal(referee("d", 10000), "c");
// a friend's position is moved on by its age, only when both clocks can be compared
assert(Math.abs(posAge(10.2, 10.1) - 0.1) < 1e-9 && Math.abs(posAge(10, 10.1) + 0.1) < 1e-9);
for (const at of [undefined, NaN, Infinity, 3, 99]) assert.equal(posAge(10, at), 0);
console.log("laps ok");

// podium phrases come from other players: always one short, clean line
assert.equal(cleanPhrase("  ¡Hola\n\u202e parce!  "), "¡Hola parce!");
assert.equal(cleanPhrase("x".repeat(500)).length, PHRASE_MAX);
assert.equal(cleanPhrase({ toString: () => "no" }), "");

// the word filter: catches the usual tricks, leaves normal Spanish and English alone
for (const x of ["puta", "PUTA!", "La Puta", "LaPuta", "p.u.t.a", "p u t a", "puuuuta", "put4", "h1jueputa", "Hijueputa99", "malparidos", "maricón", "coño", "fuck", "FUUUCK", "sh1t", "$hit", "xXfuckerXx", "nigger"]) assert(isRude(x), `not caught: ${x}`);
for (const x of ["Computador", "Disputa", "Reputación", "Putumayo", "El cono", "20 años", "Ana", "Nigeria", "Mona", "Negrita", "Class 1", "Leo455", "Scunthorpe", "Shiitake", "Dick", "¡Qué chimba!", "Parcero", "A B C", "¡Con toda!", ...PHRASES, ...TEASES.map((t) => t.text)]) assert(!isRude(x), `wrongly caught: ${x}`);
assert.equal(cleanPhrase("eres una puta"), "");
assert.equal(cleanName("  Ana  "), "Ana");
assert.equal(cleanName("Puta", "x"), "x");
assert.equal(cleanName({}, "x"), "x");
assert.equal(cleanChat("  hola\n parce "), "hola parce");
assert.equal(cleanChat("eres una puta"), "");
assert.equal(cleanChat({}), "");
assert.equal(cleanChat("x".repeat(500)).length, CHAT_MAX);
console.log("words ok");
