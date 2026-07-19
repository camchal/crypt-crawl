import { useEffect, useRef } from "react";
import { cellIndex, type GameState } from "@crypt-crawl/shared";

const CS = 22; // cell size in px
const PAD = 16; // margin for row/column labels
const TOP = 18; // space for the floor label

export function Automap({
  state,
  visited,
  youId,
}: {
  state: GameState;
  visited: number[];
  youId: string | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const { width: W, height: H } = state;
    const me = state.players.find((p) => p.id === youId);
    const floor = me?.floor ?? 0;
    const level = state.levels[floor];
    if (!level) return;
    const seen = new Set(visited);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0b0910";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Floor indicator.
    ctx.fillStyle = "#b9addd";
    ctx.font = "bold 12px system-ui";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Floor ${floor + 1} / ${state.floors}`, 4, TOP / 2 + 2);

    // Column + row labels.
    ctx.fillStyle = "#5b5470";
    ctx.font = "10px system-ui";
    ctx.textAlign = "center";
    for (let x = 0; x < W; x++) ctx.fillText(String.fromCharCode(65 + x), PAD + x * CS + CS / 2, TOP + 8);
    for (let y = 0; y < H; y++) ctx.fillText(String(y + 1), 6, TOP + PAD + y * CS + CS / 2);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!seen.has(cellIndex(W, H, floor, x, y))) continue;
        const t = level.tiles[y * W + x];
        const px = PAD + x * CS;
        const py = TOP + PAD + y * CS;

        ctx.fillStyle = t.kind === "entrance" ? "#2a2340" : "#241d33";
        ctx.fillRect(px, py, CS, CS);

        ctx.strokeStyle = "#6b5f88";
        ctx.lineWidth = 1.5;
        line(ctx, t.walls.n, px, py, px + CS, py);
        line(ctx, t.walls.e, px + CS, py, px + CS, py + CS);
        line(ctx, t.walls.s, px, py + CS, px + CS, py + CS);
        line(ctx, t.walls.w, px, py, px, py + CS);

        if (t.kind === "stairsUp" || t.kind === "stairsDown") {
          ctx.fillStyle = "#e7d9a0";
          ctx.font = "13px serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(t.kind === "stairsUp" ? "▲" : "▼", px + CS / 2, py + CS / 2);
        }
      }
    }

    // Reported objective coordinates, shown only when they're on this floor.
    if (state.discovered.exit?.floor === floor) marker(ctx, state.discovered.exit, "#7fd06a", "⇲");
    if (state.discovered.altar?.floor === floor) marker(ctx, state.discovered.altar, "#e05d5d", "✦");

    // You + facing.
    if (me && me.floor === floor) {
      const cx = PAD + me.pos.x * CS + CS / 2;
      const cy = TOP + PAD + me.pos.y * CS + CS / 2;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      const a = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][me.facing];
      const r = 7;
      ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.lineTo(cx + Math.cos(a + 2.5) * r, cy + Math.sin(a + 2.5) * r);
      ctx.lineTo(cx + Math.cos(a - 2.5) * r, cy + Math.sin(a - 2.5) * r);
      ctx.closePath();
      ctx.fill();
    }
  }, [state, visited, youId]);

  return (
    <canvas
      ref={ref}
      width={PAD + state.width * CS + 4}
      height={TOP + PAD + state.height * CS + 4}
      className="automap"
    />
  );
}

function line(ctx: CanvasRenderingContext2D, wall: boolean, x1: number, y1: number, x2: number, y2: number) {
  if (!wall) return;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function marker(
  ctx: CanvasRenderingContext2D,
  pos: { x: number; y: number },
  color: string,
  glyph: string
) {
  const cx = PAD + pos.x * CS + CS / 2;
  const cy = TOP + PAD + pos.y * CS + CS / 2;
  ctx.fillStyle = color;
  ctx.font = "14px serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(glyph, cx, cy);
}
