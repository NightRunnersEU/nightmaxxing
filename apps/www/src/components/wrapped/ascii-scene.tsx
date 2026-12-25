import { useEffect, useRef, useState } from "react";

import { cn } from "../../lib/cn";
import type { SceneId } from "./scene-ids";
import { createScenePainter, loadScene } from "./scene-player";
import { SCENES } from "./scenes";

/** How far down a fading scene stays fully opaque. Exports fade by the same amount. */
const SCENE_FADE_START = 0.58;

/** Let slide entrances and page load finish before spending the main thread on a scene. */
const BUILD_DELAY_MS = 450;

/** Seconds into each scene, so pausing, resuming and exporting agree on the frame. */
const sceneTimes = new WeakMap<Element, number>();

/** The moment a scene element is showing, in seconds. */
function sceneTime(element: Element): number {
  return sceneTimes.get(element) ?? 0;
}

/**
 * An ascii.rest scene that covers its box. The pre-rendered first frame is
 * there from the server on; the animation takes over once it has loaded, on
 * that same frame. It moves only while `playing`, on screen, in a visible tab,
 * and never for readers who prefer reduced motion (they keep the still).
 */
function AsciiScene({
  className,
  fade = false,
  playing = true,
  scene,
}: {
  className?: string | undefined;
  /** Fade the bottom edge into the background. */
  fade?: boolean;
  playing?: boolean;
  scene: SceneId;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [liveScene, setLiveScene] = useState<SceneId | null>(null);
  const live = liveScene === scene;

  useEffect(() => {
    const box = boxRef.current;
    if (box !== null) {
      sceneTimes.set(box, 0);
    }
  }, [scene]);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!playing || box === null || canvas === null || still === undefined || still.matches) {
      return undefined;
    }

    let stopped = false;
    let raf = 0;
    let visible = false;
    let last = 0;
    let paint: ((t: number) => void) | null = null;
    let interval = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const elapsed = now - last;
      if (paint === null || elapsed < interval - 2) {
        return;
      }
      last = now;
      // A stalled tab resumes where it was instead of jumping ahead.
      const t = sceneTime(box) + Math.min(elapsed, 100) / 1000;
      sceneTimes.set(box, t);
      paint(t);
    };
    const update = () => {
      const run = !stopped && paint !== null && visible && !document.hidden && !still.matches;
      if (run && raf === 0) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      } else if (!run && raf !== 0) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const observer = new IntersectionObserver((entries) => {
      visible = entries.at(-1)?.isIntersecting ?? false;
      update();
    });
    const timer = window.setTimeout(() => {
      loadScene(scene)
        .then((loaded) => {
          if (stopped) {
            return;
          }
          paint = createScenePainter(canvas, loaded);
          interval = 1000 / Math.max(1, loaded.fps);
          paint(sceneTime(box));
          setLiveScene(scene);
          update();
        })
        // The still stays: a scene is decoration, never worth an error.
        .catch(() => undefined);
    }, BUILD_DELAY_MS);
    observer.observe(box);
    document.addEventListener("visibilitychange", update);
    still.addEventListener("change", update);

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      still.removeEventListener("change", update);
    };
  }, [playing, scene]);

  return (
    <div
      aria-hidden="true"
      className={cn("wr-scene", className)}
      data-fade={fade}
      data-scene={scene}
      ref={boxRef}
      style={{ backgroundColor: SCENES[scene].ground }}
    >
      {/* Decorative: the scene's name is in the controls that pick it. */}
      <img alt="" draggable={false} src={SCENES[scene].still} />
      <canvas ref={canvasRef} style={{ opacity: live ? 1 : 0 }} />
    </div>
  );
}

export { AsciiScene, SCENE_FADE_START, sceneTime };
