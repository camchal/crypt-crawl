import { useEffect, useRef } from "react";
import {
  cellIndex,
  Direction,
  TileKind,
  type MatchSnapshot,
  type Vec2,
} from "@crypt-crawl/shared";
import { me } from "../state/selectors.js";
import type { GameStore } from "../state/store.js";

const CS = 22; // cell size in px
const PAD = 16; // margin for row/column labels
const TOP = 18; // space for the floor label

/** Facing angle for the "you" arrow (N=-pi/2, E=0, S=pi/2, W=pi). */
const FACING_ANGLE: Readonly<Record<Direction, number>> = {
  [Direction.North]: -Math.PI / 2,
  [Direction.East]: 0,
  [Direction.South]: Math.PI / 2,
  [Direction.West]: Math.PI,
};

export function Automap({
  snapshot,
  visited,
  store,
}: {
  snapshot: MatchSnapshot;
  visited: readonly number[];
  store: GameStore;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const you = me(store);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const { width: W, height: H, floors } = snapshot.dungeon;
    const floor = you?.floor ?? 0;
    const level = snapshot.dungeon.levels[floor];
    if (!level) return;
    const seen = new Set(visited);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#120d0a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Floor indicator.
    ctx.fillStyle = "#c8b090";
    ctx.font = "bold 12px system-ui";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Floor ${floor + 1} / ${floors}`, 4, TOP / 2 + 2);

    // Column + row labels.
    ctx.fillStyle = "#7a6a55";
    ctx.font = "10px system-ui";
    ctx.textAlign = "center";
    for (let x = 0; x < W; x++)
      ctx.fillText(String.fromCharCode(65 + x), PAD + x * CS + CS / 2, TOP + 8);
    for (let y = 0; y < H; y++) ctx.fillText(String(y + 1), 6, TOP + PAD + y * CS + CS / 2);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!seen.has(cellIndex(W, H, { floor, position: { x, y } }))) continue;
        const t = level.tiles[y * W + x];
        const px = PAD + x * CS;
        const py = TOP + PAD + y * CS;

        ctx.fillStyle = t.kind === TileKind.Entrance ? "#3a2c20" : "#241a12";
        ctx.fillRect(px, py, CS, CS);

        ctx.strokeStyle = "#7a5c42";
        ctx.lineWidth = 1.5;
        line(ctx, t.walls[Direction.North], px, py, px + CS, py);
        line(ctx, t.walls[Direction.East], px + CS, py, px + CS, py + CS);
        line(ctx, t.walls[Direction.South], px, py + CS, px + CS, py + CS);
        line(ctx, t.walls[Direction.West], px, py, px, py + CS);

        if (t.kind === TileKind.StairsUp || t.kind === TileKind.StairsDown) {
          ctx.fillStyle = "#e8d8b0";
          ctx.font = "13px serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(t.kind === TileKind.StairsUp ? "▲" : "▼", px + CS / 2, py + CS / 2);
        }
      }
    }

    // Reported objective coordinates, shown only when they're on this floor.
    const { exit, altar } = snapshot.discovered;
    if (exit?.floor === floor) marker(ctx, exit.position, "#9aab5a", "⇲");
    if (altar?.floor === floor) marker(ctx, altar.position, "#d13a2a", "✦");

    // You + facing.
    if (you && you.floor === floor) {
      const cx = PAD + you.position.x * CS + CS / 2;
      const cy = TOP + PAD + you.position.y * CS + CS / 2;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      const a = FACING_ANGLE[you.facing];
      const r = 7;
      ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.lineTo(cx + Math.cos(a + 2.5) * r, cy + Math.sin(a + 2.5) * r);
      ctx.lineTo(cx + Math.cos(a - 2.5) * r, cy + Math.sin(a - 2.5) * r);
      ctx.closePath();
      ctx.fill();
    }
  }, [snapshot, visited, you]);

  return (
    <canvas
      ref={ref}
      width={PAD + snapshot.dungeon.width * CS + 4}
      height={TOP + PAD + snapshot.dungeon.height * CS + 4}
      className="automap"
    />
  );
}

function line(
  ctx: CanvasRenderingContext2D,
  wall: boolean,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  if (!wall) return;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function marker(ctx: CanvasRenderingContext2D, pos: Vec2, color: string, glyph: string) {
  const cx = PAD + pos.x * CS + CS / 2;
  const cy = TOP + PAD + pos.y * CS + CS / 2;
  ctx.fillStyle = color;
  ctx.font = "14px serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(glyph, cx, cy);
}
