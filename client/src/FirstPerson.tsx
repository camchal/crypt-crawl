import { useEffect, useRef } from "react";
import { coordLabel, DIR_LABELS, type GameState } from "@crypt-crawl/shared";
import { COLORS } from "./colors.js";
import {
  buildOccupancy,
  cellCenter,
  facingToAngle,
  makeBrick,
  projectSprite,
  renderScene,
  RENDER_H,
  RENDER_W,
  type Cam,
  type Occ,
  type Tex,
} from "./raycast.js";
import { loadSprite, loadWallTex } from "./textures.js";

const CSS_W = RENDER_W * 2;
const CSS_H = RENDER_H * 2;

export function FirstPerson({ state, youId }: { state: GameState; youId: string | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const youRef = useRef(youId);
  stateRef.current = state;
  youRef.current = youId;

  const camRef = useRef<Cam | null>(null);
  const occRef = useRef<Occ | null>(null);
  const occKeyRef = useRef<string>(""); // rebuild occupancy when floor or maze changes
  const texRef = useRef<Tex | null>(null);
  const floorTexRef = useRef<Tex | null>(null);
  const heroRef = useRef<HTMLCanvasElement | null>(null);
  const offRef = useRef<{ ctx: CanvasRenderingContext2D; img: ImageData } | null>(null);

  useEffect(() => {
    const off = document.createElement("canvas");
    off.width = RENDER_W;
    off.height = RENDER_H;
    const offctx = off.getContext("2d")!;
    offRef.current = { ctx: offctx, img: offctx.createImageData(RENDER_W, RENDER_H) };
    texRef.current = makeBrick();
    // Swap in generated wall art once it loads; silently keeps the procedural
    // brick if the file isn't there yet (so the app works before art is generated).
    loadWallTex("/textures/wall.png").then((t) => {
      if (t) texRef.current = t;
    });
    loadWallTex("/textures/floor.png").then((t) => {
      if (t) floorTexRef.current = t;
    });
    loadSprite("/textures/hero.png").then((c) => {
      if (c) heroRef.current = c;
    });
    // Canvas text won't trigger a webfont fetch on its own — nudge it so the
    // sinister in-game type is ready for the render loop.
    void document.fonts.load("40px 'Pirata One'");

    let raf = 0;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const canvas = canvasRef.current;
    const off = offRef.current;
    const tex = texRef.current;
    const st = stateRef.current;
    if (!canvas || !off || !tex) return;
    const me = st.players.find((p) => p.id === youRef.current);
    if (!me || !st.levels[me.floor]) return;

    // Rebuild the occupancy grid only when the floor (or the level data) changes.
    const key = `${me.floor}:${st.levels.length}`;
    if (occKeyRef.current !== key || !occRef.current) {
      occRef.current = buildOccupancy(st.levels[me.floor].tiles, st.width, st.height);
      occKeyRef.current = key;
    }
    const occ = occRef.current;

    // Smoothly move the camera toward the authoritative cell + facing.
    const target = cellCenter(me.pos.x, me.pos.y);
    const targetAngle = facingToAngle(me.facing);
    if (!camRef.current) camRef.current = { x: target.x, y: target.y, angle: targetAngle };
    const cam = camRef.current;
    cam.x += (target.x - cam.x) * 0.25;
    cam.y += (target.y - cam.y) * 0.25;
    let da = targetAngle - cam.angle;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    cam.angle += da * 0.25;

    const z = renderScene(off.img, occ, cam, tex, floorTexRef.current);
    off.ctx.putImageData(off.img, 0, 0);

    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off.ctx.canvas, 0, 0, CSS_W, CSS_H);

    drawPlayers(ctx, st, cam, z, me.id, me.floor, heroRef.current);
    drawCoordPlaque(ctx, z, coordLabel(me.pos.x, me.pos.y));
    drawHud(ctx, `F${me.floor + 1}`, coordLabel(me.pos.x, me.pos.y), DIR_LABELS[me.facing]);
  }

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

function drawPlayers(
  ctx: CanvasRenderingContext2D,
  st: GameState,
  cam: Cam,
  z: Float32Array,
  meId: string,
  meFloor: number,
  hero: HTMLCanvasElement | null
) {
  const others = st.players
    .map((p, i) => ({ p, color: COLORS[i % COLORS.length] }))
    .filter(({ p }) => p.id !== meId && p.connected && p.floor === meFloor);

  for (const { p, color } of others) {
    const c = cellCenter(p.pos.x, p.pos.y);
    const proj = projectSprite(cam, c.x, c.y);
    if (!proj) continue;
    const col = Math.round(proj.screenXFrac * RENDER_W);
    if (col < 0 || col >= RENDER_W) continue;
    if (proj.depth >= z[col]) continue; // occluded by a wall

    const h = Math.min(CSS_H * 1.1, CSS_H / proj.depth);
    const x = proj.screenXFrac * CSS_W;
    const feet = CSS_H / 2 + h / 2;
    const groundY = feet + h * 0.03; // sink slightly so boots meet the floor, not float

    // Colored ground marker so players stay distinguishable behind the shared sprite.
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(x, groundY, h * 0.1, h * 0.032, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (hero) {
      const spriteH = h;
      const spriteW = spriteH * (hero.width / hero.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(hero, x - spriteW / 2, groundY - spriteH, spriteW, spriteH);
    } else {
      const bodyH = h * 0.55;
      const bodyW = bodyH * 0.4;
      const headR = bodyW * 0.55;
      ctx.fillStyle = color;
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = Math.max(1, h * 0.01);
      ctx.beginPath();
      ctx.roundRect(x - bodyW / 2, groundY - bodyH, bodyW, bodyH, bodyW * 0.3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, groundY - bodyH - headR * 0.6, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // name — just above the figure's head
    const nameY = groundY - h * 0.99;
    const fs = Math.max(10, Math.min(22, h * 0.1));
    ctx.font = `${fs}px 'Pirata One', system-ui`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillText(p.name, x + 1, nameY + 1);
    ctx.fillStyle = "#eee";
    ctx.fillText(p.name, x, nameY);
  }
}

/** Etch the current coordinate onto the wall directly ahead. */
function drawCoordPlaque(ctx: CanvasRenderingContext2D, z: Float32Array, label: string) {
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

function drawHud(ctx: CanvasRenderingContext2D, floor: string, coord: string, facing: string) {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = "22px 'Pirata One', Georgia, serif";
  const text = `${floor} · ${coord}  ·  facing ${facing}`;
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(12, CSS_H - 44, ctx.measureText(text).width + 24, 32);
  ctx.fillStyle = "#d8cfe6";
  ctx.fillText(text, 24, CSS_H - 22);
}
