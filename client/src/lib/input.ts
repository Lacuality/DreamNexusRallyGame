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
  KeyQ: "item",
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

export function steerInput() {
  return (input.left ? 1 : 0) - (input.right ? 1 : 0) || touch.steer;
}

export function isTouchDevice() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(pointer: coarse)").matches || "ontouchstart" in window;
}

// shared live state: a hot patch would leave two copies running, so reload instead
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
