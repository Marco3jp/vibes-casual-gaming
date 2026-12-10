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
export const DUPE_BONUS = 0.06;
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
  { id: "exp3", reward: { item: "rpg:exp3", n: 5 }, cost: 12, limit: 10 },
  { id: "sweep", reward: { item: "rpg:sweep", n: 10 }, cost: 8, limit: 5 },
];

/** ダンジョンに挑める回数（1日）。負けたときは減らない */
export const DUNGEON_PER_DAY = 3;

/** 章の最後（ボス）の面を初めて倒したときに足すジェム */
export const CHAPTER_CLEAR_GEMS = 120;

/** 放置報酬は、ファーム中のステージの報酬（StageDef.rewards）を1時間にこの回数ぶん */
export const FARM_PER_HOUR = 6;
/** 放置報酬のジェム。1時間あたり */
export const FARM_GEMS_PER_HOUR = 2.5;
/** 掃討チケット1枚で受け取るファームの時間 */
export const SWEEP_FARM_MIN = 10;
/** 放置報酬を貯められる時間（VIP で伸びる） */
export const IDLE_CAP_H = 12;

/**
 * ステージ i（0始まり）まで進んで次で止まったとき、ファームだけで想定チームを次の想定レベルへ上げるのにかかる時間。
 * 初回クリア報酬で足りない6割ぶんを、この時間で稼げるようにファームの経験値を決める
 */
export function farmHoursPerStage(i: number): number {
  return 0.5 + 0.08 * i;
}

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
  level: number;
  /** 調整で決めた倍率 */
  mul: number;
}

export interface StageDef {
  id: number;
  chapter: number;
  index: number;
  name: string;
  element: Element;
  enemies: EnemySlot[];
  power: number;
  boss: boolean;
  firstRewards: { item: string; n: number }[];
  /** ファームの1戦ぶん。放置報酬は1時間に FARM_PER_HOUR 戦ぶん */
  rewards: { item: string; n: number }[];
  /** 生成時に測った、想定の育成段階のチームでの勝率 */
  rates?: { adv: number; neutral: number; disadv: number; over: number };
  refLevel: number;
}

/** 属性相性。1.3 なら有利、0.85 なら不利。光と闇はお互いに 1.3 */
export function elemMul(att: Element, def: Element): number {
  const cycle: Element[] = ["fire", "wind", "earth", "water"];
  const ai = cycle.indexOf(att);
  const di = cycle.indexOf(def);
  if (ai >= 0 && di >= 0) {
    if ((ai + 1) % 4 === di) return 1.3;
    if ((di + 1) % 4 === ai) return 0.85;
    return 1;
  }
  if ((att === "light" && def === "dark") || (att === "dark" && def === "light")) return 1.3;
  return 1;
}

/** def に強い属性 */
export function strongAgainst(def: Element): Element[] {
  const all: Element[] = ["fire", "water", "wind", "earth", "light", "dark"];
  return all.filter((a) => elemMul(a, def) > 1);
}

export const RARITY_MUL: Record<number, number> = { 3: 1, 4: 1.17, 5: 1.36 };

export function levelCap(rank: number): number {
  return 20 + rank * 10;
}

export const MAX_RANK = 5;

export function expNeed(level: number): number {
  return Math.round(60 * Math.pow(level, 1.45));
}

export function goldNeed(level: number): number {
  return level * 45;
}

export function rankCost(rank: number, element: Element): { item: string; n: number }[] {
  return [
    { item: `rpg:crys_${element}`, n: [5, 12, 25, 45, 80][rank] ?? 80 },
    { item: "rpg:gold", n: [5000, 15000, 40000, 90000, 180000][rank] ?? 180000 },
  ];
}

export interface Unit {
  stats: Stats;
  level: number;
}

/** 育成段階からの能力値。凸（重なり）は1つにつき+6% */
export function heroStats(def: HeroDef, level: number, rank: number, dupes: number): Stats {
  const grow = 1 + 0.05 * (level - 1);
  const r = 1 + 0.05 * rank;
  const d = 1 + DUPE_BONUS * dupes;
  const m = RARITY_MUL[def.rarity] * grow * r * d;
  const fort = def.passives.includes("fortress") ? 1.25 : 1;
  return {
    hp: Math.round(def.base.hp * m),
    atk: Math.round(def.base.atk * m),
    def: Math.round(def.base.def * m * fort),
    spd: def.base.spd + rank * 2 + (def.passives.includes("swift") ? 12 : 0),
  };
}

export function powerOf(s: Stats, rarity = 3): number {
  return Math.round((s.hp * 0.12 + s.atk * 2.2 + s.def * 1.6 + s.spd * 0.8) * (1 + (rarity - 3) * 0.06));
}

/** 役割ごとの Lv1・★3 の基本値 */
export const ROLE_BASE: Record<Role, Stats> = {
  attacker: { hp: 520, atk: 64, def: 28, spd: 104 },
  mage: { hp: 450, atk: 58, def: 24, spd: 100 },
  tank: { hp: 860, atk: 36, def: 54, spd: 92 },
  healer: { hp: 520, atk: 46, def: 32, spd: 110 },
  support: { hp: 560, atk: 46, def: 34, spd: 116 },
};

/** モンスターのレベルからの能力値。mul はステージの調整で決まる */
export function monsterStats(m: MonsterDef, level: number, mul: number): Stats {
  const base = ROLE_BASE[m.role];
  const g = (1 + 0.05 * (level - 1)) * mul * (m.boss ? 1 : 1);
  return {
    hp: Math.round(base.hp * g * (m.boss ? 4.2 : 1)),
    atk: Math.round(base.atk * g * (m.boss ? 1.25 : 1)),
    def: Math.round(base.def * g),
    spd: base.spd + Math.floor(level / 4),
  };
}
