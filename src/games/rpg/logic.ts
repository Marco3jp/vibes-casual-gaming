// アルカナの進行：キャラの所持と育成、ガチャ、冒険の進み具合とファーム（放置報酬）
import dungeonsData from "../../data/rpg-dungeons.json";
import heroesData from "../../data/rpg-heroes.json";
import monstersData from "../../data/rpg-monsters.json";
import stagesData from "../../data/rpg-stages.json";
import { vipLevel, vipPerks } from "../../content/common";
import { addRaw, count, grant, pay } from "../../core/economy";
import { GEM, type Reward } from "../../core/items";
import { Rng } from "../../core/rng";
import { S, commit, gameState } from "../../core/store";
import { dayKey, weekKey } from "../../core/time";
import type { CombatantInit } from "./battle";
import { enemyTeam } from "./gen";
import {
  DUST_BY_RARITY, FARM_GEMS_PER_HOUR, FARM_PER_HOUR, HARD_PITY, IDLE_CAP_H, MAX_DUPES, MAX_RANK, PICKUP4_SHARE, PICKUP_SHARE, PULL_GEMS, RATES, SOFT_PITY,
  SOFT_PITY_STEP, elemMul, expNeed, goldNeed, heroStats, levelCap, powerOf, rankCost,
  type HeroDef, type MonsterDef, type StageDef,
} from "./data";
import { EXP_VALUE, RP, type Element } from "./items";

export const HEROES = heroesData as HeroDef[];
export const MONSTERS = monstersData as MonsterDef[];
export const CHAPTERS = (stagesData as { chapters: { name: string; element: Element }[] }).chapters;
export const STAGES = (stagesData as unknown as { stages: StageDef[] }).stages;
export const DUNGEON_STAGES = dungeonsData as unknown as StageDef[];

export { HARD_PITY, PULL_GEMS, RATES, SOFT_PITY };

export interface OwnedHero {
  id: string;
  lv: number;
  exp: number;
  rank: number;
  dupes: number;
}

export interface RpgState {
  heroes: Record<string, OwnedHero>;
  team: string[];
  cleared: Record<number, number>;
  /** 冒険で負けて止まっているステージと、そのときの戦力。戦力が上がったら自動で挑み直す */
  wall?: { stage: number; power: number };
  /** ファームするステージが変わる前に貯まっていた放置報酬。idleAt からの分は今のステージの報酬で数える */
  bank: { h: number; r: Record<string, number> };
  pity: number;
  guaranteed: boolean;
  pulls: number;
  idleAt: number;
  dungeon: { day: string; used: Record<string, number> };
  dust: { week: string; bought: Record<string, number> };
  fresh: string[];
}

function starter(): RpgState {
  // 第1章は風なので、炎のキャラを中心にした★3をそろえて渡す
  const pick = (role: string, prefer: Element[]) => HEROES.find((h) => h.rarity === 3 && h.role === role && prefer.includes(h.element)) ?? HEROES.find((h) => h.rarity === 3 && h.role === role)!;
  const team = [pick("attacker", ["fire"]), pick("mage", ["fire", "earth"]), pick("tank", ["water", "fire"]), pick("healer", ["light", "fire"]), pick("support", ["dark", "fire"])];
  const heroes: Record<string, OwnedHero> = {};
  for (const h of team) heroes[h.id] = { id: h.id, lv: 1, exp: 0, rank: 0, dupes: 0 };
  return {
    heroes, team: team.map((h) => h.id), cleared: {}, bank: { h: 0, r: {} },
    pity: 0, guaranteed: false, pulls: 0, idleAt: Date.now(), dungeon: { day: "", used: {} }, dust: { week: "", bought: {} }, fresh: [],
  };
}

export function rpg(): RpgState {
  const st = gameState<RpgState>("rpg", starter);
  st.bank ??= { h: 0, r: {} };
  return st;
}

export function hero(id: string): HeroDef {
  return HEROES.find((h) => h.id === id)!;
}

export function statsOf(o: OwnedHero) {
  return heroStats(hero(o.id), o.lv, o.rank, o.dupes);
}

export function powerOfOwned(o: OwnedHero): number {
  return powerOf(statsOf(o), hero(o.id).rarity);
}

export function teamPower(ids = rpg().team): number {
  return ids.reduce((a, id) => a + (rpg().heroes[id] ? powerOfOwned(rpg().heroes[id]) : 0), 0);
}

// ---- 育成 ----

