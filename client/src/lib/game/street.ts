import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { tex } from "./caribe";
import { Sculpt, taper } from "./sculpt";
import type { BiomeType } from "../track";

/** The people by the road, how they react to you, and each town's own roadside sights (−x faces the road). */

type Look = "ruana" | "paisa" | "gorra" | "vueltiao" | "palenquera" | "flor" | "vendedor";
/** What you did that makes someone by the road react. */
export type Feat = "hit" | "boost" | "pass";

/** Who stands by the road in each place, what they say, and what its sellers really call out (recordings in sounds/calle, see Credits). Sayings stay in Spanish in both languages: that is how you hear them there. */
export const STREET: Partial<Record<BiomeType, { looks: Look[]; calls: [clip: string, says: string][] } & Record<Feat, string[]>>> = {
  andes_highland: {
    looks: ["ruana", "vendedor", "flor", "vendedor", "gorra", "vendedor"],
    calls: [["mango1", "¡Mangos, mangos!"], ["mango2", "¡Mangos, mangos!"], ["hormigas", "¡Hormigas culonas!"], ["aguacate1", "¡Aguacate!"]],
    hit: ["¡Juemadre!", "¡Uy, qué pena!"],
    boost: ["¡Hágale, sumercé!", "¡Dele, chino, dele!"],
    pass: ["¡Quiubo, mano!", "¡Uy, qué chévere!"],
  },
  pueblo: {
    looks: ["paisa", "vendedor", "flor", "vendedor", "gorra", "vendedor"],
    calls: [["aguacate2", "¡Aguacates!"], ["melcochas1", "¡Melcochas!"], ["melcochas2", "¡Melcochas!"]],
    hit: ["¡Eh, Ave María!", "¡Ay, mijo!"],
    boost: ["¡Hágale, pues!", "¡Dele, mijo, dele!"],
    pass: ["¡Qué chimba, parce!", "¡Qué belleza!"],
  },
  comuna_13: {
    looks: ["gorra", "vendedor", "flor", "vendedor", "gorra", "vendedor"],
    calls: [["aguacate2", "¡Aguacates!"]],
    hit: ["¡Uy, parce!", "¡Qué visaje!"],
    boost: ["¡Dele gas, dele gas!", "¡Hágale, parcero!"],
    pass: ["¡Qué chimba, parce!", "¡Breve, mi rey!"],
  },
  cali: {
    looks: ["gorra", "vendedor", "flor", "vendedor", "gorra", "vendedor"],
    calls: [["afilador1", "¡El afilador!"], ["afilador2", "¡El afilador!"]],
    hit: ["¡Ve, mirá ve!", "¡Uy, qué golpe, vé!"],
    boost: ["¡Oiga, mire, vea!", "¡Dele, dele, vé!"],
    pass: ["¡Qué chévere, vé!", "¡Eso, mijo, eso!"],
  },
  cartagena: {
    looks: ["vueltiao", "palenquera", "gorra", "palenquera", "vueltiao", "palenquera"],
    calls: [["cocadas", "¡Cocadas!"]],
    hit: ["¡Ajá, ¿y entonces?!", "¡Cógela suave!"],
    boost: ["¡Ay, hombe, qué rápido!", "¡Dale, mi vale!"],
    pass: ["¡Eche, qué nota!", "¡Eso es, primo!"],
  },
  tatacoa: {
    looks: ["vueltiao", "vendedor", "flor", "vendedor", "ruana", "vendedor"],
    calls: [["rellenas1", "¡Rellenas!"], ["rellenas2", "¡Rellenas!"]],
    hit: ["¡Uy, casi me pisa!", "¡Ay, juemadre!"],
    boost: ["¡Hágale, vecino!", "¡Métale, métale!"],
    pass: ["¡Eso es, mijo!", "¡Quiubo, mano!"],
  },
};
export const sells = (look: Look) => look === "vendedor" || look === "palenquera";
const ALL = Object.entries(STREET).flatMap(([b, s]) => s!.looks.map((look, i) => [`gente_${b}_${i}`, look] as const));

export interface Doings { spin: number; nitroUses: number; hitsLanded: number; lastPos: number }
/** What the player just did that is worth a reaction, comparing now with a moment ago. */
export function feat(was: Doings, now: Doings): Feat | null {
  if (now.spin > 0 && was.spin <= 0) return "hit";
  if (now.hitsLanded > was.hitsLanded || (was.lastPos > 0 && now.lastPos > 0 && now.lastPos < was.lastPos)) return "pass";
  return now.nitroUses > was.nitroUses ? "boost" : null;
}

