// 人のプレイを大まかにまねるボット。ステージの手数とクリア率を決めるのに使う
import { Rng } from "../../core/rng";
import { Board, goalProgress, goalsDone, type Goal, type StageDef } from "./engine";

function evaluate(before: Board, after: Board, goals: Goal[], created: number): number {
  let v = 0;
  for (const g of goals) {
    const gain = Math.min(g.n, goalProgress(after, g)) - Math.min(g.n, goalProgress(before, g));
    v += gain * (g.kind === "score" ? 0.01 : g.kind === "color" ? 3 : 6);
  }
  return v + created * 4 + (after.score - before.score) / 400;
}

export interface BotRun {
  /** ゴールまでに使った手数。届かなければ Infinity */
  movesUsed: number;
  scoreAtClear: number;
  scoreAt: number[];
}

/** 手数の上限まで遊ぶ。skill は 0〜1。上手いほど最善手を選ぶ */
export function botPlay(def: StageDef, seed: number, maxMoves: number, skill = 0.7): BotRun {
  const b = new Board(def, seed);
  b.record = false;
  const rng = new Rng(seed * 7 + 1);
  const scoreAt: number[] = [];
  for (let m = 1; m <= maxMoves; m++) {
    const moves = b.validMoves();
    if (moves.length === 0) {
      b.shuffle();
      continue;
    }
    // 人は残った氷や箱を狙って動かすので、それに近い手を少し優先する
    const targets: [number, number][] = [];
    b.cells.forEach((c, i) => (c.ice > 0 || c.crate > 0) && targets.push([i % b.w, Math.floor(i / b.w)]));
    const near = (x: number, y: number) => (targets.length ? Math.min(...targets.map(([tx, ty]) => Math.abs(tx - x) + Math.abs(ty - y))) : 99);
    const scored = moves.map((mv) => {
      const c = b.clone(rng.int(0, 1e9));
      const phases = c.move(...mv);
      const created = phases.reduce((s, p) => s + p.created.length, 0);
      const aim = targets.length ? 1.5 / (1 + Math.min(near(mv[0], mv[1]), near(mv[2], mv[3]))) : 0;
      return { mv, v: evaluate(b, c, def.goals, created) + aim + rng.next() * 0.01 };
    });
    scored.sort((x, y) => y.v - x.v);
    const pick = rng.chance(skill) ? scored[0] : scored[Math.min(scored.length - 1, rng.int(0, 3))];
    b.move(...pick.mv);
    scoreAt.push(b.score);
    if (goalsDone(b, def.goals)) return { movesUsed: m, scoreAtClear: b.score, scoreAt };
  }
  return { movesUsed: Infinity, scoreAtClear: b.score, scoreAt };
}