/** 経験値アイテムを小さいものから使って、目標のレベルまで上げる。足りなければ上げられるところまで */
export function planLevel(o: OwnedHero, target: number): { lv: number; items: Reward[]; gold: number } {
  const cap = levelCap(o.rank);
  const goal = Math.min(target, cap);
  let lv = o.lv;
  let exp = o.exp;
  let gold = 0;
  const have: Record<string, number> = { [RP.exp1]: count(RP.exp1), [RP.exp2]: count(RP.exp2), [RP.exp3]: count(RP.exp3) };
  const used: Record<string, number> = {};
  const goldHave = count(RP.gold);
  while (lv < goal) {
    const need = expNeed(lv) - exp;
    const g = goldNeed(lv);
    if (gold + g > goldHave) break;
    // 必要量を超えない範囲で大きいアイテムから、最後は小さいもので埋める
    let got = 0;
    for (const id of [RP.exp3, RP.exp2, RP.exp1]) {
      while (have[id] > 0 && got + EXP_VALUE[id] <= need) {
        have[id]--;
        used[id] = (used[id] ?? 0) + 1;
        got += EXP_VALUE[id];
      }
    }
    for (const id of [RP.exp1, RP.exp2, RP.exp3]) {
      if (got >= need) break;
      if (have[id] > 0) {
        have[id]--;
        used[id] = (used[id] ?? 0) + 1;
        got += EXP_VALUE[id];
      }
    }
    if (got < need) {
      exp += got;
      break;
    }
    exp += got - expNeed(lv);
    gold += g;
    lv++;
  }
  if (lv >= cap) exp = 0;
  return { lv, items: Object.entries(used).map(([item, n]) => ({ item, n })), gold };
}

export function applyLevel(o: OwnedHero, target: number): boolean {
  const plan = planLevel(o, target);
  if (plan.lv === o.lv) return false;
  for (const r of plan.items) addRaw(r.item, -r.n);
  addRaw(RP.gold, -plan.gold);
  // 余った経験値は次のレベルに持ち越す
  const before = o.lv;
  o.lv = plan.lv;
  o.exp = 0;
  commit();
  return o.lv > before;
}

export function canRankUp(o: OwnedHero): boolean {
  return o.rank < MAX_RANK && o.lv >= levelCap(o.rank);
}

export function rankUp(o: OwnedHero): boolean {
  if (!canRankUp(o)) return false;
  if (!pay(rankCost(o.rank, hero(o.id).element))) return false;
  o.rank++;
  commit();
  return true;
}

// ---- ガチャ ----

export function pickupHero(now = Date.now()): HeroDef {
  const fives = HEROES.filter((h) => h.rarity === 5);
  const wk = new Rng(weekKey(now)).int(0, 1e6);
  return fives[wk % fives.length];
}

export function pickupFours(now = Date.now()): HeroDef[] {
  const fours = HEROES.filter((h) => h.rarity === 4);
  const r = new Rng(`p4:${weekKey(now)}`);
  return r.shuffle([...fours]).slice(0, 3);
}

export interface PullResult {
  hero: HeroDef;
  kind: "new" | "dupe" | "dust";
  dust: number;
  /** 演出用：紫から金に変わる昇格演出をするか */
  fakeout: boolean;
}

function rollRarity(rng: Rng, pity: number): 3 | 4 | 5 {
  let p5 = RATES[5];
  if (pity >= SOFT_PITY) p5 += (pity - SOFT_PITY + 1) * SOFT_PITY_STEP;
  if (pity >= HARD_PITY - 1) p5 = 1;
  const r = rng.next();
  if (r < p5) return 5;
  if (r < p5 + RATES[4]) return 4;
  return 3;
}

