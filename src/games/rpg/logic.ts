// アルカナの進行：キャラの所持と育成、ガチャ、スタミナ、放置報酬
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
import { MAX_RANK, elemMul, expNeed, goldNeed, heroStats, levelCap, powerOf, rankCost, type HeroDef, type MonsterDef, type StageDef } from "./data";
import { EXP_VALUE, RP, type Element } from "./items";

export const HEROES = heroesData as HeroDef[];
export const MONSTERS = monstersData as MonsterDef[];
export const CHAPTERS = (stagesData as { chapters: { name: string; element: Element }[] }).chapters;
export const STAGES = (stagesData as unknown as { stages: StageDef[] }).stages;
export const DUNGEON_STAGES = dungeonsData as unknown as StageDef[];

export const PULL_GEMS = 160;
export const RATES = { 5: 0.03, 4: 0.15 };
export const SOFT_PITY = 74;
export const HARD_PITY = 90;
export const STAMINA_MS = 4 * 60_000;
export const IDLE_CAP_H = 12;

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
  stamina: number;
  staminaAt: number;
  refills: { day: string; n: number };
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
    heroes, team: team.map((h) => h.id), cleared: {}, stamina: 120, staminaAt: Date.now(), refills: { day: "", n: 0 },
    pity: 0, guaranteed: false, pulls: 0, idleAt: Date.now(), dungeon: { day: "", used: {} }, dust: { week: "", bought: {} }, fresh: [],
  };
}

export function rpg(): RpgState {
  return gameState<RpgState>("rpg", starter);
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

export function maxStamina(): number {
  return 120 + vipPerks(vipLevel(S().spent)).staminaMax;
}

export function syncStamina() {
  const st = rpg();
  const max = maxStamina();
  if (st.stamina >= max) {
    st.staminaAt = Date.now();
    return;
  }
  const n = Math.floor((Date.now() - st.staminaAt) / STAMINA_MS);
  if (n > 0) {
    st.stamina = Math.min(max, st.stamina + n);
    st.staminaAt += n * STAMINA_MS;
    commit();
  }
}

export function useStamina(n: number): boolean {
  syncStamina();
  const st = rpg();
  if (st.stamina < n) return false;
  if (st.stamina >= maxStamina()) st.staminaAt = Date.now();
  st.stamina -= n;
  commit();
  return true;
}

export function refillCost(): number {
  const st = rpg();
  const n = st.refills.day === dayKey() ? st.refills.n : 0;
  return 50 * (n + 1);
}

export function refillWithGems(): boolean {
  const cost = refillCost();
  if (!pay([{ item: GEM, n: cost }])) return false;
  const st = rpg();
  if (st.refills.day !== dayKey()) st.refills = { day: dayKey(), n: 0 };
  st.refills.n++;
  st.stamina += 120;
  commit();
  return true;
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
  if (pity >= SOFT_PITY) p5 += (pity - SOFT_PITY + 1) * 0.06;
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
      if (banner === "pickup" && (st.guaranteed || rng.chance(0.5))) {
        h = feat;
        st.guaranteed = false;
      } else {
        const others = HEROES.filter((x) => x.rarity === 5 && (banner === "standard" || x.id !== feat.id));
        h = rng.pick(others);
        if (banner === "pickup") st.guaranteed = true;
      }
    } else if (rar === 4) {
      h = banner === "pickup" && rng.chance(0.5) ? rng.pick(feat4) : rng.pick(HEROES.filter((x) => x.rarity === 4));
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
  if (own.dupes < 5) {
    own.dupes++;
    return { hero: h, kind: "dupe", dust: 0, fakeout };
  }
  const dust = { 3: 2, 4: 10, 5: 50 }[h.rarity];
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

// ---- 放置報酬 ----

export function maxCleared(): number {
  const st = rpg();
  let m = 0;
  for (const id of Object.keys(st.cleared)) m = Math.max(m, Number(id));
  return m;
}

export function idlePreview(): { hours: number; rewards: Reward[] } {
  const st = rpg();
  const hours = Math.min(IDLE_CAP_H, (Date.now() - st.idleAt) / 3600_000);
  const m = maxCleared();
  const gold = Math.floor(hours * (900 + 160 * m));
  const expTotal = hours * (300 + 70 * m);
  const rewards: Reward[] = [{ item: RP.gold, n: gold }];
  const e2 = Math.floor(expTotal / 500);
  const e1 = Math.floor((expTotal - e2 * 500) / 100);
  if (e2) rewards.push({ item: RP.exp2, n: e2 });
  if (e1) rewards.push({ item: RP.exp1, n: e1 });
  if (hours >= 4) rewards.push({ item: GEM, n: Math.floor(hours / 4) * 10 });
  return { hours, rewards: rewards.filter((r) => r.n > 0) };
}

export function claimIdle() {
  const p = idlePreview();
  if (p.hours < 1 / 60) return;
  rpg().idleAt = Date.now();
  commit();
  grant(p.rewards, { title: "放置報酬", sub: `${p.hours.toFixed(1)}時間ぶん` });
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
