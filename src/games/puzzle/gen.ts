// パズルのステージを作る。手数はボットに遊ばせて、狙ったクリア率になるように決める
import { Rng } from "../../core/rng";
import { botPlay } from "./bot";
import type { Goal, StageDef } from "./engine";

type Mask = string[];

function blank(w: number, h: number): boolean[][] {
  return Array.from({ length: h }, () => Array(w).fill(true));
}

function toMask(m: boolean[][]): Mask {
  return m.map((row) => row.map((v) => (v ? "#" : ".")).join(""));
}

/** 左右対称の形を作る */
function shapeMask(rng: Rng, w: number, h: number, i: number): Mask {
  const m = blank(w, h);
  const kind = i <= 3 ? "full" : rng.pick(["full", "corners", "diamond", "holes", "notch", "pillars", "full"]);
  const set = (x: number, y: number, v: boolean) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    m[y][x] = v;
    m[y][w - 1 - x] = v;
  };
  if (kind === "corners") {
    const k = rng.int(1, 2);
    for (let y = 0; y < k; y++) for (let x = 0; x < k - y; x++) {
      set(x, y, false);
      set(x, h - 1 - y, false);
    }
  } else if (kind === "diamond") {
    for (let y = 0; y < h; y++) {
      const d = Math.abs(y - (h - 1) / 2);
      for (let x = 0; x < Math.floor(d) - 1; x++) set(x, y, false);
    }
  } else if (kind === "holes") {
    for (let k = 0; k < rng.int(1, 2); k++) set(rng.int(1, Math.floor(w / 2) - 1), rng.int(2, h - 3), false);
  } else if (kind === "notch") {
    const cx = Math.floor((w - 1) / 2);
    set(cx, 0, false);
    set(cx, h - 1, false);
    if (w % 2 === 0) set(cx + 1, 0, false);
  } else if (kind === "pillars") {
    for (let y = 2; y < h - 2; y += 2) set(0, y, false);
  }
  return toMask(m);
}

function playableCells(mask: Mask): [number, number][] {
  const out: [number, number][] = [];
  mask.forEach((row, y) => [...row].forEach((c, x) => c === "#" && out.push([x, y])));
  return out;
}

/** 目標クリア率。ふだんは高め、5の倍数で難しく、10の倍数でさらに難しい */
export function targetRate(i: number, tier: StageDef["tier"]): number {
  if (tier === "super") return 0.38;
  if (tier === "hard") return 0.55;
  return Math.max(0.68, 0.95 - i * 0.006);
}

export function genStageShape(i: number, seed: string): StageDef {
  const rng = new Rng(`${seed}:${i}`);
  const tier: StageDef["tier"] = i % 10 === 0 ? "super" : i % 5 === 0 ? "hard" : "normal";
  const w = i > 15 && rng.chance(0.3) ? 9 : 8;
  const h = i > 25 && rng.chance(0.3) ? 9 : 8;
  // 6色は揃いにくく運の要素が強すぎるので、高難度のステージだけにする
  const colors = i <= 4 ? 4 : tier === "normal" || i <= 18 ? 5 : 6;
  const mask = shapeMask(rng, w, h, i);
  const cells = playableCells(mask);
  const goals: Goal[] = [];
  const ice: [number, number, number][] = [];
  const crates: [number, number, number][] = [];
  const kinds: Goal["kind"][] = [];
  if (i <= 2) kinds.push("score");
  else {
    if (i >= 6 && (i % 3 === 0 || tier !== "normal" || rng.chance(0.35))) kinds.push("ice");
    if (i >= 11 && (i % 4 === 1 || tier === "super" || rng.chance(0.3))) kinds.push("crate");
    if (kinds.length === 0 || rng.chance(0.4)) kinds.push("color");
  }
  const sym = (x: number, y: number) => [w - 1 - x, y] as [number, number];
  const used = new Set<string>();
  for (const k of kinds) {
    if (k === "score") goals.push({ kind: "score", n: 0 });
    if (k === "color") {
      const n = rng.chance(i > 12 ? 0.5 : 0.2) ? 2 : 1;
      const cs = rng.shuffle([...Array(colors).keys()]).slice(0, n);
      for (const c of cs) goals.push({ kind: "color", color: c, n: Math.round((18 + i * 0.6) / n + rng.int(0, 6)) });
    }
    if (k === "ice") {
      const want = Math.min(Math.floor(cells.length * 0.5), 6 + Math.floor(i * 0.35) + (tier !== "normal" ? 6 : 0));
      const layers = i >= 20 && rng.chance(0.5) ? 2 : 1;
      // 下半分に多めに置く。上のほうは新しいタイルで流れてきやすく、偏りがないと簡単すぎる
      for (const [x, y] of rng.shuffle(cells.filter(([x]) => x < w / 2))) {
        if (ice.length >= want) break;
        if (y < h / 3 && rng.chance(0.6)) continue;
        for (const p of [[x, y], sym(x, y)]) {
          const key = p.join(",");
          if (used.has(key)) continue;
          used.add(key);
          ice.push([p[0], p[1], layers]);
        }
      }
      goals.push({ kind: "ice", n: ice.length });
    }
    if (k === "crate") {
      const rows = tier === "super" ? 2 : 1;
      const startY = h - 2 - rng.int(0, 2);
      for (let r = 0; r < rows; r++) {
        for (const [x, y] of cells) {
          if (y !== startY - r * 2 || (x + r) % 2 === 1 || used.has(`${x},${y}`)) continue;
          used.add(`${x},${y}`);
          crates.push([x, y, i >= 25 && rng.chance(0.5) ? 2 : 1]);
        }
      }
      goals.push({ kind: "crate", n: crates.length });
    }
  }
  return { id: i, w, h, mask, colors, moves: 30, goals, ice, crates, stars: [0, 0, 0], tier };
}