export function pull(n: number, banner: "pickup" | "standard"): PullResult[] | null {
  const st = rpg();
  const ticket = banner === "pickup" ? RP.pticket : RP.ticket;
  const tickets = count(ticket);
  if (tickets >= n) {
    if (!pay([{ item: ticket, n }])) return null;
  } else if (!pay([{ item: GEM, n: PULL_GEMS * n }])) return null;
  const rng = new Rng(Date.now() ^ Math.floor(Math.random() * 1e9));
  const out: PullResult[] = [];
  const first10 = st.pulls === 0 && n === 10;
  const feat = pickupHero();
  const feat4 = pickupFours();
  for (let i = 0; i < n; i++) {
    st.pity++;
    let rar = rollRarity(rng, st.pity);
    // 初めての10連は★5を1人確定にする
    if (first10 && i === n - 1 && !out.some((x) => x.hero.rarity === 5)) rar = 5;
    if (n === 10 && i === n - 1 && !out.some((x) => x.hero.rarity >= 4) && rar === 3) rar = 4;
    let h: HeroDef;
    if (rar === 5) {
      st.pity = 0;
      if (banner === "pickup" && (st.guaranteed || rng.chance(PICKUP_SHARE))) {
        h = feat;
        st.guaranteed = false;
      } else {
        const others = HEROES.filter((x) => x.rarity === 5 && (banner === "standard" || x.id !== feat.id));
        h = rng.pick(others);
        if (banner === "pickup") st.guaranteed = true;
      }
    } else if (rar === 4) {
      h = banner === "pickup" && rng.chance(PICKUP4_SHARE) ? rng.pick(feat4) : rng.pick(HEROES.filter((x) => x.rarity === 4));
    } else h = rng.pick(HEROES.filter((x) => x.rarity === 3));
    out.push(addHero(h, rar === 5 && rng.chance(0.3)));
  }
  st.pulls += n;
  commit();
  return out;
}

export function addHero(h: HeroDef, fakeout = false): PullResult {
  const st = rpg();
  const own = st.heroes[h.id];
  if (!own) {
    st.heroes[h.id] = { id: h.id, lv: 1, exp: 0, rank: 0, dupes: 0 };
    st.fresh.push(h.id);
    return { hero: h, kind: "new", dust: 0, fakeout };
  }
  if (own.dupes < MAX_DUPES) {
    own.dupes++;
    return { hero: h, kind: "dupe", dust: 0, fakeout };
  }
  const dust = DUST_BY_RARITY[h.rarity];
  addRaw(RP.dust, dust);
  return { hero: h, kind: "dust", dust, fakeout };
}

/** ★5確定チケット。常設の★5から1人 */
export function useSsrTicket(): PullResult | null {
  if (!pay([{ item: RP.ssr, n: 1 }])) return null;
  const h = new Rng(Date.now()).pick(HEROES.filter((x) => x.rarity === 5));
  const r = addHero(h, true);
  commit();
  return r;
}

// ---- 冒険とファーム ----

export function maxCleared(): number {
  const st = rpg();
  let m = 0;
  for (const id of Object.keys(st.cleared)) if (Number(id) <= STAGES.length) m = Math.max(m, Number(id));
  return m;
}

/** いまファームしているステージ。倒せた中でいちばん先のステージで、まだ1つも倒していなければ最初のステージ */
export function farmStage(): StageDef {
  return STAGES[Math.max(0, maxCleared() - 1)];
}

/** 次に挑むステージ。全部倒していれば null */
export function nextStage(): StageDef | null {
  return STAGES[maxCleared()] ?? null;
}

export function idleCapH(): number {
  return IDLE_CAP_H + vipPerks(vipLevel(S().spent)).idleCapH;
}

/** ファームの1時間あたりの稼ぎ。端数も持つ */
export function farmRate(stage = farmStage()): Record<string, number> {
  const r: Record<string, number> = { [GEM]: FARM_GEMS_PER_HOUR };
  for (const x of stage.rewards) r[x.item] = (r[x.item] ?? 0) + x.n * FARM_PER_HOUR;
  return r;
}

function addRate(to: Record<string, number>, rate: Record<string, number>, h: number) {
  for (const [k, v] of Object.entries(rate)) to[k] = (to[k] ?? 0) + v * h;
}

/** 経験値は雫・結晶にまとめ直して渡す。端数の経験値とゴールド・ジェムの小数は切り捨てる */
function toRewards(acc: Record<string, number>): Reward[] {
  const out: Reward[] = [];
  let exp = 0;
  for (const [k, v] of Object.entries(acc)) {
    if (k in EXP_VALUE) exp += v * EXP_VALUE[k];
    else if (Math.floor(v) > 0) out.push({ item: k, n: Math.floor(v) });
  }
  const order = (k: string) => [RP.gold, RP.exp3, RP.exp2, RP.exp1, GEM].indexOf(k as never);
  for (const id of [RP.exp3, RP.exp2, RP.exp1]) {
    const n = Math.floor(exp / EXP_VALUE[id]);
    if (n > 0) out.push({ item: id, n });
    exp -= n * EXP_VALUE[id];
  }
  return out.sort((a, b) => order(a.item) - order(b.item));
}

