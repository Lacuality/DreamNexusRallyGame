import { tr } from "../lang";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "../db";
import { SITE } from "../site";
import type { RaceKind, Voter } from "./vote";
import { cleanChat } from "./words";

/**
 * "Race with friends": a tiny room system on top of Supabase Realtime
 * (broadcast + presence). Without Supabase it falls back to the browser's
 * BroadcastChannel, which only connects tabs on the same device (handy for testing).
 */

export interface Peer extends Voter {
  name: string;
  car: string;
  driver: string;
  paint: string;
  avatar?: string; // read it through avatarOf()
  v?: number; // goes up with every change, so an old copy never replaces a new one
  points?: number; // won in this room, counted by each player's own game
  gain?: number; // points from the last race
  fin?: { race: string; time: number }; // finish time: stays readable if you missed the "finish" message
  phrase?: string; // free text from a friend: always read it through cleanPhrase()
}

export type NetMessage =
  | { t: "start"; race: string; by: string; who: string[]; circuitId: string; kind: RaceKind }
  // c = elimination clock (only from the referee), sh = shield on, sp = spinning, n = turbo on (so friends see it)
  | { t: "pos"; id: string; z: number; lat: number; y: number; speed: number; at?: number; sh?: boolean; sp?: number; n?: boolean; h?: number; c?: number }
  // Rally Loco: someone used a power-up
  | { t: "item"; id: string; item: string; z: number; lat: number; speed: number; target?: string; back?: boolean }
  // Rally Loco: "I got hit by you" (so the thrower gets the credit)
  | { t: "hit"; id: string; by: string }
  | { t: "finish"; id: string; time: number }
  // elimination: the referee says who is out
  | { t: "out"; id: string }
  // after the race: tease number k (see TEASES)
  | { t: "tease"; id: string; k: number }
  // out of this race, still in the room
  | { t: "quit"; id: string }
  | { t: "leave"; id: string }
  // how a player is now: ready, votes, points, phrase...
  // next = ms until the next race starts by itself
  | { t: "me"; peer: Peer; next?: number }
  | { t: "chat"; id: string; text: string };

const IN_RACE = ["pos", "item", "hit", "finish", "out", "quit"]; // only for whoever is in that same race
const SAVED = "dnr-room";
const KEEP_MS = 6 * 3600_000;
export const NEXT_MS = 30000; // from the end of a race to the next one
const CHAT_KEEP = 50;

/** The room you were in last (for a few hours), with your points. */
export function lastRoom(): { code: string; points: number } | null {
  try {
    const x = JSON.parse(localStorage.getItem(SAVED) || "null");
    return x && /^[A-Z]{4}$/.test(x.code) && Date.now() - x.at < KEEP_MS ? { code: x.code, points: Number(x.points) || 0 } : null;
  } catch {
    return null;
  }
}

type Listener = (m: NetMessage) => void;

export const myId = Math.random().toString(36).slice(2, 10);

export function makeRoomCode() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ";
  let s = "";
  for (let i = 0; i < 4; i++) s += letters[Math.floor(Math.random() * letters.length)];
  return s;
}

