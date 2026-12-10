// サバイバーの武器・強化・敵・キャラ・永続強化の表
export type DType = "proj" | "area" | "beam" | "chain";

export const DTYPE_NAME: Record<DType, string> = { proj: "弾", area: "範囲", beam: "ビーム", chain: "連鎖" };

export interface WeaponLv {
  dmg: number;
  cd: number;
  count: number;
  area: number;
  speed: number;
  pierce: number;
  duration: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  hue: number;
  dtype: DType;
  desc: string;
  levels: WeaponLv[];
  evo?: { passive: string; name: string; desc: string; mul: Partial<Record<keyof WeaponLv, number>> };
}

/** lv1 と lv7 の間を補間する。count は区切りの良いところで増やす */
function lerpLevels(a: WeaponLv, b: WeaponLv, countSteps: number[] = []): WeaponLv[] {
  return Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    const L = (k: keyof WeaponLv) => a[k] + (b[k] - a[k]) * t;
    return {
      dmg: Math.round(L("dmg")),
      cd: Math.round(L("cd") * 100) / 100,
      count: a.count + countSteps.filter((s) => s <= i + 1).length,
      area: Math.round(L("area")),
      speed: Math.round(L("speed")),
      pierce: Math.round(L("pierce")),
      duration: Math.round(L("duration") * 100) / 100,
    };
  });
}

export const WEAPONS: WeaponDef[] = [
  {
    id: "bolt", name: "マジックボルト", hue: 195, dtype: "proj", desc: "近くの敵へ光弾を撃つ",
    levels: lerpLevels({ dmg: 13, cd: 0.85, count: 1, area: 6, speed: 520, pierce: 1, duration: 1.2 }, { dmg: 34, cd: 0.5, count: 1, area: 8, speed: 620, pierce: 3, duration: 1.2 }, [3, 5, 7]),
    evo: { passive: "haste", name: "ボルトストーム", desc: "弾数+3、間隔半分", mul: { count: 1.8, cd: 0.5, dmg: 1.2 } },
  },
  {
    id: "orbit", name: "オービット", hue: 280, dtype: "area", desc: "まわりを回る刃。近づく敵を切る",
    levels: lerpLevels({ dmg: 13, cd: 0.45, count: 2, area: 62, speed: 3.2, pierce: 99, duration: 0 }, { dmg: 32, cd: 0.35, count: 2, area: 88, speed: 4.2, pierce: 99, duration: 0 }, [2, 4, 6, 7]),
    evo: { passive: "vigor", name: "ギャラクシー", desc: "刃が倍に、範囲と威力アップ", mul: { count: 1.6, dmg: 1.6, area: 1.3 } },
  },
  {
    id: "aura", name: "フレアオーラ", hue: 20, dtype: "area", desc: "自分のまわりを焼き続ける。触れた敵は少し遅くなる",
    levels: lerpLevels({ dmg: 8, cd: 0.5, count: 1, area: 62, speed: 0, pierce: 99, duration: 0 }, { dmg: 22, cd: 0.4, count: 1, area: 112, speed: 0, pierce: 99, duration: 0 }),
    evo: { passive: "area", name: "ソーラーフレア", desc: "範囲1.5倍、威力2倍", mul: { area: 1.5, dmg: 2 } },
  },
  {
    id: "laser", name: "プリズムレーザー", hue: 320, dtype: "beam", desc: "進む向きに貫通するビームを撃つ",
    levels: lerpLevels({ dmg: 22, cd: 2.0, count: 1, area: 10, speed: 420, pierce: 99, duration: 0.25 }, { dmg: 56, cd: 1.2, count: 1, area: 22, speed: 520, pierce: 99, duration: 0.3 }, [5]),
    evo: { passive: "might", name: "ハイパーレーザー", desc: "3方向に太いビーム、威力2倍", mul: { count: 1.5, dmg: 2, area: 1.6 } },
  },
  {
    id: "chain", name: "チェインボルト", hue: 55, dtype: "chain", desc: "稲妻が敵から敵へ跳ねる。群れに強い",
    levels: lerpLevels({ dmg: 14, cd: 1.5, count: 1, area: 140, speed: 0, pierce: 3, duration: 0 }, { dmg: 36, cd: 0.9, count: 1, area: 170, speed: 0, pierce: 8, duration: 0 }, [6]),
    evo: { passive: "multi", name: "サンダーストーム", desc: "跳ねる回数2倍、威力1.5倍", mul: { pierce: 2, dmg: 1.5, count: 1.5 } },
  },
  {
    id: "missile", name: "ホーミングミサイル", hue: 0, dtype: "area", desc: "敵を追いかけて爆発する",
    levels: lerpLevels({ dmg: 26, cd: 2.4, count: 1, area: 44, speed: 260, pierce: 1, duration: 3 }, { dmg: 58, cd: 1.5, count: 1, area: 70, speed: 320, pierce: 1, duration: 3 }, [4, 7]),
    evo: { passive: "magnet", name: "メテオスウォーム", desc: "ミサイル倍増、爆発範囲アップ", mul: { count: 2, area: 1.4 } },
  },
  {
    id: "nova", name: "フロストノヴァ", hue: 190, dtype: "area", desc: "周囲に冷気を放ち、敵を大きく遅くする",
    levels: lerpLevels({ dmg: 16, cd: 4, count: 1, area: 120, speed: 0, pierce: 99, duration: 2 }, { dmg: 40, cd: 2.6, count: 1, area: 190, speed: 0, pierce: 99, duration: 3 }),
  },
  {
    id: "boomerang", name: "ブーメラン", hue: 100, dtype: "proj", desc: "前に投げて戻ってくる。何体でも貫通",
    levels: lerpLevels({ dmg: 16, cd: 1.6, count: 1, area: 12, speed: 380, pierce: 99, duration: 1.4 }, { dmg: 40, cd: 1.1, count: 1, area: 16, speed: 440, pierce: 99, duration: 1.4 }, [4, 7]),
  },
];

