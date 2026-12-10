// 盤面のロジック。生成する・重ねる・動かす・注文を作る・注文を満たせるか調べる。
// ゲームの画面・生成ツール（gen.ts）・ボット（bot.ts）の3か所から同じものを呼ぶ
import type { Reward } from "../../core/items";
import { Rng } from "../../core/rng";
import { BOARD_H, BOARD_W, CUSTOMERS, type GenSpec } from "./data";

export const W = BOARD_W;
export const H = BOARD_H;
export const CELLS = W * H;

// ---- 表（src/data/merge.json）の形 ----

export interface TierRow {
  name: string;
  glyph: string;
  /** 見た目の珍しさ（1〜5）。図形の複雑さと光り方を決める */
  rarity: number;
  sell: number;
}
export interface ChainRow {
  id: string;
  name: string;
  hue: number;
  tiers: TierRow[];
}
export interface BandRow {
  from: number;
  tiers: { t: number; w: number }[];
  two: number;
}
export interface MapRow {
  id: string;
  chains: string[];
  gens: GenSpec[];
  start: { c: string; t: number; at: number }[];
  bands: BandRow[];
}
export interface Milestone {
  pts: number;
  rewards: Reward[];
}
export interface EventRow extends MapRow {
  name: string;
  icon: string;
  hue: number;
  milestones: Milestone[];
}
export interface MergeTables {
  chains: Record<string, ChainRow>;
  core: MapRow;
  events: EventRow[];
}

// ---- 盤面 ----

export interface ItemCell {
  c: string;
  t: number;
}
export interface GenCell {
  g: string;
}
export type Cell = ItemCell | GenCell | null;

export interface Req {
  c: string;
  t: number;
}
export interface Order {
  id: number;
  /** お客の顔（CUSTOMERS の番号） */
  who: number;
  reqs: Req[];
  /** 1段目に直した数の合計。スタミナをおおよそいくつ使うかの目安 */
  value: number;
  coins: number;
  xp: number;
  gems: number;
  pts: number;
}

export interface MapState {
  cells: Cell[];
  orders: Order[];
  /** これまでに出した注文の数。次の注文の種になる */
  seq: number;
}

export const isItem = (c: Cell | undefined): c is ItemCell => !!c && "c" in c;
export const isGen = (c: Cell | undefined): c is GenCell => !!c && "g" in c;

export function freshMap(m: MapRow): MapState {
  const cells: Cell[] = Array.from({ length: CELLS }, () => null);
  for (const g of m.gens) cells[g.at] = { g: g.id };
  for (const s of m.start) cells[s.at] = { c: s.c, t: s.t };
  return { cells, orders: [], seq: 0 };
}

export function maxTier(tables: MergeTables, chain: string): number {
  return tables.chains[chain]?.tiers.length ?? 1;
}

export function emptyCount(cells: Cell[]): number {
  return cells.filter((c) => c === null).length;
}

