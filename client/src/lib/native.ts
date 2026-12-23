import { App } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { useRally } from "./stores/useRally";

/** True inside the Android app, false on the website. */
export const isApp = Capacitor.isNativePlatform();

const Sideways = registerPlugin<{ set(o: { on: boolean }): Promise<void> }>("Sideways");
let turned = false;

/** Did our button turn the screen? (Then there must be a button to turn it back.) */
export const isTurned = () => (isApp ? turned : !!document.fullscreenElement);

/** Turns the screen sideways (or lets it go back), also with rotation locked. False: this phone can't, turn it by hand. */
export async function turnSideways(on: boolean) {
  try {
    if (isApp) {
      await Sideways.set({ on });
      turned = on;
    } else if (on) {
      await document.documentElement.requestFullscreen(); // browsers only turn a fullscreen page
      await (screen.orientation as unknown as { lock(o: string): Promise<void> }).lock("landscape");
    } else await document.exitFullscreen();
    return true;
  } catch {
    if (!isApp && document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    return false;
  }
}

/** Opens the share menu; where there is none the text is copied instead, and this gives true. */
export async function shareText(text: string) {
  if (isApp || navigator.share) {
    await (isApp ? Share.share({ text }) : navigator.share({ text })).catch(() => {}); // closed without sharing
    return false;
  }
  await navigator.clipboard?.writeText(text);
  return true;
}

/** Android's back button does what Escape does; with nothing left to close, the app goes to the background. */
export function startNative() {
  if (!isApp) return;
  void App.addListener("backButton", () => {
    const inMenu = useRally.getState().phase === "menu";
    // from the body, like a real key, so the top screen gets it first
    const unused = document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    if (inMenu && unused) void App.minimizeApp();
  });
}
