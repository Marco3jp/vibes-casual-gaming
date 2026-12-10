// サバイバーの描画。敵もプレイヤーも幾何図形をネオン風に光らせて描く
import { WEAPONS, type EnemyDef } from "./data";
import type { World } from "./sim";

const spriteCache = new Map<string, HTMLCanvasElement>();

function shapePath(ctx: CanvasRenderingContext2D, shape: string, r: number) {
  ctx.beginPath();
  const poly = (n: number, rot = -Math.PI / 2, star = 0) => {
    const pts = star ? n * 2 : n;
    for (let i = 0; i < pts; i++) {
      const a = rot + (i / pts) * Math.PI * 2;
      const rr = star && i % 2 ? r * star : r;
      ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
  };
  switch (shape) {
    case "tri":
      poly(3);
      break;
    case "sq":
      poly(4, Math.PI / 4);
      break;
    case "pent":
      poly(5);
      break;
    case "hex":
      poly(6, 0);
      break;
    case "diamond":
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.6, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.6, 0);
      ctx.closePath();
      break;
    case "star":
      poly(4, -Math.PI / 2, 0.45);
      break;
    case "dot":
    case "circle":
    default:
      ctx.arc(0, 0, r, 0, Math.PI * 2);
  }
}

/** 光る図形を1枚のキャンバスに描いておく。毎フレーム shadowBlur を使うと重い */
function glowSprite(shape: string, hue: number, r: number, light = 60, ghost = false): HTMLCanvasElement {
  const key = `${shape}:${hue}:${Math.round(r)}:${light}:${ghost}`;
  const hit = spriteCache.get(key);
  if (hit) return hit;
  const c = drawGlow(shape, hue, r, light, ghost);
  spriteCache.set(key, c);
  return c;
}

const urlCache = new Map<string, string>();

/**
 * 画面の <img> に出す光る図形。CPU で描く canvas から作る。
 * GPU で描いた canvas を toDataURL すると読み戻しで1枚 3〜14ms かかり、CPU で描けば 0.5ms で済む
 */
export function glowSpriteUrl(shape: string, hue: number, r: number, light = 60, ghost = false): string {
  const key = `${shape}:${hue}:${Math.round(r)}:${light}:${ghost}`;
  let url = urlCache.get(key);
  if (!url) {
    url = drawGlow(shape, hue, r, light, ghost, { willReadFrequently: true }).toDataURL();
    urlCache.set(key, url);
  }
  return url;
}

function drawGlow(shape: string, hue: number, r: number, light: number, ghost: boolean, settings?: CanvasRenderingContext2DSettings): HTMLCanvasElement {
  const pad = r * 1.2 + 8;
  const size = Math.ceil((r + pad) * 2);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", settings)!;
  ctx.translate(size / 2, size / 2);
  ctx.shadowColor = `hsl(${hue}, 100%, ${light}%)`;
  ctx.shadowBlur = r * 0.9 + 6;
  shapePath(ctx, shape, r);
  ctx.fillStyle = ghost ? `hsla(${hue}, 80%, 60%, 0.35)` : `hsla(${hue}, 85%, ${light - 35}%, 0.9)`;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.18);
  ctx.strokeStyle = `hsl(${hue}, 100%, ${light + 10}%)`;
  ctx.stroke();
  ctx.shadowBlur = 0;
  shapePath(ctx, shape, r * 0.45);
  ctx.strokeStyle = `hsla(${hue}, 100%, 85%, 0.8)`;
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.stroke();
  return c;
}

function drawSprite(ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, x: number, y: number, rot = 0) {
  if (rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.drawImage(spr, -spr.width / 2, -spr.height / 2);
    ctx.restore();
  } else ctx.drawImage(spr, x - spr.width / 2, y - spr.height / 2);
}

