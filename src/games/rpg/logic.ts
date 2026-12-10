// アルカナの進行：キャラの所持と育成、ガチャ、冒険の進み具合、放置の稼ぎ、転生
import heroesData from "../../data/rpg-heroes.json";
import monstersData from "../../data/rpg-monsters.json";
import stagesData from "../../data/rpg-stages.json";
import { vipLevel, vipPerks } from "../../content/common";
import { addRaw, count, grant, pay } from "../../core/economy";
import { GEM, type Reward } from "../../core/items";
import { track, trackMax } from "../../core/progress";
import { Rng } from "../../core/rng";
import { S, commit, gameState } from "../../core/store";
import { dayKey } from "../../core/time";
import type { CombatantInit } from "./battle";
import { chapterOf, dungeonStage, enemyTeam, stageAt, type StageTune } from "./gen";
import {
  ASC_UPGRADES, ASCEND, CRAFT_ORE, CRAFT_RATES, DUNGEON_STEP, DUST_BY_RARITY, GEAR_MAX_LV, GEAR_SLOTS, GEM_DROP, HARD_PITY, IDLE_CAP_H, MAX_DUPES, MAX_RANK,
  PICKUP4_SHARE, PICKUP_SHARE, PULL_GEMS, RATES, SKILL_MAX, SOFT_PITY, SOFT_PITY_STEP,
  ascGold, ascPower, ascStart, ascendStones, awakenCost, elemMul, gearBonus, gearScrap, gearUpCost, heroStats, levelCost, powerOf, skillCost, skillMul,
  type AscId, type Gear, type GearSlot, type HeroDef, type MonsterDef, type StageDef,
} from "./data";
import { afterBattle, farmRate, farmStageOf, killReward, nextTarget, spendGreedy } from "./idle";
import { LEGACY_EXP_YEN, RP, type Element } from "./items";
import { pickupFoursOf, pickupHeroOf } from "./pickup";

export const HEROES = heroesData as HeroDef[];
export const MONSTERS = monstersData as MonsterDef[];
export const CHAPTERS = (stagesData as { chapters: { name: string; element: Element }[] }).chapters;
export const TUNE = (stagesData as { tune: StageTune }).tune;

export { HARD_PITY, PULL_GEMS, RATES, SOFT_PITY };

const stageCache = new Map<number, StageDef>();
/** ステージ s（1から） */
export function stage(s: number): StageDef {
  let st = stageCache.get(s);
  if (!st) {
    st = stageAt(s, TUNE);
    stageCache.set(s, st);
  }
  return st;
}

export function dungeon(kind: number, lv: number): StageDef {
  return dungeonStage(kind, lv, TUNE);
}

export const stageLabel = (s: number) => {
  const c = chapterOf(s);
  return `${c.n}-${((s - 1) % 8) + 1}`;
};

export interface OwnedHero {
  id: string;
  /** レベル。ゴールドで上げ、転生で戻る */
  lv: number;
  /** 覚醒の段階（0〜MAX_RANK） */
  rank: number;
  dupes: number;
  /** スキルレベル（1〜SKILL_MAX）。無ければ1 */
  sk?: number;
  /** 装備している装備の id */
  gear?: Partial<Record<GearSlot, number>>;
  /** 経験値アイテムで上げていたころの端数。使わない */
  exp?: number;
}

