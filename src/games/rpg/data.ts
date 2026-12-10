// 星紋のアルカナの型と、属性・役割・成長の式
import type { Element } from "./items";

export type Role = "attacker" | "mage" | "tank" | "healer" | "support";

export const ROLE_INFO: Record<Role, { name: string; icon: string; desc: string }> = {
  attacker: { name: "アタッカー", icon: "⚔️", desc: "単体に大ダメージ" },
  mage: { name: "メイジ", icon: "🔮", desc: "敵全体を攻撃" },
  tank: { name: "タンク", icon: "🛡️", desc: "攻撃を引きつけて守る" },
  healer: { name: "ヒーラー", icon: "💖", desc: "味方全体を回復" },
  support: { name: "サポーター", icon: "🎵", desc: "味方の強化と敵の弱体" },
};

/** 召喚1回のジェム */
export const PULL_GEMS = 160;
/** 1回ごとの★5・★4の確率。残りは★3 */
export const RATES = { 5: 0.03, 4: 0.15 };
/** この回数目から★5の確率が1回ごとに SOFT_PITY_STEP ずつ上がり、HARD_PITY 回目で必ず★5になる */
export const SOFT_PITY = 74;
export const SOFT_PITY_STEP = 0.06;
export const HARD_PITY = 90;
/** ピックアップ召喚で★5が出たとき、ピックアップのキャラになる確率。外れたら次の★5はピックアップで確定 */
export const PICKUP_SHARE = 0.5;
/** ピックアップ召喚で★4が出たとき、ピックアップの★4（3人）になる確率 */
export const PICKUP4_SHARE = 0.5;
/** 重なり（凸）の上限。これを超えて重なると星屑に変わる */
export const MAX_DUPES = 5;
export const DUPE_BONUS = 0.1;
export const DUST_BY_RARITY: Record<number, number> = { 3: 2, 4: 10, 5: 50 };

const pc = (x: number) => `${Math.round(x * 100)}%`;

/** 提供割合の説明。召喚の画面と攻略wikiに出す */
export function gachaRuleLines(): string[] {
  return [
    `★5 ${pc(RATES[5])}（${SOFT_PITY}回目から1回ごとに+${pc(SOFT_PITY_STEP)}、${HARD_PITY}回目で必ず★5）／★4 ${pc(RATES[4])}／★3 ${pc(1 - RATES[5] - RATES[4])}。10連の10回目は★4以上が確定。`,
    `ピックアップ：★5が出たとき${pc(PICKUP_SHARE)}でピックアップ。外れたら次の★5はピックアップ確定。★4は${pc(PICKUP4_SHARE)}でピックアップの3人から。`,
    `同じキャラが出たら凸（最大${MAX_DUPES}）。凸が最大なら星屑に変わる（★5:${DUST_BY_RARITY[5]}／★4:${DUST_BY_RARITY[4]}／★3:${DUST_BY_RARITY[3]}）。`,
  ];
}

/** 星屑の交換所。limit は1週間に交換できる回数 */
export const DUST_SHOP: { id: string; reward: { item: string; n: number }; cost: number; limit: number }[] = [
  { id: "ssr", reward: { item: "rpg:ssr_ticket", n: 1 }, cost: 400, limit: 1 },
  { id: "pticket", reward: { item: "rpg:pticket", n: 1 }, cost: 25, limit: 5 },
  { id: "book", reward: { item: "rpg:book", n: 2 }, cost: 12, limit: 10 },
  { id: "ore", reward: { item: "rpg:ore", n: 40 }, cost: 10, limit: 10 },
  { id: "sweep", reward: { item: "rpg:sweep", n: 10 }, cost: 8, limit: 5 },
];

/** ダンジョンに挑める回数（1日）。負けたときは減らない */
export const DUNGEON_PER_DAY = 3;

/** 章の最後（ボス）の面を初めて倒したときに足すジェム */
export const CHAPTER_CLEAR_GEMS = 120;

