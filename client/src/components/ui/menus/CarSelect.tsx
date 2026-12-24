import { tr } from "@/lib/lang";
import { useEffect, useState } from "react";
import { Lock, Play } from "lucide-react";
import { CARS, carById, isUnlocked, type CarId } from "@/lib/game/garage";
import { useProfile } from "@/lib/stores/useProfile";
import { audioManager } from "@/lib/audio";
import { MenuShell, StatBar } from "./MenuShell";
import { Preview } from "./Garage";
import { BigButton, UI, panelStyle } from "../gameUi";

/** Before a race, after the driver: compare the cars, pick one (or buy it on the spot). */
export function CarSelect({ onBack, onGo, go }: { onBack: () => void; onGo: () => void; go: string }) {
  const profile = useProfile();
  const [seen, setSeen] = useState<CarId>(profile.car);
  const c = carById(seen);
  const owned = profile.ownedCars.includes(seen);
  const trophyOk = isUnlocked(c.unlock ?? null, profile.progressNow());
  const canBuy = trophyOk && profile.wallet >= c.price;

  const look = (id: CarId) => {
    if (id === seen) return;
    setSeen(id);
    audioManager.playPickup(2);
    if (profile.ownedCars.includes(id)) profile.select({ car: id });
  };
  const start = () => {
    audioManager.unlock();
    audioManager.playConfirm();
    onGo();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = e.key === "ArrowRight" || e.key === "d" ? 1 : e.key === "ArrowLeft" || e.key === "a" ? -1 : 0;
      if (step) look(CARS[(CARS.findIndex((x) => x.id === seen) + step + CARS.length) % CARS.length].id);
      // only races: buying needs a real tap on the button
      else if (e.key === "Enter" && !e.repeat && owned && !(e.target instanceof HTMLButtonElement)) start();
      else if (e.key === "Escape") {
        e.stopImmediatePropagation(); // one step back, not all the way out
        onBack();
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return (
    <MenuShell title={tr("Elige tu carro", "Choose your car")} onClose={onBack} column>
      <div className="dnr-look" style={{ ...panelStyle, padding: 0, overflow: "hidden", display: "flex", flexWrap: "wrap", marginBottom: 12 }}>
        <Preview car={seen} paint={profile.paint} driver={profile.driver} style={{ flex: "1 1 280px", height: "clamp(150px, 27vh, 320px)", borderRadius: 0, marginBottom: 0 }} />
        <div style={{ flex: "1 1 280px", padding: "12px 16px 14px", minWidth: 0 }} aria-live="polite">
          <div style={{ fontFamily: UI.display, fontSize: 28, lineHeight: 1.05, color: UI.gold }}>{c.name}</div>
          <div style={{ fontWeight: 700, fontSize: 14, margin: "6px 0 10px" }}>{c.desc}</div>
          <div style={{ display: "grid", gap: 6 }}>
            <StatBar label={tr("Velocidad", "Speed")} value={1 + (c.race.top - 1.02) * 5} />
            <StatBar label={tr("Aceleración", "Accel")} value={c.stats.accel} />
            <StatBar label={tr("Manejo", "Handling")} value={c.stats.handling} />
            <div style={{ fontSize: 13, fontWeight: 900, color: UI.gold }}>🏁 {c.race.perk}</div>
            <div style={{ fontSize: 12, fontWeight: 800, opacity: 0.8 }}>{tr("Rally infinito", "Endless rally")}: {"❤️".repeat(c.stats.hearts)}</div>
          </div>
        </div>
      </div>

      <div role="group" className="dnr-picks" aria-label={tr("Carros", "Cars")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 8, marginBottom: 12 }}>
        {CARS.map((x) => {
          const mine = profile.ownedCars.includes(x.id);
          const on = x.id === seen;
          return (
            <button
              key={x.id}
              type="button"
              className="dnr-press"
              aria-pressed={on}
              aria-label={`${x.name}${mine ? "" : tr(", no lo tienes", ", not yours yet")}`}
              onClick={() => look(x.id)}
              style={{ position: "relative", minHeight: 72, padding: "6px 4px", borderRadius: 16, cursor: "pointer", color: UI.white, border: `3px solid ${on ? UI.gold : "rgba(255,255,255,0.35)"}`, background: on ? "rgba(252,209,22,0.28)" : "rgba(14,18,44,0.7)" }}
            >
              <span style={{ display: "block", fontSize: 32, lineHeight: 1.1, filter: mine ? "none" : "grayscale(1) brightness(0.6)" }}>{x.emoji}</span>
              <span style={{ display: "block", fontWeight: 900, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.name}</span>
              {!mine && <Lock size={15} style={{ position: "absolute", top: 5, right: 5 }} />}
            </button>
          );
        })}
      </div>

      <div style={{ position: "sticky", bottom: 0 }}>
        {owned ? (
          <BigButton onClick={start} color={UI.gold} style={{ width: "100%" }}>
            <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
              <Play size={22} fill="currentColor" /> {go}
            </span>
          </BigButton>
        ) : (
          <BigButton onClick={() => profile.buyCar(seen) && audioManager.playMilestone()} disabled={!canBuy} color={UI.green} style={{ width: "100%", ...(trophyOk ? {} : { fontSize: 15 }) }}>
            {!trophyOk ? `🔒 ${c.unlock!.label}` : canBuy ? tr(`COMPRAR · 🍯 ${c.price.toLocaleString()}`, `BUY · 🍯 ${c.price.toLocaleString()}`) : tr(`TE FALTAN 🍯 ${(c.price - profile.wallet).toLocaleString()}`, `YOU NEED 🍯 ${(c.price - profile.wallet).toLocaleString()} MORE`)}
          </BigButton>
        )}
      </div>
    </MenuShell>
  );
}
