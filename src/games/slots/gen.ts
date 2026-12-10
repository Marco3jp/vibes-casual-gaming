// リールの並びを作る。仕様（machines.ts）の配当は変えず、リールごとの絵柄の数を動かして、
// 狙いの払い戻し率と当たる確率に寄せる。tools/gen.ts から台ごとにワーカーで呼ぶ
import { Rng } from "../../core/rng";
import { buildMachine, evalLine, evaluate, gridOf, payFor, spinCost, type Machine, type MachineData, type MachineStats } from "./engine";
import type { MachineSpec } from "./machines";

type Counts = number[][];

const normals = (spec: MachineSpec) => spec.symbols.flatMap((s, i) => (s.kind === "normal" ? [i] : []));

function initialCounts(spec: MachineSpec): Counts {
  const ns = normals(spec);
  const wsum = ns.reduce((a, i) => a + spec.symbols[i].weight!, 0);
  return Array.from({ length: spec.reels }, (_, r) => {
    const c = spec.symbols.map((s) => (s.kind === "normal" ? 0 : (s.fixed?.[r] ?? 0)));
    const room = spec.stripLen - c.reduce((a, b) => a + b, 0);
    for (const i of ns) c[i] = Math.max(1, Math.round((spec.symbols[i].weight! / wsum) * room));
    // 端数のずれは、いちばん多い絵柄で埋める
    const diff = spec.stripLen - c.reduce((a, b) => a + b, 0);
    c[ns[0]] += diff;
    return c;
  });
}

/**
 * 数からリールの並びを作る。同じ絵柄は等間隔に散らし、リールと絵柄ごとに種からずらす。
 * 数が1つ変わっても並び全体は大きく変わらないので、狙いへ寄せるときに当たる確率がぶれにくい
 */
function arrange(spec: MachineSpec, counts: Counts): number[][] {
  const rng = new Rng(`slots:${spec.id}:arrange`);
  const off = spec.symbols.map(() => Array.from({ length: spec.reels }, () => rng.next()));
  return counts.map((c, r) => {
    const items: { key: number; s: number }[] = [];
    c.forEach((n, s) => {
      for (let k = 0; k < n; k++) items.push({ key: (k + off[s][r]) / n, s });
    });
    items.sort((a, b) => a.key - b.key || a.s - b.s);
    return items.map((x) => x.s);
  });
}

function machineOf(spec: MachineSpec, strips: number[][]): Machine {
  return buildMachine(spec, { strips: strips.map((reel) => reel.map((i) => spec.symbols[i].id)), stats: {} as MachineStats });
}

/** 式で出せる値。ラインの配当は、リールごとの絵柄の割合から全部の組み合わせを数えて出す */
function exact(spec: MachineSpec, m: Machine, counts: Counts) {
  const L = spec.stripLen;
  const probs = counts.map((c) => c.flatMap((n, s) => (n > 0 ? [[s, n / L] as const] : [])));
  let lineE = 0;
  const cells: number[] = [];
  const walk = (r: number, p: number) => {
    if (r === spec.reels) {
      const w = evalLine(m, cells)?.mult ?? 0;
      lineE += p * w;
      return;
    }
    for (const [s, q] of probs[r]) {
      cells[r] = s;
      walk(r + 1, p * q);
    }
  };
  walk(0, 1);
  const rtpLine = lineE;
  // scatter は各リールに間を空けて置くので、1つのリールに見えるのは多くても1つ
  let dist = [1];
  let scatterMean = 0;
  if (m.scatter >= 0) {
    for (let r = 0; r < spec.reels; r++) {
      const q = Math.min(1, (spec.rows * counts[r][m.scatter]) / L);
      scatterMean += q;
      const next = new Array(dist.length + 1).fill(0);
      dist.forEach((v, k) => {
        next[k] += v * (1 - q);
        next[k + 1] += v * q;
      });
      dist = next;
    }
  }
  const scatterPays = m.scatter >= 0 ? spec.symbols[m.scatter].pays : undefined;
  const rtpScatter = dist.reduce((a, v, k) => a + v * payFor(scatterPays, k), 0);
  let rtpBonus = 0;
  let bonusRate = 0;
  let fsSpins = 0;
  let fsValue = 0;
  const fs = spec.freeSpins;
  if (fs) {
    const pTrig = dist.reduce((a, v, k) => a + (k >= fs.trigger ? v : 0), 0);
    fsSpins = fs.spins / (1 - pTrig * fs.retrigger);
    fsValue = fsSpins * (rtpLine + rtpScatter) * fs.mul;
    bonusRate = pTrig + scatterMean / fs.gauge;
    rtpBonus = bonusRate * fsValue;
  }
  const letters = m.letter >= 0 ? counts.reduce((a, c) => a + (spec.rows * c[m.letter]) / L, 0) : 0;
  const rtpPot = spec.story?.potRate ?? 0;
  const pointsPerSpin = spec.story ? spec.story.perSpin + spec.story.perLetter * letters : 0;
  return { rtp: rtpLine + rtpScatter + rtpBonus + rtpPot, rtpLine, rtpScatter, rtpBonus, rtpPot, bonusRate, fsSpins, fsValue, pointsPerSpin };
}