export interface RpgState {
  /** セーブの形の版。2 から終わりのないステージと転生 */
  v?: number;
  heroes: Record<string, OwnedHero>;
  team: string[];
  /** これまでに倒したいちばん先のステージ。初回の報酬は、これより先を倒したときだけ */
  best: number;
  /** 今回の転生で倒したいちばん先のステージ */
  stage: number;
  /** 負けて止まったステージと、そのときの戦力。戦力が上がったら挑み直す */
  wall?: { stage: number; power: number };
  /** 止まってからファームした回数 */
  since: number;
  /** ファームでも負けたときに、さらに戻るステージの数 */
  back?: number;
  /** 転生した回数、今回いちばん先まで進んだステージ、転生の強化の段 */
  asc: { n: number; up: Partial<Record<AscId, number>> };
  gear: Gear[];
  gearSeq: number;
  pity: number;
  guaranteed: boolean;
  pulls: number;
  /** 闘技場を最後に流していた時刻。ここからの時間を放置の稼ぎとして数える */
  idleAt: number;
  dungeon: { day: string; used: Record<string, number> };
  dust: { week: string; bought: Record<string, number> };
  fresh: string[];
  /** v1 の記録。読み込むときに best へ移す */
  cleared?: Record<number, number>;
  bank?: unknown;
}

function starter(): RpgState {
  // 第1章は風なので、炎のキャラを中心にした★3をそろえて渡す
  const pick = (role: string, prefer: Element[]) => HEROES.find((h) => h.rarity === 3 && h.role === role && prefer.includes(h.element)) ?? HEROES.find((h) => h.rarity === 3 && h.role === role)!;
  const team = [pick("attacker", ["fire"]), pick("mage", ["fire", "earth"]), pick("tank", ["water", "fire"]), pick("healer", ["light", "fire"]), pick("support", ["dark", "fire"])];
  const heroes: Record<string, OwnedHero> = {};
  for (const h of team) heroes[h.id] = { id: h.id, lv: 1, rank: 0, dupes: 0 };
  return {
    v: 2, heroes, team: team.map((h) => h.id), best: 0, stage: 0, since: 0, asc: { n: 0, up: {} }, gear: [], gearSeq: 1,
    pity: 0, guaranteed: false, pulls: 0, idleAt: Date.now(), dungeon: { day: "", used: {} }, dust: { week: "", bought: {} }, fresh: [],
  };
}

/**
 * v1（80ステージ、経験値アイテムでのレベル上げ）のセーブを読み替える。倒したステージとキャラのレベルはそのまま引き継ぐ。
 * 経験値アイテムは値打ち（円換算）が同じくらいの掃討チケットに換える。ゴールドは値段の付け方が変わったので0にする
 */
function migrate(st: RpgState) {
  if ((st.v ?? 1) >= 2) return;
  const cleared = Object.keys(st.cleared ?? {}).map(Number).filter((x) => x <= 80);
  st.best = cleared.length ? Math.max(...cleared) : 0;
  st.stage = st.best;
  st.since = 0;
  st.asc = { n: 0, up: {} };
  st.gear = [];
  st.gearSeq = 1;
  st.wall = undefined;
  delete st.cleared;
  delete st.bank;
  for (const o of Object.values(st.heroes)) delete o.exp;
  let yen = 0;
  for (const [id, v] of Object.entries(LEGACY_EXP_YEN)) {
    yen += count(id) * v;
    delete S().inv[id];
  }
  if (yen > 0) addRaw(RP.sweep, Math.floor(yen / 6));
  S().inv[RP.gold] = 0;
  st.v = 2;
}

export function rpg(): RpgState {
  const st = gameState<RpgState>("rpg", starter);
  migrate(st);
  return st;
}

export function hero(id: string): HeroDef {
  return HEROES.find((h) => h.id === id)!;
}

export const ascLv = (id: AscId) => rpg().asc.up[id] ?? 0;

export function gearById(id?: number): Gear | undefined {
  return id === undefined ? undefined : rpg().gear.find((g) => g.id === id);
}

export function gearsOf(o: OwnedHero): Gear[] {
  return GEAR_SLOTS.map((s) => gearById(o.gear?.[s])).filter((g): g is Gear => !!g);
}

export function statsOf(o: OwnedHero) {
  return heroStats(hero(o.id), o.lv, o.rank, o.dupes, gearBonus(gearsOf(o), ascPower(ascLv("power"))));
}

export function powerOfOwned(o: OwnedHero): number {
  return powerOf(statsOf(o), hero(o.id).rarity);
}

