import * as THREE from "three";

const CELL = 150; // metres
const HEAVY = 6000; // triangles

/** Anything besides plain meshes (glows, speech bubbles)? Then it can't be drawn together with its copies. */
const plain = (o: THREE.Object3D) => {
  let ok = true;
  o.traverse((c) => {
    const m = c as THREE.Mesh & { isSprite?: boolean; isLine?: boolean; isPoints?: boolean; isLight?: boolean; isSkinnedMesh?: boolean };
    if (m.isSprite || m.isLine || m.isPoints || m.isLight || m.isSkinnedMesh || !c.visible || (m.isMesh && Array.isArray(m.material))) ok = false;
  });
  return ok;
};

/**
 * Draw all the copies of each piece of still scenery in one go: a lap goes from thousands of draw calls to hundreds.
 * Heavy pieces are split by area, so the ones behind you are still skipped.
 * Returns the batches (each `userData.reach` metres around its position), and the objects left out.
 */
export function batchStill(objs: THREE.Object3D[]) {
  const rest: THREE.Object3D[] = [], sorts = new Map<string, THREE.Mesh[]>();
  for (const o of objs) {
    if (!plain(o)) {
      rest.push(o);
      continue;
    }
    o.updateMatrixWorld(true);
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      const key = `${m.geometry.uuid} ${(m.material as THREE.Material).uuid} ${m.castShadow} ${m.receiveShadow} ${m.renderOrder}`;
      if (!sorts.has(key)) sorts.set(key, []);
      sorts.get(key)!.push(m);
    });
  }
  const batches: THREE.InstancedMesh[] = [], at = new THREE.Vector3(), local = new THREE.Matrix4();
  for (const all of Array.from(sorts.values())) {
    const g = all[0].geometry, heavy = ((g.index ?? g.attributes.position).count / 3) * all.length > HEAVY;
    const cells = new Map<string, THREE.Mesh[]>();
    for (const m of all) {
      at.setFromMatrixPosition(m.matrixWorld);
      const cell = heavy ? `${Math.floor(at.x / CELL)} ${Math.floor(at.z / CELL)}` : "";
      if (!cells.has(cell)) cells.set(cell, []);
      cells.get(cell)!.push(m);
    }
    for (const list of Array.from(cells.values())) {
      const b = new THREE.InstancedMesh(g, list[0].material, list.length), box = new THREE.Box3();
      for (const m of list) box.expandByPoint(at.setFromMatrixPosition(m.matrixWorld));
      box.getCenter(b.position);
      const back = new THREE.Matrix4().makeTranslation(-b.position.x, -b.position.y, -b.position.z);
      list.forEach((m, i) => b.setMatrixAt(i, local.multiplyMatrices(back, m.matrixWorld)));
      b.castShadow = list[0].castShadow;
      b.receiveShadow = list[0].receiveShadow;
      b.renderOrder = list[0].renderOrder;
      b.userData.reach = box.getSize(at).length() / 2;
      batches.push(b);
    }
  }
  return { batches, rest };
}