const bubbles = new Map<string, THREE.Texture>();
/** The speech bubble with `text` on it (drawn once). */
export function bubbleTex(text: string) {
  let t = bubbles.get(text);
  if (!t) bubbles.set(text, (t = drawBubble(text)));
  return t;
}
function drawBubble(text: string) {
  return tex(512, 176, (c) => {
    c.fillStyle = "#ffffff";
    c.strokeStyle = "#15171c";
    c.lineWidth = 9;
    c.beginPath();
    c.roundRect(8, 8, 496, 118, 50);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(222, 124);
    c.lineTo(256, 168);
    c.lineTo(290, 124);
    c.fill();
    c.stroke();
    c.fillRect(226, 112, 60, 13);
    c.fillStyle = "#15171c";
    let size = 62;
    do c.font = `900 ${size--}px 'Arial Black', Arial, sans-serif`;
    while (c.measureText(text).width > 440);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 256, 70);
  });
}
function bubble() {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, toneMapped: false, depthWrite: false }));
  s.name = "bubble";
  s.center.set(0.5, 0);
  s.scale.set(4.4, 1.51, 1);
  s.position.y = 2.95;
  s.visible = false;
  return s;
}

const SKINS = ["#8d5a3b", "#c98a5e", "#6b412a", "#e0ab80", "#a56d47"];
const SHIRTS = ["#ff5a5f", "#24a0ce", "#ffd23f", "#3fae5a", "#ff8a1f", "#b04fc4", "#ffffff"];