/** 掃討チケット1枚で受け取るファームの時間 */
export const SWEEP_FARM_MIN = 10;
/** 放置で貯められる時間（VIP と転生の強化で伸びる） */
export const IDLE_CAP_H = 12;
/** 敵1体を倒したときにジェムが出る確率 */
export const GEM_DROP = 0.002;

// ---- 大きな数の見せ方 ----

const UNITS = ["", "万", "億", "兆", "京", "垓", "秭", "穣", "溝", "澗", "正", "載", "極", "恒河沙", "阿僧祇", "那由他", "不可思議", "無量大数"];

/** 1万から上は「1.23万」「45.6億」のように3桁で出す */
export function fmtBig(n: number): string {
  if (!Number.isFinite(n)) return "∞";
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString("ja-JP");
  const k = Math.floor(Math.log10(n) / 4);
  if (k >= UNITS.length) return n.toExponential(2).replace("e+", "e");
  const v = n / 10 ** (4 * k);
  const s = v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : String(Math.floor(v));
  return (s.includes(".") ? s.replace(/\.?0+$/, "") : s) + UNITS[k];
}

// ---- レベル（ゴールドで上げる。転生で1に戻る） ----

/** 1レベルごとに能力が grow 倍、milestone の倍数のレベルでさらに milestoneMul 倍 */
export const LEVEL = { grow: 1.07, milestone: 25, milestoneMul: 2 };
/** レベル lv から lv+1 に上げるゴールドは base × grow^(lv-1) */
export const LEVEL_COST = { base: 5, grow: 1.09 };

export function levelMul(lv: number): number {
  return LEVEL.grow ** (lv - 1) * LEVEL.milestoneMul ** Math.floor(lv / LEVEL.milestone);
}

/** 次の節目のレベル */
export function nextMilestone(lv: number): number {
  return (Math.floor(lv / LEVEL.milestone) + 1) * LEVEL.milestone;
}

/** レベル lv から n 上げるのに要るゴールド */
export function levelCost(lv: number, n = 1): number {
  const { base, grow } = LEVEL_COST;
  return Math.ceil((base * grow ** (lv - 1) * (grow ** n - 1)) / (grow - 1));
}

/** gold で、レベル lv から何レベル上げられるか */
export function affordableLevels(lv: number, gold: number): number {
  const { base, grow } = LEVEL_COST;
  let n = Math.floor(Math.log(1 + (gold * (grow - 1)) / (base * grow ** (lv - 1))) / Math.log(grow));
  while (n > 0 && levelCost(lv, n) > gold) n--;
  return Math.max(0, n);
}

// ---- ステージ（終わりなし） ----

/**
 * ステージ s の敵の強さの倍率。レベルの伸び（節目を均した値）と同じ速さで強くなるので、
 * キャラのレベルがステージの番号くらいなら釣り合う。節目の直後は敵より強く、節目の直前は敵より弱い
 */
export function stageScale(s: number): number {
  return LEVEL.grow ** (s - 1) * LEVEL.milestoneMul ** ((s - 13) / LEVEL.milestone);
}

/** 敵1体のゴールドは base × grow^(s-1)。ボスは bossMul 倍 */
export const KILL_GOLD = { base: 6, grow: 1.035, bossMul: 6 };

export function killGold(s: number, boss = false): number {
  return Math.ceil(KILL_GOLD.base * KILL_GOLD.grow ** (s - 1) * (boss ? KILL_GOLD.bossMul : 1));
}

// ---- 転生 ----

export const ASCEND = {
  /** このステージを倒すと転生できる */
  unlock: 40,
};

/** ステージ s まで倒して転生したときにもらえる星紋石 */
export function ascendStones(s: number): number {
  if (s < ASCEND.unlock) return 0;
  return Math.floor(((s - 30) / 5) ** 1.6);
}

