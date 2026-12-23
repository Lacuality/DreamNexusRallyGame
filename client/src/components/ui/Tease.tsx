import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio";
import { avatarOf } from "@/lib/game/garage";
import { room } from "@/lib/game/net";
import { shown } from "@/lib/moderation";
import { TEASES } from "@/lib/game/taunts";
import { UI } from "./gameUi";

/** One-tap teasing for friends in the same room. Only the number of the phrase travels, never free text. */
export function TeaseBar() {
  const last = useRef(0);
  const send = (k: number) => {
    const now = Date.now();
    if (!room.me || now - last.current < 800) return; // no flooding
    last.current = now;
    const m = { t: "tease" as const, id: room.me.id, k };
    room.send(m);
    window.dispatchEvent(new CustomEvent("dnr-tease", { detail: m })); // the room doesn't echo our own messages
  };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
      {TEASES.map((x, k) => (
        <button key={k} type="button" onClick={() => send(k)} style={{ minHeight: 44, padding: "0 12px", borderRadius: 999, border: `3px solid ${UI.ink}`, background: UI.white, color: UI.ink, fontFamily: UI.body, fontWeight: 900, fontSize: 14, cursor: "pointer" }}>
          {x.emoji} {x.text}
        </button>
      ))}
    </div>
  );
}

interface Bubble {
  key: number;
  who: string;
  emoji: string;
  mine: boolean;
  k: number;
}

/** The teases flying in, newest at the bottom. */
export function TeaseFeed() {
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  useEffect(() => {
    let n = 0;
    const timers = new Set<number>();
    const add = (id: string, k: number) => {
      const peer = room.peers.get(id);
      if (!peer || !TEASES[k]) return; // ignore strangers and phrases we don't know
      const look = shown(peer);
      if (look.blocked) return;
      const key = ++n;
      setBubbles((b) => [...b.slice(-4), { key, who: look.name, emoji: avatarOf(look.avatar, peer.driver), mine: id === room.me?.id, k }]);
      audioManager.playClick();
      timers.add(window.setTimeout(() => setBubbles((b) => b.filter((x) => x.key !== key)), 4500));
    };
    const off = room.onMessage((m) => m.t === "tease" && add(m.id, m.k));
    const own = (e: Event) => {
      const m = (e as CustomEvent).detail;
      add(m.id, m.k);
    };
    window.addEventListener("dnr-tease", own);
    return () => {
      off();
      window.removeEventListener("dnr-tease", own);
      timers.forEach(clearTimeout);
    };
  }, []);
  return (
    <div aria-live="polite" style={{ position: "fixed", top: "calc(max(16px, env(safe-area-inset-top)) + 44px)", left: 14, right: 14, zIndex: 1002, pointerEvents: "none", display: "flex", flexDirection: "column", gap: 8, fontFamily: UI.body }}>
      {bubbles.map((b) => (
        <div key={b.key} style={{ alignSelf: b.mine ? "flex-end" : "flex-start", maxWidth: "80%", background: b.mine ? UI.gold : UI.white, color: UI.ink, border: `3px solid ${UI.ink}`, borderRadius: 18, boxShadow: UI.drop, padding: "6px 14px", fontWeight: 900, animation: "dnrPop 0.35s ease-out" }}>
          <span style={{ fontSize: 20 }}>{b.emoji}</span> {b.who}: {TEASES[b.k].text} <span style={{ fontSize: 22 }}>{TEASES[b.k].emoji}</span>
        </div>
      ))}
    </div>
  );
}