export function teamPower(ids = rpg().team): number {
  return ids.reduce((a, id) => a + (rpg().heroes[id] ? powerOfOwned(rpg().heroes[id]) : 0), 0);
}

// ---- レベル（ゴールド） ----

/** n レベル上げる。足りなければ不足の案内を出して false */
export function levelUp(o: OwnedHero, n: number): boolean {
  if (n <= 0) return false;
  if (!pay([{ item: RP.gold, n: levelCost(o.lv, n) }])) return false;
  o.lv += n;
  track("rpg.levelup", n);
  commit();
  return true;
}

/** パーティのレベルを、持っているゴールドで上げられるだけ上げる（自動の星紋） */
export function autoLevel(): number {
  const st = rpg();
  const team = st.team.map((id) => st.heroes[id]).filter(Boolean);
  const r = spendGreedy(
    team.map((o) => o.lv),
    count(RP.gold),
  );
  if (r.bought === 0) return 0;
  team.forEach((o, k) => (o.lv = r.levels[k]));
  S().inv[RP.gold] = r.gold;
  track("rpg.levelup", r.bought);
  commit();
  return r.bought;
}

// ---- 覚醒・スキル・装備 ----

export function awaken(o: OwnedHero): boolean {
  if (o.rank >= MAX_RANK) return false;
  if (!pay(awakenCost(o.rank, hero(o.id).element))) return false;
  o.rank++;
  track("rpg.rankup");
  commit();
  return true;
}

export function skillUp(o: OwnedHero): boolean {
  const sk = o.sk ?? 1;
  if (sk >= SKILL_MAX) return false;
  if (!pay([{ item: RP.book, n: skillCost(sk) }])) return false;
  o.sk = sk + 1;
  track("rpg.skillup");
  commit();
  return true;
}

export function craftGear(): Gear | null {
  if (!pay([{ item: RP.ore, n: CRAFT_ORE }])) return null;
  const st = rpg();
  const rng = new Rng(Date.now() ^ Math.floor(Math.random() * 1e9));
  let r = rng.next();
  let rarity = 1;
  for (let k = 0; k < CRAFT_RATES.length; k++) {
    if (r < CRAFT_RATES[k]) {
      rarity = k + 1;
      break;
    }
    r -= CRAFT_RATES[k];
  }
  const g: Gear = { id: st.gearSeq++, slot: rng.pick(GEAR_SLOTS), rarity, lv: 0 };
  st.gear.push(g);
  track("rpg.craft");
  commit();
  return g;
}

export function gearUp(g: Gear): boolean {
  if (g.lv >= GEAR_MAX_LV) return false;
  if (!pay([{ item: RP.ore, n: gearUpCost(g) }])) return false;
  g.lv++;
  commit();
  return true;
}

export function wearer(g: Gear): OwnedHero | undefined {
  return Object.values(rpg().heroes).find((o) => o.gear?.[g.slot] === g.id);
}

export function scrapGear(g: Gear) {
  const st = rpg();
  const w = wearer(g);
  if (w?.gear) delete w.gear[g.slot];
  st.gear = st.gear.filter((x) => x.id !== g.id);
  addRaw(RP.ore, gearScrap(g));
  commit();
}

/** 装備する。ほかのキャラが着けていれば外して付け替える。g が無ければ外す */
export function equip(o: OwnedHero, slot: GearSlot, g?: Gear) {
  if (g) {
    const w = wearer(g);
    if (w?.gear) delete w.gear[slot];
  }
  o.gear ??= {};
  if (g) o.gear[slot] = g.id;
  else delete o.gear[slot];
  commit();
}

// ---- ガチャ ----

export function pickupHero(now = Date.now()): HeroDef {
  return pickupHeroOf(HEROES, now);
}

