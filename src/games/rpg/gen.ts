// アルカナのキャラ・モンスター・ステージを作る。
// ステージの敵の強さは、その時点で想定する育成段階のチームに戦わせて、勝率が狙いに合うように決める
import { Rng } from "../../core/rng";
import { simulate, type CombatantInit } from "./battle";
import {
  CHAPTER_CLEAR_GEMS, FARM_PER_HOUR, ROLE_BASE, elemMul, expNeed, farmHoursPerStage, goldNeed, heroStats, monsterStats, powerOf,
  type HeroDef, type MonsterDef, type PassiveId, type Role, type SkillDef, type StageDef,
} from "./data";
import { ELEMENTS, ELEMENT_INFO, EXP_VALUE, RP, type Element } from "./items";

const ROLES: Role[] = ["attacker", "mage", "tank", "healer", "support"];

const EPITHET: Record<Element, string[]> = {
  fire: ["紅蓮の", "灼熱の", "焔の", "緋色の"],
  water: ["蒼海の", "氷晶の", "潮騒の", "水鏡の"],
  wind: ["疾風の", "翠嵐の", "天翔の", "若葉の"],
  earth: ["大地の", "琥珀の", "岩窟の", "砂塵の"],
  light: ["聖光の", "黎明の", "白翼の", "陽光の"],
  dark: ["深淵の", "月影の", "冥府の", "宵闇の"],
};
const ROLE_NOUN: Record<Role, string[]> = {
  attacker: ["剣士", "槍騎士", "狩人", "拳士"],
  mage: ["魔導士", "賢者", "星詠み", "呪術師"],
  tank: ["守護者", "重騎士", "城壁", "番人"],
  healer: ["癒し手", "巫女", "司祭", "薬師"],
  support: ["歌姫", "軍師", "踊り子", "楽士"],
};
const SKILL_HEAD: Record<Element, string> = { fire: "フレア", water: "アクア", wind: "ゲイル", earth: "ガイア", light: "ルクス", dark: "ノクス" };
const SKILL_TAIL: Record<Role, string[]> = {
  attacker: ["ブレイド", "ストライク", "スラッシュ"],
  mage: ["ノヴァ", "レイン", "バースト"],
  tank: ["ガード", "ウォール", "フォート"],
  healer: ["ヒール", "ブレス", "サンクチュア"],
  support: ["ハーモニー", "エール", "ラプソディ"],
};
const GLYPH: Record<Role, string> = { attacker: "†", mage: "✧", tank: "◆", healer: "✚", support: "♪" };
const SYL_A = ["ア", "リ", "セ", "ル", "カ", "ミ", "ノ", "エ", "ヴィ", "フィ", "シ", "ユ", "レ", "ティ", "ソ", "ク", "ジ", "オ", "ラ", "イ"];
const SYL_B = ["ル", "リ", "ナ", "ゼ", "ラ", "ン", "ス", "ロ", "ミ", "ア", "ヴ", "ディ", "シュ", "レ"];
const SYL_C = ["ア", "ス", "ン", "ル", "ナ", "ト", "ラ", "カ", "エル", "ネ", "ス", "ド", "リア", "ク"];

const POWER: Record<Role, [number, number, number]> = {
  attacker: [3.0, 3.6, 4.3],
  mage: [1.35, 1.65, 2.0],
  tank: [0.25, 0.3, 0.35],
  healer: [1.5, 1.9, 2.4],
  support: [0.2, 0.25, 0.3],
};
const EXTRA: Record<Role, SkillDef["extra"]> = { attacker: "pierce", mage: "burn", tank: "teamShield", healer: "regen", support: "defDown" };
const PASSIVE_POOL: Record<Role, PassiveId[]> = {
  attacker: ["weakhit", "crit", "desperate", "first", "drain"],
  mage: ["weakhit", "first", "crit", "swift"],
  tank: ["endure", "fortress", "drain", "first"],
  healer: ["swift", "first", "fortress", "endure"],
  support: ["swift", "first", "endure", "fortress"],
};

