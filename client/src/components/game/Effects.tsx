import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer, Bloom, Vignette, HueSaturation, SMAA, ChromaticAberration, N8AO, ToneMapping } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import { look } from "@/lib/game/toon";
import { useSettings } from "@/lib/stores/useSettings";
import { run } from "@/lib/game/run";

/**
 * "High graphics": soft glow on bright things (nitro flames, neon, power-up boxes,
 * the sun), a gentle vignette, anti-aliasing, and a colour split at the edges
 * of the screen when you boost. Off on "low" for older phones.
 */
export function Effects() {
  const graphics = useSettings((s) => s.graphics);
  const offset = useRef(new THREE.Vector2(0, 0));
  const vig = useRef<any>(null);
  useFrame((_, dt) => {
    // boosting / turbo: the picture tears at the edges; drifting: a hint of it
    const want = run.nitroTime > 0 ? 0.0032 : run.drift > 0 ? 0.0009 : 0;
    const cur = offset.current.x;
    const next = cur + (want - cur) * Math.min(1, dt * 6);
    offset.current.set(next, next * 0.6);
    if (vig.current) vig.current.darkness = 0.34 + (run.nitroTime > 0 ? 0.18 : 0);
  });
  if (graphics !== "high") return null;
  if (look.rich)
    return (
      <EffectComposer multisampling={0}>
        {/* soft contact shadows where things meet, then a film-like roll-off so bright paint keeps its colour */}
        <N8AO halfRes aoRadius={1.6} distanceFalloff={1} intensity={2.2} quality="performance" />
        <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1.15} luminanceSmoothing={0.3} radius={0.72} />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        <HueSaturation saturation={0.06} />
        <ChromaticAberration blendFunction={BlendFunction.NORMAL} offset={offset.current} radialModulation modulationOffset={0.25} />
        <Vignette ref={vig} offset={0.32} darkness={0.34} />
        <SMAA />
      </EffectComposer>
    );
  return (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={0.5} luminanceThreshold={1.02} luminanceSmoothing={0.2} radius={0.7} />
      <HueSaturation saturation={0.12} />
      <ChromaticAberration blendFunction={BlendFunction.NORMAL} offset={offset.current} radialModulation modulationOffset={0.25} />
      <Vignette ref={vig} offset={0.32} darkness={0.34} />
      <SMAA />
    </EffectComposer>
  );
}
