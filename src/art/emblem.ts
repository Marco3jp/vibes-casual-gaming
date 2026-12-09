// 種とレア度から幾何学模様の紋章を作って描く。
// レア度が上がるほど使える曲線が増え、層が重なり、光と回転が付く。
import { Rng } from "../core/rng";

type Base = { hue: number; spin: number; w: number; alpha: number };
export type Layer =
  | (Base & { t: "poly"; n: number; k: number; r: number; rot: number; fill: boolean })
  | (Base & { t: "ring"; r: number; dash: number })
  | (Base & { t: "petals"; n: number; r: number; len: number; wid: number; fill: boolean })
  | (Base & { t: "dots"; n: number; r: number; size: number })
  | (Base & { t: "rose"; n: number; d: number; r: number })
  | (Base & { t: "rays"; n: number; r0: number; r1: number })
  | (Base & { t: "troch"; R: number; q: number; d: number; r: number })
  | (Base & { t: "lissa"; a: number; b: number; delta: number; r: number });

export interface EmblemSpec {
  seed: string;
  rarity: number;
  hue: number;
  sym: number;
  layers: Layer[];
  /** 中央に置く文字（絵文字や記号） */
  glyph?: string;
}

const LAYER_COUNT = [0, 2, 3, 4, 5, 7];
const TYPES_BY_RARITY: Layer["t"][][] = [
  [],
  ["poly", "ring", "poly"],
  ["poly", "ring", "petals", "dots"],
  ["poly", "petals", "dots", "rose", "rays", "ring"],
  ["poly", "petals", "rose", "rays", "troch", "dots", "ring"],
  ["poly", "petals", "rose", "rays", "troch", "troch", "lissa", "dots", "ring"],
];
const SYMS = [0, 4, 6, 6, 8, 12];

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

export function genEmblem(seed: string, rarity: number, hue?: number, glyph?: string): EmblemSpec {
  const rng = new Rng(`emblem:${seed}`);
  const rar = Math.max(1, Math.min(5, rarity));
  const h = hue ?? rng.int(0, 359);
  const symChoices = [3, 4, 5, 6, 8, 12].filter((s) => s <= SYMS[rar] + 2);
  const sym = rng.pick(symChoices);
  const layers: Layer[] = [];
  const types = TYPES_BY_RARITY[rar];
  const count = LAYER_COUNT[rar];
  // 外側から内側へ半径を下げながら重ねる
  for (let i = 0; i < count; i++) {
    const t = i === 0 && rar >= 2 ? "ring" : rng.pick(types);
    const outer = 0.92 - (i / count) * 0.55;
    const hueOff = rar >= 2 ? rng.pick([0, 0, 30, -30, 180, 60]) : 0;
    const spin = rar >= 4 ? rng.pick([-1, 1]) * rng.range(0.05, 0.25) * (i % 2 ? 1 : -1) : rar === 3 && i === 0 ? 0.05 : 0;
    const base = { hue: h + hueOff, spin, w: rng.range(1.2, 2.6) * (rar >= 4 ? 1 : 1.2), alpha: rng.range(0.75, 1) };
    switch (t) {
      case "poly": {
        const n = rng.chance(0.6) ? sym : rng.pick([3, 4, 5, 6, 8]);
        const ks = [1, ...Array.from({ length: Math.floor((n - 1) / 2) }, (_, j) => j + 1).filter((k) => k > 1 && gcd(n, k) === 1)];
        const k = rar >= 2 ? rng.pick(ks) : 1;
        layers.push({ ...base, t, n, k, r: outer, rot: rng.chance(0.5) ? 0 : Math.PI / n, fill: rar <= 2 ? i === count - 1 : rng.chance(0.3) });
        break;
      }
      case "ring":
        layers.push({ ...base, t, r: outer, dash: rar >= 2 && rng.chance(0.5) ? rng.pick([2, 4, 8]) : 0 });
        break;
      case "petals":
        layers.push({ ...base, t, n: sym * rng.pick([1, 1, 2]), r: outer * 0.35, len: outer * 0.65, wid: rng.range(0.25, 0.5), fill: rng.chance(0.5) });
        break;
      case "dots":
        layers.push({ ...base, t, n: sym * rng.pick([1, 2, 3]), r: outer, size: rng.range(0.02, 0.05) });
        break;
      case "rose": {
        const n = rng.pick([2, 3, 4, 5, 7]);
        const d = rng.pick([1, 1, 2, 3]);
        layers.push({ ...base, t, n, d: gcd(n, d) === 1 ? d : 1, r: outer });
        break;
      }
      case "rays":
        layers.push({ ...base, t, n: sym * rng.pick([2, 3, 4]), r0: outer * 0.55, r1: outer });
        break;
      case "troch": {
        // 内サイクロイド系の曲線。R/q が整数比なら閉じる
        const R = rng.pick([5, 7, 8, 9, 11, 12]);
        let q = rng.int(2, R - 1);
        while (gcd(R, q) !== 1 && q > 1) q--;
        layers.push({ ...base, t, R, q, d: rng.range(0.4, 1.1) * q, r: outer });
        break;
      }
      case "lissa":
        layers.push({ ...base, t, a: rng.pick([3, 5, 7]), b: rng.pick([2, 4, 6]), delta: rng.range(0, Math.PI), r: outer * 0.9 });
        break;
    }
  }
  return { seed, rarity: rar, hue: h, sym, layers, glyph };
}

