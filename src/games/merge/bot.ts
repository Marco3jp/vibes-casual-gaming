// 盤面を遊ぶボット。スタミナを使い切るまで、届けられる注文を届け、注文に要る品を重ね、足りない系統の生成器を押す。
// バランス確認（tools/balance.ts）と、イベントの節目のポイントを決める生成（gen.ts）から使う
import { Rng } from "../../core/rng";
import {
  COINS_PER_VALUE, DISCOVER_GEMS, EVENT_GEN_TIER2, EVENT_PTS_PER_VALUE, GEN_LEVELS, LEVEL_STAMINA, ORDER_GEM_CHANCE, ORDER_SLOTS, STAMINA,
  levelRewards, orderGems, xpNeed,
} from "./data";
import {
  deliver, emptyCount, fillOrders, findReqs, freshMap, isItem, maxTier, moveItem, rollTier, spawn,
  type ItemCell, type MapRow, type MapState, type MergeTables, type OrderRules,
} from "./engine";
import { MG } from "./items";

export type MapKind = "core" | "event";

export interface BotWorld {
  tables: MergeTables;
  map: MapRow;
  kind: MapKind;
  st: MapState;
  seed: string;
  rng: Rng;
  stamina: number;
  level: number;
  xp: number;
  genLv: Record<string, number>;
  found: Record<string, number>;
  coins: number;
  /** 生成器の強化に使った工房コイン */
  upSpent: number;
  gems: number;
  pts: number;
  orders: number;
  value: number;
  spent: number;
  /** 押した・動かした回数。生成・重ねる・動かす・届ける・売るを1回ずつ数える */
  actions: number;
}

export function newWorld(tables: MergeTables, kind: MapKind, eventIdx: number, seed: string): BotWorld {
  const map = kind === "core" ? tables.core : tables.events[eventIdx];
  const w: BotWorld = {
    tables, map, kind, st: freshMap(map), seed, rng: new Rng(`bot:${seed}`),
    stamina: STAMINA[kind].max, level: 1, xp: 0, genLv: {}, found: {}, coins: 0, upSpent: 0, gems: 0, pts: 0, orders: 0, value: 0, spent: 0, actions: 0,
  };
  fillOrders(tables, map, w.st, seed, orderRules(w), ORDER_SLOTS);
  return w;
}

/** 注文の作り方。ゲームの state.ts も同じ値を渡す */
export function rulesFor(map: MapRow, kind: MapKind, key: number): OrderRules {
  const unlocked = kind === "core" ? map.gens.filter((g) => g.unlock <= key).map((g) => g.chain) : map.chains;
  return {
    chains: unlocked,
    bandKey: key,
    coinsPerValue: kind === "core" ? COINS_PER_VALUE : 0,
    gemChance: kind === "core" ? ORDER_GEM_CHANCE : 0,
    gems: orderGems,
    ptsPerValue: kind === "event" ? EVENT_PTS_PER_VALUE : 0,
  };
}

const orderRules = (w: BotWorld) => rulesFor(w.map, w.kind, w.kind === "core" ? w.level : w.orders);

export function tier2Of(kind: MapKind, lv: number): number {
  return kind === "core" ? GEN_LEVELS[Math.max(0, lv - 1)].tier2 : EVENT_GEN_TIER2;
}

function deliverOrder(w: BotWorld, i: number, idxs: number[]) {
  const o = w.st.orders[i];
  deliver(w.st.cells, idxs);
  w.st.orders.splice(i, 1);
  w.coins += o.coins;
  w.gems += o.gems;
  w.pts += o.pts;
  w.orders += 1;
  w.value += o.value;
  if (w.kind === "core") {
    w.xp += o.xp;
    while (w.xp >= xpNeed(w.level)) {
      w.xp -= xpNeed(w.level);
      w.level += 1;
      w.stamina += LEVEL_STAMINA;
      for (const r of levelRewards(w.level)) {
        if (r.item === MG.coin) w.coins += r.n;
        else w.gems += r.n;
      }
    }
  }
  fillOrders(w.tables, w.map, w.st, w.seed, orderRules(w), ORDER_SLOTS);
}

/** 系統ごとに、注文が求めているいちばん高い段 */
function needs(w: BotWorld): Map<string, number> {
  const m = new Map<string, number>();
  for (const o of w.st.orders) for (const r of o.reqs) m.set(r.c, Math.max(m.get(r.c) ?? 0, r.t));
  return m;
}

function exactlyNeeded(w: BotWorld, c: ItemCell): boolean {
  return w.st.orders.some((o) => o.reqs.some((r) => r.c === c.c && r.t === c.t));
}