export type AscId = "power" | "gold" | "idle" | "start" | "auto";

export interface AscUpgrade {
  id: AscId;
  name: string;
  icon: string;
  /** 何が良くなるか */
  desc: string;
  max: number;
  cost: (n: number) => number;
  /** n 段のときの効果 */
  value: (n: number) => string;
}

export const ascPower = (n: number) => 1.25 ** n;
export const ascGold = (n: number) => 1.3 ** n;
/** 導きの星紋で始めるステージとレベル */
export const ascStart = (n: number) => 1 + n * 10;

function fmtMul(x: number): string {
  return x < 100 ? (Math.round(x * 100) / 100).toString() : fmtBig(x);
}

/** 転生の強化。星紋石で買い、転生しても残る */
export const ASC_UPGRADES: AscUpgrade[] = [
  { id: "power", name: "力の星紋", icon: "⚔️", desc: "全キャラの能力", max: 999, cost: (n) => Math.ceil(3 * 1.45 ** n), value: (n) => `×${fmtMul(ascPower(n))}` },
  { id: "gold", name: "黄金の星紋", icon: "🪙", desc: "敵を倒して得るゴールド", max: 999, cost: (n) => Math.ceil(3 * 1.45 ** n), value: (n) => `×${fmtMul(ascGold(n))}` },
  { id: "idle", name: "時の星紋", icon: "⏳", desc: "放置で貯められる時間", max: 6, cost: (n) => 5 * 2 ** n, value: (n) => `+${n * 2}時間` },
  { id: "start", name: "導きの星紋", icon: "🧭", desc: "転生したあとに始めるステージとレベル", max: 5, cost: (n) => 8 * 2 ** n, value: (n) => `${ascStart(n)}から` },
  { id: "auto", name: "自動の星紋", icon: "🤖", desc: "ゴールドが貯まると、パーティのレベルを自動で上げる", max: 1, cost: () => 12, value: (n) => (n ? "あり" : "なし") },
];

// ---- 覚醒（属性の結晶で上げる。転生しても残る） ----

/** 覚醒の上限。セーブの rank に入る */
export const MAX_RANK = 5;
/** 覚醒1段ごとに能力 +25%、素早さ +2 */
export const AWAKEN_STEP = 0.25;

export function awakenMul(rank: number): number {
  return 1 + AWAKEN_STEP * rank;
}

/** 覚醒段 rank から1段上げる結晶（キャラの属性） */
export function awakenCost(rank: number, element: Element): { item: string; n: number }[] {
  return [{ item: `rpg:crys_${element}`, n: [5, 12, 25, 45, 80][rank] ?? 80 }];
}

// ---- スキル（スキルの書で上げる。転生しても残る） ----

export const SKILL_MAX = 10;
/** スキルレベル1つごとに必殺技の効果 +12% */
export const SKILL_STEP = 0.12;

export function skillMul(sk: number): number {
  return 1 + SKILL_STEP * (sk - 1);
}

/** スキルレベル sk から1つ上げるスキルの書 */
export function skillCost(sk: number): number {
  return [2, 4, 6, 10, 15, 20, 30, 40, 50][sk - 1] ?? 50;
}

// ---- 装備（鉱石で作って強化する。転生しても残る） ----

export type GearSlot = "weapon" | "armor" | "charm";
export const GEAR_SLOTS: GearSlot[] = ["weapon", "armor", "charm"];

export const GEAR_SLOT_INFO: Record<GearSlot, { name: string; icon: string; glyph: string; desc: string }> = {
  weapon: { name: "武器", icon: "⚔️", glyph: "⚔", desc: "攻撃" },
  armor: { name: "防具", icon: "🛡️", glyph: "⛨", desc: "HP・防御" },
  charm: { name: "護符", icon: "🔮", glyph: "✦", desc: "すべての能力" },
};

export interface Gear {
  id: number;
  slot: GearSlot;
  rarity: number;
  lv: number;
}