/**
 * ふつうの回転で何か当たる確率と、1回で戻る最大（総BETの倍率）。
 * 3リールは全部の止まる位置を数える。5リールは同じ乱数の並びで n 回まわして測る
 */
function hitOf(m: Machine, n: number): { hit: number; maxWin: number } {
  const cost = spinCost(m, 1);
  let hits = 0;
  let total = 0;
  let maxWin = 0;
  const one = (stops: number[]) => {
    const pay = evaluate(m, gridOf(m, stops), 1).pay;
    total++;
    if (pay > 0) hits++;
    if (pay > maxWin) maxWin = pay;
  };
  if (m.reels === 3) {
    const [a, b, c] = m.strips.map((s) => s.length);
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) for (let k = 0; k < c; k++) one([i, j, k]);
  } else {
    const rng = new Rng(`slots:${m.id}:hit`);
    for (let k = 0; k < n; k++) one(m.strips.map((s) => Math.floor(rng.next() * s.length)));
  }
  return { hit: hits / total, maxWin: maxWin / cost };
}

export function tuneMachine(spec: MachineSpec, iters = 4000): MachineData & { log: string } {
  const ns = normals(spec);
  // 配当の高い順。高い絵柄ほど数を少なく保つ
  const byPay = [...ns].sort((a, b) => payFor(spec.symbols[b].pays, spec.reels) - payFor(spec.symbols[a].pays, spec.reels) || spec.symbols[a].weight! - spec.symbols[b].weight!);
  const ordered = (cs: Counts) => cs.every((c) => byPay.every((s, k) => k === 0 || c[byPay[k - 1]] <= c[s]));
  // 割合から丸めた数を、配当の高い絵柄ほど少なくなるよう並べ直して始める
  let counts = initialCounts(spec).map((c) => {
    const sorted = byPay.map((s) => c[s]).sort((x, y) => x - y);
    const out = [...c];
    byPay.forEach((s, k) => (out[s] = sorted[k]));
    return out;
  });
  const score = (cs: Counts) => {
    const m = machineOf(spec, arrange(spec, cs));
    const ex = exact(spec, m, cs);
    const { hit } = hitOf(m, 12000);
    const loss = ((ex.rtp - spec.target.rtp) / 0.002) ** 2 + ((hit - spec.target.hit) / 0.006) ** 2;
    return { loss, ex, hit };
  };
  let cur = score(counts);
  let best = { counts, ...cur };
  const rng = new Rng(`slots:${spec.id}:tune`);
  // 焼きなまし。はじめは悪くなる手も受け入れて、配当の高い絵柄から動かせずに止まるのを避ける
  for (let it = 0; it < iters && best.loss > 0.5; it++) {
    const temp = 30 * (1 - it / iters) ** 2 + 0.05;
    const a = rng.pick(ns);
    const b = rng.pick(ns.filter((x) => x !== a));
    const all = rng.chance(0.5);
    const reels = all ? counts.map((_, r) => r) : [rng.int(0, spec.reels - 1)];
    if (reels.some((r) => counts[r][a] <= 1)) continue;
    const next = counts.map((c) => [...c]);
    for (const r of reels) {
      next[r][a]--;
      next[r][b]++;
    }
    if (!ordered(next)) continue;
    const sc = score(next);
    if (sc.loss < cur.loss || rng.next() < Math.exp((cur.loss - sc.loss) / temp)) {
      counts = next;
      cur = sc;
      if (sc.loss < best.loss) best = { counts, ...sc };
    }
  }
  counts = best.counts;
  const strips = arrange(spec, counts);
  const m = machineOf(spec, strips);
  const ex = exact(spec, m, counts);
  const final = hitOf(m, 400000);
  const stats: MachineStats = { ...ex, hit: final.hit, maxWin: final.maxWin };
  const round = (x: number) => Math.round(x * 1e5) / 1e5;
  const rounded = Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, round(v)])) as unknown as MachineStats;
  const log = `${spec.name}: 払い戻し率 ${(stats.rtp * 100).toFixed(2)}%（狙い ${(spec.target.rtp * 100).toFixed(0)}%）・当たる確率 ${(stats.hit * 100).toFixed(1)}%（狙い ${(spec.target.hit * 100).toFixed(0)}%）`;
  return { id: spec.id, strips: strips.map((reel) => reel.map((i) => spec.symbols[i].id)), stats: rounded, log };
}