export interface PassiveDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  max: number;
}

export const PASSIVES: PassiveDef[] = [
  { id: "might", name: "パワー", icon: "💪", desc: "与えるダメージ+10%", max: 5 },
  { id: "haste", name: "ヘイスト", icon: "⏱️", desc: "攻撃の間隔-8%", max: 5 },
  { id: "area", name: "エリア", icon: "⭕", desc: "攻撃範囲+10%", max: 5 },
  { id: "swift", name: "スピード", icon: "👟", desc: "移動速度+8%", max: 5 },
  { id: "vigor", name: "バイタル", icon: "❤️", desc: "最大HP+20", max: 5 },
  { id: "magnet", name: "マグネット", icon: "🧲", desc: "経験値を引き寄せる範囲+30%", max: 5 },
  { id: "multi", name: "マルチ", icon: "✳️", desc: "2レベルごとに弾数+1", max: 4 },
  { id: "regen", name: "リジェネ", icon: "💚", desc: "毎秒HP+0.5回復", max: 5 },
];

export type Trait = "none" | "armor" | "ghost" | "split" | "shooter" | "dasher" | "swarm";

export interface EnemyDef {
  id: string;
  name: string;
  shape: "tri" | "sq" | "pent" | "hex" | "circle" | "star" | "diamond" | "dot";
  hue: number;
  hp: number;
  speed: number;
  dmg: number;
  r: number;
  xp: number;
  trait: Trait;
  /** 攻撃の種類ごとのダメージ倍率。書いていなければ 1 */
  resist: Partial<Record<DType, number>>;
  hint: string;
}