/** at にいちばん近い空きマス。無ければ -1 */
export function emptyNear(cells: Cell[], at: number): number {
  const ax = at % W;
  const ay = Math.floor(at / W);
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < CELLS; i++) {
    if (cells[i] !== null) continue;
    const dx = (i % W) - ax;
    const dy = Math.floor(i / W) - ay;
    // 同じ距離なら上のマスを先に使う。生成器は下の段にあるので、盤面が上へ埋まっていく
    const d = dx * dx + dy * dy + (dy > 0 ? 0.5 : 0);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** 生成器から出る段 */
export function rollTier(rng: Rng, tier2: number): number {
  return rng.chance(tier2) ? 2 : 1;
}

/** 生成器の近くの空きマスにアイテムを置く。置いたマスを返す。空きが無ければ -1 */
export function spawn(cells: Cell[], gen: GenSpec, tier: number): number {
  const at = emptyNear(cells, gen.at);
  if (at < 0) return -1;
  cells[at] = { c: gen.chain, t: tier };
  return at;
}

export type MoveResult = { k: "merge"; at: number; c: string; t: number } | { k: "move" } | { k: "swap" } | { k: "none" };

/** from のアイテムを to へ動かす。同じものなら重ねて1段上げ、空きなら動かし、違うものなら入れ替える。生成器は動かない */
export function moveItem(tables: MergeTables, cells: Cell[], from: number, to: number): MoveResult {
  const a = cells[from];
  const b = cells[to];
  if (from === to || !isItem(a) || isGen(b)) return { k: "none" };
  if (b === null) {
    cells[to] = a;
    cells[from] = null;
    return { k: "move" };
  }
  if (b.c === a.c && b.t === a.t && a.t < maxTier(tables, a.c)) {
    cells[to] = { c: a.c, t: a.t + 1 };
    cells[from] = null;
    return { k: "merge", at: to, c: a.c, t: a.t + 1 };
  }
  cells[to] = a;
  cells[from] = b;
  return { k: "swap" };
}

/** ひと押しの粉。アイテムを1段上げる */
export function upgradeAt(tables: MergeTables, cells: Cell[], at: number): boolean {
  const a = cells[at];
  if (!isItem(a) || a.t >= maxTier(tables, a.c)) return false;
  cells[at] = { c: a.c, t: a.t + 1 };
  return true;
}

// ---- 注文 ----

export function reqValue(reqs: Req[]): number {
  return reqs.reduce((s, r) => s + 2 ** (r.t - 1), 0);
}

export interface OrderRules {
  /** 注文に使える系統（工房レベルで開いた生成器の系統） */
  chains: string[];
  /** 帯を選ぶ値。工房は工房レベル、イベントは届けた注文の数 */
  bandKey: number;
  coinsPerValue: number;
  gemChance: number;
  gems: (value: number) => number;
  ptsPerValue: number;
}

export function bandOf(bands: BandRow[], key: number): BandRow {
  let b = bands[0];
  for (const x of bands) if (key >= x.from) b = x;
  return b;
}

/** 次の注文を作る。seed と seq が同じなら同じ注文になる */
export function rollOrder(tables: MergeTables, map: MapRow, seed: string, seq: number, rules: OrderRules, taken: Req[] = []): Order {
  const rng = new Rng(`${seed}:${map.id}:${seq}`);
  const band = bandOf(map.bands, rules.bandKey);
  const n = rules.chains.length > 1 && rng.chance(band.two) ? 2 : 1;
  const reqs: Req[] = [];
  const chains = rng.shuffle([...rules.chains]);
  // 同じものを頼む注文が並ぶと、作ったものをどちらに渡すか迷うので、出ている注文と同じ品は避ける
  for (let i = 0; i < chains.length && reqs.length < n; i++) {
    const c = chains[i];
    const tiers = band.tiers.filter((x) => x.t <= maxTier(tables, c));
    for (let k = 0; k < 4; k++) {
      const t = rng.weighted(tiers, (x) => x.w).t;
      if (!taken.some((r) => r.c === c && r.t === t)) {
        reqs.push({ c, t });
        break;
      }
    }
  }
  if (reqs.length === 0) reqs.push({ c: chains[0], t: band.tiers[0].t });
  reqs.sort((a, b) => b.t - a.t);
  const value = reqValue(reqs);
  return {
    id: seq,
    who: seq % CUSTOMERS.length,
    reqs,
    value,
    coins: value * rules.coinsPerValue,
    xp: value,
    gems: rng.chance(rules.gemChance) ? rules.gems(value) : 0,
    pts: value * rules.ptsPerValue,
  };
}

/** 注文の枠を埋める */
export function fillOrders(tables: MergeTables, map: MapRow, st: MapState, seed: string, rules: OrderRules, slots: number) {
  while (st.orders.length < slots) {
    const taken = st.orders.flatMap((o) => o.reqs);
    st.orders.push(rollOrder(tables, map, seed, st.seq++, rules, taken));
  }
}

/** 注文の品が盤面にそろっていれば、使うマスを返す */
export function findReqs(cells: Cell[], reqs: Req[]): number[] | null {
  const used: number[] = [];
  for (const r of reqs) {
    const i = cells.findIndex((c, k) => isItem(c) && c.c === r.c && c.t === r.t && !used.includes(k));
    if (i < 0) return null;
    used.push(i);
  }
  return used;
}

export function deliver(cells: Cell[], idxs: number[]) {
  for (const i of idxs) cells[i] = null;
}

/**
 * 「あと1段」。品が1つだけ足りず、その1段下のアイテムが盤面にあるとき、上げればそろうマスを返す。
 * 足りない品が2つ以上あるとき、1段下のものも無いときは null
 */
export function shortByOne(cells: Cell[], order: Order): { at: number; req: Req } | null {
  for (const miss of order.reqs) {
    const others = order.reqs.filter((r) => r !== miss);
    const got = findReqs(cells, others);
    if (!got) continue;
    if (findReqs(cells, [miss])) continue;
    const at = cells.findIndex((c, k) => isItem(c) && c.c === miss.c && c.t === miss.t - 1 && !got.includes(k));
    if (at >= 0) return { at, req: miss };
  }
  return null;
}

/** 盤面にある品のうち、注文に使えるものの印。注文の品と同じ系統と段なら true */
export function neededBy(orders: Order[], c: ItemCell): boolean {
  return orders.some((o) => o.reqs.some((r) => r.c === c.c && r.t === c.t));
}

/** 盤面のアイテムの値打ちの合計（1段目に直した数） */
export function boardValue(cells: Cell[]): number {
  return cells.reduce((s, c) => s + (isItem(c) ? 2 ** (c.t - 1) : 0), 0);
}
