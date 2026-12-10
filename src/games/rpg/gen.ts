// アルカナのキャラ・モンスター・ステージを作る。
// ステージの敵の強さは、レベルがステージの番号くらいのチームに戦わせて、勝率が狙いに合うように決める
import { Rng } from "../../core/rng";
import { simulate, type CombatantInit } from "./battle";
import {
  CHAPTER_CLEAR_GEMS, DUNGEON_STEP, ROLE_BASE, elemMul, heroStats, monsterStats, powerOf, stageScale,
  type HeroDef, type MonsterDef, type PassiveId, type Role, type SkillDef, type StageDef,
} from "./data";
import { ELEMENTS, ELEMENT_INFO, RP, type Element } from "./items";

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

/** 章の名前の後ろに付ける巡目。11章からは同じ景色を2巡目として回る */
const LAPS = ["", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"];

export function chapterOf(s: number): { n: number; name: string; element: Element } {
  const c = Math.floor((s - 1) / STAGES_PER_CHAPTER);
  const ch = CHAPTERS[c % CHAPTERS.length];
  const lap = Math.floor(c / CHAPTERS.length);
  return { n: c + 1, name: ch.name + (LAPS[lap] ?? ` ${lap + 1}`), element: ch.element };
}

export type StageKind = "early" | "normal" | "late" | "boss" | "dungeon";

/** 勝率の狙い。early は最初にもらえる★3の5人、ほかは★5・★4・★4・★3・★3 のチームで測る */
export const STAGE_TARGET: Record<StageKind, number> = { early: 0.92, normal: 0.72, late: 0.6, boss: 0.5, dungeon: 0.7 };

/** 敵の強さの調整。「種類:敵の数」ごとの倍率。生成ツールが測って rpg-stages.json に書く */
export type StageTune = Record<string, number>;

function stageKind(i: number): StageKind {
  const index = i % STAGES_PER_CHAPTER;
  if (index === STAGES_PER_CHAPTER - 1) return "boss";
  if (i < STAGES_PER_CHAPTER) return "early";
  return index >= 5 ? "late" : "normal";
}

/** ステージ s（1から）の敵の顔ぶれ。調整の倍率は掛けない */
export function stageLayout(s: number, seed = "arcana-v1"): { kind: StageKind; enemies: { monster: string }[]; element: Element } {
  const i = s - 1;
  const rng = new Rng(`${seed}:stage:${i}`);
  const c = Math.floor(i / STAGES_PER_CHAPTER);
  const index = i % STAGES_PER_CHAPTER;
  const ch = chapterOf(s);
  const kind = stageKind(i);
  const boss = kind === "boss";
  const pool = MONSTERS.filter((m) => !m.boss && m.element === ch.element);
  // 第7章からは別の属性も少し混ぜて、編成を考える余地を残す
  const mixPool = c >= 6 ? MONSTERS.filter((m) => !m.boss && m.element !== ch.element) : [];
  const count = boss ? 3 : Math.min(5, 3 + Math.floor(i / 10) + (index >= 5 ? 1 : 0));
  const enemies = Array.from({ length: count }, (_, k) => {
    if (boss && k === 1) return { monster: MONSTERS.find((m) => m.boss && m.element === ch.element)!.id };
    const src = mixPool.length && rng.chance(0.25) ? mixPool : pool;
    return { monster: rng.pick(src).id };
  });
  return { kind, enemies, element: ch.element };
}

export const tuneKey = (kind: StageKind, count: number) => `${kind}:${count}`;

/** 想定のチームの戦力。ステージ s の強さに釣り合うレベルのとき */
function refPower(s: number, kind: StageKind, el: Element): number {
  return refTeam(stageScale(s), el, "neutral", kind === "early" ? EARLY_RARITIES : REF_RARITIES).reduce((a, c) => a + powerOf(c.stats, c.rarity), 0);
}

/** ステージ s（1から）。ゲームと生成ツールの両方から呼ぶ */
export function stageAt(s: number, tune: StageTune): StageDef {
  const i = s - 1;
  const { kind, enemies, element } = stageLayout(s);
  const ch = chapterOf(s);
  const index = i % STAGES_PER_CHAPTER;
  const boss = kind === "boss";
  return {
    id: s, chapter: ch.n, index: index + 1, name: `${ch.name} ${index + 1}`, element, enemies,
    scale: stageScale(s) * (tune[tuneKey(kind, enemies.length)] ?? 1),
    power: refPower(s, kind, element),
    boss, firstRewards: firstRewards(boss, element),
  };
}

function firstRewards(boss: boolean, el: Element) {
  const r: { item: string; n: number }[] = [{ item: "acct:gem", n: boss ? 100 + CHAPTER_CLEAR_GEMS : 30 }, { item: RP.crystal(el), n: boss ? 8 : 2 }];
  if (boss) r.push({ item: RP.ticket, n: 1 }, { item: RP.book, n: 2 }, { item: RP.ore, n: 30 });
  return r;
}

const REF_RARITIES = [5, 4, 4, 3, 3];
const EARLY_RARITIES = [3, 3, 3, 3, 3];

/** 想定チーム。役割は1人ずつ、能力はレベル1の値に scale を掛けたもの。属性は「有利・普通・不利」から選ぶ */
export function refTeam(scale: number, stageEl: Element, mode: "adv" | "neutral" | "disadv", rarities = REF_RARITIES): CombatantInit[] {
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
    const rarity = rarities[k] as 3 | 4 | 5;
    const def: HeroDef = {
      id: `ref${k}`, name: `想定${k}`, title: "", element: pickEl(k), role, rarity, base: ROLE_BASE[role],
      skill: { name: "必殺", power: POWER[role][rarity - 3], extra: rarity === 5 ? EXTRA[role] : undefined, desc: "" },
      passives: [], seed: "", glyph: "",
    };
    return { key: `a${k}`, name: def.name, element: def.element, role, rarity, stats: heroStats(def, 1, 0, 0, { hp: scale, atk: scale, def: scale }), skill: def.skill, passives: [], look: {} };
  });
}