export const ENEMIES: EnemyDef[] = [
  { id: "drone", name: "ドローン", shape: "tri", hue: 120, hp: 9, speed: 72, dmg: 6, r: 9, xp: 1, trait: "none", resist: {}, hint: "弱いが数が多い" },
  { id: "grunt", name: "グラント", shape: "sq", hue: 200, hp: 22, speed: 52, dmg: 8, r: 11, xp: 2, trait: "none", resist: {}, hint: "標準的な敵" },
  { id: "swarm", name: "スウォーム", shape: "dot", hue: 60, hp: 5, speed: 115, dmg: 4, r: 6, xp: 1, trait: "swarm", resist: { proj: 0.8, chain: 1.6, area: 1.3 }, hint: "素早い群れ。連鎖と範囲が有利" },
  { id: "tank", name: "アーマー", shape: "hex", hue: 30, hp: 95, speed: 34, dmg: 14, r: 16, xp: 6, trait: "armor", resist: { proj: 0.28, beam: 0.7, area: 1.5, chain: 0.9 }, hint: "装甲で弾をはじく。範囲攻撃が有利" },
  { id: "ghost", name: "ファントム", shape: "circle", hue: 270, hp: 36, speed: 62, dmg: 10, r: 12, xp: 4, trait: "ghost", resist: { area: 0.35, proj: 0.75, beam: 1.8, chain: 1.6 }, hint: "範囲攻撃をすり抜ける。ビームと連鎖が有利" },
  { id: "splitter", name: "スプリッター", shape: "pent", hue: 330, hp: 40, speed: 46, dmg: 9, r: 14, xp: 3, trait: "split", resist: {}, hint: "倒すと2体に分かれる" },
  { id: "shooter", name: "シューター", shape: "diamond", hue: 0, hp: 30, speed: 55, dmg: 8, r: 11, xp: 4, trait: "shooter", resist: { beam: 1.3 }, hint: "離れて弾を撃ってくる" },
  { id: "dasher", name: "ダッシャー", shape: "star", hue: 300, hp: 46, speed: 50, dmg: 12, r: 12, xp: 4, trait: "dasher", resist: { chain: 1.3 }, hint: "ときどき突進してくる" },
];

export const BOSS_BASE = { speed: 42, dmg: 22, r: 34, xp: 60 };

export interface CharDef {
  id: string;
  name: string;
  weapon: string;
  hue: number;
  shape: "tri" | "circle" | "star" | "diamond" | "hex";
  bonus: { hp?: number; dmg?: number; area?: number; speed?: number; cd?: number };
  bonusText: string;
  cost: number;
}

export const CHARS: CharDef[] = [
  { id: "nova", name: "ノヴァ", weapon: "bolt", hue: 195, shape: "tri", bonus: {}, bonusText: "クセのない万能型", cost: 0 },
  { id: "orbita", name: "オルビタ", weapon: "orbit", hue: 280, shape: "circle", bonus: { hp: 30 }, bonusText: "最大HP+30", cost: 3000 },
  { id: "flare", name: "フレア", weapon: "aura", hue: 20, shape: "hex", bonus: { area: 0.15 }, bonusText: "攻撃範囲+15%", cost: 6000 },
  { id: "volt", name: "ヴォルト", weapon: "chain", hue: 55, shape: "star", bonus: { speed: 0.12 }, bonusText: "移動速度+12%", cost: 9000 },
  { id: "ray", name: "レイ", weapon: "laser", hue: 320, shape: "diamond", bonus: { dmg: 0.15 }, bonusText: "与えるダメージ+15%", cost: 14000 },
];

export interface MetaDef {
  id: string;
  name: string;
  icon: string;
  max: number;
  base: number;
  growth: number;
  text: (lv: number) => string;
}