function skillDesc(role: Role, power: number, extra?: SkillDef["extra"]): string {
  const p = Math.round(power * 100);
  const base = {
    attacker: `HPの一番低い敵に攻撃力${p}%のダメージ`,
    mage: `敵全体に攻撃力${p}%のダメージ`,
    tank: `2ターン挑発し、自分に最大HPの${p}%のシールド`,
    healer: `味方全体を攻撃力の${p}%回復`,
    support: `味方全体の攻撃力+${p}%（2ターン）とエネルギー+15`,
  }[role];
  const ex = extra ? { pierce: "。防御を35%無視", burn: "。3ターンのやけど", teamShield: "。味方全体にもシールド", regen: "。3ターン継続回復", defDown: "。敵全体の防御-30%" }[extra] : "";
  return base + ex;
}

function makeName(rng: Rng, used: Set<string>): string {
  for (;;) {
    const n = rng.pick(SYL_A) + rng.pick(SYL_B) + (rng.chance(0.6) ? rng.pick(SYL_C) : "");
    if (!used.has(n) && n.length >= 2) {
      used.add(n);
      return n;
    }
  }
}

export function genHeroes(seed = "arcana-v1"): HeroDef[] {
  const rng = new Rng(`${seed}:heroes`);
  const used = new Set<string>();
  const heroes: HeroDef[] = [];
  const counts: Record<number, number> = { 5: 2, 4: 3, 3: 3 };
  let roleTurn = 0;
  for (const rarity of [5, 4, 3] as const) {
    for (const el of ELEMENTS) {
      for (let k = 0; k < counts[rarity]; k++) {
        const role = ROLES[roleTurn++ % ROLES.length];
        const v = () => rng.range(0.92, 1.08);
        const b = ROLE_BASE[role];
        const power = POWER[role][rarity - 3];
        const extra = rarity === 5 ? EXTRA[role] : undefined;
        const pool = rng.shuffle([...PASSIVE_POOL[role]]);
        heroes.push({
          id: `h_${el}_${rarity}_${k}`,
          name: makeName(rng, used),
          title: rng.pick(EPITHET[el]) + rng.pick(ROLE_NOUN[role]),
          element: el,
          role,
          rarity,
          base: { hp: Math.round(b.hp * v()), atk: Math.round(b.atk * v()), def: Math.round(b.def * v()), spd: b.spd + rng.int(-6, 6) },
          skill: { name: `${SKILL_HEAD[el]}・${rng.pick(SKILL_TAIL[role])}`, power, extra, desc: skillDesc(role, power, extra) },
          passives: pool.slice(0, rarity === 5 ? 2 : rarity === 4 ? 1 : 0),
          seed: `${seed}:${el}:${rarity}:${k}`,
          glyph: GLYPH[role],
        });
      }
    }
  }
  return heroes;
}

export const MONSTERS: MonsterDef[] = [
  { id: "m_fire_1", name: "サラマンダー", emoji: "🦎", element: "fire", role: "attacker" },
  { id: "m_fire_2", name: "ヘルハウンド", emoji: "🐺", element: "fire", role: "tank" },
  { id: "m_fire_3", name: "炎鬼", emoji: "👹", element: "fire", role: "mage" },
  { id: "m_fire_b", name: "紅竜", emoji: "🐉", element: "fire", role: "mage", boss: true },
  { id: "m_water_1", name: "クラーケン", emoji: "🐙", element: "water", role: "mage" },
  { id: "m_water_2", name: "シャーク", emoji: "🦈", element: "water", role: "attacker" },
  { id: "m_water_3", name: "フロッグ", emoji: "🐸", element: "water", role: "healer" },
  { id: "m_water_b", name: "リヴァイアサン", emoji: "🐋", element: "water", role: "attacker", boss: true },
  { id: "m_wind_1", name: "ホーク", emoji: "🦅", element: "wind", role: "attacker" },
  { id: "m_wind_2", name: "キラービー", emoji: "🐝", element: "wind", role: "support" },
  { id: "m_wind_3", name: "バット", emoji: "🦇", element: "wind", role: "mage" },
  { id: "m_wind_b", name: "グリフォン", emoji: "🦄", element: "wind", role: "mage", boss: true },
  { id: "m_earth_1", name: "スコーピオン", emoji: "🦂", element: "earth", role: "attacker" },
  { id: "m_earth_2", name: "ボア", emoji: "🐗", element: "earth", role: "tank" },
  { id: "m_earth_3", name: "ゴーレム", emoji: "🗿", element: "earth", role: "tank" },
  { id: "m_earth_b", name: "タイタン", emoji: "🦖", element: "earth", role: "attacker", boss: true },
  { id: "m_light_1", name: "ライオン", emoji: "🦁", element: "light", role: "attacker" },
  { id: "m_light_2", name: "聖鹿", emoji: "🦌", element: "light", role: "healer" },
  { id: "m_light_3", name: "エンジェル", emoji: "👼", element: "light", role: "support" },
  { id: "m_light_b", name: "セラフィム", emoji: "😇", element: "light", role: "mage", boss: true },
  { id: "m_dark_1", name: "スケルトン", emoji: "💀", element: "dark", role: "attacker" },
  { id: "m_dark_2", name: "ゴースト", emoji: "👻", element: "dark", role: "mage" },
  { id: "m_dark_3", name: "スパイダー", emoji: "🕷️", element: "dark", role: "support" },
  { id: "m_dark_b", name: "魔王", emoji: "😈", element: "dark", role: "attacker", boss: true },
];

