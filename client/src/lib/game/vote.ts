import { ALL_CIRCUITS, CIRCUITS } from "./circuits";

/** Rooms have no host: these rules give the same answer in every game. */
export type RaceKind = "race" | "loco" | "knockout";
export const KINDS: RaceKind[] = ["race", "loco", "knockout"];

export interface Voter {
  id: string;
  state?: "lobby" | "ready" | "racing";
  map?: string; // circuit they vote for
  kind?: RaceKind;
}

/** Most votes wins, a tie is drawn by lot, and nobody voting is a tie between all of them. */
function winner<T extends string>(votes: (T | undefined)[], options: T[], rnd: () => number): T {
  const count = (o: T) => votes.filter((v) => v === o).length;
  const most = Math.max(...options.map(count));
  const top = options.filter((o) => count(o) === most);
  return top[Math.floor(rnd() * top.length)];
}

export function pickRace(voters: Voter[], last: { circuitId: string; kind: RaceKind } | null, rnd = Math.random) {
  const maps = voters.map((v) => v.map).filter((m) => ALL_CIRCUITS.some((c) => c.id === m));
  const kinds = voters.map((v) => v.kind).filter((k): k is RaceKind => KINDS.includes(k as RaceKind));
  const fresh = CIRCUITS.map((c) => c.id).filter((id) => id !== last?.circuitId); // no votes: somewhere new
  return {
    circuitId: winner(maps, maps.length ? ALL_CIRCUITS.map((c) => c.id) : fresh, rnd),
    kind: kinds.length ? winner(kinds, KINDS, rnd) : last?.kind ?? "loco",
  };
}

/** Everyone is ready: the first by id sends the start, so it is sent once. */
export function shouldStart(me: string, peers: Voter[]) {
  return peers.length > 1 && peers.every((p) => p.state === "ready") && peers.map((p) => p.id).sort()[0] === me;
}

/**
 * The countdown is over but someone isn't ready: who starts it without them. The first by id after a short wait,
 * the next one if that game stays silent.
 */
export function nextStarter(me: string, peers: Voter[], late: number) {
  const ready = peers.filter((p) => p.state === "ready").map((p) => p.id).sort();
  const i = ready.indexOf(me);
  return ready.length > 1 && i >= 0 && late > 2500 + i * 1500;
}
