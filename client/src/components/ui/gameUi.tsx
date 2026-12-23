import { CSSProperties, ReactNode, useEffect, useState } from "react";
import { audioManager } from "@/lib/audio";

/**
 * Shared look for the game's UI: "sticker" style to match the cartoon world.
 * Thick ink outlines, hard drop shadows, flat bright colours, the Colombian tricolour.
 */
export const UI = {
  ink: "#141a2e",
  navy: "#141a2e",
  cyan: "#24A0CE",
  cyanBright: "#5fd8ff",
  warm: "#ffe9c9",
  gold: "#FCD116",
  red: "#ff4d5a",
  orange: "#ff9f43",
  green: "#52d681",
  pink: "#ff5fa8",
  blue: "#2456d6",
  white: "#ffffff",
  cream: "#fff7e3",
  // the flag
  flagYellow: "#FCD116",
  flagBlue: "#003893",
  flagRed: "#CE1126",
  display: "'Bungee', 'Arial Black', system-ui, sans-serif",
  body: "'Nunito', system-ui, -apple-system, 'Segoe UI', sans-serif",
  panel: "rgba(22, 28, 58, 0.92)",
  /** Hard "sticker" shadow under anything raised. */
  drop: "0 5px 0 rgba(10, 12, 30, 0.55)",
};

export const panelStyle: CSSProperties = {
  background: "linear-gradient(180deg, rgba(34, 42, 84, 0.94) 0%, rgba(20, 26, 52, 0.94) 100%)",
  border: "3px solid #ffffff",
  borderRadius: 20,
  boxShadow: "0 6px 0 rgba(10, 12, 30, 0.55), 0 12px 28px rgba(0,0,0,0.3)",
};

/** Text with a thick ink outline, like a comic title. */
export const inkText = (size = 3, color = "#141a2e"): CSSProperties => ({
  textShadow: `${size}px ${size}px 0 ${color}, -${size / 2}px -${size / 2}px 0 ${color}, ${size / 2}px -${size / 2}px 0 ${color}, -${size / 2}px ${size / 2}px 0 ${color}, 0 ${size + 2}px 0 ${color}`,
});

/** The flag as a stripe: yellow is twice as tall as blue and red, like the real one. */
export function Tricolor({ height = 8, radius = 0, style }: { height?: number; radius?: number; style?: CSSProperties }) {
  return (
    <div
      aria-hidden
      style={{
        height,
        borderRadius: radius,
        background: `linear-gradient(90deg, ${UI.flagYellow} 0 50%, ${UI.flagBlue} 50% 75%, ${UI.flagRed} 75% 100%)`,
        ...style,
      }}
    />
  );
}

