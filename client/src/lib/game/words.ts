import { tr } from "../lang";

/** Free text from anyone: one line, no control or direction-changing characters. */
export function oneLine(x: unknown, max: number): string {
  if (typeof x !== "string") return "";
  const line = x.slice(0, 400).replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ").replace(/\s+/g, " ").trim();
  return Array.from(line).slice(0, max).join("").trim();
}

// whole words only: "computador" and "disputa" contain one of these
const WORDS = new Set(
  ("puta puto putas putos putita putica marica maricas marico maricon maricones culo culos verga vergas pene penes coño coños zorra zorras cabron cabrona cabrones pendejo pendeja pendejos sexo porno violador nazi nazis hitler hpta hptas ctm mamaguevo mamahuevo sapoperro " +
    "shit shitty cunt cunts pussy whore whores slut sluts fag fags asshole assholes dickhead penis vagina rapist porn kys nigga niggas nigger").split(" "),
);
// rude wherever they appear
const PARTS = /hijueput|jueputa|hijodeput|putamadre|malparid|gonorrea|carechimba|pirobo|mierda|chupamela|fuck|bitch|nigger|faggot|bullshit/;
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };

/** Insults and slurs in Spanish and English. shortcut: a word list, someone determined gets around it; that's what reporting is for. */
export function isRude(text: string): boolean {
  const plain = text
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2") // LaPuta
    .toLowerCase()
    .normalize("NFKD")
    .replace(/n\u0303/g, "ñ")
    .replace(/[\u0300-\u036f]/g, "");
  const leet = plain.replace(/[013457@$]|!(?=\p{L})/gu, (c) => LEET[c]);
  return [plain, leet].some((t) =>
    // "puuuta" and "fuuuck": long runs count as one letter, or as two
    ["$1", "$1$1"].some((run) => {
      const words = t.replace(/(\p{L})\1{2,}/gu, run).split(/[^\p{L}]+/u).filter(Boolean);
      const spelled = words.map((w) => (w.length === 1 ? w : ` ${w} `)).join("").split(" "); // p.u.t.a
      return [...words, ...spelled].some((w) => WORDS.has(w) || PARTS.test(w));
    }),
  );
}

export const CHAT_MAX = 80; // a report keeps this much too

/** A chat message, also from friends online: one line, "" when it is rude. */
export function cleanChat(x: unknown): string {
  const line = oneLine(x, CHAT_MAX);
  return isRude(line) ? "" : line;
}

/** Someone else's name, safe to show. */
export function cleanName(x: unknown, fallback = tr("Piloto", "Racer")): string {
  const name = oneLine(x, 20);
  return name && !isRude(name) ? name : fallback;
}
