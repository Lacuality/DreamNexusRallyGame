// run: node --import tsx client/src/lib/game/ghost.test.ts
import assert from "node:assert";
import { ALL_CIRCUITS, CIRCUITS, circuitById } from "./circuits";
import { decodeGhost, encodeGhost, ghostAt, ghostTimeAt, type Ghost } from "./ghost";
import { loopData } from "../track";

const c = CIRCUITS[1];
const total = loopData(c.shape).length * c.laps;
const time = total / 41.3;
const g: Ghost = { circuitId: c.id, name: "Ñoño 🐰", car: "rally7", driver: "pixel", paint: "dn", time, z: [], lat: [] };
for (let t = 0; t <= time; t += 0.25) {
  g.z.push(t * 41.3);
  g.lat.push(Math.sin(t) * 10.8);
}
const code = encodeGhost(g);
const back = decodeGhost(code)!;
assert(back, "a real ghost survives the trip");
assert.equal(back.name, g.name);
assert(code.length < 2000, `link too long: ${code.length}`);
g.z.forEach((z, i) => assert(Math.abs(z - back.z[i]) < 0.11 && Math.abs(g.lat[i] - back.lat[i]) < 0.11, `sample ${i}`));
for (const t of [0, 3.1, time / 2, time - 0.05]) assert(Math.abs(ghostTimeAt(back, ghostAt(back, t).z) - t) < 0.02, `gap at ${t}`);
assert(Math.abs(ghostAt(back, time).z - total) < 0.2, "ends on the line");

// links nobody should trust
const [head, body] = code.split(".");
const forge = (h: unknown) => `${Buffer.from(JSON.stringify(h)).toString("base64url")}.${body}`;
for (const bad of ["", "x", "%%%.%%%", head, `${head}.`, `${head}.${body.slice(0, 200)}`, forge(null), forge(["nope", "a", "rally7", "pixel", "dn", time * 1000]), forge([c.id, "a", "rally7", "pixel", "dn", 1000]), forge([c.id, { a: 1 }, "rally7", "pixel", "dn", time * 1000]), forge([c.id, "a", "__proto__", "pixel", "dn", time * 1000])])
  assert.equal(decodeGhost(bad), null, bad.slice(0, 40));

// mirrored circuits: same lap, opposite bends
for (const a of CIRCUITS) {
  const p = loopData(a.shape), q = loopData(circuitById(`${a.id}_espejo`).shape);
  assert.equal(p.length, q.length);
  p.ks.forEach((k, i) => assert(Math.abs(k + q.ks[i]) < 1e-3, `${a.id} ${i}`));
}
assert.equal(new Set(ALL_CIRCUITS.map((x) => x.id)).size, 12);
console.log("ghost ok, link code length", code.length);