export function IconButton({
  onClick,
  label,
  children,
  size = 60,
  active = false,
  style,
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
  size?: number;
  active?: boolean;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        audioManager.unlock();
        audioManager.playClick();
        onClick();
        (e.currentTarget as HTMLButtonElement).blur();
      }}
      className="dnr-press dnr-icon"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.34,
        border: "3px solid #ffffff",
        background: active ? UI.gold : "rgba(26, 33, 68, 0.95)",
        color: active ? UI.ink : UI.white,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        boxShadow: UI.drop,
        pointerEvents: "auto",
        padding: 0,
        touchAction: "manipulation",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function BigButton({
  onClick,
  children,
  color = UI.cyan,
  textColor = UI.navy,
  disabled = false,
  style,
}: {
  onClick: () => void;
  children: ReactNode;
  color?: string;
  textColor?: string;
  disabled?: boolean;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        audioManager.unlock();
        audioManager.playClick();
        onClick();
      }}
      className="dnr-press dnr-big"
      style={{
        fontFamily: UI.display,
        fontSize: "clamp(20px, 3.2vw, 28px)",
        letterSpacing: "0.04em",
        padding: "16px 34px",
        minHeight: 64,
        borderRadius: 20,
        border: `3px solid ${disabled ? "rgba(255,255,255,0.3)" : UI.ink}`,
        background: disabled ? "rgba(120,120,140,0.5)" : `linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 46%), ${color}`,
        color: disabled ? "rgba(255,255,255,0.6)" : textColor,
        cursor: disabled ? "not-allowed" : "pointer",
        boxShadow: disabled ? "none" : "0 6px 0 #141a2e, 0 12px 26px rgba(0,0,0,0.3)",
        touchAction: "manipulation",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

/** Re-render when sound settings change. */
export function useAudioSettings() {
  const [, setTick] = useState(0);
  useEffect(() => audioManager.subscribe(() => setTick((t) => t + 1)), []);
  return audioManager.settings;
}

/** Global CSS used by the game UI (animations + fonts). */
export function GameStyles() {
  return (
    <style>{`
      .dnr-press { transition: transform 0.08s ease, filter 0.15s ease; }
      .dnr-press:hover:not(:disabled) { filter: brightness(1.12); }
      .dnr-press:active:not(:disabled) { transform: translateY(4px) scale(0.97); }
      .dnr-card { transition: transform 0.16s cubic-bezier(.2,.9,.3,1.4), filter 0.15s ease; }
      .dnr-card:hover { transform: translateY(-6px) rotate(0deg) scale(1.03) !important; filter: brightness(1.06); z-index: 2; }
      .dnr-card:active { transform: translateY(3px) scale(0.97) !important; }
      /* the online room: karts on top, what you can do below; side by side on wide screens */
      .dnr-room { display: grid; grid-template: "top" auto "stage" minmax(0, 1fr) "panel" minmax(0, 1.25fr) "go" auto / minmax(0, 1fr); }
      .dnr-room-stage { grid-row: 1 / 3; grid-column: 1; }
      .dnr-room-top { grid-area: top; padding: max(10px, env(safe-area-inset-top)) 12px 4px; }
      .dnr-room-panel { grid-area: panel; }
      .dnr-room-go { grid-area: go; padding: 6px 12px max(14px, env(safe-area-inset-bottom)); }
      @media (min-aspect-ratio: 1/1) {
        .dnr-room { grid-template: "top panel" auto "stage panel" minmax(0, 1fr) "stage go" auto / minmax(0, 1fr) minmax(300px, 40%); }
        .dnr-room-stage { grid-row: 1 / 4; }
        .dnr-room-top { padding-left: max(14px, env(safe-area-inset-left)); }
        .dnr-room-panel { padding-right: env(safe-area-inset-right); }
        .dnr-room-go { padding-right: max(12px, env(safe-area-inset-right)); }
        .dnr-room-panel { border-top: 0 !important; }
      }
      /* sideways phones: a slim title bar that stays, choices on the left, details on the right */
      @media (max-height: 500px) and (min-width: 560px) {
        .dnr-shell { padding: max(8px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) 0 max(14px, env(safe-area-inset-left)) !important; overflow: hidden !important; }
        .dnr-head { width: 100% !important; margin-bottom: 6px !important; }
        .dnr-head h2 { font-size: 22px !important; }
        .dnr-head > div { padding: 2px 12px !important; font-size: 15px !important; }
        .dnr-head > button { width: 44px !important; height: 44px !important; }
        .dnr-body { width: 100% !important; flex: 1; min-height: 0; overflow-y: auto; padding-bottom: 14px; }
        .dnr-big { min-height: 46px !important; padding: 8px 18px !important; font-size: 16px !important; }
        .dnr-split { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 0 12px; align-items: start; }
        .dnr-split > p { grid-column: 1 / -1; margin: 0 0 8px !important; font-size: 13px; }
        .dnr-side { position: sticky; top: 0; }
        .dnr-side > div { margin-bottom: 8px !important; }
        .dnr-side .dnr-opts { grid-template-columns: minmax(0, 1fr) !important; gap: 8px !important; }
        .dnr-side .dnr-opts > div { padding: 5px 8px !important; }
        .dnr-side .dnr-tabs { flex-direction: column; gap: 6px !important; }
        .dnr-side .dnr-tabs > button { padding: 7px 6px !important; min-height: 40px; }
        .dnr-side .dnr-preview { height: calc(100dvh - 222px) !important; min-height: 90px; }
        .dnr-pick { display: grid !important; grid-template-columns: 216px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 8px 12px; overflow: hidden; }
        .dnr-pick > p { display: none; }
        .dnr-pick > .dnr-picks { grid-area: 1 / 1 / 3 / 2; grid-auto-rows: minmax(0, 1fr); margin: 0 !important; }
        .dnr-pick > .dnr-picks > button { min-height: 0 !important; }
        .dnr-pick > .dnr-look { grid-area: 1 / 2; flex-wrap: nowrap !important; margin: 0 !important; min-height: 0; font-size: 13px; }
        .dnr-look > :first-child { flex: 0 0 36% !important; height: 100% !important; }
        .dnr-look > :last-child { flex: 1 1 0 !important; overflow-y: auto; padding: 8px 12px !important; }
        .dnr-look > :last-child > :first-child { font-size: 20px !important; }
        .dnr-pick > :last-child { grid-area: 2 / 2; }
        .dnr-two { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
        .dnr-two > :nth-child(n + 3) { grid-column: 1 / -1; }
        .dnr-two > .dnr-big { position: sticky; bottom: 0; }
        .dnr-two .dnr-big { padding: 8px 12px !important; }
        .dnr-code { font-size: 22px !important; }
        .dnr-row { flex-wrap: nowrap !important; }
        .dnr-row > svg { width: 64px; height: auto; }
        .dnr-row > div { flex-basis: auto !important; flex-shrink: 1 !important; }
        .dnr-row > .dnr-big { padding: 8px 12px !important; }
        .dnr-extra { display: none; }
        .dnr-chapter { font-size: 24px !important; }
        .dnr-map { flex-wrap: nowrap !important; }
        .dnr-map > :first-child { flex: 0 0 40% !important; position: sticky; top: 0; }
        .dnr-map > :first-child > svg { height: calc(100dvh - 92px) !important; }
        .dnr-modal { max-width: 100%; }
        .dnr-modal:has(.dnr-form), .dnr-welcome { width: min(820px, 100%) !important; }
        .dnr-form { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 18px !important; padding: 12px 16px !important; }
        .dnr-form > * { grid-column: 1 / -1; }
        .dnr-form > .dnr-half { display: flex !important; flex-direction: column; gap: 10px; grid-column: auto; }
        .dnr-pause { width: min(800px, 100%) !important; padding: 14px 20px !important; display: grid; grid-template-columns: 5fr 6fr; gap: 10px 24px; align-items: center; }
        .dnr-pause > h1 { grid-column: 1 / -1; font-size: 28px !important; margin: 0 !important; }
        .dnr-pause > div { margin-top: 0 !important; gap: 10px !important; }
        .dnr-pause > p { display: none; }
        .dnr-results { width: min(760px, 100%) !important; }
        .dnr-results > :first-child { font-size: 40px !important; }
        .dnr-results > h1 { font-size: 28px !important; }
        .dnr-stats { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
        .dnr-actions { position: sticky; bottom: -24px; z-index: 2; margin-top: 10px !important; padding: 8px 0 14px; background: linear-gradient(rgba(14, 27, 36, 0), #0e1b24 40%); }
      }
      .dnr-icon:active { background: ${UI.gold} !important; color: ${UI.ink} !important; }
      @keyframes dnrTurn { 0%, 25% { transform: none; } 45%, 80% { transform: rotate(-90deg); } 100% { transform: none; } }
      @keyframes dnrFlash { from { opacity: 0.9; } to { opacity: 0; } }
      @keyframes dnrNudge { 0%,100% { transform: skewX(12deg) translateX(0); } 50% { transform: skewX(12deg) translateX(5px); } }
      @keyframes dnrWiggle { 0%,100% { transform: rotate(-3deg); } 50% { transform: rotate(3deg); } }
      @keyframes dnrStripes { from { background-position: 0 0; } to { background-position: 56px 0; } }
      @keyframes dnrSlam { 0% { transform: scale(2.4) rotate(-14deg); opacity: 0; } 55% { transform: scale(0.9) rotate(-4deg); opacity: 1; } 100% { transform: scale(1) rotate(-4deg); } }
      @keyframes dnrPopup {
        0% { transform: translate(-50%, 10px) scale(0.6); opacity: 0; }
        15% { transform: translate(-50%, 0) scale(1.15); opacity: 1; }
        30% { transform: translate(-50%, 0) scale(1); }
        100% { transform: translate(-50%, -70px) scale(1); opacity: 0; }
      }
      @keyframes dnrPopupSide {
        0% { transform: translateX(-12px); opacity: 0; }
        15% { transform: none; opacity: 1; }
        70% { opacity: 0.9; }
        100% { transform: translateY(-10px); opacity: 0; }
      }
      @keyframes dnrPopupTop {
        0% { transform: scale(0.6); opacity: 0; }
        15% { transform: scale(1.08); opacity: 1; }
        30% { transform: scale(1); }
        75% { opacity: 0.85; }
        100% { transform: translateY(-12px); opacity: 0; }
      }
      @keyframes dnrCount {
        0% { transform: translate(-50%, -50%) scale(2.2); opacity: 0; }
        25% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
        100% { transform: translate(-50%, -50%) scale(0.9); opacity: 0.9; }
      }
      @keyframes dnrBanner {
        0% { transform: translate(-50%, -30px); opacity: 0; }
        12% { transform: translate(-50%, 0); opacity: 1; }
        85% { transform: translate(-50%, 0); opacity: 1; }
        100% { transform: translate(-50%, -20px); opacity: 0; }
      }
      @keyframes dnrPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.06); } }
      @keyframes dnrGlow { 0%,100% { box-shadow: 0 0 12px rgba(255,159,67,0.6); } 50% { box-shadow: 0 0 34px rgba(255,159,67,1); } }
      @keyframes dnrHeart { 0% { transform: scale(1); } 30% { transform: scale(1.35); } 100% { transform: scale(1); } }
      @keyframes dnrFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
      @keyframes dnrPop { 0% { transform: scale(0.4); opacity: 0; } 60% { transform: scale(1.3); opacity: 1; } 100% { transform: scale(1); } }
      @keyframes dnrRise { from { opacity: 0; transform: translateY(26px) scale(0.96); } to { opacity: 1; transform: none; } }
      @keyframes dnrDrop { 0% { opacity: 0; transform: translateY(-30px) scale(0.9); } 70% { opacity: 1; transform: translateY(4px) scale(1.02); } 100% { transform: none; } }
      @keyframes dnrBob { 0%,100% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-4px) rotate(-6deg); } }
      @keyframes dnrSweep { 0% { transform: translateX(-120%) skewX(-20deg); } 60%,100% { transform: translateX(260%) skewX(-20deg); } }
      @keyframes dnrPlayGlow { 0%,100% { box-shadow: 0 7px 0 #141a2e, 0 10px 26px rgba(252,209,22,0.35); } 50% { box-shadow: 0 7px 0 #141a2e, 0 12px 46px rgba(252,209,22,0.9); } }
      @keyframes dnrShine { 0%,100% { filter: brightness(1); } 50% { filter: brightness(1.25); } }
      .dnr-in { animation: dnrRise 0.5s cubic-bezier(.2,.9,.3,1.2) both; }
      .dnr-title { animation: dnrDrop 0.7s cubic-bezier(.2,.9,.3,1.2) both; }
      .dnr-play { animation: dnrRise 0.5s cubic-bezier(.2,.9,.3,1.2) both, dnrPlayGlow 2.2s ease-in-out 0.6s infinite; }
      .dnr-play::after { content: ""; position: absolute; top: 0; bottom: 0; width: 40%; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent); animation: dnrSweep 3s ease-in-out 1s infinite; pointer-events: none; }
      .dnr-lift { transition: transform 0.15s ease, filter 0.15s ease, box-shadow 0.15s ease; }
      .dnr-lift:hover { transform: translateY(-4px); }
      .dnr-bob { display: inline-block; animation: dnrBob 2.4s ease-in-out infinite; }
      .dnr-shine { animation: dnrShine 2.5s ease-in-out infinite; }
      @media (prefers-reduced-motion: reduce) {
        .dnr-in, .dnr-title, .dnr-play, .dnr-bob, .dnr-shine, .dnr-play::after { animation: none !important; }
      }
      @keyframes dnrFadeIn { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
    `}</style>
  );
}
