// Self-check: node --import tsx client/src/lib/game/save.test.ts
import assert from "node:assert";
import { avatarOf } from "./garage";
import { cleanProfile } from "../stores/useProfile";
import { makePlayerCode, mergeSaves, readPlayerCode, showPlayerCode, type Save } from "./save";

const code = makePlayerCode();
assert.equal(readPlayerCode(showPlayerCode(code).toLowerCase() + " "), code);
assert.equal(readPlayerCode("ABCD"), null);
assert.equal(readPlayerCode("ABCD-EFGH-JKL0"), null);

// broken or old saves never crash the game
const empty = cleanProfile(null);
assert.deepEqual(cleanProfile({ wallet: "lots", ownedCars: {}, progress: 3, online: { wins: "x" } }), empty);
assert.equal(cleanProfile({ wallet: 5 }).wallet, 5);

const save = (name: string, p: object): Save => ({ name, highScore: 0, profile: cleanProfile(p) });
const phone = save("Ana", { wallet: 10, ownedCars: ["rally7", "a"], bestLaps: { cali: 30, sopo: 40 }, trophies: { x: "gold" }, circuitWins: { cali: 2 }, progress: { games: 9 }, online: { races: 3, wins: 1, rivals: { Leo: { won: 1, lost: 2 } } } });
const laptop = save("Otro", { wallet: 900, ownedCars: ["rally7", "b"], bestLaps: { cali: 28 }, trophies: { x: "bronze", y: "silver" }, circuitWins: { cali: 1, sopo: 4 }, progress: { games: 4 }, online: { races: 2, wins: 2, rivals: { Leo: { won: 2, lost: 0 }, Mia: { won: 1, lost: 0 } } } });
const both = mergeSaves(phone, laptop);
assert.equal(both.name, "Ana");
assert.equal(both.profile.wallet, 10); // the one that played more, not the sum
assert.deepEqual(both.profile.ownedCars, ["rally7", "a", "b"]);
assert.deepEqual(both.profile.bestLaps, { cali: 28, sopo: 40 });
assert.deepEqual(both.profile.trophies, { x: "gold", y: "silver" });
assert.deepEqual(both.profile.circuitWins, { cali: 2, sopo: 4 });
assert.deepEqual(both.profile.online, { races: 3, wins: 2, rivals: { Leo: { won: 2, lost: 2 }, Mia: { won: 1, lost: 0 } } });
assert.deepEqual(mergeSaves(both, laptop), both); // merging again changes nothing
assert.equal(avatarOf("👑", "oso"), "👑");
assert.equal(avatarOf("<img src=x>", "oso"), "🐻"); // a friend can send anything
console.log("save ok");