/** The room in the page address (#sala=ABCD), "" if there is none. */
export const inviteFromUrl = () => location.hash.match(/^#sala=([a-z]{4})$/i)?.[1].toUpperCase() ?? "";
export const inviteUrl = (code: string) => `${SITE}#sala=${code}`;

class Room {
  code = "";
  me: Peer | null = null;
  peers = new Map<string, Peer>();
  /** Who left since the last race started. said = they chose to, otherwise their connection dropped. */
  left = new Map<string, { peer: Peer; said: boolean; at: number }>();
  race = ""; // id of the race you're in
  who: string[] = []; // who started it
  last: { circuitId: string; kind: RaceKind } | null = null;
  nextAt = 0; // when the next race starts by itself, 0 = not planned
  /** The latest messages, only in memory. Read the text through cleanChat() and the player through shown(). */
  chat: { key: number; peer: Peer; text: string; at: number }[] = [];
  heard = 0; // messages so far
  seen = 0; // of which read
  private startedBy = "";
  private startedAt = 0;
  private channel: RealtimeChannel | null = null;
  private bc: BroadcastChannel | null = null;
  private listeners = new Set<Listener>();
  private peerListeners = new Set<() => void>();
  private heartbeat = 0;

  get connected() {
    return !!(this.channel || this.bc);
  }
  get online() {
    return !!supabase;
  }

  onMessage(fn: Listener) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  onPeers(fn: () => void) {
    this.peerListeners.add(fn);
    return () => {
      this.peerListeners.delete(fn);
    };
  }
  /** After a race, once nobody is driving (or `now`), the next one is planned. */
  planNext(now = false) {
    if (this.peers.size < 2 || this.me?.state === "racing") this.nextAt = 0;
    else if (now || (!this.nextAt && this.last && !Array.from(this.peers.values()).some((p) => p.state === "racing"))) this.nextAt = Date.now() + NEXT_MS;
  }
  private hear(id: string, text: string, gap = 300) {
    const peer = this.peers.get(id);
    const at = Date.now();
    // strangers, rude words and floods stay out
    if (!peer || !cleanChat(text) || this.chat.some((c) => c.peer.id === id && at - c.at < gap)) return false;
    this.chat = [...this.chat.slice(1 - CHAT_KEEP), { key: ++this.heard, peer, text: cleanChat(text), at }];
    this.emitPeers();
    return true;
  }
  /** Write to the room. False: not sent (empty, rude or too fast). */
  say(text: string) {
    if (!this.me || !this.connected || !this.hear(this.me.id, text, 600)) // slower than others accept, so nothing gets lost on the way
      return false;
    this.send({ t: "chat", id: this.me.id, text: cleanChat(text) });
    return true;
  }
  private emitPeers() {
    this.planNext();
    this.peerListeners.forEach((f) => f());
  }
  private gone(peer: Peer | undefined, said: boolean) {
    if (peer && peer.id !== this.me?.id) this.left.set(peer.id, { peer, said, at: Date.now() });
  }
  /** Someone who just said goodbye can still be in the list for a moment. */
  private saidBye(id: string) {
    const l = this.left.get(id);
    return !!l?.said && Date.now() - l.at < 5000;
  }
  private deliver(m: NetMessage & { r?: string }) {
    if (IN_RACE.includes(m.t) && m.r !== this.race) return;
    if (m.t === "chat" && !this.hear(m.id, m.text)) return;
    if (m.t === "start") this.nextAt = 0;
    if (m.t === "me") {
      // everyone counts down together: the shortest one counts
      const left = Number(m.next);
      if (left > 1000 && left <= NEXT_MS && this.me?.state !== "racing" && (!this.nextAt || this.nextAt - Date.now() > left + 1500)) this.nextAt = Date.now() + left;
      const p = m.peer;
      if (!p?.id || p.id === this.me?.id || this.saidBye(p.id) || (p.v ?? 0) <= (this.peers.get(p.id)?.v ?? -1)) return;
      this.peers.set(p.id, p);
      this.emitPeers();
      return;
    }
    if (m.t === "leave") {
      this.gone(this.peers.get(m.id), true);
      this.peers.delete(m.id);
      this.emitPeers();
    }
    this.listeners.forEach((f) => f(m));
  }

  async join(code: string, me: Peer) {
    await this.leave();
    this.code = code.toUpperCase();
    const before = lastRoom();
    me = { ...me, state: "lobby", points: before?.code === this.code ? before.points : 0 };
    this.me = me;
    this.peers.clear();
    this.peers.set(me.id, me);

    if (supabase) {
      const ch = supabase.channel(`dnr-room2-${this.code}`, {
        config: { broadcast: { self: false }, presence: { key: me.id } },
      });
      ch.on("broadcast", { event: "msg" }, ({ payload }) => this.deliver(payload as NetMessage));
      ch.on("presence", { event: "sync" }, () => {
        const state = ch.presenceState() as Record<string, Peer[]>;
        const before = Array.from(this.peers.values());
        this.peers.clear();
        // this list says who is here; how they are comes in "me" messages and is newer
        Object.values(state).forEach((arr) =>
          arr.forEach((p) => {
            const known = this.peers.get(p.id) ?? before.find((b) => b.id === p.id);
            if (!this.saidBye(p.id)) this.peers.set(p.id, known && (known.v ?? 0) >= (p.v ?? 0) ? known : p);
          }),
        );
        if (Array.from(this.peers.keys()).some((id) => !before.some((b) => b.id === id))) this.tellMe(); // someone new: this is how I am
        before.forEach((p) => !this.peers.has(p.id) && this.gone(p, false));
        this.peers.forEach((p) => this.left.forEach((l, id) => (id === p.id || l.peer.name === p.name) && this.left.delete(id))); // back again
        if (this.me) this.peers.set(this.me.id, this.me);
        this.emitPeers();
      });
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(tr("No se pudo entrar a la sala", "Could not connect to the room"))), 8000);
        ch.subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            clearTimeout(timer);
            if (this.me) await ch.track(this.me); // also after the connection came back
            resolve();
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            clearTimeout(timer);
            reject(new Error(tr("No se pudo entrar a la sala", "Could not connect to the room")));
          }
        });
      });
      this.channel = ch;
      this.remember();
    } else {
      // same-device fallback
      const bc = new BroadcastChannel(`dnr-room-${this.code}`);
      bc.onmessage = (ev) => {
        const d = ev.data;
        if (d?.kind === "hello" || d?.kind === "here") {
          this.peers.set(d.peer.id, d.peer);
          this.emitPeers();
          if (d.kind === "hello" && this.me) bc.postMessage({ kind: "here", peer: this.me });
        } else if (d?.kind === "msg") this.deliver(d.payload);
      };
      bc.postMessage({ kind: "hello", peer: me });
      this.bc = bc;
    }
    this.heartbeat = window.setInterval(() => this.tellMe(), 4000); // in case a message got lost
    this.emitPeers();
  }

  private tellMe() {
    if (this.me && this.connected) this.send({ t: "me", peer: this.me, next: this.nextAt ? this.nextAt - Date.now() : undefined });
  }
  private remember() {
    try {
      localStorage.setItem(SAVED, JSON.stringify({ code: this.code, points: this.me?.points ?? 0, at: Date.now() }));
    } catch {
      /* ignore */
    }
  }
  award(gain: number) {
    this.update({ gain, points: (this.me?.points ?? 0) + gain });
    if (this.connected) this.remember();
  }

  /** A race starts for you. False: it isn't yours. */
  begin(m: Extract<NetMessage, { t: "start" }>) {
    if (!this.me || !Array.isArray(m.who) || !m.who.includes(this.me.id)) return false;
    // two people started it at the same moment: everyone takes the first by id
    const twice = this.me.state === "racing" && Date.now() - this.startedAt < 3000 && m.by < this.startedBy;
    if (this.me.state !== "ready" && !twice) return false;
    this.race = m.race;
    this.nextAt = 0;
    this.who = m.who;
    this.last = { circuitId: m.circuitId, kind: m.kind };
    this.startedBy = m.by;
    this.startedAt = Date.now();
    this.left.clear();
    this.update({ state: "racing", map: undefined, gain: undefined, fin: undefined }); // the map vote starts over, the mode stays
    return true;
  }
  /** Out of the race halfway, but you stay in the room. */
  quit() {
    if (this.me?.state !== "racing") return;
    this.send({ t: "quit", id: this.me.id });
    this.update({ state: "lobby" });
  }

  /** Tell the room you changed driver, kart, picture, phrase, vote... */
  update(p: Partial<Omit<Peer, "id">>) {
    if (!this.me || !this.connected) return;
    this.me = { ...this.me, ...p, v: (this.me.v ?? 0) + 1 };
    this.peers.set(this.me.id, this.me);
    this.tellMe(); // not through presence: a few quick changes there and the server cuts you off
    this.emitPeers();
  }

  send(msg: NetMessage) {
    const m = IN_RACE.includes(msg.t) ? { ...msg, r: this.race } : msg;
    if (this.channel) this.channel.send({ type: "broadcast", event: "msg", payload: m });
    else if (this.bc) this.bc.postMessage({ kind: "msg", payload: m });
  }

  async leave() {
    if (this.me && this.connected) this.send({ t: "leave", id: this.me.id });
    clearInterval(this.heartbeat);
    if (this.channel) {
      await this.channel.untrack().catch(() => {});
      await supabase?.removeChannel(this.channel);
    }
    this.bc?.close();
    this.channel = null;
    this.bc = null;
    this.peers.clear();
    this.left.clear();
    this.me = null;
    this.last = null;
    this.nextAt = 0;
    this.chat = [];
    this.heard = this.seen = 0;
    this.race = "";
    this.code = "";
    this.emitPeers();
  }
}

export const room = new Room();
