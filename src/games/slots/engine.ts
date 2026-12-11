// スロットの抽選と配当の判定。ゲーム・生成ツール（gen.ts）・バランス確認（tools/balance.ts）が同じものを呼ぶ。
// リールの止まる位置を一様に引き、その位置の並びをそのまま見せて判定する。止まり方を後から作り変える処理は持たない
import type { MachineSpec } from "./machines";

/** 生成ツールが測った値。払い戻し率は投入したメダルに対して戻るメダルの割合 */
export interface MachineStats {
  rtp: number;
  rtpLine: number;
  rtpScatter: number;
  rtpBonus: number;
  rtpPot: number;
  /** ふつうの回転で、何か当たる（配当がある）確率 */
  hit: number;
  /** ふつうの回転1回あたり、フリースピンに入る確率（🦪3つ以上と、ゲージ満タンの合計） */
  bonusRate: number;
  /** フリースピン1回の突入で回せる回数の平均（上乗せ込み） */
  fsSpins: number;
  /** フリースピン1回の突入で戻るメダルの平均。総BETの何倍か */
  fsValue: number;
  /** 1回転で進む配達ポイントの平均 */
  pointsPerSpin: number;
  /** 1回で戻るメダルの最大。総BETの何倍か（フリースピンを除く） */
  maxWin: number;
}

export interface Machine extends MachineSpec {
  /** リールごとの絵柄の並び。値は symbols の番号 */
  strips: number[][];
  stats: MachineStats;
  wild: number;
  scatter: number;
  letter: number;
}

export interface MachineData {
  id: string;
  /** 絵柄の id の並び */
  strips: string[][];
  stats: MachineStats;
}

export function buildMachine(spec: MachineSpec, data: { strips: string[][]; stats: MachineStats }): Machine {
  const idx = (id: string) => spec.symbols.findIndex((s) => s.id === id);
  return {
    ...spec,
    strips: data.strips.map((reel) => reel.map(idx)),
    stats: data.stats,
    wild: spec.symbols.findIndex((s) => s.kind === "wild"),
    scatter: spec.symbols.findIndex((s) => s.kind === "scatter"),
    letter: spec.symbols.findIndex((s) => s.kind === "letter"),
  };
}

/** セーブに入る、台ごとの続きの状態 */
export interface EngineState {
  /** 真珠ゲージ */
  gauge: number;
  /** 残りのフリースピン */
  fsLeft: number;
  /** フリースピンに入ったときの BET。フリースピンはこの BET で配当を出す */
  fsBet: number;
  /** 今回のフリースピンで戻ったメダルの合計 */
  fsWin: number;
  /** 今の章（0から）と、何周目か（0から） */
  chapter: number;
  lap: number;
  /** 今の章で貯めた配達ポイント */
  points: number;
  /** 章の宝箱に貯まったメダル。端数も持つ */
  pot: number;
}

export function freshEngine(): EngineState {
  return { gauge: 0, fsLeft: 0, fsBet: 1, fsWin: 0, chapter: 0, lap: 0, points: 0, pot: 0 };
}

/** 1回まわすのに要るメダル。1ラインに BET 枚ずつ賭ける */
export function spinCost(m: MachineSpec, bet: number): number {
  return m.lines.length * bet;
}

export function randomStops(m: Machine, rand: () => number): number[] {
  return m.strips.map((s) => Math.floor(rand() * s.length));
}

/** 止まった位置から、見えている絵柄。grid[リール][段] */
export function gridOf(m: Machine, stops: number[]): number[][] {
  return m.strips.map((s, r) => Array.from({ length: m.rows }, (_, row) => s[(stops[r] + row) % s.length]));
}

/** 左から並んだ数ちょうどの配当が無ければ、それより短い並びの配当を使う（🍒の2つと3つ） */
export function payFor(pays: Record<number, number> | undefined, n: number): number {
  if (!pays) return 0;
  for (let k = n; k >= 1; k--) if (pays[k]) return pays[k];
  return 0;
}

/** 1本のラインの判定。cells はリールの順に、そのラインに乗った絵柄 */
export function evalLine(m: Machine, cells: number[]): { sym: number; n: number; mult: number } | null {
  const S = m.symbols;
  let best: { sym: number; n: number; mult: number } | null = null;
  let w = 0;
  while (w < cells.length && cells[w] === m.wild) w++;
  if (w > 0 && m.wild >= 0) {
    const mult = payFor(S[m.wild].pays, w);
    if (mult > 0) best = { sym: m.wild, n: w, mult };
  }
  if (w < cells.length && S[cells[w]].kind === "normal") {
    const sym = cells[w];
    let n = w + 1;
    while (n < cells.length && (cells[n] === sym || cells[n] === m.wild)) n++;
    const mult = payFor(S[sym].pays, n);
    if (mult > 0 && (!best || mult > best.mult)) best = { sym, n, mult };
  }
  return best;
}