function neighbour(look: Look, k: number) {
  const s = new Sculpt(), g = new THREE.Group(), body = new THREE.Group();
  const skin = look === "palenquera" ? "#6b412a" : SKINS[k % 5], shirt = SHIRTS[(k * 3) % 7], hair = "#1d1512", woman = look === "flor" || look === "palenquera" || (look === "vendedor" && k % 2 === 1);
  const cap = (geo: THREE.BufferGeometry, m: string, x: number, y: number, z = 0) => s.put(m, geo, [x, y, z]);
  if (look === "palenquera") {
    // the fruit sellers of San Basilio de Palenque: a wide bright dress and a bowl of fruit on the head
    cap(new THREE.CylinderGeometry(0.2, 0.52, 0.95, 16), "#ffd23f", 0, 0.5), cap(new THREE.CylinderGeometry(0.44, 0.53, 0.2, 16), "#2456c8", 0, 0.26), cap(new THREE.CylinderGeometry(0.505, 0.55, 0.14, 16), "#d8262e", 0, 0.1);
    cap(new THREE.TorusGeometry(0.27, 0.085, 8, 18).rotateX(Math.PI / 2), "#ffd23f", 0, 1.32);
    s.ball("#d8262e", [0, 1.82, -0.01], [0.23, 0.14, 0.23]).put("#dfe5ea", new THREE.CylinderGeometry(0.42, 0.26, 0.16, 18), [0, 2.0, 0]);
    ["#ff8a1f", "#7fb63a", "#d8262e", "#ffd23f", "#ff8a1f", "#7fb63a", "#ffd23f"].forEach((c, i) => s.ball(c, [Math.cos(i) * (i ? 0.22 : 0), 2.14 + (i ? 0 : 0.12), Math.sin(i) * (i ? 0.22 : 0)], [0.13, 0.13, 0.13], undefined, 10));
  } else {
    for (const x of [-0.12, 0.12]) cap(new THREE.CapsuleGeometry(0.1, 0.52, 4, 10), woman ? "#33568a" : "#4a4f5c", x, 0.45), s.ball("#1d1f26", [x, 0.07, 0.05], [0.11, 0.08, 0.17], undefined, 10);
  }
  s.put(shirt, new THREE.CapsuleGeometry(0.24, 0.36, 5, 14).scale(1, 1, 0.8), [0, 1.1, 0]);
  if (look === "ruana") cap(new THREE.CylinderGeometry(0.17, 0.52, 0.62, 4, 1).rotateY(Math.PI / 4), "#7a4a30", 0, 1.16), cap(new THREE.CylinderGeometry(0.44, 0.49, 0.08, 4, 1).rotateY(Math.PI / 4), "#e8dcc0", 0, 0.93);
  if (look === "paisa") s.box("#f4efe2", [0, 1.12, 0.21], [0.2, 0.5, 0.05]).put("#8a5a2b", taper([[-0.24, 1.38, 0.08], [0.05, 1.1, 0.25], [0.28, 0.82, 0.08]], () => 0.022, 10, 6)).box("#8a5a2b", [0.32, 0.74, 0.05], [0.09, 0.26, 0.24]);
  if (look === "vendedor") {
    // a tray full of things to sell
    s.put("#e23b3b", new RoundedBoxGeometry(0.72, 0.2, 0.42, 2, 0.04), [0, 0.98, 0.42]);
    for (let i = 0; i < 8; i++) s.ball(SHIRTS[i % 6], [-0.26 + (i % 4) * 0.17, 1.13, 0.33 + (i > 3 ? 0.17 : 0)], [0.08, 0.1, 0.08], undefined, 8);
  }
  // head: big, like the drivers'
  s.ball(skin, [0, 1.6, 0], [0.235, 0.25, 0.225]).ball(skin, [0, 1.58, 0.225], [0.035, 0.035, 0.04], undefined, 8).pair(skin, [0.23, 1.59, 0], [0.04, 0.06, 0.04], undefined, 8);
  s.pair("#ffffff", [0.085, 1.65, 0.185], [0.05, 0.058, 0.035], undefined, 10).pair("#1a1210", [0.085, 1.65, 0.212], [0.026, 0.032, 0.02], undefined, 8);
  s.ball("#7a2320", [0, 1.49, 0.185], [0.095, 0.06, 0.045], undefined, 10).ball("#ffffff", [0, 1.515, 0.205], [0.075, 0.018, 0.03], undefined, 8);
  if (look !== "palenquera") s.ball(hair, [0, 1.68, -0.045], [0.25, 0.225, 0.225]);
  if (woman && look !== "palenquera") s.ball(hair, [0, 1.48, -0.13], [0.24, 0.3, 0.13]);
  if (look === "flor") s.ball("#ff4f8a", [0.2, 1.8, 0.08], [0.09, 0.09, 0.05], undefined, 8).ball("#ffd23f", [0.21, 1.8, 0.13], [0.03, 0.03, 0.02], undefined, 6);
  if (look === "gorra") s.put(shirt, new THREE.SphereGeometry(0.262, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), [0, 1.7, -0.01]).put(shirt, new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16).scale(1, 1, 1.1), [0, 1.715, 0.2]);
  if (look === "vueltiao" || look === "ruana" || look === "paisa" || look === "vendedor") {
    // vueltiao: cream cane with black rings. aguadeño: plain, with a black ribbon
    const cane = look === "ruana" ? "#5a4636" : "#f3e6c4", band = "#1d1a18";
    s.put(cane, new THREE.CylinderGeometry(0.46, 0.48, 0.03, 24), [0, 1.79, 0]).put(cane, new THREE.CylinderGeometry(0.19, 0.245, 0.22, 20), [0, 1.9, 0]).put(band, new THREE.CylinderGeometry(0.247, 0.25, 0.05, 20), [0, 1.825, 0]);
    if (look === "vueltiao") for (const r of [0.32, 0.42]) s.put(band, new THREE.TorusGeometry(r, 0.012, 5, 28).rotateX(Math.PI / 2), [0, 1.808, 0]);
  }
  // one hand rests on the hip
  s.put(shirt, taper([[-0.25, 1.32, 0], [-0.44, 1.14, 0]], () => 0.075, 3, 8)).put(skin, taper([[-0.44, 1.14, 0], [-0.27, 0.93, 0.08]], () => 0.055, 3, 8));
  s.build(body);
  // the other one waves
  const a = new Sculpt();
  a.put(shirt, taper([[0, 0, 0], [0.16, 0.14, 0]], () => 0.078, 3, 8)).put(skin, taper([[0.16, 0.14, 0], [0.24, 0.48, 0.04]], () => 0.055, 3, 8)).ball(skin, [0.25, 0.56, 0.04], [0.075, 0.095, 0.05], undefined, 10);
  const arm = a.build();
  arm.name = "arm";
  arm.position.set(0.25, 1.3, 0);
  body.add(arm);
  body.rotation.y = -Math.PI / 2;
  body.scale.setScalar(1.3); // a little bigger than life: you pass at 100 km/h
  g.add(body, bubble());
  return g;
}

/* ---------------- roadside sights ---------------- */