export const GEAR_MAX_LV = 10;
/** 1回作るのに要る鉱石 */
export const CRAFT_ORE = 30;
/** 作ったときのレア度の確率（★1〜★5） */
export const CRAFT_RATES = [0.5, 0.3, 0.14, 0.05, 0.01];
/** レア度ごとの +0 の効果（能力 +x）。+1 ごとに +0 の 15% ずつ伸びる */
const GEAR_BASE = [0, 0.1, 0.18, 0.3, 0.5, 0.8];

export function gearValue(g: Pick<Gear, "rarity" | "lv" | "slot">): number {
  return GEAR_BASE[g.rarity] * (1 + 0.15 * g.lv) * (g.slot === "charm" ? 0.5 : 1);
}

/** +lv から1つ上げる鉱石 */
export function gearUpCost(g: Pick<Gear, "rarity" | "lv">): number {
  return Math.ceil(10 * g.rarity * (g.lv + 1) ** 1.3);
}

/** 分解したときに戻る鉱石。作った分と強化した分の半分 */
export function gearScrap(g: Pick<Gear, "rarity" | "lv">): number {
  let n = CRAFT_ORE;
  for (let l = 0; l < g.lv; l++) n += gearUpCost({ rarity: g.rarity, lv: l });
  return Math.floor(n / 2);
}

export const gearName = (g: Pick<Gear, "rarity" | "slot">) => `${["", "粗末な", "鉄の", "銀の", "金の", "星紋の"][g.rarity]}${GEAR_SLOT_INFO[g.slot].name}`;

/** 装備・転生の強化から、能力に掛ける倍率 */
export interface Bonus {
  hp: number;
  atk: number;
  def: number;
}

export const NO_BONUS: Bonus = { hp: 1, atk: 1, def: 1 };

export function gearBonus(gears: Pick<Gear, "rarity" | "lv" | "slot">[], power = 1): Bonus {
  const b = { hp: power, atk: power, def: power };
  for (const g of gears) {
    const v = gearValue(g);
    if (g.slot === "weapon") b.atk *= 1 + v;
    else if (g.slot === "armor") {
      b.hp *= 1 + v;
      b.def *= 1 + v;
    } else {
      b.hp *= 1 + v;
      b.atk *= 1 + v;
      b.def *= 1 + v;
    }
  }
  return b;
}

/** ダンジョンのレベル k は、ステージ k×DUNGEON_STEP の強さ。そのステージを倒したことがあれば挑める */
export const DUNGEON_STEP = 10;


export interface Stats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
}

export type PassiveId = "first" | "weakhit" | "desperate" | "endure" | "drain" | "fortress" | "crit" | "swift";

export const PASSIVE_INFO: Record<PassiveId, { name: string; desc: string }> = {
  first: { name: "先手必勝", desc: "戦闘開始時にエネルギー+50" },
  weakhit: { name: "弱点特攻", desc: "弱点を突いたときのダメージ+30%" },
  desperate: { name: "背水", desc: "HPが半分以下のとき攻撃力+35%" },
  endure: { name: "不屈", desc: "倒れるダメージを1回だけHP1で耐える" },
  drain: { name: "吸命", desc: "与えたダメージの15%を回復" },
  fortress: { name: "鉄壁", desc: "防御力+25%" },
  crit: { name: "会心", desc: "会心率+20%" },
  swift: { name: "疾風", desc: "素早さ+12" },
};

export interface SkillDef {
  name: string;
  /** 倍率や効果量。役割ごとに意味が違う */
  power: number;
  extra?: "pierce" | "burn" | "teamShield" | "regen" | "defDown";
  desc: string;
}

export interface HeroDef {
  id: string;
  name: string;
  title: string;
  element: Element;
  role: Role;
  rarity: 3 | 4 | 5;
  base: Stats;
  skill: SkillDef;
  passives: PassiveId[];
  /** 肖像の紋章の種と中央の記号 */
  seed: string;
  glyph: string;
}

