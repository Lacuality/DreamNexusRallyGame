import { tr } from "@/lib/lang";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Zap, ChevronsDown, ChevronDown, ChevronUp, Eye } from "lucide-react";
import { input, isTouchDevice, touch } from "@/lib/input";
import { useRally } from "@/lib/stores/useRally";
import { audioManager } from "@/lib/audio";
import { UI } from "./gameUi";
import { AIMED, ITEMS } from "../game/Battle";
import { SuperRing } from "./GameHUD";

type Key = "touchBrake" | "touchNitro" | "touchItem" | "touchSuper" | "touchLook";

/** Big thumb buttons. Pointer events so several fingers work at once. */
function TouchButton({
  k,
  size,
  children,
  color = "rgba(36, 160, 206, 0.45)",
  border = UI.cyanBright,
  label,
  glow = false,
  aim = false,
}: {
  k: Key;
  size: number;
  children: ReactNode;
  color?: string;
  border?: string;
  label: string;
  glow?: boolean;
  /** Goes off when you let go: pull down first to throw it behind you. */
  aim?: boolean;
}) {
  const [down, setDown] = useState(false);
  const [back, setBack] = useState(false);
  const aiming = useRef<number | null>(null); // where the finger landed
  const set = (v: boolean) => {
    input[k] = v;
    if (v && k === "touchNitro") input.nitroQueued = true;
    if (v && k === "touchItem") input.itemQueued = true;
    if (v && k === "touchSuper") input.superQueued = true;
    setDown(v);
  };
  useEffect(() => () => {
    input[k] = false;
  }, [k]);

  return (
    <div
      role="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        audioManager.unlock();
        touch.active = true;
        if (aim) {
          aiming.current = e.clientY;
          setBack(false);
          setDown(true);
        } else set(true);
        if (navigator.vibrate) navigator.vibrate(8);
      }}
      onPointerMove={(e) => {
        if (aiming.current !== null) setBack(e.clientY - aiming.current > size * 0.3);
      }}
      onPointerUp={(e) => {
        if (aiming.current !== null) {
          input.itemQueued = true;
          input.backQueued = e.clientY - aiming.current > size * 0.3;
        }
        aiming.current = null;
        set(false);
      }}
      onPointerCancel={() => {
        aiming.current = null;
        set(false);
      }}
      onLostPointerCapture={() => {
        aiming.current = null;
        set(false);
      }}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        position: "relative",
        width: size,
        height: size,
        borderRadius: "50%",
        background: down ? border : color,
        border: `4px solid ${border}`,
        color: down ? UI.navy : UI.white,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        pointerEvents: "auto",
        transform: down ? "scale(0.93)" : "scale(1)",
        transition: "transform 0.06s, background 0.06s",
        boxShadow: glow ? "0 0 30px rgba(255,159,67,0.9)" : "0 6px 16px rgba(0,0,0,0.35)",
        animation: glow ? "dnrGlow 0.8s ease-in-out infinite" : "none",
      }}
    >
      {children}
      {aim && down && (
        <div style={{ position: "absolute", right: 0, bottom: "calc(100% + 10px)", display: "flex", flexDirection: "column", gap: 4, pointerEvents: "none", fontFamily: UI.display, fontSize: 13, whiteSpace: "nowrap" }}>
          {[false, true].map((b) => (
            <span key={String(b)} style={{ display: "flex", alignItems: "center", gap: 4, padding: "3px 10px", borderRadius: 999, border: `3px solid ${UI.ink}`, background: b === back ? UI.gold : "rgba(26,33,68,0.9)", color: b === back ? UI.ink : UI.white }}>
              {b ? <ChevronDown size={16} strokeWidth={4} /> : <ChevronUp size={16} strokeWidth={4} />}
              {b ? tr("BAJA: ATRÁS", "PULL: BEHIND") : tr("SUELTA: ADELANTE", "LET GO: AHEAD")}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Steering pad: put a thumb down and slide. How far from the middle = how hard you turn. */
function SteerPad({ big }: { big: number }) {
  const knob = useRef<HTMLDivElement>(null);
  const width = big * 2.2;
  const reach = width / 2 - big * 0.4; // full lock a little before the edge
  const set = (steer: number) => {
    touch.steer = steer;
    if (knob.current) knob.current.style.transform = `translateX(${-steer * reach}px)`;
  };
  useEffect(() => () => {
    touch.steer = 0;
  }, []);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / reach));
    set(Math.abs(x) < 0.12 ? 0 : -x);
  };
  return (
    <div
      role="group"
      aria-label={tr("Girar", "Steer")}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        audioManager.unlock();
        touch.active = true;
        move(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
      }}
      onLostPointerCapture={() => set(0)}
      onContextMenu={(e) => e.preventDefault()}
      // the padding makes the touch area much bigger than the pad you see
      style={{ padding: `${big * 0.45}px 14px max(18px, env(safe-area-inset-bottom)) 14px`, touchAction: "none", userSelect: "none", WebkitUserSelect: "none", pointerEvents: "auto" }}
    >
      <div style={{ position: "relative", width, height: big * 0.95, borderRadius: big, background: "rgba(36, 160, 206, 0.4)", border: `4px solid ${UI.cyanBright}`, color: UI.white, display: "flex", alignItems: "center", justifyContent: "space-between", boxSizing: "border-box" }}>
        <ChevronLeft size={big * 0.5} strokeWidth={3.5} />
        <ChevronRight size={big * 0.5} strokeWidth={3.5} />
        <div ref={knob} style={{ position: "absolute", left: "50%", top: "50%", width: big * 0.7, height: big * 0.7, margin: -big * 0.35, borderRadius: "50%", background: "rgba(255,255,255,0.85)" }} />
      </div>
    </div>
  );
}

export function MobileControls() {
  const nitro = useRally((s) => s.hud.nitro);
  const battle = useRally((s) => s.hud.battle);
  const item = useRally((s) => s.hud.item);
  const itemCount = useRally((s) => s.hud.itemCount);
  const flow = useRally((s) => s.hud.flow);
  const nitroActive = useRally((s) => s.hud.nitroActive);
  const [show, setShow] = useState(isTouchDevice());

  useEffect(() => {
    // show touch controls as soon as someone touches the screen
    const onTouch = () => setShow(true);
    window.addEventListener("touchstart", onTouch, { once: true });
    return () => window.removeEventListener("touchstart", onTouch);
  }, []);

  // playing by touch from the green light, before the first tap
  useEffect(() => {
    touch.active = window.matchMedia("(pointer: coarse)").matches;
    return () => {
      touch.active = false;
    };
  }, []);

  // iOS ignores CSS alone for long presses; cancel the native gesture here
  useEffect(() => {
    const stop = (e: TouchEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && el.closest("[data-touch-controls]")) e.preventDefault();
    };
    document.addEventListener("touchstart", stop, { passive: false });
    document.addEventListener("touchmove", stop, { passive: false });
    return () => {
      document.removeEventListener("touchstart", stop);
      document.removeEventListener("touchmove", stop);
    };
  }, []);

  if (!show) return null;
  const ready = nitro >= 1 && !nitroActive;
  const vmin = Math.min(window.innerWidth, window.innerHeight);
  const big = Math.max(84, Math.min(116, vmin * 0.24));

  return (
    <div
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        height: big * 2.4,
        zIndex: 200,
        pointerEvents: "none",
      }}
      data-touch-controls
    >
      {/* look behind you */}
      <div style={{ position: "absolute", left: "max(14px, env(safe-area-inset-left))", bottom: `calc(max(18px, env(safe-area-inset-bottom)) + ${big * 1.5}px)` }}>
        <TouchButton k="touchLook" size={big * 0.62} label={tr("Mirar atrás", "Look behind")} color="rgba(14,27,36,0.55)" border="rgba(255,255,255,0.6)">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <Eye size={big * 0.26} strokeWidth={3} />
            <span style={{ fontFamily: UI.display, fontSize: big * 0.11 }}>{tr("ATRÁS", "BACK")}</span>
          </div>
        </TouchButton>
      </div>

      {/* steering: left thumb */}
      <div style={{ position: "absolute", left: "env(safe-area-inset-left, 0px)", bottom: 0 }}>
        <SteerPad big={big} />
      </div>

      {/* right thumb: nitro + brake */}
      <div
        style={{
          position: "absolute",
          right: "max(14px, env(safe-area-inset-right))",
          bottom: "max(18px, env(safe-area-inset-bottom))",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 12,
        }}
      >
        {battle && (
          <div style={{ display: "flex", gap: 12 }}>
          <TouchButton k="touchSuper" size={big * 0.78} label={tr("Súper", "Super move")} color="transparent" border="transparent">
            <SuperRing size={big * 0.78} flow={flow} />
          </TouchButton>
          <TouchButton
            k="touchItem"
            size={big * 0.78}
            label={tr("Usar poder", "Use item")}
            color={item ? "rgba(255,210,63,0.55)" : "rgba(14,27,36,0.5)"}
            border={item ? UI.gold : "rgba(255,255,255,0.4)"}
            glow={!!item}
            aim={!!item && AIMED.includes(item)}
          >
            {item ? (
              <span style={{ fontSize: big * 0.4, lineHeight: 1 }}>
                {ITEMS[item as keyof typeof ITEMS]?.emoji ?? "❔"}
                {AIMED.includes(item) && <ChevronDown aria-hidden size={big * 0.16} strokeWidth={5} style={{ position: "absolute", left: "50%", bottom: 1, marginLeft: -big * 0.08 }} />}
                {itemCount > 1 && <span style={{ position: "absolute", top: 0, right: 2, fontFamily: UI.display, fontSize: big * 0.16, color: UI.white, textShadow: `0 2px 0 ${UI.ink}` }}>×{itemCount}</span>}
              </span>
            ) : (
              <span style={{ fontFamily: UI.display, fontSize: big * 0.15, opacity: 0.7 }}>{tr("PODER", "ITEM")}</span>
            )}
          </TouchButton>
          </div>
        )}
        {/* landscape: brake beside nitro (short screen); portrait: stacked (narrow screen) */}
        <div style={{ display: "flex", flexDirection: window.innerWidth > window.innerHeight ? "row" : "column", alignItems: window.innerWidth > window.innerHeight ? "flex-end" : "center", gap: 12 }}>
        <TouchButton k="touchBrake" size={big * 0.72} label={tr("Frenar", "Brake")} color="rgba(14,27,36,0.6)" border="rgba(255,255,255,0.7)">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <ChevronsDown size={big * 0.3} strokeWidth={3} />
            <span style={{ fontFamily: UI.display, fontSize: big * 0.1 }}>{tr("FRENO", "BRAKE")}</span>
          </div>
        </TouchButton>
        <div style={{ position: "relative" }}>
          <TouchButton
            k="touchNitro"
            size={big}
            label="Nitro"
            color={ready ? "rgba(255,159,67,0.75)" : "rgba(14,27,36,0.6)"}
            border={ready ? UI.orange : "rgba(255,255,255,0.45)"}
            glow={ready}
          >
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <Zap size={big * 0.36} strokeWidth={3} fill="currentColor" />
              <span style={{ fontFamily: UI.display, fontSize: big * 0.15 }}>NITRO</span>
            </div>
          </TouchButton>
          {/* charge ring */}
          <svg
            width={big + 16}
            height={big + 16}
            style={{ position: "absolute", left: -8, top: -8, pointerEvents: "none", transform: "rotate(-90deg)" }}
          >
            <circle
              cx={(big + 16) / 2}
              cy={(big + 16) / 2}
              r={big / 2 + 5}
              fill="none"
              stroke={UI.gold}
              strokeWidth={6}
              strokeLinecap="round"
              strokeDasharray={`${Math.PI * (big + 10) * (nitroActive ? 1 : nitro)} 9999`}
            />
          </svg>
        </div>
        </div>
      </div>
    </div>
  );
}