/** Guatapé's parish church: white and red, two towers. */
function iglesia() {
  const s = new Sculpt(), w = "#fbf6ea", r = "#c8322b", dark = "#3a2420";
  s.box(w, [5, 4.5, 0], [10, 9, 9]).box(r, [5, 0.5, 0], [10.2, 1, 9.2]).box(r, [5, 9.1, 0], [10.4, 0.4, 9.4]);
  const gable = new THREE.Shape([[-4.9, 0], [4.9, 0], [0, 3.2]].map(([x, y]) => new THREE.Vector2(x, y)));
  s.put("#b5583a", new THREE.ExtrudeGeometry(gable, { depth: 10.2, bevelEnabled: false }).rotateY(Math.PI / 2), [0.1, 9.3, 0]);
  for (const z of [-3.7, 3.7]) {
    s.box(w, [0, 6.5, z], [2.8, 13, 2.8]);
    for (const y of [1, 5, 9.3, 13]) s.box(r, [0, y, z], [3.05, 0.4, 3.05]);
    s.box(dark, [-1.42, 11.2, z], [0.1, 2.2, 1.1]).box("#ffd890", [-1.42, 7.2, z], [0.1, 1.5, 0.8]);
    s.put(r, new THREE.ConeGeometry(1.9, 3.4, 8), [0, 14.9, z]).box("#ffd23f", [0, 17.3, z], [0.14, 1.6, 0.14]).box("#ffd23f", [0, 17.5, z], [0.14, 0.14, 0.8]);
  }
  s.box(dark, [-0.05, 1.9, 0], [0.3, 3.8, 2.3]).put(dark, new THREE.CylinderGeometry(1.15, 1.15, 0.3, 20), [-0.05, 3.8, 0], [0, 0, Math.PI / 2]);
  s.put("#24a0ce", new THREE.CylinderGeometry(0.95, 0.95, 0.2, 20), [-0.08, 7.2, 0], [0, 0, Math.PI / 2]).put("#ffd23f", new THREE.TorusGeometry(0.98, 0.13, 8, 22), [-0.15, 7.2, 0], [0, Math.PI / 2, 0]);
  return s.build();
}

/** The salt cathedral of Zipaquirá: a tunnel into the rock with its cross of light. */
function catedralSal() {
  const s = new Sculpt(), rock = s.mat("#5b5f6a", { flatShading: true }), glow = s.mat("#9fd8ff", { emissive: "#3f9dff", emissiveIntensity: 1.5 });
  s.put(rock, new THREE.IcosahedronGeometry(6.5, 1).scale(0.8, 1.05, 1.35), [4.8, 2, 0]).put(rock, new THREE.IcosahedronGeometry(4, 1), [4, 1, 7]).put(rock, new THREE.IcosahedronGeometry(3.6, 1), [4, 0.6, -7]);
  s.put("#0c1322", new THREE.CylinderGeometry(2.5, 2.5, 0.6, 24), [-0.5, 2.6, 0], [0, 0, Math.PI / 2]).box("#0c1322", [-0.5, 1.3, 0], [0.6, 2.6, 5]);
  s.put("#e8e4da", new THREE.TorusGeometry(2.65, 0.24, 8, 26), [-0.8, 2.6, 0], [0, Math.PI / 2, 0]);
  s.box(glow, [-0.95, 2.7, 0], [0.12, 3.4, 0.5]).box(glow, [-0.95, 3.35, 0], [0.12, 0.5, 2]);
  return s.build();
}

/** The desert was once full of giants: the bones of the great caiman of Villavieja. */
function fosil() {
  const s = new Sculpt(), bone = "#f1e6cd";
  s.put("#c4683e", new THREE.CylinderGeometry(4.6, 5.2, 0.7, 16).scale(0.62, 1, 1.35), [0, 0.2, 0]);
  s.put(bone, taper([[0, 1.0, -6], [0, 2.0, -3], [0, 2.3, 0], [0, 1.9, 2.6]], (t) => 0.12 + Math.sin(t * Math.PI) * 0.14, 24, 8));
  for (let i = 0; i < 8; i++) {
    const z = -2.6 + i * 0.68, w = 0.75 + Math.sin((i / 7) * Math.PI) * 0.55;
    for (const x of [-1, 1]) s.put(bone, taper([[0, 2.15, z], [x * w, 1.8, z], [x * w * 1.05, 0.9, z + 0.1], [x * w * 0.4, 0.55, z + 0.15]], (t) => 0.12 - t * 0.07, 10, 6));
    s.box(bone, [0, 2.5, z], [0.1, 0.5, 0.22]);
  }
  // a long skull with the mouth open
  s.put(bone, new RoundedBoxGeometry(1.15, 0.6, 1.2, 2, 0.2), [0, 2.0, 3.2]).put(bone, new RoundedBoxGeometry(0.72, 0.32, 2.2, 2, 0.13), [0, 2.1, 4.6], [-0.18, 0, 0]).put(bone, new RoundedBoxGeometry(0.72, 0.2, 2.5, 2, 0.09), [0, 1.35, 4.3], [0.16, 0, 0]);
  s.pair("#3a241a", [0.42, 2.25, 3.35], [0.2, 0.2, 0.22], undefined, 10);
  for (let i = 0; i < 6; i++) for (const x of [-0.3, 0.3]) s.put(bone, new THREE.ConeGeometry(0.07, 0.28, 5), [x, 1.97 + i * 0.06, 3.9 + i * 0.32], [Math.PI, 0, 0]).put(bone, new THREE.ConeGeometry(0.07, 0.26, 5), [x, 1.42 - i * 0.055, 3.75 + i * 0.32]);
  return s.build();
}