export function enemyTeam(stage: Pick<StageDef, "enemies" | "scale">): CombatantInit[] {
  return stage.enemies.map((s, k) => {
    const m = MONSTERS.find((x) => x.id === s.monster)!;
    const rarity = m.boss ? 5 : 3;
    return {
      key: `e${k}`, name: m.name, element: m.element, role: m.role, rarity, stats: monsterStats(m, stage.scale),
      skill: { name: m.boss ? "覇王の一撃" : "必殺", power: POWER[m.role][m.boss ? 2 : 0] * (m.boss ? 0.8 : 1), extra: undefined, desc: "" },
      passives: [], look: { emoji: m.emoji, boss: m.boss },
    };
  });
}

export function winRate(allies: CombatantInit[], stage: Pick<StageDef, "enemies" | "scale">, runs: number, seed: number): number {
  let w = 0;
  const enemies = enemyTeam(stage);
  for (let k = 0; k < runs; k++) if (simulate(allies, enemies, seed + k).win) w++;
  return w / runs;
}

/** 調整の対象。種類と敵の数の組ごとに、その組になるステージを最大 SAMPLES 個（章をまたいで）集める */
const SAMPLES = 10;
const TUNE_SCALE = 1000;

export function tuneTargets(): { key: string; kind: StageKind; stages: { enemies: { monster: string }[]; element: Element }[] }[] {
  const groups = new Map<string, { key: string; kind: StageKind; stages: { enemies: { monster: string }[]; element: Element }[] }>();
  for (let s = 1; s <= CHAPTERS.length * STAGES_PER_CHAPTER * 2; s++) {
    const l = stageLayout(s);
    const key = tuneKey(l.kind, l.enemies.length);
    const g = groups.get(key) ?? { key, kind: l.kind, stages: [] };
    groups.set(key, g);
    if (g.stages.length < SAMPLES) g.stages.push(l);
  }
  for (const d of DUNGEONS) {
    const key = tuneKey("dungeon", 4);
    const g = groups.get(key) ?? { key, kind: "dungeon" as StageKind, stages: [] };
    groups.set(key, g);
    for (let lv = 1; lv <= 3; lv++) g.stages.push({ enemies: dungeonLayout(DUNGEONS.indexOf(d), lv), element: d.element });
  }
  return [...groups.values()];
}

/** 1組ぶんの倍率を二分探索で決める。想定チームが普通の相性で、集めたステージの平均の勝率が狙いになる倍率 */
export function tuneOne(t: ReturnType<typeof tuneTargets>[number], runs: number): { key: string; mul: number; rate: number } {
  const rar = t.kind === "early" ? EARLY_RARITIES : REF_RARITIES;
  const rate = (mul: number, seed: number) =>
    t.stages.reduce((a, st, k) => a + winRate(refTeam(TUNE_SCALE, st.element, "neutral", rar), { enemies: st.enemies, scale: TUNE_SCALE * mul }, runs, seed + k * 977), 0) / t.stages.length;
  let lo = 0.2;
  let hi = 4;
  for (let it = 0; it < 12; it++) {
    const mid = (lo + hi) / 2;
    if (rate(mid, it * 101) > STAGE_TARGET[t.kind]) lo = mid;
    else hi = mid;
  }
  const mul = Math.round(((lo + hi) / 2) * 1000) / 1000;
  return { key: t.key, mul, rate: rate(mul, 99991) };
}

// ---- ダンジョン ----

export interface DungeonDef {
  id: string;
  name: string;
  icon: string;
  element: Element;
  /** 手に入るものと、その使い道 */
  desc: string;
  reward: (lv: number) => { item: string; n: number }[];
}

export const DUNGEONS: DungeonDef[] = [
  { id: "crystal", name: "結晶の祭壇", icon: "💠", element: "dark", desc: "6属性の結晶。キャラの覚醒に使う", reward: (lv) => ELEMENTS.map((e) => ({ item: RP.crystal(e), n: lv + 1 })) },
  { id: "book", name: "知恵の書庫", icon: "📘", element: "light", desc: "スキルの書。必殺技のレベル上げに使う", reward: (lv) => [{ item: RP.book, n: 1 + lv }] },
  { id: "ore", name: "鉱石の坑道", icon: "⛏️", element: "earth", desc: "鉱石。装備を作る・強化するのに使う", reward: (lv) => [{ item: RP.ore, n: 20 + 15 * lv }] },
];

function dungeonLayout(kind: number, lv: number): { monster: string }[] {
  const d = DUNGEONS[kind];
  const pool = MONSTERS.filter((m) => !m.boss && m.element === d.element);
  const rng = new Rng(`dungeon:${kind}:${lv}`);
  return Array.from({ length: 4 }, () => ({ monster: rng.pick(pool).id }));
}

/** ダンジョンのレベル lv（1から）。ステージ lv×DUNGEON_STEP の強さ */
export function dungeonStage(kind: number, lv: number, tune: StageTune): StageDef {
  const d = DUNGEONS[kind];
  const s = lv * DUNGEON_STEP;
  return {
    id: 100000 + kind * 1000 + lv, chapter: 0, index: lv, name: `${d.name} Lv${lv}`, element: d.element,
    enemies: dungeonLayout(kind, lv), scale: stageScale(s) * (tune[tuneKey("dungeon", 4)] ?? 1), power: refPower(s, "dungeon", d.element),
    boss: false, firstRewards: [],
  };
}

export { ELEMENT_INFO };