export function pickupFours(now = Date.now()): HeroDef[] {
  return pickupFoursOf(HEROES, now);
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

/** 新しいキャラは、今のパーティでいちばん低いレベルから始める。転生してすぐ引いたキャラと、終盤に引いたキャラで差が出すぎないように */
function startLevel(): number {
  const st = rpg();
  const lvs = st.team.map((id) => st.heroes[id]?.lv ?? 1);
  return Math.max(ascStart(ascLv("start")), lvs.length ? Math.min(...lvs) : 1);
}

export function addHero(h: HeroDef, fakeout = false): PullResult {
  const st = rpg();
  const own = st.heroes[h.id];
  if (!own) {
    st.heroes[h.id] = { id: h.id, lv: startLevel(), rank: 0, dupes: 0 };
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

// ---- 冒険 ----

/** 次に戦うステージと、それが先へ進む挑戦か（false ならファーム） */
export function adventureTarget(): { stage: StageDef; push: boolean } {
  const t = nextTarget(rpg(), teamPower());
  return { stage: stage(t.s), push: t.push };
}

/** 止まったときにファームするステージ */
export function farmStage(): StageDef {
  return stage(farmStageOf(rpg()));
}

export const goldMul = () => ascGold(ascLv("gold"));

/** 敵1体を倒したとき。ゴールドを足し、たまにジェムも出す。演出に使うので、出たものを返す */
export function onKill(st: StageDef, enemy: CombatantInit): { gold: number; gem: boolean } {
  const gold = Math.ceil(killReward(st, enemy) * goldMul());
  addRaw(RP.gold, gold);
  const gem = Math.random() < GEM_DROP;
  if (gem) addRaw(GEM, 1);
  return { gold, gem };
}

export interface BattleOutcome {
  kind: "clear" | "first" | "wall" | "farm" | "lose";
  /** 推奨戦力にどれだけ近いか。負けたときだけ */
  ratio?: number;
  /** まだ倒したことのないステージで、初めて止まった */
  newWall?: boolean;
  rewards?: Reward[];
}

/** 闘技場で1戦が終わったとき。倒した敵のゴールドは onKill で渡し済み */
export function finishBattle(t: { stage: StageDef; push: boolean }, win: boolean): BattleOutcome {
  const st = rpg();
  const power = teamPower();
  const wasWall = st.wall?.stage;
  afterBattle(st, { s: t.stage.id, push: t.push }, win, power);
  st.idleAt = Date.now();
  if (win) track("rpg.stage");
  let out: BattleOutcome;
  if (t.push && win) {
    if (t.stage.id > st.best) {
      st.best = t.stage.id;
      trackMax("rpg.maxstage", st.best);
      grant(t.stage.firstRewards, { silent: !t.stage.boss, title: `第${t.stage.chapter}章 クリア！` });
      out = { kind: "first", rewards: t.stage.firstRewards };
    } else out = { kind: "clear" };
  } else if (t.push) {
    out = { kind: "wall", ratio: power / t.stage.power, newWall: wasWall !== t.stage.id && t.stage.id > st.best };
  } else out = { kind: win ? "farm" : "lose" };
  if (ascLv("auto")) autoLevel();
  commit();
  return out;
}

export function idleCapH(): number {
  return IDLE_CAP_H + vipPerks(vipLevel(S().spent)).idleCapH + ascLv("idle") * 2;
}

export function allyTeam(ids = rpg().team): CombatantInit[] {
  return ids
    .filter((id) => rpg().heroes[id])
    .map((id, k) => {
      const o = rpg().heroes[id];
      const h = hero(id);
      return {
        key: `a${k}`, name: h.name, element: h.element, role: h.role, rarity: h.rarity, stats: statsOf(o),
        skill: { ...h.skill, power: h.skill.power * skillMul(o.sk ?? 1) }, passives: h.passives, look: { heroId: id },
      };
    });
}

/** 今のパーティでファームしたときの1時間の稼ぎ */
export function farmNowRate() {
  const r = farmRate(allyTeam(), farmStage());
  return { ...r, goldPerHour: r.goldPerHour * goldMul() };
}

/** 留守にしていた時間 */
export function awayHours(): number {
  return Math.max(0, Math.min(idleCapH(), (Date.now() - rpg().idleAt) / 3600_000));
}

/**
 * 留守のあいだの稼ぎを渡す。留守のあいだもファームのステージを流していたとして、倒せた数のゴールドとジェム。
 * 闘技場を開いたときに呼ぶ。quiet が true なら受け取り演出を出さない（タブを切り替えて戻っただけのとき）
 */
export function settleAway(quiet = false): { hours: number; kills: number } | null {
  const st = rpg();
  const h = awayHours();
  st.idleAt = Date.now();
  if (st.team.length === 0 || h < 1 / 120) {
    commit();
    return null;
  }
  const rate = farmNowRate();
  const kills = Math.floor(rate.killsPerHour * h);
  const rewards: Reward[] = [{ item: RP.gold, n: Math.floor(rate.goldPerHour * h) }];
  const gems = Math.floor(kills * GEM_DROP);
  if (gems > 0) rewards.push({ item: GEM, n: gems });
  track("rpg.stage", Math.floor((rate.winRate * h * 3600_000) / rate.msPerBattle));
  grant(rewards, { silent: quiet || h < 1 / 12, title: "おかえり！", sub: `留守のあいだに ${stageLabel(farmStage().id)} で ${kills.toLocaleString("ja-JP")}体 倒した（${fmtHours(h)}）` });
  if (ascLv("auto")) autoLevel();
  return { hours: h, kills };
}

export function fmtHours(h: number): string {
  return h >= 1 ? `${h.toFixed(1)}時間` : `${Math.max(1, Math.round(h * 60))}分`;
}

/** 放置の時間とは別に、ファームの h 時間ぶんのゴールドをすぐ渡す（万能ドリンク・掃討チケット） */
export function farmNow(h: number, title: string) {
  const rate = farmNowRate();
  grant([{ item: RP.gold, n: Math.floor(rate.goldPerHour * h) }], { title, sub: `${stageLabel(farmStage().id)} の${fmtHours(h)}ぶん` });
}

// ---- 転生 ----

export function canAscend(): boolean {
  return rpg().stage >= ASCEND.unlock;
}

/** 転生する。今回のステージ・キャラのレベル・ゴールドが戻り、倒したステージに応じた星紋石をもらう */
export function ascend(): number {
  const st = rpg();
  if (!canAscend()) return 0;
  const stones = ascendStones(st.stage);
  const start = ascStart(ascLv("start"));
  st.asc.n++;
  st.stage = start - 1;
  st.wall = undefined;
  st.since = 0;
  st.back = 0;
  for (const o of Object.values(st.heroes)) o.lv = start;
  S().inv[RP.gold] = 0;
  st.idleAt = Date.now();
  track("rpg.ascend");
  commit();
  grant([{ item: RP.sigil, n: stones }], { title: "転生！", sub: `星紋石 ×${stones}` });
  return stones;
}

export function buyAsc(id: AscId): boolean {
  const u = ASC_UPGRADES.find((x) => x.id === id)!;
  const n = ascLv(id);
  if (n >= u.max) return false;
  if (!pay([{ item: RP.sigil, n: u.cost(n) }])) return false;
  rpg().asc.up[id] = n + 1;
  commit();
  return true;
}

// ---- 編成・ダンジョン ----

/** 生成ツールで調整したときと同じ組み立てを使う。ずれると調整した勝率が当てにならなくなる */
export function enemyTeamOf(st: StageDef): CombatantInit[] {
  return enemyTeam(st);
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

/** 挑めるダンジョンのいちばん上のレベル。ステージ lv×DUNGEON_STEP を倒したことがあれば挑める */
export function dungeonMaxLv(): number {
  return Math.floor(rpg().best / DUNGEON_STEP);
}
