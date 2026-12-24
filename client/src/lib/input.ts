/**
 * Shared input state. Keyboard listeners live here; touch controls write
 * into the same object so the game loop reads one place.
 */
export const input = {
  left: false,
  right: false,
  up: false,
  down: false,
  nitro: false,
  nitroQueued: false, // a tap that happened between frames still counts
  item: false,
  itemQueued: false,
  touchItem: false,
  itemBack: false, // throw it behind you
  backQueued: false,
  super: false,
  superQueued: false,
  touchSuper: false,
  lookBack: false,
  touchLook: false,
  // touch
  touchBrake: false,
  touchNitro: false,
};

/** The steering pad. `active` = playing by touch: the kart accelerates by itself. steer: +1 left … -1 right. */
export const touch = { active: false, steer: 0 };

const KEYMAP: Record<string, keyof typeof input> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  Space: "nitro",
  KeyE: "item",
  KeyQ: "itemBack",
  KeyF: "super",
  KeyR: "super",
  KeyB: "lookBack",
  KeyV: "lookBack",
  KeyC: "lookBack",
};

let installed = false;
export function installKeyboard() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("keydown", (e) => {
    const k = KEYMAP[e.code];
    if (k) {
      touch.active = false;
      (input as any)[k] = true;
      if (k === "nitro") input.nitroQueued = true;
      if (k === "item") input.itemQueued = true;
      if (k === "itemBack") input.itemQueued = input.backQueued = true;
      if (k === "super") input.superQueued = true;
      // stop arrows/space from scrolling or pressing focused buttons
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
    }
  });
  window.addEventListener("keyup", (e) => {
    const k = KEYMAP[e.code];
    if (k) (input as any)[k] = false;
  });
  window.addEventListener("blur", () => {
    (Object.keys(input) as (keyof typeof input)[]).forEach((k) => (input[k] = false));
    touch.steer = 0;
  });
}

/** Gamepad, standard layout: A / RT go, B / LT brake, X nitro, RB item, LB item backwards, Y super, right stick click looks back. */
const PAD: [number, "up" | "down" | "nitro" | "item" | "itemBack" | "super" | "lookBack" | "left" | "right"][] = [
  [0, "up"], [7, "up"], [1, "down"], [6, "down"], [2, "nitro"], [4, "itemBack"], [5, "item"], [3, "super"], [11, "lookBack"], [14, "left"], [15, "right"],
];
const padHeld: Record<string, boolean> = {};
let padSteer = 0;

/** Read the gamepad once per frame. Returns true on the frame START is pressed. */
export function pollGamepad() {
  const p = navigator.getGamepads?.().find((g) => g && g.mapping === "standard");
  padSteer = p && Math.abs(p.axes[0]) > 0.15 ? -p.axes[0] : 0;
  const now: Record<string, boolean> = { start: !!p?.buttons[9]?.pressed };
  for (const [b, k] of PAD) now[k] = now[k] || !!p?.buttons[b]?.pressed;
  const start = now.start && !padHeld.start;
  for (const k in now) {
    if (now[k] === !!padHeld[k]) continue; // only changes, so the keyboard keeps working
    padHeld[k] = now[k];
    if (k === "start") continue;
    input[k as keyof typeof input] = now[k];
    if (!now[k]) continue;
    touch.active = false;
    if (k === "itemBack") input.itemQueued = input.backQueued = true;
    if (k === "nitro" || k === "item" || k === "super") input[`${k}Queued`] = true;
  }
  return start;
}

export function steerInput() {
  return (input.left ? 1 : 0) - (input.right ? 1 : 0) || padSteer || touch.steer;
}

export function isTouchDevice() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(pointer: coarse)").matches || "ontouchstart" in window;
}

// shared live state: a hot patch would leave two copies running, so reload instead
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