export interface MonsterDef {
  id: string;
  name: string;
  emoji: string;
  element: Element;
  role: Role;
  boss?: boolean;
}

export interface EnemySlot {
  monster: string;
}

export interface StageDef {
  /** ステージの番号（1から） */
  id: number;
  chapter: number;
  index: number;
  name: string;
  element: Element;
  enemies: EnemySlot[];
  /** 敵の強さの倍率（stageScale × 調整） */
  scale: number;
  /** 想定のチーム（レベルがステージの番号くらい）の戦力 */
  power: number;
  boss: boolean;
  /** 初めて倒したときの報酬 */
  firstRewards: { item: string; n: number }[];
}

/** 属性相性のダメージの倍率 */
export const ELEM = { strong: 2, weak: 0.5 };

/** 属性相性。ELEM.strong なら有利、ELEM.weak なら不利。光と闇はお互いに ELEM.strong */
export function elemMul(att: Element, def: Element): number {
  const cycle: Element[] = ["fire", "wind", "earth", "water"];
  const ai = cycle.indexOf(att);
  const di = cycle.indexOf(def);
  if (ai >= 0 && di >= 0) {
    if ((ai + 1) % 4 === di) return ELEM.strong;
    if ((di + 1) % 4 === ai) return ELEM.weak;
    return 1;
  }
  if ((att === "light" && def === "dark") || (att === "dark" && def === "light")) return ELEM.strong;
  return 1;
}

/** def に強い属性 */
export function strongAgainst(def: Element): Element[] {
  const all: Element[] = ["fire", "water", "wind", "earth", "light", "dark"];
  return all.filter((a) => elemMul(a, def) > 1);
}

export const RARITY_MUL: Record<number, number> = { 3: 1, 4: 1.3, 5: 1.7 };

/** 能力値。レベル・覚醒（rank）・凸（重なり。1つにつき+10%）と、装備・転生の強化の倍率から出す */
export function heroStats(def: HeroDef, level: number, rank: number, dupes: number, bonus: Bonus = NO_BONUS): Stats {
  const m = RARITY_MUL[def.rarity] * levelMul(level) * awakenMul(rank) * (1 + DUPE_BONUS * dupes);
  const fort = def.passives.includes("fortress") ? 1.25 : 1;
  return {
    hp: Math.round(def.base.hp * m * bonus.hp),
    atk: Math.round(def.base.atk * m * bonus.atk),
    def: Math.round(def.base.def * m * fort * bonus.def),
    spd: def.base.spd + rank * 2 + (def.passives.includes("swift") ? 12 : 0),
  };
}

export function powerOf(s: Stats, rarity = 3): number {
  return Math.round((s.hp * 0.12 + s.atk * 2.2 + s.def * 1.6 + s.spd * 0.8) * (1 + (rarity - 3) * 0.06));
}

/** 役割ごとの Lv1・★3 の基本値 */
export const ROLE_BASE: Record<Role, Stats> = {
  attacker: { hp: 230, atk: 64, def: 28, spd: 104 },
  mage: { hp: 200, atk: 58, def: 24, spd: 100 },
  tank: { hp: 390, atk: 36, def: 54, spd: 92 },
  healer: { hp: 230, atk: 46, def: 32, spd: 110 },
  support: { hp: 250, atk: 46, def: 34, spd: 116 },
};

/** モンスターの能力値。scale はステージの強さの倍率 */
export function monsterStats(m: MonsterDef, scale: number): Stats {
  const base = ROLE_BASE[m.role];
  return {
    hp: Math.round(base.hp * scale * (m.boss ? 4.2 : 1)),
    atk: Math.round(base.atk * scale * (m.boss ? 1.25 : 1)),
    def: Math.round(base.def * scale),
    spd: base.spd + 4,
  };
}