export function idlePreview(): { hours: number; rewards: Reward[] } {
  const st = rpg();
  const cap = idleCapH();
  const h = Math.max(0, Math.min(cap - st.bank.h, (Date.now() - st.idleAt) / 3600_000));
  const acc = { ...st.bank.r };
  addRate(acc, farmRate(), h);
  return { hours: st.bank.h + h, rewards: toRewards(acc) };
}

/** ファームするステージが変わる前に呼ぶ。それまでの分を前のステージの報酬で貯めておく */
export function settleIdle() {
  const st = rpg();
  const h = Math.max(0, Math.min(idleCapH() - st.bank.h, (Date.now() - st.idleAt) / 3600_000));
  addRate(st.bank.r, farmRate(), h);
  st.bank.h += h;
  st.idleAt = Date.now();
  commit();
}

export function claimIdle() {
  const p = idlePreview();
  if (p.hours < 1 / 60) return;
  const st = rpg();
  st.idleAt = Date.now();
  st.bank = { h: 0, r: {} };
  commit();
  grant(p.rewards, { title: "ファーム報酬", sub: `${farmStage().chapter}-${farmStage().index} を${p.hours.toFixed(1)}時間ファームしたぶん` });
}

/** 放置の時間とは別に、ファームの h 時間ぶんをすぐ渡す（万能ドリンク・掃討チケット） */
export function farmNow(h: number, title: string) {
  const acc: Record<string, number> = {};
  addRate(acc, farmRate(), h);
  grant(toRewards(acc), { title, sub: `${farmStage().chapter}-${farmStage().index} の${h >= 1 ? `${h}時間` : `${Math.round(h * 60)}分`}ぶん` });
}

/** 冒険で次に戦うもの。止まっていても、戦力が止まったときより上がっていれば挑み直す */
export function adventureTarget(): { stage: StageDef; push: boolean } {
  const st = rpg();
  const next = nextStage();
  if (!next) return { stage: farmStage(), push: false };
  if (!st.wall || st.wall.stage !== next.id || teamPower() > st.wall.power) return { stage: next, push: true };
  return { stage: farmStage(), push: false };
}

// ---- 戦闘の準備 ----

export function allyTeam(ids = rpg().team): CombatantInit[] {
  return ids
    .filter((id) => rpg().heroes[id])
    .map((id, k) => {
      const o = rpg().heroes[id];
      const h = hero(id);
      return { key: `a${k}`, name: h.name, element: h.element, role: h.role, rarity: h.rarity, stats: statsOf(o), skill: h.skill, passives: h.passives, look: { heroId: id } };
    });
}

/** 生成ツールで調整したときと同じ組み立てを使う。ずれると調整した勝率が当てにならなくなる */
export function enemyTeamOf(stage: StageDef): CombatantInit[] {
  return enemyTeam(stage);
}

/** おまかせ編成。属性 el が分かっていれば有利な属性を優先する */
export function autoTeam(el?: Element): string[] {
  const st = rpg();
  // 有利な属性は強めに、敵から弱点を突かれる属性は弱めに見積もる
  const score = (o: OwnedHero) => {
    const h = hero(o.id);
    let s = powerOfOwned(o);
    if (el && elemMul(h.element, el) > 1) s *= 1.45;
    if (el && elemMul(el, h.element) > 1) s *= 0.7;
    return s;
  };
  const owned = Object.values(st.heroes).sort((a, b) => score(b) - score(a));
  // 回復役とタンクが1人もいないと崩れやすいので、いれば1人ずつ入れる
  const pick: OwnedHero[] = [];
  for (const role of ["tank", "healer"]) {
    const best = owned.find((o) => hero(o.id).role === role && !pick.includes(o));
    if (best) pick.push(best);
  }
  for (const o of owned) {
    if (pick.length >= 5) break;
    if (!pick.includes(o)) pick.push(o);
  }
  // 前列（先頭2人）にタンクとアタッカーを置く
  pick.sort((a, b) => order(hero(a.id).role) - order(hero(b.id).role));
  return pick.map((o) => o.id);
}

function order(role: string): number {
  return { tank: 0, attacker: 1, mage: 2, support: 3, healer: 4 }[role] ?? 5;
}

export function dungeonUsed(id: string): number {
  const st = rpg();
  if (st.dungeon.day !== dayKey()) st.dungeon = { day: dayKey(), used: {} };
  return st.dungeon.used[id] ?? 0;
}