function drawBoss(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, hue: number, n: number, t: number, flash: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = `hsl(${hue}, 100%, 60%)`;
  ctx.shadowBlur = 24;
  for (let layer = 0; layer < 3; layer++) {
    ctx.save();
    ctx.rotate(t * (layer % 2 ? -0.6 : 0.9) + layer);
    const rr = r * (1 - layer * 0.25);
    ctx.beginPath();
    const k = layer === 1 ? 2 : 3;
    for (let i = 0; i <= n; i++) {
      const a = ((i * k) % n) * ((Math.PI * 2) / n) - Math.PI / 2;
      ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.strokeStyle = flash ? "#fff" : `hsl(${hue + layer * 25}, 100%, ${65 + layer * 8}%)`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = `hsla(${hue}, 90%, 20%, 0.7)`;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `hsl(${hue}, 100%, 80%)`;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.15 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function render(ctx: CanvasRenderingContext2D, w: World, vw: number, vh: number, charShape: string, charHue: number) {
  const t = w.t;
  const hue = w.cfg.stage.hue;
  const cx = vw / 2 - w.px;
  const cy = vh / 2 - w.py;
  ctx.fillStyle = "#07060d";
  ctx.fillRect(0, 0, vw, vh);
  // 床の格子
  const g = 48;
  ctx.strokeStyle = `hsla(${hue}, 80%, 50%, 0.13)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = ((cx % g) + g) % g; x < vw; x += g) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, vh);
  }
  for (let y = ((cy % g) + g) % g; y < vh; y += g) {
    ctx.moveTo(0, y);
    ctx.lineTo(vw, y);
  }
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, cy);
  const inView = (x: number, y: number, m = 60) => x + cx > -m && x + cx < vw + m && y + cy > -m && y + cy < vh + m;

  // 拾えるもの
  for (const p of w.pickups) {
    if (!inView(p.x, p.y)) continue;
    if (p.kind === "xp") {
      const big = p.v >= 10;
      drawSprite(ctx, glowSprite("diamond", big ? 300 : p.v >= 3 ? 190 : 140, big ? 8 : 5, 65), p.x, p.y);
    } else if (p.kind === "coin") drawSprite(ctx, glowSprite("circle", 48, 5, 65), p.x, p.y);
    else if (p.kind === "chest") {
      drawSprite(ctx, glowSprite("sq", 45, 12, 60), p.x, p.y + Math.sin(t * 4) * 2);
    } else {
      ctx.font = "20px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji'";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.kind === "bag" ? "💰" : p.kind === "heal" ? "💖" : "🧲", p.x, p.y + Math.sin(t * 5) * 2);
    }
  }

  // オーラ
  for (const ow of w.weapons) {
    if (ow.id !== "aura") continue;
    const s = w.stat(ow);
    const grad = ctx.createRadialGradient(w.px, w.py, s.area * 0.3, w.px, w.py, s.area);
    grad.addColorStop(0, "hsla(20, 100%, 55%, 0)");
    grad.addColorStop(0.8, `hsla(${ow.evo ? 45 : 20}, 100%, 55%, ${0.16 + Math.sin(t * 6) * 0.04})`);
    grad.addColorStop(1, "hsla(20, 100%, 60%, 0.35)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(w.px, w.py, s.area, 0, Math.PI * 2);
    ctx.fill();
  }

  // 敵
  for (const e of w.enemies) {
    if (!inView(e.x, e.y, e.r + 40)) continue;
    if (e.boss) {
      drawBoss(ctx, e.x, e.y, e.r, e.hue, w.cfg.stage.boss.shape, t, e.flash > 0);
      continue;
    }
    const def = e.def as EnemyDef;
    const spr = glowSprite(def.shape, e.flash > 0 ? 0 : e.hue, e.r, e.flash > 0 ? 95 : 60, def.trait === "ghost");
    const rot = def.shape === "tri" || def.shape === "star" ? Math.atan2(w.py - e.y, w.px - e.x) + Math.PI / 2 : def.shape === "hex" ? t * 0.5 : 0;
    drawSprite(ctx, spr, e.x, e.y, rot);
    if (e.elite) {
      ctx.strokeStyle = `hsla(45, 100%, 65%, ${0.6 + Math.sin(t * 8) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (def.trait === "armor") {
      ctx.strokeStyle = "rgba(220,220,240,0.6)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 2, t, t + Math.PI * 0.8);
      ctx.stroke();
    }
  }

  // 弾
  for (const p of w.projs) {
    if (!inView(p.x, p.y)) continue;
    if (p.kind === "bolt") {
      ctx.strokeStyle = `hsl(${p.hue}, 100%, 75%)`;
      ctx.lineWidth = p.r;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else if (p.kind === "missile") {
      drawSprite(ctx, glowSprite("tri", 10, 6, 60), p.x, p.y, Math.atan2(p.vy, p.vx) + Math.PI / 2);
    } else if (p.kind === "boomerang") {
      drawSprite(ctx, glowSprite("star", 100, p.r, 60), p.x, p.y, t * 14);
    } else {
      drawSprite(ctx, glowSprite("circle", p.hue, p.r, 60), p.x, p.y);
    }
  }

  // オービット
  for (const ow of w.weapons) {
    if (ow.id !== "orbit") continue;
    const s = w.stat(ow);
    for (let i = 0; i < s.count; i++) {
      const a = t * s.speed + (i / s.count) * Math.PI * 2;
      drawSprite(ctx, glowSprite("diamond", ow.evo ? 300 : 280, 10, 65), w.px + Math.cos(a) * s.area, w.py + Math.sin(a) * s.area, a);
    }
  }

  // 演出
  for (const f of w.fx) {
    const k = f.life / f.max;
    if (f.kind === "ring") {
      ctx.strokeStyle = `hsla(${f.hue}, 100%, 70%, ${1 - k})`;
      ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r! * (0.4 + k * 0.6), 0, Math.PI * 2);
      ctx.stroke();
    } else if (f.kind === "burst") {
      ctx.strokeStyle = `hsla(${f.hue}, 100%, 70%, ${1 - k})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + f.x;
        const r0 = f.r! * (0.5 + k * 1.5);
        ctx.beginPath();
        ctx.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0);
        ctx.lineTo(f.x + Math.cos(a) * (r0 + 6), f.y + Math.sin(a) * (r0 + 6));
        ctx.stroke();
      }
    } else if (f.kind === "chain") {
      ctx.strokeStyle = `hsla(${f.hue}, 100%, 75%, ${1 - k})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      f.pts!.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x, y);
        else {
          const [px, py] = f.pts![i - 1];
          const mx = (px + x) / 2 + (Math.random() - 0.5) * 14;
          const my = (py + y) / 2 + (Math.random() - 0.5) * 14;
          ctx.lineTo(mx, my);
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();
    } else if (f.kind === "beam") {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.ang!);
      const grad = ctx.createLinearGradient(0, -f.w!, 0, f.w!);
      grad.addColorStop(0, `hsla(${f.hue}, 100%, 60%, 0)`);
      grad.addColorStop(0.5, `hsla(${f.hue}, 100%, 85%, ${1 - k})`);
      grad.addColorStop(1, `hsla(${f.hue}, 100%, 60%, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, -f.w!, f.len!, f.w! * 2);
      ctx.restore();
    }
  }
  ctx.font = `bold 13px ${getComputedStyle(ctx.canvas).fontFamily}`;
  ctx.textAlign = "center";
  for (const f of w.fx) {
    if (f.kind !== "text") continue;
    const k = f.life / f.max;
    ctx.fillStyle = f.hue === 0 ? `rgba(255,255,255,${1 - k})` : `hsla(${f.hue}, 100%, 70%, ${1 - k})`;
    ctx.fillText(f.text!, f.x, f.y - k * 18);
  }

  // プレイヤー
  const blink = w.invuln > 0 && Math.floor(t * 20) % 2 === 0;
  if (!blink) drawSprite(ctx, glowSprite(charShape, charHue, 13, 65), w.px, w.py, t * 2);
  ctx.restore();

  // 端の暗がり
  const vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.6)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, vw, vh);
}

export function weaponIconHue(id: string): number {
  return WEAPONS.find((w) => w.id === id)?.hue ?? 0;
}

export { glowSprite };
