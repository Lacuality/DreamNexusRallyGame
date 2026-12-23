/** Spanish or English: the player's choice, or else the language of the device. */
export type Lang = "es" | "en";
const KEY = "dnr-lang";

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "es" || saved === "en") return saved;
  } catch {}
  return typeof navigator !== "undefined" && /^es\b/i.test(navigator.language ?? "") ? "es" : "en";
}

export const lang = initialLang();

if (typeof document !== "undefined") {
  document.documentElement.lang = lang;
  if (lang === "es") document.title = "Dream Nexus Rally - Carreras de karts por Colombia";
}

/** Every text on screen goes through here: Spanish first, then English. */
export const tr = (es: string, en: string) => (lang === "es" ? es : en);

/** Texts are read when the game loads, so a new language needs a reload. */
export function switchLang() {
  try {
    localStorage.setItem(KEY, lang === "es" ? "en" : "es");
  } catch {
    return; // nowhere to remember it: a reload would change nothing
  }
  location.reload();
}
