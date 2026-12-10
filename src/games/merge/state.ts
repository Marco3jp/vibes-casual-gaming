// ほしくず菓子店のセーブと、遊ぶ操作（生成・重ねる・届ける・売る・回復・強化・イベントの節目と精算）
import tablesData from "../../data/merge.json";
import { count, grant, pay, toast } from "../../core/economy";
import { GEM, type Reward } from "../../core/items";
import { reportPlay, startOffer, track, trackMax } from "../../core/progress";
import { S, commit, gameState } from "../../core/store";
import { dayKey, daysBetween, msToNextWeek, weekKey } from "../../core/time";
import { rulesFor, tier2Of, type MapKind } from "./bot";
import {
  DISCOVER_GEMS, DRINK_STAMINA, DUST_GEMS, EVENT_EPOCH, EVENT_ITEM_COINS, GEN_LEVELS, LEVEL_STAMINA, ORDER_SLOTS, PLAY_BONUS_COINS, PLAY_VALUE, STAMINA,
  levelRewards, xpNeed,
} from "./data";
import {
  boardValue, deliver, emptyCount, fillOrders, findReqs, freshMap, isItem, moveItem, rollTier, shortByOne, spawn, upgradeAt,
  type EventRow, type MapRow, type MapState, type MergeTables, type MoveResult,
} from "./engine";
import { EV_BOOST_MIN, EV_STAMINA_PACK, MG, STAMINA_PACK } from "./items";
import { Rng } from "../../core/rng";

export const T = tablesData as MergeTables;
export type { MapKind };

export interface Stamina {
  n: number;
  /** 次の1つが回復し始めた時刻 */
  at: number;
  /** ジェムで回復した日と、その日の回数。回数で値段が上がる */
  day: string;
  refills: number;
}

export interface EventState {
  /** 始まった週（weekKey） */
  key: string;
  theme: string;
  until: number;
  map: MapState;
  stam: Stamina;
  pts: number;
  claimed: number[];
  orders: number;
  boostUntil: number;
  /** 最後の節目に届いたか。実績を1回だけ数えるため */
  final: boolean;
}

export interface MergeState {
  /** 注文の種。セーブごとに違う注文が出るように、作った時刻から決める */
  seed: string;
  core: MapState;
  stam: Stamina;
  level: number;
  xp: number;
  genLv: Record<string, number>;
  /** 系統ごとに、作ったことのあるいちばん上の段 */
  found: Record<string, number>;
  /** 次のひと仕事までに届けた注文の値打ち */
  served: number;
  event: EventState | null;
}

const freshStam = (kind: MapKind): Stamina => ({ n: STAMINA[kind].max, at: Date.now(), day: "", refills: 0 });

export function mg(): MergeState {
  return gameState<MergeState>("merge", () => {
    const st: MergeState = { seed: String(S().createdAt), core: freshMap(T.core), stam: freshStam("core"), level: 1, xp: 0, genLv: {}, found: {}, served: 0, event: null };
    fillOrders(T, T.core, st.core, st.seed, rulesFor(T.core, "core", 1), ORDER_SLOTS);
    return st;
  });
}

// ---- イベントの日程 ----

export function eventOfWeek(now = Date.now()): EventRow {
  const n = T.events.length;
  const idx = Math.floor(daysBetween(EVENT_EPOCH, weekKey(now)) / 7);
  return T.events[((idx % n) + n) % n];
}

export function eventRow(ev: EventState): EventRow {
  return T.events.find((e) => e.id === ev.theme) ?? T.events[0];
}

/** 今週のイベントが始まっていれば返す。終わったイベントの精算は syncEvent で行う */
export function liveEvent(): EventState | null {
  const ev = mg().event;
  return ev && ev.key === weekKey() ? ev : null;
}

/**
 * 終わったイベントを精算して、今週のイベントを始める。ゲームの画面を開いたときに呼ぶ。
 * 精算では、受け取っていない節目の報酬を渡し、残ったスタミナは工房のスタミナに、盤面に残った品は工房コインに換える
 */