export const CHAPTERS: { name: string; element: Element }[] = [
  { name: "はじまりの森", element: "wind" },
  { name: "灼けた峡谷", element: "fire" },
  { name: "沈んだ神殿", element: "water" },
  { name: "琥珀の坑道", element: "earth" },
  { name: "白亜の聖堂", element: "light" },
  { name: "月影の墓所", element: "dark" },
  { name: "嵐の尖塔", element: "wind" },
  { name: "竜の火口", element: "fire" },
  { name: "氷結の海溝", element: "water" },
  { name: "星紋の玉座", element: "dark" },
];
export const STAGES_PER_CHAPTER = 8;

/** 想定の育成段階。ステージ番号（0始まり）から、その時点のチームのレベル */
export function refLevel(i: number): number {
  return Math.min(70, Math.round(1 + i * 0.88));
}

function refRank(level: number): number {
  return Math.min(5, Math.max(0, Math.ceil((level - 20) / 10)));
}

/** 想定チームのレア度。第1章は最初にもらえる★3だけで進められる強さにする */
function refRarities(level: number): number[] {
  return level < 8 ? [3, 3, 3, 3, 3] : [5, 4, 4, 3, 3];
}

/** 想定チーム。属性は「有利・普通・不利」から選ぶ */
export function refTeam(level: number, stageEl: Element, mode: "adv" | "neutral" | "disadv"): CombatantInit[] {
  const REF_RARITIES = refRarities(level);
  const pickEl = (k: number): Element => {
    const cands = ELEMENTS.filter((e) => {
      const m = elemMul(e, stageEl);
      const back = elemMul(stageEl, e);
      if (mode === "adv") return m > 1;
      if (mode === "disadv") return back > 1 || m < 1;
      return m === 1 && back === 1;
    });
    return cands[k % cands.length] ?? stageEl;
  };
  return ROLES.map((role, k) => {
    const rarity = REF_RARITIES[k] as 3 | 4 | 5;
    const def: HeroDef = {
      id: `ref${k}`, name: `想定${k}`, title: "", element: pickEl(k), role, rarity, base: ROLE_BASE[role],
      skill: { name: "必殺", power: POWER[role][rarity - 3], extra: rarity === 5 ? EXTRA[role] : undefined, desc: "" },
      passives: [], seed: "", glyph: "",
    };
    return { key: `a${k}`, name: def.name, element: def.element, role, rarity, stats: heroStats(def, level, refRank(level), 0), skill: def.skill, passives: [], look: {} };
  });
}

export function enemyTeam(stage: Pick<StageDef, "enemies">): CombatantInit[] {
  return stage.enemies.map((s, k) => {
    const m = MONSTERS.find((x) => x.id === s.monster)!;
    const rarity = m.boss ? 5 : 3;
    return {
      key: `e${k}`, name: m.name, element: m.element, role: m.role, rarity, stats: monsterStats(m, s.level, s.mul),
      skill: { name: m.boss ? "覇王の一撃" : "必殺", power: POWER[m.role][m.boss ? 2 : 0] * (m.boss ? 0.8 : 1), extra: undefined, desc: "" },
      passives: [], look: { emoji: m.emoji, boss: m.boss },
    };
  });
}

