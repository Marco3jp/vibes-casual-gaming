// パズルのタイルの見た目。色ごとに形も変えて、色が見分けにくくても遊べるようにする
import type { Special } from "./engine";

export const TILE_HUES = [355, 30, 52, 135, 205, 280];
const SHAPES = ["circle", "square", "star", "triangle", "hex", "diamond"] as const;

function path(ctx: CanvasRenderingContext2D, shape: (typeof SHAPES)[number], r: number) {
  ctx.beginPath();
  const poly = (n: number, rot: number, rr = r) => {
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
  };
  switch (shape) {
    case "circle":
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      break;
    case "square": {
      const s = r * 0.8;
      ctx.roundRect(-s, -s, s * 2, s * 2, r * 0.25);
      break;
    }
    case "star":
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const rr = i % 2 ? r * 0.5 : r;
        ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      break;
    case "triangle":
      poly(3, -Math.PI / 2, r * 1.05);
      break;
    case "hex":
      poly(6, 0, r * 0.95);
      break;
    case "diamond":
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.75, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.75, 0);
      ctx.closePath();
      break;
  }
}

const cache = new Map<string, HTMLCanvasElement>();
const urlCache = new Map<string, string>();

/** 盤面に描くタイル。GPU の canvas のまま盤面へ貼る */
export function tileSprite(color: number, special: Special, size: number): HTMLCanvasElement {
  const key = `${color}:${special}:${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = drawTile(color, special, size);
  cache.set(key, c);
  return c;
}

/**
 * 画面の <img> に出すタイル。CPU で描く canvas から作る。
 * GPU で描いた canvas を toDataURL すると読み戻しで1枚 3〜14ms かかり、CPU で描けば 0.5ms で済む
 */
export function tileSpriteUrl(color: number, special: Special, size: number): string {
  const key = `${color}:${special}:${size}`;
  let url = urlCache.get(key);
  if (!url) {
    url = drawTile(color, special, size, { willReadFrequently: true }).toDataURL();
    urlCache.set(key, url);
  }
  return url;
}

function drawTile(color: number, special: Special, size: number, settings?: CanvasRenderingContext2DSettings): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", settings)!;
  const r = size * 0.4;
  ctx.translate(size / 2, size / 2);
  if (special === "prism") {
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 1.05, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = `hsl(${i * 60}, 90%, 60%)`;
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    path(ctx, "star", r * 0.45);
    ctx.fill();
  } else {
    const hue = TILE_HUES[color];
    const shape = SHAPES[color];
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = size * 0.06;
    ctx.shadowOffsetY = size * 0.03;
    path(ctx, shape, r);
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, `hsl(${hue}, 95%, 72%)`);
    g.addColorStop(1, `hsl(${hue}, 85%, 42%)`);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = size * 0.035;
    ctx.strokeStyle = `hsl(${hue}, 90%, 85%)`;
    ctx.stroke();
    // つや
    ctx.save();
    path(ctx, shape, r);
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.ellipse(-r * 0.25, -r * 0.45, r * 0.55, r * 0.28, -0.4, 0, Math.PI * 2);
    ctx.fill();
    if (special === "lineH" || special === "lineV") {
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      for (let k = -2; k <= 2; k++) {
        if (special === "lineH") ctx.fillRect(-r, k * r * 0.38 - r * 0.07, r * 2, r * 0.14);
        else ctx.fillRect(k * r * 0.38 - r * 0.07, -r, r * 0.14, r * 2);
      }
    }
    ctx.restore();
    if (special === "bomb") {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = size * 0.05;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(20,10,30,0.8)";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd75e";
      path(ctx, "star", r * 0.28);
      ctx.fill();
    }
  }
  return c;
}

export function drawCrate(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, hp: number) {
  const p = s * 0.06;
  ctx.fillStyle = hp >= 2 ? "#8a5a2b" : "#b07a3e";
  ctx.beginPath();
  ctx.roundRect(x + p, y + p, s - p * 2, s - p * 2, s * 0.1);
  ctx.fill();
  ctx.strokeStyle = "#5c3a17";
  ctx.lineWidth = s * 0.06;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + p * 2, y + p * 2);
  ctx.lineTo(x + s - p * 2, y + s - p * 2);
  ctx.moveTo(x + s - p * 2, y + p * 2);
  ctx.lineTo(x + p * 2, y + s - p * 2);
  ctx.stroke();
  if (hp >= 2) {
    ctx.strokeStyle = "#c9c9d6";
    ctx.lineWidth = s * 0.08;
    ctx.strokeRect(x + p * 1.5, y + s * 0.42, s - p * 3, s * 0.16);
  }
}

export function drawIce(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, layers: number) {
  ctx.fillStyle = layers >= 2 ? "rgba(150,210,255,0.55)" : "rgba(170,225,255,0.32)";
  ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
  ctx.strokeStyle = "rgba(230,248,255,0.8)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + s * 0.15, y + s * 0.3);
  ctx.lineTo(x + s * 0.4, y + s * 0.15);
  ctx.moveTo(x + s * 0.6, y + s * 0.85);
  ctx.lineTo(x + s * 0.85, y + s * 0.65);
  if (layers >= 2) {
    ctx.moveTo(x + s * 0.2, y + s * 0.8);
    ctx.lineTo(x + s * 0.5, y + s * 0.5);
  }
  ctx.stroke();
}
