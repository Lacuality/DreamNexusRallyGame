import { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Put one inside every <Canvas>. Our textures, shapes and materials are shared and never disposed, and three.js leaves
 * a "dispose" listener on each for every renderer that draws it. Those kept every closed 3D screen in memory (3 MB a race).
 */
type Listener = (e: unknown) => void;
type Target = { removeEventListener(type: "dispose", l: Listener): void };
let drawing: [WeakRef<Target>, Listener][] | null = null; // the listeners of the renderer that is drawing now

const proto = THREE.EventDispatcher.prototype as unknown as { addEventListener(this: Target, type: string, l: Listener): void };
const add = proto.addEventListener;
proto.addEventListener = function (type, l) {
  if (drawing && type === "dispose") drawing.push([new WeakRef(this), l]);
  add.call(this, type, l);
};

export function FreeScreen() {
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => {
    const mine: NonNullable<typeof drawing> = [], render = gl.render;
    gl.render = function (...args) {
      const outer = drawing;
      drawing = mine;
      try {
        render.apply(gl, args);
      } finally {
        drawing = outer;
      }
    };
    return () => {
      gl.render = render;
      for (const [target, l] of mine) target.deref()?.removeEventListener("dispose", l);
    };
  }, [gl]);
  return null;
}