export function syncEvent() {
  const st = mg();
  const ev = st.event;
  if (ev && ev.key === weekKey()) return;
  if (ev) {
    const row = eventRow(ev);
    syncStamina("event");
    const rewards: Reward[] = [];
    row.milestones.forEach((m, i) => {
      if (ev.pts >= m.pts && !ev.claimed.includes(i)) rewards.push(...m.rewards);
    });
    const coins = boardValue(ev.map.cells) * EVENT_ITEM_COINS;
    if (coins > 0) rewards.push({ item: MG.coin, n: coins });
    const left = ev.stam.n;
    syncStamina("core");
    st.stam.n += left;
    st.event = null;
    commit();
    if (rewards.length || left) grant(rewards.length ? rewards : [{ item: MG.coin, n: 1 }], { title: "イベント終了", sub: `「${row.name}」の${left ? `残ったスタミナ ${left} は工房のスタミナに足しました` : "受け取っていない報酬と、盤面に残った品のコイン"}` });
  }
  const row = eventOfWeek();
  const map = freshMap(row);
  const fresh: EventState = { key: weekKey(), theme: row.id, until: Date.now() + msToNextWeek(), map, stam: freshStam("event"), pts: 0, claimed: [], orders: 0, boostUntil: 0, final: false };
  st.event = fresh;
  fillOrders(T, row, map, st.seed, rulesFor(row, "event", 0), ORDER_SLOTS);
  commit();
}

// ---- 盤面とスタミナ ----

export function mapRow(kind: MapKind): MapRow {
  return kind === "core" ? T.core : eventRow(mg().event!);
}

export function mapState(kind: MapKind): MapState {
  return kind === "core" ? mg().core : mg().event!.map;
}

export function stamOf(kind: MapKind): Stamina {
  return kind === "core" ? mg().stam : mg().event!.stam;
}

/** 時間で回復した分を反映する。満タンを超えている間は回復しない。イベントは終わったら回復しない */
export function syncStamina(kind: MapKind) {
  const s = stamOf(kind);
  const { max, ms } = STAMINA[kind];
  const now = kind === "event" ? Math.min(Date.now(), mg().event!.until) : Date.now();
  if (s.n >= max) {
    s.at = now;
    return;
  }
  const gained = Math.floor((now - s.at) / ms);
  if (gained > 0) {
    s.n = Math.min(max, s.n + gained);
    s.at += gained * ms;
    commit();
  }
}

export function nextStaminaMs(kind: MapKind): number {
  return stamOf(kind).at + STAMINA[kind].ms - Date.now();
}

function orderKey(kind: MapKind): number {
  return kind === "core" ? mg().level : mg().event!.orders;
}

function refillOrders(kind: MapKind) {
  fillOrders(T, mapRow(kind), mapState(kind), mg().seed, rulesFor(mapRow(kind), kind, orderKey(kind)), ORDER_SLOTS);
}

export function genUnlocked(kind: MapKind, genId: string): boolean {
  const g = mapRow(kind).gens.find((x) => x.id === genId);
  return !!g && (kind === "event" || g.unlock <= mg().level);
}

export function genLevel(genId: string): number {
  return mg().genLv[genId] ?? 1;
}

export type TapResult = { ok: true; at: number } | { ok: false; why: "stamina" | "full" | "locked" };

const rng = new Rng(Date.now() ^ 0x5eed);

export function tapGen(kind: MapKind, genId: string): TapResult {
  const row = mapRow(kind);
  const g = row.gens.find((x) => x.id === genId);
  if (!g || !genUnlocked(kind, genId)) return { ok: false, why: "locked" };
  syncStamina(kind);
  const s = stamOf(kind);
  const cells = mapState(kind).cells;
  if (s.n <= 0) {
    staminaOut(kind);
    return { ok: false, why: "stamina" };
  }
  if (emptyCount(cells) === 0) return { ok: false, why: "full" };
  const tier = rollTier(rng, tier2Of(kind, genLevel(genId)));
  const at = spawn(cells, g, tier);
  if (s.n >= STAMINA[kind].max) s.at = Date.now();
  s.n -= 1;
  commit();
  return { ok: true, at };
}

/** スタミナが切れたときの期間限定オファー。イベントは次の節目まであと少しのときだけ */
function staminaOut(kind: MapKind) {
  if (kind === "core") return startOffer("offer.merge", 30 * 60_000);
  const near = nextMilestone();
  if (near && near.left <= near.step * 0.25) startOffer("offer.merge_event", 30 * 60_000);
}

