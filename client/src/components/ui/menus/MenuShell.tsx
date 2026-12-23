import { tr } from "@/lib/lang";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton, UI, panelStyle } from "../gameUi";
import { useProfile } from "@/lib/stores/useProfile";

/** Full-screen menu page with a title, the jar wallet and a close button. */
export function MenuShell({ title, onClose, children, wide = false, column = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; column?: boolean }) {
  const wallet = useProfile((s) => s.wallet);
  return (
    <div
      className="dnr-shell"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 40,
        background: "linear-gradient(180deg, rgb(28,36,82) 0%, rgb(14,18,44) 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        overflowY: "auto",
        padding: "max(12px, env(safe-area-inset-top)) 12px 24px",
        fontFamily: UI.body,
        color: UI.white,
      }}
    >
      <div className="dnr-head" style={{ width: wide ? "min(1100px, 100%)" : "min(760px, 100%)", display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <h2 style={{ fontFamily: UI.display, fontSize: "clamp(22px, 5vw, 40px)", margin: 0, flex: 1, minWidth: 0, color: UI.gold, textShadow: "0 4px 0 #0a0c1e" }}>{title}</h2>
        <div style={{ ...panelStyle, padding: "6px 14px", fontFamily: UI.display, fontSize: 20, color: UI.gold }} title={tr("Tarros de arequipe para gastar", "Arequipe jars to spend")}>
          🍯 {wallet.toLocaleString()}
        </div>
        <IconButton label={tr("Cerrar", "Close")} onClick={onClose} size={52}>
          <X size={28} strokeWidth={3} />
        </IconButton>
      </div>
      <div className={column ? "dnr-body dnr-pick" : "dnr-body"} style={{ width: wide ? "min(1100px, 100%)" : "min(760px, 100%)", minWidth: 0, maxWidth: "100%", ...(column && { display: "flex", flexDirection: "column" }), animation: "dnrFadeIn 0.25s ease-out" }}>{children}</div>
    </div>
  );
}

export function Card({ children, active, onClick, locked, style }: { children: ReactNode; active?: boolean; onClick?: () => void; locked?: boolean; style?: React.CSSProperties }) {
  return (
    <div
      role={onClick ? "button" : undefined}
      onClick={onClick}
      className={onClick ? "dnr-press" : undefined}
      style={{
        ...panelStyle,
        padding: 12,
        cursor: onClick ? "pointer" : "default",
        borderColor: active ? UI.gold : locked ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.55)",
        background: active ? "linear-gradient(180deg, rgba(252,209,22,0.32), rgba(252,209,22,0.12))" : locked ? "rgba(20,24,40,0.8)" : panelStyle.background,
        boxShadow: active ? "0 6px 0 #a8860a" : locked ? "none" : panelStyle.boxShadow,
        opacity: locked ? 0.75 : 1,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function StatBar({ label, value }: { label: string; value: number }) {
  // value around 0.8..1.3 -> 0..100%
  const pct = Math.max(8, Math.min(100, ((value - 0.75) / 0.6) * 100));
  return (
    <div style={{ display: "grid", gridTemplateColumns: "70px 1fr", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 800 }}>
      <span style={{ opacity: 0.8 }}>{label}</span>
      <div style={{ height: 7, borderRadius: 4, background: "rgba(0,0,0,0.45)", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: "linear-gradient(90deg,#FCD116,#ff9f43)" }} />
      </div>
    </div>
  );
}
