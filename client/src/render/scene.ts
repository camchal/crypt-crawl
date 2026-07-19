import {
  coordLabel,
  Direction,
  type MatchSnapshot,
  type PlayerPublic,
} from "@crypt-crawl/shared";
import { drawPlayers } from "./spriteRenderer.js";
import { TextureAtlas } from "./textureAtlas.js";
import {
  buildOccupancy,
  cellCenter,
  facingToAngle,
  renderScene,
  RENDER_H,
  RENDER_W,
  type Cam,
  type Occ,
} from "./raycaster.js";

export const CSS_W = RENDER_W * 2;
export const CSS_H = RENDER_H * 2;

/** Human-friendly facing labels for the HUD (no "north"/"n" magic strings). */
const FACING_LABEL: Readonly<Record<Direction, string>> = {
  [Direction.North]: "N",
  [Direction.East]: "E",
  [Direction.South]: "S",
  [Direction.West]: "W",
};

/**
 * Assembles a first-person frame from a `MatchSnapshot`: smooths the camera to
 * the authoritative cell/facing, casts walls + floor, blits the other players,
 * then etches the coordinate plaque and HUD. Owns the offscreen buffer and the
 * texture atlas; the React view only drives `draw()` in a RAF loop.
 */
export class SceneRenderer {
  private readonly off: HTMLCanvasElement;
  private readonly offCtx: CanvasRenderingContext2D;
  private readonly img: ImageData;
  private readonly atlas = new TextureAtlas();

  private cam: Cam | null = null;
  private occ: Occ | null = null;
  private occKey = ""; // rebuild occupancy when floor or maze changes

  constructor() {
    this.off = document.createElement("canvas");
    this.off.width = RENDER_W;
    this.off.height = RENDER_H;
    this.offCtx = this.off.getContext("2d")!;
    this.img = this.offCtx.createImageData(RENDER_W, RENDER_H);
    this.atlas.load();
    // Canvas text won't trigger a webfont fetch on its own — nudge it so the
    // sinister in-game type is ready for the render loop.
    void document.fonts.load("40px 'Pirata One'");
  }

  /** Render one frame into `canvas` for player `me` in `snapshot`. */
  draw(canvas: HTMLCanvasElement, snapshot: MatchSnapshot, me: PlayerPublic): void {
    const dungeon = snapshot.dungeon;
    const level = dungeon.levels[me.floor];
    if (!level) return;

    // Rebuild the occupancy grid only when the floor (or the level data) changes.
    const key = `${me.floor}:${dungeon.levels.length}`;
    if (this.occKey !== key || !this.occ) {
      this.occ = buildOccupancy(level.tiles, dungeon.width, dungeon.height);
      this.occKey = key;
    }
    const occ = this.occ;

    // Smoothly move the camera toward the authoritative cell + facing.
    const target = cellCenter(me.position.x, me.position.y);
    const targetAngle = facingToAngle(me.facing);
    if (!this.cam) this.cam = { x: target.x, y: target.y, angle: targetAngle };
    const cam = this.cam;
    cam.x += (target.x - cam.x) * 0.25;
    cam.y += (target.y - cam.y) * 0.25;
    let da = targetAngle - cam.angle;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    cam.angle += da * 0.25;

    const z = renderScene(this.img, occ, cam, this.atlas.wall, this.atlas.floor);
    this.offCtx.putImageData(this.img, 0, 0);

    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.off, 0, 0, CSS_W, CSS_H);

    drawPlayers(ctx, CSS_W, CSS_H, snapshot.players, cam, z, me.id, me.floor, this.atlas.hero);

    const coord = coordLabel(me.position);
    drawCoordPlaque(ctx, z, coord);
    // HUD always names the floor (F1) then the coordinate, matching v1's look.
    drawHud(ctx, `F${me.floor + 1}`, coord, FACING_LABEL[me.facing]);
  }
}

/** Etch the current coordinate onto the wall directly ahead. */
function drawCoordPlaque(ctx: CanvasRenderingContext2D, z: Float32Array, label: string): void {
  const depth = z[Math.floor(RENDER_W / 2)];
  const wallH = CSS_H / Math.max(depth, 0.4);
  const size = Math.max(16, Math.min(90, wallH * 0.22));
  const cx = CSS_W / 2;
  const cy = CSS_H / 2;
  const alpha = depth < 6 ? 0.85 : 0.35;

  ctx.font = `${size}px 'Pirata One', Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = `rgba(0,0,0,${alpha * 0.7})`;
  ctx.fillText(label, cx + size * 0.04, cy + size * 0.04);
  ctx.fillStyle = `rgba(210,198,224,${alpha})`;
  ctx.fillText(label, cx, cy);
}

function drawHud(ctx: CanvasRenderingContext2D, floor: string, coord: string, facing: string): void {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = "22px 'Pirata One', Georgia, serif";
  const text = `${floor} · ${coord}  ·  facing ${facing}`;
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(12, CSS_H - 44, ctx.measureText(text).width + 24, 32);
  ctx.fillStyle = "#d8cfe6";
  ctx.fillText(text, 24, CSS_H - 22);
}