/** 1手だけ進める。何もできなければ false */
export function botStep(w: BotWorld): boolean {
  const cells = w.st.cells;
  for (let i = 0; i < w.st.orders.length; i++) {
    const idxs = findReqs(cells, w.st.orders[i].reqs);
    if (idxs) {
      deliverOrder(w, i, idxs);
      w.actions++;
      return true;
    }
  }
  const need = needs(w);
  const groups = new Map<string, number[]>();
  cells.forEach((c, i) => {
    if (!isItem(c) || c.t >= maxTier(w.tables, c.c)) return;
    const k = `${c.c}:${c.t}`;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  const crowded = emptyCount(cells) <= 2;
  let pick: number[] | null = null;
  let pickT = Infinity;
  for (const idxs of groups.values()) {
    if (idxs.length < 2) continue;
    const c = cells[idxs[0]] as ItemCell;
    // 注文の品そのものは、ほかの注文がもっと上の段を求めていなければ重ねずに取っておく
    const useful = c.t < (need.get(c.c) ?? 0) && !(exactlyNeeded(w, c) && idxs.length < 3);
    if ((useful || crowded) && c.t < pickT) {
      pick = idxs;
      pickT = c.t;
    }
  }
  if (pick) {
    const r = moveItem(w.tables, cells, pick[0], pick[1]);
    w.actions++;
    if (r.k === "merge" && (w.found[r.c] ?? 1) < r.t) {
      w.found[r.c] = r.t;
      w.gems += DISCOVER_GEMS[r.t] ?? 0;
    }
    return true;
  }
  if (w.stamina <= 0) return false;
  if (emptyCount(cells) > 0) {
    const gens = w.map.gens.filter((g) => w.kind === "event" || g.unlock <= w.level);
    // 盤面にまだ無い品の値打ちを系統ごとに足し、いちばん足りない系統の生成器を押す
    const demand = (chain: string) =>
      w.st.orders.reduce((s, o) => s + o.reqs.filter((r) => r.c === chain && !findReqs(cells, [r])).reduce((a, r) => a + 2 ** (r.t - 1), 0), 0);
    const best = Math.max(...gens.map((g) => demand(g.chain)));
    const cand = gens.filter((g) => demand(g.chain) === best);
    const g = w.rng.pick(cand);
    spawn(cells, g, rollTier(w.rng, tier2Of(w.kind, w.genLv[g.id] ?? 1)));
    w.stamina--;
    w.spent++;
    w.actions++;
    return true;
  }
  // 盤面が埋まったら、注文に使わないものから安い順に売る
  let sell = -1;
  let sellScore = Infinity;
  cells.forEach((c, i) => {
    if (!isItem(c)) return;
    const useless = c.t >= (need.get(c.c) ?? 0) && !exactlyNeeded(w, c);
    const score = (useless ? 0 : 1000) + c.t;
    if (score < sellScore) {
      sellScore = score;
      sell = i;
    }
  });
  if (sell < 0) return false;
  const c = cells[sell] as ItemCell;
  w.coins += w.tables.chains[c.c].tiers[c.t - 1].sell;
  cells[sell] = null;
  w.actions++;
  return true;
}

/** スタミナを使い切るまで遊ぶ */
export function botSession(w: BotWorld) {
  for (let guard = 0; guard < 50_000 && botStep(w); guard++);
}

/** 工房コインで、いちばん安い生成器の強化から買う */
export function botUpgrade(w: BotWorld) {
  if (w.kind !== "core") return;
  for (;;) {
    const gens = w.map.gens.filter((g) => g.unlock <= w.level && (w.genLv[g.id] ?? 1) < GEN_LEVELS.length);
    const costOf = (id: string) => GEN_LEVELS[w.genLv[id] ?? 1].cost;
    const g = gens.sort((a, b) => costOf(a.id) - costOf(b.id))[0];
    if (!g || w.coins < costOf(g.id)) return;
    w.upSpent += costOf(g.id);
    w.coins -= costOf(g.id);
    w.genLv[g.id] = (w.genLv[g.id] ?? 1) + 1;
  }
}

/** 1日に開く時刻。毎日4回開き、そのたびにスタミナを使い切る */
export const SESSIONS = [8, 12.5, 19, 22.5];

export interface DayPoint {
  day: number;
  orders: number;
  spent: number;
  value: number;
  /** 手に入れた工房コインの累計（強化に使った分も含む） */
  coins: number;
  gems: number;
  pts: number;
  level: number;
  actions: number;
  genLv: Record<string, number>;
}

/**
 * 毎日 SESSIONS の時刻に開いてスタミナを使い切る人を days 日ぶん遊ばせ、日ごとの終わりの累計を返す。
 * 遊んでいる最中の回復は数えない。refills はジェムでの回復を1日に何回するか
 */
export function simulateDays(tables: MergeTables, kind: MapKind, eventIdx: number, days: number, seed: string, refills = 0): DayPoint[] {
  const w = newWorld(tables, kind, eventIdx, seed);
  const { max, ms, refill } = STAMINA[kind];
  const out: DayPoint[] = [];
  let lastH = SESSIONS[0];
  for (let d = 0; d < days; d++) {
    for (const [k, h0] of SESSIONS.entries()) {
      const h = d * 24 + h0;
      if (w.stamina < max) w.stamina = Math.min(max, w.stamina + Math.floor(((h - lastH) * 3600_000) / ms));
      lastH = h;
      if (k === SESSIONS.length - 1) w.stamina += refill * refills;
      botSession(w);
      botUpgrade(w);
    }
    out.push({ day: d + 1, orders: w.orders, spent: w.spent, value: w.value, coins: w.coins + w.upSpent, gems: w.gems, pts: w.pts, level: w.level, actions: w.actions, genLv: { ...w.genLv } });
  }
  return out;
}