/** La India Catalina, in bronze on her pedestal. */
function catalina() {
  const s = new Sculpt(0.35), bronze = s.mat("#8a6a3a", { metalness: 0.45 });
  s.put("#e9e0cc", new THREE.CylinderGeometry(1.2, 1.6, 2.4, 8), [0, 1.2, 0]).put("#d2c6aa", new THREE.CylinderGeometry(2.4, 2.6, 0.4, 16), [0, 0.2, 0]);
  s.put(bronze, taper([[0.1, 2.4, 0.22], [-0.05, 3.2, 0.2], [0, 3.9, 0.08]], (t) => 0.15 + t * 0.06, 8, 10)).put(bronze, taper([[0.35, 2.4, -0.2], [0.05, 3.2, -0.16], [0, 3.9, -0.06]], (t) => 0.14 + t * 0.06, 8, 10));
  s.put(bronze, new THREE.CylinderGeometry(0.3, 0.42, 0.7, 14), [0, 3.85, 0]).put(bronze, new THREE.CapsuleGeometry(0.27, 0.6, 5, 14).scale(0.8, 1, 1), [0, 4.55, 0]).ball(bronze, [-0.04, 5.35, 0], [0.24, 0.29, 0.23]);
  s.put(bronze, taper([[0, 4.9, 0.28], [-0.25, 4.5, 0.62], [-0.6, 4.7, 0.75]], () => 0.085, 8, 8)).put(bronze, taper([[0, 4.9, -0.28], [0.05, 4.4, -0.56], [-0.05, 4.0, -0.32]], () => 0.085, 8, 8));
  s.put(bronze, taper([[0.08, 5.5, 0], [0.22, 5.95, 0.02], [0.3, 6.3, 0.04]], (t) => 0.075 * (1 - t * 0.8), 6, 6)); // her feather
  return s.build();
}

/** A big round bronze bird, for the plaza of plump sculptures downtown Medellín. */
function pajaro() {
  const s = new Sculpt(0.3), bronze = s.mat("#4a4034", { metalness: 0.5 });
  s.put("#d9d2c4", new RoundedBoxGeometry(2.6, 1.3, 3, 2, 0.08), [0, 0.65, 0]).box("#ff4f9a", [-1.32, 0.65, 0], [0.04, 0.12, 2.6]);
  s.ball(bronze, [0, 2.75, 0], [1.25, 1.3, 1.5]).ball(bronze, [-0.1, 4.1, 0.75], [0.72, 0.7, 0.72]).put(bronze, new THREE.ConeGeometry(0.22, 0.6, 10), [-0.15, 4.05, 1.65], [Math.PI / 2, 0, 0]);
  s.pair(bronze, [1.08, 2.75, -0.2], [0.35, 0.85, 1.2], [0.25, 0, 0]).ball(bronze, [0, 2.7, -1.6], [0.6, 0.3, 0.8], [0.35, 0, 0]).pair("#14100c", [0.5, 4.3, 1.2], [0.1, 0.1, 0.1], undefined, 8);
  for (const x of [-0.5, 0.5]) s.put(bronze, new THREE.CylinderGeometry(0.24, 0.3, 0.5, 10), [x, 1.5, 0.2]);
  return s.build();
}

export const STREET_BUILDERS: Record<string, () => THREE.Object3D> = {
  iglesia, catedralSal, fosil, catalina, pajaro,
  ...Object.fromEntries(ALL.map(([id, n], i) => [id, () => neighbour(n, i)])),
};
/** Each place's own sight by the road, and how far from the asphalt it stands. */
export const SIGHTS: Partial<Record<BiomeType, [kind: string, out: number]>> = {
  andes_highland: ["catedralSal", 7], pueblo: ["iglesia", 9], tatacoa: ["fosil", 8], cartagena: ["catalina", 4.5], comuna_13: ["pajaro", 5],
};