export interface MoveOutcome {
  res: MoveResult;
  /** はじめて作った段 */
  found?: { c: string; t: number; gems: number };
}

export function move(kind: MapKind, from: number, to: number): MoveOutcome {
  const res = moveItem(T, mapState(kind).cells, from, to);
  const out: MoveOutcome = { res };
  if (res.k === "merge") {
    track("merge.merge");
    out.found = discover(res.c, res.t);
  }
  if (res.k !== "none") commit();
  return out;
}

function discover(c: string, t: number): MoveOutcome["found"] {
  const st = mg();
  if ((st.found[c] ?? 1) >= t) return undefined;
  st.found[c] = t;
  track("merge.found");
  const gems = DISCOVER_GEMS[t] ?? 0;
  if (gems) grant([{ item: GEM, n: gems }], { silent: true });
  return { c, t, gems };
}

export interface DeliverOutcome {
  coins: number;
  gems: number;
  pts: number;
  levelUp: number;
  /** ひと仕事を終えた回数 */
  played: number;
}

export function canDeliver(kind: MapKind, i: number): boolean {
  const o = mapState(kind).orders[i];
  return !!o && !!findReqs(mapState(kind).cells, o.reqs);
}

export function deliverOrder(kind: MapKind, i: number): DeliverOutcome | null {
  const st = mg();
  const map = mapState(kind);
  const o = map.orders[i];
  const idxs = o && findReqs(map.cells, o.reqs);
  if (!o || !idxs) return null;
  deliver(map.cells, idxs);
  map.orders.splice(i, 1);
  const out: DeliverOutcome = { coins: o.coins, gems: o.gems, pts: 0, levelUp: 0, played: 0 };
  if (kind === "core") {
    track("merge.order");
    grant([{ item: MG.coin, n: o.coins }, { item: GEM, n: o.gems }], { silent: true });
    st.xp += o.xp;
    const rewards: Reward[] = [];
    let ups = 0;
    while (st.xp >= xpNeed(st.level)) {
      st.xp -= xpNeed(st.level);
      st.level += 1;
      ups += 1;
      rewards.push(...levelRewards(st.level));
    }
    if (ups) {
      out.levelUp = st.level;
      syncStamina("core");
      st.stam.n += LEVEL_STAMINA * ups;
      trackMax("merge.level", st.level);
      grant(rewards, { title: `工房レベル ${st.level}！`, sub: `スタミナが ${LEVEL_STAMINA * ups} 戻った` });
    }
  } else {
    const ev = st.event!;
    out.pts = o.pts * (ev.boostUntil > Date.now() ? 2 : 1);
    ev.pts += out.pts;
    ev.orders += 1;
    track("merge.event");
    const row = eventRow(ev);
    if (!ev.final && ev.pts >= row.milestones.at(-1)!.pts) {
      ev.final = true;
      track("merge.eventdone");
    }
  }
  st.served += o.value;
  while (st.served >= PLAY_VALUE) {
    st.served -= PLAY_VALUE;
    out.played += 1;
    reportPlay("merge", { win: true, xp: 25 });
    grant([{ item: MG.coin, n: PLAY_BONUS_COINS }], { silent: true });
  }
  refillOrders(kind);
  commit();
  return out;
}

/** 注文の品が1つだけ1段足りないとき、上げればそろうマス */
export function nearOrder(kind: MapKind, i: number) {
  const o = mapState(kind).orders[i];
  return o ? shortByOne(mapState(kind).cells, o) : null;
}

export function sell(kind: MapKind, at: number): number {
  const cells = mapState(kind).cells;
  const c = cells[at];
  if (!isItem(c)) return 0;
  const coins = T.chains[c.c].tiers[c.t - 1].sell;
  cells[at] = null;
  grant([{ item: MG.coin, n: coins }], { silent: true });
  commit();
  return coins;
}

/** ひと押しの粉で1段上げる。粉が無ければジェムで払う */
export function useDust(kind: MapKind, at: number): MoveOutcome["found"] | false {
  const cells = mapState(kind).cells;
  const c = cells[at];
  if (!isItem(c) || c.t >= T.chains[c.c].tiers.length) return false;
  if (!pay(count(MG.dust) > 0 ? [{ item: MG.dust, n: 1 }] : [{ item: GEM, n: DUST_GEMS }])) return false;
  upgradeAt(T, cells, at);
  const up = cells[at] as { c: string; t: number };
  commit();
  return discover(up.c, up.t) ?? undefined;
}