export function winRate(allies: CombatantInit[], stage: Pick<StageDef, "enemies">, runs: number, seed: number): number {
  let w = 0;
  const enemies = enemyTeam(stage);
  for (let k = 0; k < runs; k++) if (simulate(allies, enemies, seed + k).win) w++;
  return w / runs;
}

/** 想定チーム5人を、ステージ i（0始まり）の想定レベルから次の想定レベルへ上げるのに要る経験値とゴールド */
function levelStepNeed(i: number): { exp: number; gold: number } {
  const L0 = refLevel(i);
  const L1 = refLevel(i + 1);
  let exp = 0;
  let gold = 0;
  for (let l = L0; l < Math.max(L1, L0 + 1); l++) {
    exp += expNeed(l) * 5;
    gold += goldNeed(l) * 5;
  }
  return { exp, gold };
}

/**
 * ファームの1戦ぶんの経験値（経験の雫の100単位）。このステージで止まったら、初回クリア報酬で足りない6割を farmHoursPerStage(i) 時間で稼げるようにする。
 * 想定レベルの四捨五入で隣のステージと同じレベルを目指すことがあり、そのままだと先へ進んだのに減るので、1つ前のステージを下回らないようにする
 */
function farmExpPerBattle(i: number): number {
  const raw = (levelStepNeed(i).exp * 0.6) / farmHoursPerStage(i) / FARM_PER_HOUR;
  const exp = Math.max(EXP_VALUE[RP.exp1], Math.round(raw / EXP_VALUE[RP.exp1]) * EXP_VALUE[RP.exp1]);
  return i > 0 ? Math.max(exp, farmExpPerBattle(i - 1)) : exp;
}

function stageRewards(i: number, boss: boolean, chapterEnd: boolean, el: Element) {
  // 想定レベルを1段上げるのに要る経験値とゴールドの4割を初回クリアで渡す。残りはファーム（放置）とダンジョンから
  const { exp, gold } = levelStepNeed(i);
  const first: { item: string; n: number }[] = [];
  const firstExp = exp * 0.4;
  const exp3 = Math.floor(firstExp / 2000);
  const exp2 = Math.round((firstExp - exp3 * 2000) / 500);
  if (exp3) first.push({ item: RP.exp3, n: exp3 });
  if (exp2) first.push({ item: RP.exp2, n: exp2 });
  first.push({ item: RP.gold, n: Math.round((gold * 0.6) / 100) * 100 + 500 });
  first.push({ item: "acct:gem", n: (boss ? 100 : 30) + (chapterEnd ? CHAPTER_CLEAR_GEMS : 0) });
  first.push({ item: RP.crystal(el), n: boss ? 8 : 2 });
  if (chapterEnd) first.push({ item: RP.ticket, n: 1 });
  const repeat: { item: string; n: number }[] = [{ item: RP.gold, n: Math.round((1260 + 224 * i) / FARM_PER_HOUR / 10) * 10 }];
  let left = farmExpPerBattle(i);
  for (const id of [RP.exp3, RP.exp2, RP.exp1]) {
    const n = Math.floor(left / EXP_VALUE[id]);
    if (n) repeat.push({ item: id, n });
    left -= n * EXP_VALUE[id];
  }
  return { first, repeat };
}

export interface TuneLog {
  id: number;
  mul: number;
  rates: NonNullable<StageDef["rates"]>;
}

