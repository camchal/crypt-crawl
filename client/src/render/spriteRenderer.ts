import type { PlayerPublic } from "@crypt-crawl/shared";
import { playerColor } from "../assets/colors.js";
import { cellCenter, projectSprite, RENDER_W, type Cam } from "./raycaster.js";

/**
 * Draw the other players in the scene as grounded, cropped hero billboards with
 * a colored ground marker and a sinister-font name label. Depth-tested against
 * the wall z-buffer so figures are occluded correctly.
 */
export function drawPlayers(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  players: readonly PlayerPublic[],
  cam: Cam,
  z: Float32Array,
  meId: string,
  meFloor: number,
  hero: HTMLCanvasElement | null
): void {
  const others = players.filter(
    (p) => p.id !== meId && p.connected && p.floor === meFloor
  );

  for (const p of others) {
    const color = playerColor(p.colorIndex);
    const c = cellCenter(p.position.x, p.position.y);
    const proj = projectSprite(cam, c.x, c.y);
    if (!proj) continue;
    const col = Math.round(proj.screenXFrac * RENDER_W);
    if (col < 0 || col >= RENDER_W) continue;
    if (proj.depth >= z[col]) continue; // occluded by a wall

    const h = Math.min(cssH * 1.1, cssH / proj.depth);
    const x = proj.screenXFrac * cssW;
    const feet = cssH / 2 + h / 2;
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
