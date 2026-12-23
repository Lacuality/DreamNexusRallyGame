import { create } from "zustand";
import { supabase } from "./db";
import { cleanName } from "./game/words";
import { cleanPhrase } from "./game/taunts";
import type { Peer } from "./game/net";
import { tr } from "./lang";

/**
 * Blocking hides a player's name, picture, phrase and teases on this device. They stay in the race.
 * shortcut: there are no accounts, so it goes by name (and by connection until they leave); a new name
 * gets around it. Upgrade when players can sign in.
 */
const KEY = "dnr-blocked";
const nameKey = (name: string) => name.normalize("NFKC").trim().toLowerCase();
const NOBODY = ["", "piloto", "racer", "amigo", "friend"]; // players who never typed a name share these

function load(): string[] {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(x) ? x.filter((n) => typeof n === "string") : [];
  } catch {
    return [];
  }
}

export const useBlocked = create<{ names: string[]; ids: string[] }>(() => ({ names: load(), ids: [] }));
useBlocked.subscribe(({ names }) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(names));
  } catch {
    /* ignore */
  }
});

export const BLOCKED = tr("Jugador bloqueado", "Blocked player");

export function isBlocked(name: string, id?: string) {
  const { names, ids } = useBlocked.getState();
  return (!!id && ids.includes(id)) || names.includes(nameKey(name));
}

export function setBlocked(on: boolean, name: string, id?: string) {
  const { names, ids } = useBlocked.getState();
  const k = nameKey(name);
  const others = { names: names.filter((n) => n !== k), ids: ids.filter((x) => x !== id) };
  useBlocked.setState(on ? { names: NOBODY.includes(k) ? others.names : [...others.names, k], ids: id ? [...others.ids, id] : others.ids } : others);
}

/** What to show of a player in the room: rude words filtered, blocked players hidden. */
export function shown(p: Peer | undefined, name = "") {
  const real = String(p?.name ?? name);
  if (isBlocked(real, p?.id)) return { name: BLOCKED, avatar: undefined, phrase: "", blocked: true };
  return { name: cleanName(real), avatar: p?.avatar, phrase: cleanPhrase(p?.phrase), blocked: false };
}

export type Reason = "words" | "cheat" | "other";

/** Tell Dream Nexus about a player. Nothing about who reports is sent. */
export async function reportPlayer(name: string, phrase: string, reason: Reason, place: "room" | "board"): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.rpc("report_player", { p_name: name, p_phrase: phrase, p_reason: reason, p_place: place });
    return !error;
  } catch {
    return false;
  }
}
