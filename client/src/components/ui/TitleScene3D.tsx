import { asset } from "@/lib/env";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Float, MeshReflectorMaterial } from "@react-three/drei";
import { Component, Suspense, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { ShowcaseCar } from "../game/Car";
import { isTouchDevice } from "@/lib/input";
import { RIVALS } from "@/lib/game/circuits";

/** If the 3D bunny ever fails to load, just skip it instead of crashing. */
class SafeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn("Title model failed to load:", err);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Slow cinematic drift around the showroom; framed so the menu has room on the left. */
function CameraRig() {
  const { camera, size } = useThree();
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const aspect = size.width / size.height;
    const narrow = aspect < 1;
    const r = narrow ? 11 + 4 / aspect : 13;
    const a = 0.35 + Math.sin(t * 0.12) * 0.22;
    camera.position.set(Math.sin(a) * r - (narrow ? 0 : 2.2), (narrow ? 4.2 : 3.4) + Math.sin(t * 0.2) * 0.25, Math.cos(a) * r);
    camera.lookAt(narrow ? 0 : -2.6, narrow ? 0.2 : 0.9, 0);
  });
  return null;
}

/** A soft beam of light falling from the ceiling (a cheap fake volumetric). */
function Beam({ x, z, color, h = 10, r = 2.4 }: { x: number; z: number; color: string; h?: number; r?: number }) {
  return (
    <mesh position={[x, h / 2, z]}>
      <coneGeometry args={[r, h, 24, 1, true]} />
      <meshBasicMaterial color={color} transparent opacity={0.07} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Night sky behind the showroom: deep gradient, a band of warm city glow, stars. */
function Backdrop() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { time: { value: 0 } },
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vP; uniform float time;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
          void main(){
            float y = vP.y;
            vec3 top = vec3(0.05,0.05,0.16), mid = vec3(0.20,0.10,0.36), glow = vec3(1.0,0.45,0.35);
            vec3 c = mix(mid, top, smoothstep(0.0, 0.6, y));
            c += glow * exp(-abs(y - 0.02) * 22.0) * 0.55;
            // Andes silhouette
            float ang = atan(vP.x, vP.z);
            float ridge = 0.06 + 0.05 * sin(ang * 5.0) + 0.03 * sin(ang * 13.0 + 1.0) + 0.015 * sin(ang * 31.0);
            if (y < ridge && y > -0.05) c = mix(c, vec3(0.08,0.05,0.18), 0.92);
            // city lights on the slopes
            vec2 g = vec2(ang * 120.0, y * 160.0);
            float light = step(0.985, h(floor(g))) * step(y, ridge) * step(0.0, y);
            c += vec3(1.0,0.8,0.45) * light * (0.6 + 0.4 * sin(time * 2.0 + h(floor(g)) * 30.0));
            // stars
            vec2 sg = vec2(ang * 200.0, y * 200.0);
            c += vec3(1.0) * step(0.996, h(floor(sg))) * smoothstep(0.15, 0.4, y);
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  );
  useFrame((st) => (mat.uniforms.time.value = st.clock.elapsedTime));
  return (
    <mesh material={mat}>
      <sphereGeometry args={[60, 48, 24]} />
    </mesh>
  );
}

/** The rivals' karts parked in an arc behind yours, each under its own light. */
function Lineup() {
  const picks = RIVALS.slice(0, 5);
  return (
    <group>
      {picks.map((r, i) => {
        const a = -0.9 + (i / (picks.length - 1)) * 1.8;
        const x = Math.sin(a) * 9, z = -Math.cos(a) * 7 - 2.5;
        return (
          <group key={r.name} position={[x, 0, z]} rotation={[0, -a * 0.8 + Math.PI * 0.08, 0]}>
            <ShowcaseCar car={r.car as any} paint={r.paint as any} driver={r.driver as any} />
          </group>
        );
      })}
    </group>
  );
}

function Glitter() {
  const count = 140;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (Math.random() - 0.5) * 18;
      p[i * 3 + 1] = Math.random() * 8;
      p[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  const ref = useRef<THREE.Points>(null);
  useFrame((st, dt) => {
    const p = geo.attributes.position.array as Float32Array;
    for (let i = 0; i < count; i++) {
      p[i * 3 + 1] += dt * (0.15 + (i % 5) * 0.05);
      p[i * 3] += Math.sin(st.clock.elapsedTime * 0.5 + i) * dt * 0.1;
      if (p[i * 3 + 1] > 8) p[i * 3 + 1] = 0;
    }
    geo.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial size={0.06} color="#ffe9b0" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
}

/** Turntable: dark disc with a glowing tricolour rim. */
function Podium() {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.25;
  });
  return (
    <group ref={ref}>
      <mesh position={[0, 0.12, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[3.4, 3.6, 0.24, 64]} />
        <meshStandardMaterial color="#1a1d2e" metalness={0.6} roughness={0.35} />
      </mesh>
      {[["#FCD116", 3.62, 0.5], ["#003893", 3.66, 0.25], ["#CE1126", 3.7, 0.25]].map(([c, r, f], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, (i * Math.PI * 2) / 3]} position={[0, 0.245, 0]}>
          <ringGeometry args={[3.3, 3.42, 64, 1, 0, Math.PI * 2 * (f as number)]} />
          <meshBasicMaterial color={c as string} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function PixelBunny() {
  const { size } = useThree();
  const narrow = size.width / size.height < 1;
  const { scene } = useGLTF(asset("/pixel-bunny-3d.glb"));
  const model = useMemo(() => {
    const s = scene.clone(true);
    s.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
        m.castShadow = true;
      }
    });
    return s;
  }, [scene]);
  return (
    <Float speed={2} rotationIntensity={0.25} floatIntensity={0.6}>
      <primitive object={model} scale={2.1} position={narrow ? [-2.6, 1.05, 2.4] : [2.2, 1.05, 3.6]} rotation={[0, narrow ? 0.35 : -0.3, 0]} />
    </Float>
  );
}

function Turntable({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.35;
  });
  return <group ref={ref}>{children}</group>;
}

export function TitleScene3D() {
  const touch = isTouchDevice();
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 1 }}>
      <Canvas shadows dpr={touch ? [1, 1.5] : [1, 2]} camera={{ position: [0, 2.6, 10], fov: 42 }} gl={{ toneMapping: THREE.ACESFilmicToneMapping }}>
        <fog attach="fog" args={["#1a1036", 18, 46]} />
        <Backdrop />
        <ambientLight intensity={0.25} />
        <hemisphereLight intensity={0.35} color="#9fb8ff" groundColor="#2a1440" />
        {/* key light over the turntable, coloured rims from behind */}
        <spotLight position={[2, 11, 5]} angle={0.42} penumbra={0.7} intensity={260} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} color="#fff3dc" />
        <pointLight position={[-6, 3, -5]} intensity={60} color="#ff4f9a" />
        <pointLight position={[6, 3, -5]} intensity={60} color="#24A0CE" />
        <pointLight position={[0, 2, 6]} intensity={14} color="#ffd9a0" />
        <Beam x={0} z={0} color="#fff3dc" r={3.4} />
        <Beam x={-7} z={-6} color="#ff4f9a" r={2} />
        <Beam x={7} z={-6} color="#5fd8ff" r={2} />
        {/* glossy showroom floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[40, 64]} />
          {touch ? (
            <meshStandardMaterial color="#14152a" metalness={0.5} roughness={0.35} />
          ) : (
            <MeshReflectorMaterial
              blur={[300, 80]}
              resolution={512}
              mixBlur={1}
              mixStrength={18}
              roughness={0.85}
              depthScale={1}
              minDepthThreshold={0.4}
              maxDepthThreshold={1.4}
              color="#16172c"
              metalness={0.6}
              mirror={0}
            />
          )}
        </mesh>

        <CameraRig />
        <Podium />
        <Turntable>
          <group scale={1.25} position={[0, 0.24, 0]}>
            <ShowcaseCar position={[0, 0, 0]} />
          </group>
        </Turntable>
        <Lineup />

        <SafeBoundary>
          <Suspense fallback={null}>
            <PixelBunny />
          </Suspense>
        </SafeBoundary>

        <Glitter />
      </Canvas>
    </div>
  );
}