// ---- 回復 ----

export function refillPrice(kind: MapKind): number {
  const s = stamOf(kind);
  const n = s.day === dayKey() ? s.refills : 0;
  const list = STAMINA[kind].gems;
  return list[Math.min(n, list.length - 1)];
}

export function refillWithGems(kind: MapKind): boolean {
  const price = refillPrice(kind);
  if (!pay([{ item: GEM, n: price }])) return false;
  const s = stamOf(kind);
  syncStamina(kind);
  if (s.day !== dayKey()) {
    s.day = dayKey();
    s.refills = 0;
  }
  s.refills += 1;
  s.n += STAMINA[kind].refill;
  commit();
  return true;
}

/** スタミナを戻すアイテム（元気のクッキー・おでかけラムネ）を1つ使う */
export function useStaminaItem(kind: MapKind): boolean {
  const id = kind === "core" ? MG.stamina : MG.evStamina;
  if (kind === "event" && !liveEvent()) return false;
  if (!pay([{ item: id, n: 1 }])) return false;
  addStamina(kind, kind === "core" ? STAMINA_PACK : EV_STAMINA_PACK);
  return true;
}

/** 万能ドリンクで工房のスタミナを戻す */
export function useDrink(): boolean {
  if (!pay([{ item: "acct:drink", n: 1 }])) return false;
  addStamina("core", DRINK_STAMINA);
  return true;
}

export function addStamina(kind: MapKind, n: number) {
  syncStamina(kind);
  stamOf(kind).n += n;
  commit();
}

export function useBoost(): boolean {
  const ev = liveEvent();
  if (!ev || !pay([{ item: MG.evBoost, n: 1 }])) return false;
  ev.boostUntil = Math.max(Date.now(), ev.boostUntil) + EV_BOOST_MIN * 60_000;
  commit();
  toast(`${EV_BOOST_MIN}分間、イベントのポイント2倍！`, "🧧");
  return true;
}

// ---- 生成器の強化 ----

export function upgradeCost(genId: string): number | null {
  const lv = genLevel(genId);
  return lv >= GEN_LEVELS.length ? null : GEN_LEVELS[lv].cost;
}

export function upgradeGen(genId: string): boolean {
  const cost = upgradeCost(genId);
  if (cost === null || !pay([{ item: MG.coin, n: cost }])) return false;
  mg().genLv[genId] = genLevel(genId) + 1;
  commit();
  return true;
}

// ---- イベントの節目 ----

export function readyMilestones(): number[] {
  const ev = liveEvent();
  if (!ev) return [];
  return eventRow(ev).milestones.flatMap((m, i) => (ev.pts >= m.pts && !ev.claimed.includes(i) ? [i] : []));
}

export function claimMilestones() {
  const ev = liveEvent();
  if (!ev) return;
  const idx = readyMilestones();
  if (!idx.length) return;
  const row = eventRow(ev);
  ev.claimed.push(...idx);
  commit();
  grant(idx.flatMap((i) => row.milestones[i].rewards), { title: `${row.icon} 節目の報酬`, sub: `${ev.pts.toLocaleString("ja-JP")}pt に到達！` });
}

/** 次の節目と、そこまでのポイント */
export function nextMilestone(): { i: number; pts: number; left: number; step: number } | null {
  const ev = liveEvent();
  if (!ev) return null;
  const ms = eventRow(ev).milestones;
  const i = ms.findIndex((m) => ev.pts < m.pts);
  if (i < 0) return null;
  const prev = i > 0 ? ms[i - 1].pts : 0;
  return { i, pts: ms[i].pts, left: ms[i].pts - ev.pts, step: ms[i].pts - prev };
}

/** ホームの筐体の通知。工房のスタミナが満タン、受け取れる節目がある */
export function homeBadge(): number {
  const st = mg();
  syncStaminaSafe();
  return (st.stam.n >= STAMINA.core.max ? 1 : 0) + (readyMilestones().length > 0 ? 1 : 0);
}

function syncStaminaSafe() {
  syncStamina("core");
  if (liveEvent()) syncStamina("event");
}

export function staminaNow(kind: MapKind): number {
  syncStamina(kind);
  return stamOf(kind).n;
}

