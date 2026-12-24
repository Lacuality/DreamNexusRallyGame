import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { toonMat } from "./toon";

type V3 = [number, number, number];
type MatParams = Partial<THREE.MeshStandardMaterialParameters>;

/** A tube through `pts` whose thickness changes along the way: tails, beaks, tufts of hair, bars. */
export function taper(pts: V3[], radius: (t: number) => number, segs = 14, radial = 8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, segs, 1, radial);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, c);
    const r = Math.max(0.002, radius(i / segs));
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}

/** Builds a model out of simple shapes. Plain colours are painted on, so they all share one mesh: phones draw few big things faster than many small ones. */
export class Sculpt {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  private painted: THREE.MeshStandardMaterial;
  constructor(private roughness = 0.85) {
    this.painted = toonMat({ color: "#ffffff", vertexColors: true, roughness });
  }

  mat(color: string, extra: MatParams = {}) {
    const key = color + JSON.stringify(extra, (_k, v) => (v?.isTexture ? v.uuid : v));
    let m = this.mats.get(key);
    if (!m) this.mats.set(key, (m = toonMat({ color, roughness: this.roughness, ...extra })));
    return m;
  }
  put(m: THREE.Material | string, geo: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    const mat = typeof m === "string" ? this.painted : m;
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (typeof m === "string") {
      const c = new THREE.Color(m), n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(col, i * 3);
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    }
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...at));
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat)!.push(g);
    return this;
  }
  /** An egg shape: centre, then half-sizes. */
  ball(m: THREE.Material | string, at: V3, r: V3, rot?: V3, detail = 16) {
    return this.put(m, new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7)).scale(...r), at, rot);
  }
  /** The same egg on the left and on the right. */
  pair(m: THREE.Material | string, at: V3, r: V3, rot: V3 = [0, 0, 0], detail = 12) {
    this.ball(m, at, r, rot, detail);
    return this.ball(m, [-at[0], at[1], at[2]], r, [rot[0], -rot[1], -rot[2]], detail);
  }
  box(m: THREE.Material | string, at: V3, size: V3, rot?: V3) {
    return this.put(m, new THREE.BoxGeometry(...size), at, rot);
  }
  build(g = new THREE.Group(), shadow = true) {
    this.parts.forEach((geos, m) => {
      const me = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos)! : geos[0], m);
      me.castShadow = me.receiveShadow = shadow;
      g.add(me);
    });
    this.parts.clear();
    return g;
  }
}