/** 1ステージ分を作って調整する。ワーカーから呼べるよう、番号だけで作れるようにしてある */
export function genStage(i: number, runs: number, seed = "arcana-v1"): StageDef {
  const rng = new Rng(`${seed}:stage:${i}`);
  const chapter = Math.floor(i / STAGES_PER_CHAPTER);
  const index = i % STAGES_PER_CHAPTER;
  const ch = CHAPTERS[chapter];
  const boss = index === STAGES_PER_CHAPTER - 1;
  const level = refLevel(i);
  const pool = MONSTERS.filter((m) => !m.boss && m.element === ch.element);
  // 後半の章は別の属性も少し混ぜて、編成を考える余地を残す
  const mixPool = chapter >= 6 ? MONSTERS.filter((m) => !m.boss && m.element !== ch.element) : [];
  const count = boss ? 3 : Math.min(5, 3 + Math.floor(i / 10) + (index >= 5 ? 1 : 0));
  const enemies = Array.from({ length: count }, (_, k) => {
    if (boss && k === 1) return { monster: MONSTERS.find((m) => m.boss && m.element === ch.element)!.id, level, mul: 1 };
    const src = mixPool.length && rng.chance(0.25) ? mixPool : pool;
    return { monster: rng.pick(src).id, level, mul: 1 };
  });
  const stage: StageDef = {
    id: i + 1, chapter: chapter + 1, index: index + 1, name: `${ch.name} ${index + 1}`, element: ch.element, enemies, power: 0,
    boss, firstRewards: [], rewards: [], refLevel: level,
  };
  // 普通の相性の想定チームで、勝率が狙いに合う強さを二分探索で探す
  // 最初の3ステージは手持ちの★3でほぼ勝てるようにする
  const target = i < 3 ? 0.95 : boss ? 0.5 : index >= 5 ? 0.6 : 0.72;
  const neutral = refTeam(level, ch.element, "neutral");
  let lo = 0.3;
  let hi = 3;
  for (let it = 0; it < 9; it++) {
    const mid = (lo + hi) / 2;
    for (const e of stage.enemies) e.mul = mid;
    const r = winRate(neutral, stage, runs, i * 7919 + it * 101);
    if (r > target) lo = mid;
    else hi = mid;
  }
  const mul = Math.round(((lo + hi) / 2) * 1000) / 1000;
  for (const e of stage.enemies) e.mul = mul;
  const check = runs * 2;
  stage.rates = {
    adv: winRate(refTeam(level, ch.element, "adv"), stage, check, 1),
    neutral: winRate(neutral, stage, check, 2),
    disadv: winRate(refTeam(level, ch.element, "disadv"), stage, check, 3),
    over: winRate(refTeam(Math.min(80, level + 8), ch.element, "disadv"), stage, check, 4),
  };
  stage.power = neutral.reduce((a, c) => a + powerOf(c.stats, c.rarity), 0);
  const rw = stageRewards(i, boss, boss, ch.element);
  stage.firstRewards = rw.first;
  stage.rewards = rw.repeat;
  return stage;
}

export const DUNGEONS = [
  { id: "gold", name: "黄金の洞窟", icon: "🪙", element: "earth" as Element, reward: (lv: number) => [{ item: RP.gold, n: 8000 * lv * lv }] },
  { id: "exp", name: "経験の神殿", icon: "📘", element: "light" as Element, reward: (lv: number) => [{ item: RP.exp3, n: 2 + lv * 2 }, { item: RP.exp2, n: lv * 3 }] },
  { id: "crystal", name: "結晶の祭壇", icon: "💠", element: "dark" as Element, reward: (lv: number) => ELEMENTS.map((e) => ({ item: RP.crystal(e), n: lv * 2 })) },
];
export const DUNGEON_LEVELS = [10, 20, 30, 42, 55, 68];

export function genDungeonStage(kind: number, lvIdx: number, runs: number): StageDef {
  const d = DUNGEONS[kind];
  const level = DUNGEON_LEVELS[lvIdx];
  const pool = MONSTERS.filter((m) => !m.boss && m.element === d.element);
  const rng = new Rng(`dungeon:${kind}:${lvIdx}`);
  const stage: StageDef = {
    id: 1000 + kind * 10 + lvIdx, chapter: 0, index: lvIdx + 1, name: `${d.name} Lv${lvIdx + 1}`, element: d.element,
    enemies: Array.from({ length: 4 }, () => ({ monster: rng.pick(pool).id, level, mul: 1 })), power: 0, boss: false,
    firstRewards: [], rewards: d.reward(lvIdx + 1), refLevel: level,
  };
  const neutral = refTeam(level, d.element, "neutral");
  let lo = 0.3;
  let hi = 3;
  for (let it = 0; it < 8; it++) {
    const mid = (lo + hi) / 2;
    for (const e of stage.enemies) e.mul = mid;
    if (winRate(neutral, stage, runs, kind * 100 + lvIdx * 10 + it) > 0.7) lo = mid;
    else hi = mid;
  }
  for (const e of stage.enemies) e.mul = Math.round(((lo + hi) / 2) * 1000) / 1000;
  stage.power = neutral.reduce((a, c) => a + powerOf(c.stats, c.rarity), 0);
  return stage;
}

export { ELEMENT_INFO };
