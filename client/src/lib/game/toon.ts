import * as THREE from "three";

/**
 * The game's look: cel shading (three flat tones instead of smooth gradients)
 * and dark ink outlines on the things you interact with.
 */
let ramp: THREE.DataTexture | null = null;
function gradient() {
  if (!ramp) {
    // shadow / mid / light
    ramp = new THREE.DataTexture(new Uint8Array([104, 108, 132, 255, 186, 188, 200, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.generateMipmaps = false;
    ramp.needsUpdate = true;
  }
  return ramp;
}

type Params = THREE.MeshStandardMaterialParameters;

/**
 * The new look (shiny paint, real reflections, no ink lines), used on the circuits.
 * Set before a race is built; `sun` is where the sun is in the sky right now.
 */
export const look = { rich: false, sun: new THREE.Vector3(-0.5, 0.42, 1).normalize() };

/** Smooth noise for shaders. */
export const NOISE_GLSL = `
  float nHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1097)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float vNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(nHash(i), nHash(i + vec2(1, 0)), f.x), mix(nHash(i + vec2(0, 1)), nHash(i + vec2(1, 1)), f.x), f.y);
  }`;

/** A model material redone for the new look. */
export function enrich(mat: THREE.Material, roughness = 0.7): THREE.Material {
  if (!look.rich || !(mat as any).isMeshToonMaterial) return mat;
  const m = toonify(mat, roughness);
  mat.dispose();
  return m;
}

/** A cel-shaded material (it ignores the PBR-only parameters), or a real one in the new look. */
export function toonMat(p: Params = {}): THREE.MeshStandardMaterial {
  if (look.rich) return new THREE.MeshStandardMaterial({ roughness: 0.7, ...p });
  const { roughness, metalness, flatShading, envMapIntensity, ...rest } = p as any;
  void roughness, void metalness, void flatShading, void envMapIntensity;
  const m = new THREE.MeshToonMaterial({ ...rest, gradientMap: gradient() });
  // typed as a standard material so existing code (colour, emissive, map...) keeps working
  return m as unknown as THREE.MeshStandardMaterial;
}

/** Convert a loaded model's material to the cel-shaded look. */
export function toonify(mat: THREE.Material, roughness?: number): THREE.Material {
  const s = mat as THREE.MeshStandardMaterial;
  if ((mat as any).isMeshToonMaterial && !look.rich) return mat;
  if (!((mat as any).isMeshToonMaterial || s.isMeshStandardMaterial || (mat as any).isMeshBasicMaterial || (mat as any).isMeshLambertMaterial || (mat as any).isMeshPhongMaterial)) return mat;
  return toonMat({
    ...(roughness !== undefined && { roughness }),
    color: s.color,
    map: s.map,
    emissive: s.emissive,
    emissiveMap: s.emissiveMap,
    emissiveIntensity: s.emissiveIntensity,
    transparent: s.transparent,
    opacity: s.opacity,
    alphaTest: s.alphaTest,
    side: s.side,
    vertexColors: s.vertexColors,
    name: s.name,
  });
}

const outlineMats = new Map<string, THREE.Material>();
function outlineMat(thickness: number, color: string) {
  const key = `${thickness}|${color}`;
  let m = outlineMats.get(key);
  if (!m) {
    const mm = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    // push the back faces out along the normal, in view space, so the line is the same width whatever the model's scale
    mm.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <project_vertex>",
        `vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
         vec3 outlineN = normalize( normalMatrix * objectNormal );
         mvPosition.xyz += outlineN * ${thickness.toFixed(4)};
         gl_Position = projectionMatrix * mvPosition;`,
      );
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n#include <beginnormal_vertex>");
    };
    mm.customProgramCacheKey = () => `outline-${key}`;
    m = mm;
    outlineMats.set(key, m);
  }
  return m;
}

/** Ink outline: a slightly bigger, inside-out black copy behind every solid mesh. */
export function addOutline(root: THREE.Object3D, thickness = 0.045, color = "#10141c") {
  if (look.rich) return root;
  const targets: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.outline) return;
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    if (!mat || mat.transparent || (mat as any).isMeshBasicMaterial || !m.geometry?.attributes?.normal) return;
    targets.push(m);
  });
  for (const m of targets) {
    const line = new THREE.Mesh(m.geometry, outlineMat(thickness, color));
    line.userData.outline = true;
    line.castShadow = false;
    line.receiveShadow = false;
    m.add(line);
  }
  return root;
}