/** 簡単すぎるステージに色の目標を足す */
function growGoals(def: StageDef) {
  const color = def.goals.find((g) => g.kind === "color");
  if (color) color.n = Math.round(color.n * 1.4);
  else def.goals.push({ kind: "color", color: def.id % def.colors, n: 22 + Math.floor(def.id / 3) });
}

function shrinkGoals(def: StageDef) {
  for (const g of def.goals) {
    if (g.kind === "color") g.n = Math.max(8, Math.round(g.n * 0.8));
  }
  if (def.ice.length > 4) {
    def.ice = def.ice.slice(0, Math.floor(def.ice.length * 0.8));
    def.goals.find((g) => g.kind === "ice")!.n = def.ice.length;
  }
  if (def.crates.length > 3) {
    def.crates = def.crates.filter((_, i) => i % 5 !== 4).map(([x, y]) => [x, y, 1] as [number, number, number]);
    def.goals.find((g) => g.kind === "crate")!.n = def.crates.length;
  }
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];

export interface TuneResult {
  def: StageDef;
  samples: number;
  measuredRate: number;
}

/** ボットに遊ばせて手数・スコア目標・星の基準を決め、別の種でクリア率を測り直す */
export function tuneStage(def: StageDef, runs: number, seed: number): TuneResult {
  const tier = def.tier;
  const rate = targetRate(def.id, tier);
  const scoreOnly = def.goals.every((g) => g.kind === "score");
  if (scoreOnly) {
    def.moves = 20;
    const finals = Array.from({ length: runs }, (_, k) => botPlay({ ...def, goals: [{ kind: "score", n: Infinity }] }, seed + k, def.moves).scoreAt.at(-1) ?? 0).sort((a, b) => a - b);
    // ボットは毎手スペシャルを狙うので点が高く出る。最初のステージは人がのんびり遊んでも届く半分にする
    def.goals = [{ kind: "score", n: Math.round((quantile(finals, 1 - rate) * 0.5) / 100) * 100 }];
  } else {
    // 50手でも狙いのクリア率に届かないなら、目標を2割ずつ減らして測り直す
    for (let attempt = 0; ; attempt++) {
      const used = Array.from({ length: runs }, (_, k) => botPlay(def, seed + k, 60).movesUsed).sort((a, b) => a - b);
      const q = quantile(used, rate);
      if (attempt >= 4 || (Number.isFinite(q) && q <= 40 && q >= 14)) {
        def.moves = Math.max(12, Math.min(50, Number.isFinite(q) ? q : 50));
        break;
      }
      if (Number.isFinite(q) && q < 14) growGoals(def);
      else shrinkGoals(def);
    }
  }
  // 確認：別の種で、決めた手数のままクリア率を測る
  const check = Array.from({ length: runs }, (_, k) => botPlay(def, seed + 10_000 + k, def.moves));
  const cleared = check.filter((r) => Number.isFinite(r.movesUsed));
  const measuredRate = cleared.length / runs;
  // 残り手数はクリア後に1手300点のボーナスになる
  const finals = cleared.map((r) => r.scoreAtClear + (def.moves - r.movesUsed) * 300).sort((a, b) => a - b);
  const s2 = finals.length ? Math.round(quantile(finals, 0.45) / 100) * 100 : 3000;
  const s3 = finals.length ? Math.round(quantile(finals, 0.85) / 100) * 100 : 6000;
  def.stars = [1, Math.max(100, s2), Math.max(s2 + 100, s3)];
  def.botRate = Math.round(measuredRate * 100) / 100;
  return { def, samples: runs, measuredRate };
}