export const META: MetaDef[] = [
  { id: "power", name: "攻撃力", icon: "⚔️", max: 10, base: 150, growth: 1.45, text: (l) => `ダメージ+${l * 8}%` },
  { id: "hp", name: "最大HP", icon: "❤️", max: 10, base: 120, growth: 1.42, text: (l) => `HP+${l * 15}` },
  { id: "armor", name: "装甲", icon: "🛡️", max: 5, base: 300, growth: 1.7, text: (l) => `受けるダメージ-${l}` },
  { id: "haste", name: "連射", icon: "⏱️", max: 5, base: 300, growth: 1.7, text: (l) => `攻撃間隔-${l * 4}%` },
  { id: "speed", name: "移動", icon: "👟", max: 5, base: 200, growth: 1.6, text: (l) => `移動速度+${l * 5}%` },
  { id: "magnet", name: "吸引", icon: "🧲", max: 5, base: 150, growth: 1.6, text: (l) => `吸引範囲+${l * 20}%` },
  { id: "growth", name: "成長", icon: "📈", max: 5, base: 250, growth: 1.7, text: (l) => `経験値+${l * 8}%` },
  { id: "greed", name: "強欲", icon: "🪙", max: 5, base: 250, growth: 1.7, text: (l) => `コイン+${l * 12}%` },
  { id: "revival", name: "復活", icon: "💠", max: 1, base: 6000, growth: 1, text: (l) => (l ? "1回だけ自動で復活" : "自動で1回復活") },
  { id: "reroll", name: "引き直し", icon: "🎲", max: 4, base: 400, growth: 1.9, text: (l) => `無料の引き直し ${FREE_REROLLS + l}回／1プレイ` },
];

/** 永続強化なしで、1回のプレイで無料で引き直せる回数 */
export const FREE_REROLLS = 1;

/** 1度クリアしたステージで選べるハードモード。敵の HP・与えるダメージとコインの倍率 */
export const HARD = { hp: 2.2, dmg: 1.5, coins: 3 };
/** 倒れたときにジェムで復活する値段。2回目は2倍、3回目は3倍 */
export const REVIVE_GEMS = 50;
/** 結果の画面で、受け取ったコインをもう1回ぶん受け取る値段 */
export const DOUBLE_COIN_GEMS = 30;
/** ステージの初回クリアのジェム。ふつうとハードで別に1回ずつ */
export const CLEAR_GEMS = { normal: 50, hard: 100 };
/** 3・6・8面の初回クリアで足すジェム。ふつうとハードで別に1回ずつ */
export const MILESTONE_GEMS: Record<number, number> = { 3: 60, 6: 120, 8: 300 };
export const MILESTONE_GEMS_HARD: Record<number, number> = { 3: 180, 6: 300, 8: 600 };

/** 1プレイで受け取るネオンコイン。拾ったコイン・撃破数・生き残った秒数から決まる。greed は永続強化「強欲」と VIP の倍率 */
export function runCoins(r: { coins: number; kills: number; time: number; clear: boolean; hard: boolean; stageId: number }, greed: number): number {
  const mult = (r.hard ? HARD.coins : 1) * (r.clear ? 1.5 : 1);
  return Math.round((r.coins + r.kills * 0.6 + r.time * 0.8) * greed * mult * (1 + r.stageId * 0.15));
}

export function metaCost(m: MetaDef, lv: number): number {
  return Math.round((m.base * Math.pow(m.growth, lv)) / 10) * 10;
}

export interface StageWave {
  t0: number;
  t1: number;
  /** 敵の種類ごとの毎秒の出現数 */
  rates: Record<string, number>;
}

export interface SurvivorStage {
  id: number;
  name: string;
  hue: number;
  hpMul: number;
  /** 1分ごとに敵の HP が何割増えるか。後半のステージほど大きい */
  hpGrowth: number;
  dmgMul: number;
  bossAt: number;
  bossHp: number;
  boss: { name: string; hue: number; shape: number; resist: Partial<Record<DType, number>>; pattern: "ring" | "spiral" | "burst" };
  waves: StageWave[];
  /** 出現の多い敵。ステージ選択で弱点の案内に使う */
  featured: string[];
  /** バランス確認でのクリア率（永続強化の段階ごと） */
  botRate?: Record<string, number>;
}
