// Self-check: node --import tsx client/src/lib/game/batch.test.ts
import assert from "node:assert";
import * as THREE from "three";
import { batchStill } from "./batch";

const geo = new THREE.BoxGeometry(), mat = new THREE.MeshBasicMaterial();
const house = (x: number, glow = false) => {
  const g = new THREE.Group(), m = new THREE.Mesh(geo, mat);
  m.position.y = 2;
  g.add(m);
  if (glow) g.add(new THREE.Sprite());
  g.position.set(x, 0, -x);
  g.rotation.y = x;
  g.scale.setScalar(1.5);
  return g;
};
const objs = [house(10), house(400), house(30, true)];
const { batches, rest } = batchStill(objs);
assert.deepEqual(rest, [objs[2]], "one with a glow stays on its own");
assert.equal(batches.length, 1, "light pieces share one batch however far apart");
assert.equal(batches[0].count, 2);
batches[0].updateMatrixWorld(true);
const got = new THREE.Matrix4();
[0, 1].forEach((i) => {
  batches[0].getMatrixAt(i, got);
  got.premultiply(batches[0].matrixWorld);
  const want = objs[i].children[0].matrixWorld.elements;
  got.elements.forEach((v, k) => assert(Math.abs(v - want[k]) < 1e-3, "every copy stands exactly where it was"));
});
assert(batches[0].userData.reach > 270, "reach covers both ends");
const heavy = new THREE.SphereGeometry(1, 64, 64);
objs.slice(0, 2).forEach((o) => ((o.children[0] as THREE.Mesh).geometry = heavy));
assert.equal(batchStill(objs.slice(0, 2)).batches.length, 2, "heavy pieces are split by area");
console.log("batch ok");
