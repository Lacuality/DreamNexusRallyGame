// Self-check: node --import tsx client/src/lib/game/vote.test.ts
import assert from "node:assert";
import { ALL_CIRCUITS, CIRCUITS } from "./circuits";
import { pickRace, nextStarter, shouldStart, type Voter } from "./vote";

const v = (id: string, map?: string, kind?: Voter["kind"], state: Voter["state"] = "ready"): Voter => ({ id, map, kind, state });
assert.deepEqual(pickRace([v("a", "cali", "race"), v("b", "cali", "knockout"), v("c", "guatape", "knockout")], null), { circuitId: "cali", kind: "knockout" });
// a tie: only the tied ones can come out
const tie = [0, 0.49, 0.5, 0.99].map((r) => pickRace([v("a", "cali"), v("b", "guatape")], null, () => r).circuitId);
assert.deepEqual(new Set(tie), new Set(["cali", "guatape"]));
// no votes: another circuit than last time, same kind of race
for (let i = 0; i < 20; i++) {
  const p = pickRace([v("a"), v("b")], { circuitId: "cali", kind: "race" }, () => i / 20);
  assert(p.circuitId !== "cali" && CIRCUITS.some((c) => c.id === p.circuitId) && p.kind === "race");
}
// votes come from other phones: rubbish doesn't count
const junk = pickRace([v("a", "nope", "nope" as never), v("b", undefined)], null);
assert(ALL_CIRCUITS.some((c) => c.id === junk.circuitId) && junk.kind === "loco");
// one game sends the start, and only when everyone is ready
const two = [v("b"), v("a")];
assert(shouldStart("a", two) && !shouldStart("b", two));
assert(!shouldStart("a", [v("a")]), "never alone");
assert(!shouldStart("a", [v("a"), v("b", undefined, undefined, "lobby")]) && !shouldStart("a", [v("a"), v("b", undefined, undefined, "racing")]));
// the countdown is over: the first ready one starts it, the next one only if that game stays silent
const late = [v("c"), v("a"), v("b", undefined, undefined, "lobby")];
assert(!nextStarter("a", late, 1000) && nextStarter("a", late, 2600) && !nextStarter("c", late, 2600) && nextStarter("c", late, 4100));
assert(!nextStarter("b", late, 9000) && !nextStarter("a", [v("a")], 9000));
console.log("vote ok");
