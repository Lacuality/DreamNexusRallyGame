// Self-check: node --import tsx client/src/lib/game/street.test.ts
import assert from "node:assert";
import { existsSync } from "node:fs";
import { feat, sells, STREET } from "./street";

const calm = { spin: 0, nitroUses: 1, hitsLanded: 0, lastPos: 4 };
assert.equal(feat(calm, calm), null, "just driving by: nobody says anything");
assert.equal(feat(calm, { ...calm, nitroUses: 2 }), "boost");
assert.equal(feat(calm, { ...calm, lastPos: 3 }), "pass");
assert.equal(feat(calm, { ...calm, lastPos: 5 }), null, "being overtaken is no feat");
assert.equal(feat({ ...calm, lastPos: 0 }, calm), null, "nor is the start");
assert.equal(feat(calm, { ...calm, spin: 0.7, lastPos: 3 }), "hit");
assert.equal(feat({ ...calm, spin: 0.7 }, { ...calm, spin: 0.6 }), null, "one spin, one reaction");
for (const s of Object.values(STREET)) for (const k of ["hit", "boost", "pass"] as const) assert(s![k].length >= 2);
for (const [place, s] of Object.entries(STREET)) {
  assert(s!.looks.some(sells), `${place} has a seller`);
  for (const [clip] of s!.calls) assert(existsSync(new URL(`../../../public/sounds/calle/${clip}.mp3`, import.meta.url)), clip);
}
console.log("street ok");