function col(hue: number, rar: number, t: number, l = 62, a = 1): string {
  // ★5 は時間で色相がまわる
  const hh = rar >= 5 ? hue + t * HUE_SPIN : hue;
  const s = rar <= 1 ? 25 : rar === 2 ? 55 : 80;
  return `hsla(${((hh % 360) + 360) % 360}, ${s}%, ${l}%, ${a})`;
}

function trace(ctx: CanvasRenderingContext2D, steps: number, fn: (u: number) => [number, number]) {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const [x, y] = fn(i / steps);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

function drawLayer(ctx: CanvasRenderingContext2D, L: Layer, rar: number, R: number, t: number) {
  ctx.save();
  ctx.rotate(L.spin * t);
  const stroke = col(L.hue, rar, t, rar >= 4 ? 70 : 62, L.alpha);
  ctx.strokeStyle = stroke;
  ctx.fillStyle = col(L.hue, rar, t, 55, 0.35);
  ctx.lineWidth = L.w * (R / 60);
  switch (L.t) {
    case "poly": {
      const pts = L.n;
      ctx.beginPath();
      for (let i = 0; i <= pts; i++) {
        const a = L.rot - Math.PI / 2 + ((i * L.k) % pts) * ((Math.PI * 2) / pts);
        const x = Math.cos(a) * L.r * R;
        const y = Math.sin(a) * L.r * R;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      if (L.fill) {
        if (rar >= 3) {
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, L.r * R);
          g.addColorStop(0, col(L.hue, rar, t, 75, 0.7));
          g.addColorStop(1, col(L.hue + 40, rar, t, 40, 0.25));
          ctx.fillStyle = g;
        }
        ctx.fill();
      }
      ctx.stroke();
      break;
    }
    case "ring":
      ctx.beginPath();
      if (L.dash) ctx.setLineDash([L.dash * (R / 60), L.dash * (R / 60)]);
      ctx.arc(0, 0, L.r * R, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "petals":
      for (let i = 0; i < L.n; i++) {
        ctx.save();
        ctx.rotate((i / L.n) * Math.PI * 2);
        ctx.beginPath();
        const r0 = L.r * R;
        const r1 = (L.r + L.len) * R;
        const w = L.wid * L.len * R;
        ctx.moveTo(0, -r0);
        ctx.quadraticCurveTo(w, -(r0 + r1) / 2, 0, -r1);
        ctx.quadraticCurveTo(-w, -(r0 + r1) / 2, 0, -r0);
        if (L.fill) ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    case "dots":
      ctx.fillStyle = stroke;
      for (let i = 0; i < L.n; i++) {
        const a = (i / L.n) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * L.r * R, Math.sin(a) * L.r * R, L.size * R, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case "rose": {
      const turns = L.d * ((L.n * L.d) % 2 === 0 ? 2 : 1);
      trace(ctx, 360, (u) => {
        const th = u * Math.PI * turns;
        const r = Math.cos((L.n / L.d) * th) * L.r * R;
        return [Math.cos(th) * r, Math.sin(th) * r];
      });
      ctx.stroke();
      break;
    }
    case "rays":
      ctx.beginPath();
      for (let i = 0; i < L.n; i++) {
        const a = (i / L.n) * Math.PI * 2;
        const long = i % 2 === 0 ? 1 : 0.8;
        ctx.moveTo(Math.cos(a) * L.r0 * R, Math.sin(a) * L.r0 * R);
        ctx.lineTo(Math.cos(a) * L.r1 * R * long, Math.sin(a) * L.r1 * R * long);
      }
      ctx.stroke();
      break;
    case "troch": {
      const { R: big, q, d } = L;
      const scale = (L.r * R) / (big - q + d);
      trace(ctx, 900, (u) => {
        const th = u * Math.PI * 2 * q;
        const x = (big - q) * Math.cos(th) + d * Math.cos(((big - q) / q) * th);
        const y = (big - q) * Math.sin(th) - d * Math.sin(((big - q) / q) * th);
        return [x * scale, y * scale];
      });
      ctx.stroke();
      break;
    }
    case "lissa":
      trace(ctx, 600, (u) => {
        const th = u * Math.PI * 2;
        return [Math.sin(L.a * th + L.delta + t * 0.3) * L.r * R, Math.sin(L.b * th) * L.r * R];
      });
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/** 図形を部品に分けたもの。動く図形は部品ごとに描いて、回転は表示側（CSS）で付ける */
export type EmblemPart = "base" | "rays" | number | "rim" | "glyph";

/** 部品を size の正方形に描く。数の部品は spec.layers の番号 */
export function drawEmblemPart(ctx: CanvasRenderingContext2D, spec: EmblemSpec, size: number, part: EmblemPart, t = 0) {
  const R = size / 2;
  const rar = spec.rarity;
  ctx.save();
  ctx.translate(R, R);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (part === "base") {
    // 台座
    const bg = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
    if (rar <= 1) {
      bg.addColorStop(0, "#3a3f4b");
      bg.addColorStop(1, "#262a33");
    } else if (rar <= 3) {
      bg.addColorStop(0, col(spec.hue, 2, 0, 22));
      bg.addColorStop(1, col(spec.hue, 2, 0, 10));
    } else {
      bg.addColorStop(0, col(spec.hue, rar, t, 18));
      bg.addColorStop(1, "#07060c");
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.98, 0, Math.PI * 2);
    ctx.fill();
  } else if (part === "rays") {
    // ★5 の背後の光の筋
    ctx.rotate(t * RAYS_SPIN);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = col(spec.hue + i * 30, rar, t, 60, 0.07);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(R * 0.2, -R);
      ctx.lineTo(-R * 0.2, -R);
      ctx.fill();
    }
  } else if (typeof part === "number") {
    if (rar >= 3) {
      ctx.shadowColor = col(spec.hue, rar, t, 60, 0.9);
      ctx.shadowBlur = R * (rar >= 5 ? 0.12 : rar === 4 ? 0.08 : 0.04);
    }
    drawLayer(ctx, spec.layers[part], rar, R, t);
  } else if (part === "rim") {
    // 縁取り
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.96, 0, Math.PI * 2);
    ctx.lineWidth = R * (rar >= 4 ? 0.06 : 0.035);
    if (rar >= 5) {
      const g = ctx.createConicGradient ? ctx.createConicGradient(t * RIM_SPIN, 0, 0) : null;
      if (g) {
        for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${i * 60}, 90%, 65%)`);
        ctx.strokeStyle = g;
      } else ctx.strokeStyle = "#ffd75e";
    } else if (rar === 4) ctx.strokeStyle = "#f2c94c";
    else if (rar === 3) ctx.strokeStyle = "#c9d6ff";
    else if (rar === 2) ctx.strokeStyle = "#9aa7b8";
    else ctx.strokeStyle = "#6b5a4a";
    ctx.stroke();
  } else if (part === "glyph" && spec.glyph) {
    ctx.font = `${R * 0.62}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = R * 0.1;
    ctx.fillStyle = "#fff";
    ctx.fillText(spec.glyph, 0, R * 0.04);
  }
  ctx.restore();
}

/** ★5 の光の筋と縁取りが1秒に回る角度（ラジアン） */
export const RAYS_SPIN = 0.2;
export const RIM_SPIN = 1;
/** ★5 の色相が1秒にまわる角度（度） */
export const HUE_SPIN = 40;

/** 描く順に並べた部品 */
export function emblemParts(spec: EmblemSpec): EmblemPart[] {
  return ["base", ...(spec.rarity >= 5 ? (["rays"] as const) : []), ...spec.layers.map((_, i) => i), "rim", ...(spec.glyph ? (["glyph"] as const) : [])];
}

/** size の正方形に、止まった絵として描く */
export function drawEmblem(ctx: CanvasRenderingContext2D, spec: EmblemSpec, size: number, t = 0) {
  ctx.clearRect(0, 0, size, size);
  for (const part of emblemParts(spec)) drawEmblemPart(ctx, spec, size, part, t);
}

/** レア度の見た目の格。カタログの並びやガチャの演出の色に使う */
export const RARITY_COLORS = ["#888", "#9aa7b8", "#6fcf97", "#56a8ff", "#c77dff", "#ffcf4a"];
