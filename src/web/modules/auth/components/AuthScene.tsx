import { useEffect, useRef } from "react";
import { forestScene } from "./scenes/forestScene";
import { lakeScene } from "./scenes/lakeScene";
import { runScene } from "./scenes/sceneKit";

export type AuthSceneName = "forest" | "lake";

const DEFAULT_SCENE: AuthSceneName = "lake";
const SCENES = { forest: forestScene, lake: lakeScene };

export function authSceneName(): AuthSceneName {
  const asked = new URLSearchParams(window.location.search).get("scene");
  return asked === "lake" || asked === "forest" ? asked : DEFAULT_SCENE;
}

export function AuthScene({ name }: { name: AuthSceneName }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    return runScene(ref.current, SCENES[name]);
  }, [name]);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none">
      <canvas ref={ref} className="block size-full" />
    </div>
  );
}
