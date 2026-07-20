import { useEffect, useRef } from "react";
import type { MatchSnapshot, PlayerPublic } from "@crypt-crawl/shared";
import { CSS_H, CSS_W, SceneRenderer } from "../render/scene.js";

/**
 * Mounts the first-person canvas and drives the render loop. The React tree only
 * hands the latest snapshot + local player to the renderer via refs; all pixel
 * work happens in `SceneRenderer`, off the render/reconcile path.
 */
export function FirstPersonView({
  snapshot,
  me,
}: {
  snapshot: MatchSnapshot;
  me: PlayerPublic;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const snapshotRef = useRef(snapshot);
  const meRef = useRef(me);
  snapshotRef.current = snapshot;
  meRef.current = me;

  useEffect(() => {
    const renderer = new SceneRenderer();
    let raf = 0;
    const loop = () => {
      const canvas = canvasRef.current;
      if (canvas) renderer.draw(canvas, snapshotRef.current, meRef.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={CSS_W}
      height={CSS_H}
      className="viewport"
      aria-label="first-person view"
    />
  );
}
