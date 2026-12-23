// Self-check: node --import tsx client/src/lib/game/laps.test.ts
import assert from "node:assert";
import { ALL_CIRCUITS } from "./circuits";
import { jumpSpots, lapEventFor } from "./laps";
import { race, resetRace, standings, type Racer } from "./race";
import { setTrack, lapLength, roadCurvature } from "../track";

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
}

// elimination order: survivors by distance, me, then the eliminated with the last one out first
resetRace(9, 1000);
race.knockout = true;
const r = (id: string, z: number) => ({ id, name: id, driver: "pixel", z }) as Racer;
race.racers = [r("b", 50), r("a", 90)];
race.out = [r("first-out", 5), r("second-out", 20)];
assert.deepEqual(standings("yo", "pixel", 40, 40, false).map((s) => s.id), ["a", "b", "me", "second-out", "first-out"]);
console.log("laps ok");