export interface LineWin {
  line: number;
  sym: number;
  n: number;
  pay: number;
}

export interface Evaluation {
  lines: LineWin[];
  scatters: number;
  scatterPay: number;
  letters: number;
  /** ラインと scatter の配当の合計（倍率を掛けたあと） */
  pay: number;
}

export function evaluate(m: Machine, grid: number[][], bet: number, mul = 1): Evaluation {
  const lines: LineWin[] = [];
  let pay = 0;
  m.lines.forEach((rows, li) => {
    const w = evalLine(m, rows.map((row, r) => grid[r][row]));
    if (w) {
      const p = w.mult * bet * mul;
      lines.push({ line: li, sym: w.sym, n: w.n, pay: p });
      pay += p;
    }
  });
  let scatters = 0;
  let letters = 0;
  for (const reel of grid) {
    for (const s of reel) {
      if (s === m.scatter) scatters++;
      else if (s === m.letter) letters++;
    }
  }
  const scatterPay = m.scatter >= 0 ? payFor(m.symbols[m.scatter].pays, scatters) * spinCost(m, bet) * mul : 0;
  pay += scatterPay;
  return { lines, scatters, scatterPay, letters, pay };
}

export interface ChapterClear {
  /** 抜けた章（0から）と周回 */
  chapter: number;
  lap: number;
  medals: number;
  gems: number;
}

export interface SpinResult {
  /** フリースピンの1回だったか */
  free: boolean;
  bet: number;
  /** 払ったメダル。フリースピンは 0 */
  cost: number;
  stops: number[];
  grid: number[][];
  ev: Evaluation;
  /** この回転で足したフリースピンの回数 */
  fsAdded: number;
  /** 真珠ゲージが満タンになって入った */
  gaugeFull: boolean;
  /** フリースピンが終わった回転なら、今回のフリースピン全体で戻ったメダル */
  fsEnded: number | null;
  /** 進んだ配達ポイント */
  points: number;
  chapters: ChapterClear[];
  /** ラインと scatter の配当に、開いた宝箱を足した、この回転で戻ったメダル */
  win: number;
}

/**
 * 1回まわす。st を書き換える。メダルの出し入れは呼ぶ側で行う（cost を払い、win を渡す）。
 * stops を渡すとその位置で止める（開発サーバーの動作確認用）。判定は同じ
 */
export function step(m: Machine, st: EngineState, bet: number, rand: () => number, stops?: number[]): SpinResult {
  const free = st.fsLeft > 0;
  const useBet = free ? st.fsBet : bet;
  const cost = free ? 0 : spinCost(m, useBet);
  const s = stops ?? randomStops(m, rand);
  const grid = gridOf(m, s);
  const fs = m.freeSpins;
  const ev = evaluate(m, grid, useBet, free && fs ? fs.mul : 1);
  let fsAdded = 0;
  let gaugeFull = false;
  let fsEnded: number | null = null;
  if (fs) {
    if (free) {
      st.fsLeft--;
      st.fsWin += ev.pay;
      if (ev.scatters >= fs.trigger) {
        st.fsLeft += fs.retrigger;
        fsAdded += fs.retrigger;
      }
      if (st.fsLeft === 0) {
        fsEnded = st.fsWin;
        st.fsWin = 0;
      }
    } else {
      if (ev.scatters >= fs.trigger) fsAdded += fs.spins;
      st.gauge += ev.scatters;
      if (st.gauge >= fs.gauge) {
        st.gauge -= fs.gauge;
        fsAdded += fs.spins;
        gaugeFull = true;
      }
      if (fsAdded > 0) {
        st.fsLeft += fsAdded;
        st.fsBet = useBet;
        st.fsWin = 0;
      }
    }
  }
  let points = 0;
  const chapters: ChapterClear[] = [];
  const story = m.story;
  if (story && !free) {
    points = story.perSpin + ev.letters * story.perLetter;
    st.points += points;
    st.pot += cost * story.potRate;
    while (st.points >= story.chapters[st.chapter].need) {
      const ch = story.chapters[st.chapter];
      st.points -= ch.need;
      const medals = Math.floor(st.pot);
      st.pot -= medals;
      chapters.push({ chapter: st.chapter, lap: st.lap, medals, gems: st.lap === 0 ? ch.gems : 0 });
      st.chapter++;
      if (st.chapter >= story.chapters.length) {
        st.chapter = 0;
        st.lap++;
      }
    }
  }
  const win = ev.pay + chapters.reduce((a, c) => a + c.medals, 0);
  return { free, bet: useBet, cost, stops: s, grid, ev, fsAdded, gaugeFull, fsEnded, points, chapters, win };
}

/** 次の章まであと何ポイントか */
export function pointsLeft(m: MachineSpec, st: EngineState): number {
  return m.story ? m.story.chapters[st.chapter].need - st.points : 0;
}
