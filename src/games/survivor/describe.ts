// レベルアップの選択肢に出す説明。いまの能力値（パッシブ・永続強化・キャラ）を掛けた実際の数字で書く
import { DTYPE_NAME, WEAPONS, WEAPON_MAX, evoPassive, evoWeapon, masteryMul, type WeaponLv } from "./data";
import type { Choice, World } from "./sim";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const n0 = (x: number) => String(Math.round(x));
const sec = (x: number) => `${Math.round(x * 100) / 100}秒`;

/** 基礎値と倍率を並べる。倍率が等倍なら最終値だけ */
function scaled(final: number, base: number, label: string, mul: number): string {
  if (Math.abs(mul - 1) < 0.005) return n0(final);
  return `${n0(final)}（基礎${n0(base)} × ${label}${pct(mul)}）`;
}

function baseStat(id: string, lv: number, evo: boolean): WeaponLv {
  const def = WEAPONS.find((d) => d.id === id)!;
  const s = { ...def.levels[Math.min(lv, WEAPON_MAX) - 1] };
  if (evo && def.evo) {
    for (const [k, m] of Object.entries(def.evo.mul)) s[k as keyof WeaponLv] *= m!;
    s.count = Math.round(s.count);
  }
  return s;
}

function weaponText(w: World, id: string, s: WeaponLv, b: WeaponLv): string {
  const dmg = `${scaled(s.dmg, b.dmg, "攻撃力", w.dmgMul() * masteryMul(w.mastery(id)))}ダメージ`;
  const cd = sec(s.cd);
  const r = n0(s.area);
  switch (id) {
    case "bolt":
      return `近くの敵へ光弾を${s.count}発撃つ。1発${dmg}、${s.pierce}体まで貫通。${cd}ごと`;
    case "orbit":
      return `半径${r}を${s.count}枚の刃が回る。触れた敵に${dmg}（同じ敵には${cd}ごと）`;
    case "aura":
      return `半径${r}の敵に${cd}ごとに${dmg}。触れた敵の移動速度-20%`;
    case "laser":
      return `近くの敵の方向へ、長さ${n0(s.speed)}・太さ${r}の貫通ビームを${s.count}本。${dmg}。${cd}ごと`;
    case "chain":
      return `稲妻が敵から敵へ${s.pierce}回跳ねる${s.count > 1 ? `（${s.count}本）` : ""}。1回${dmg}、跳ねる距離${r}。${cd}ごと`;
    case "missile":
      return `敵を追うミサイルを${s.count}発。爆発で半径${r}に${dmg}。${cd}ごと`;
    case "nova":
      return `半径${r}に冷気を放ち${dmg}。敵の移動速度-55%（${sec(s.duration)}）。${cd}ごと`;
    case "boomerang":
      return `前へ${s.count}本投げて戻ってくる。当たった敵すべてに${dmg}。${cd}ごと`;
  }
  return "";
}

const DIFF_KEYS: { k: keyof WeaponLv; label: string; fmt: (x: number) => string }[] = [
  { k: "dmg", label: "ダメージ", fmt: n0 },
  { k: "cd", label: "間隔", fmt: sec },
  { k: "count", label: "数", fmt: n0 },
  { k: "area", label: "範囲", fmt: n0 },
  { k: "pierce", label: "貫通", fmt: n0 },
];

function diff(a: WeaponLv, b: WeaponLv): string {
  return DIFF_KEYS.filter(({ k, fmt }) => fmt(a[k]) !== fmt(b[k]))
    .map(({ k, label, fmt }) => `${label} ${fmt(a[k])}→${fmt(b[k])}`)
    .join("・");
}

const PASSIVE_STAT: Record<string, { label: string; value: (w: World, lv: number) => string }> = {
  might: { label: "攻撃力", value: (w) => pct(w.dmgMul()) },
  haste: { label: "攻撃間隔", value: (w) => pct(w.cdMul()) },
  area: { label: "範囲", value: (w) => pct(w.areaMul()) },
  swift: { label: "移動速度", value: (w) => n0(w.speed()) },
  vigor: { label: "最大HP", value: (w, lv) => n0(w.maxHp + w.pe("vigor", lv) - w.pe("vigor")) },
  magnet: { label: "拾う範囲", value: (w) => n0(w.pickupR()) },
  multi: { label: "弾・ミサイル・ブーメラン・稲妻の数", value: (w, lv) => `+${w.pe("multi", lv)}` },
  regen: { label: "毎秒の回復", value: (w, lv) => `${w.pe("regen", lv)}` },
};

/** パッシブがレベル lv のときの値。World の能力値の計算をそのまま使うため、一時的にレベルを差し替えて測る */
function passiveValue(w: World, id: string, lv: number): string {
  const was = w.passives[id];
  const stat = PASSIVE_STAT[id];
  if (id !== "vigor") w.passives[id] = lv;
  const v = stat.value(w, lv);
  if (was === undefined) delete w.passives[id];
  else w.passives[id] = was;
  return v;
}

export interface ChoiceText {
  /** 攻撃の種類（武器だけ）。敵の弱点と見比べる */
  dtype?: string;
  main: string;
  /** 強化で変わる数字 */
  change?: string;
  /** 進化の組み合わせ。ready は相方がもうそろっているか */
  syn?: { text: string; ready: boolean };
}

/** 武器とパッシブのどちらの選択肢にも、進化の相方を書く */
function synergy(w: World, c: Choice): ChoiceText["syn"] {
  if (c.kind === "weapon") {
    const def = WEAPONS.find((d) => d.id === c.id)!;
    const p = evoPassive(c.id);
    if (!def.evo || !p) return undefined;
    const has = (w.passives[p.id] ?? 0) > 0;
    return { text: `Lv${WEAPON_MAX}＋${p.icon}${p.name}で「${def.evo.name}」に進化${has ? "（パッシブあり）" : ""}`, ready: has };
  }
  if (c.kind === "passive") {
    const def = evoWeapon(c.id);
    if (!def?.evo) return undefined;
    const owned = w.weapons.find((x) => x.id === def.id);
    const inLoadout = !w.cfg.loadout || w.cfg.loadout.weapons.includes(def.id);
    if (!owned && !inLoadout) return undefined;
    return { text: `${def.name}を「${def.evo.name}」に進化させる${owned ? `（いまLv${owned.lv}/${WEAPON_MAX}）` : ""}`, ready: !!owned };
  }
  return undefined;
}

export function describeChoice(w: World, c: Choice): ChoiceText {
  if (c.kind === "weapon" || c.kind === "evo") {
    const def = WEAPONS.find((d) => d.id === c.id)!;
    const owned = w.weapons.find((x) => x.id === c.id);
    const evo = c.kind === "evo";
    const lv = evo ? 7 : c.lv;
    const next = w.stat({ id: c.id, lv, cdT: 0, evo });
    const main = weaponText(w, c.id, next, baseStat(c.id, lv, evo));
    const change = owned ? diff(w.stat(owned), next) : undefined;
    return { dtype: DTYPE_NAME[def.dtype], main: evo ? `${def.evo!.desc}。${main}` : main, change, syn: evo ? undefined : synergy(w, c) };
  }
  if (c.kind === "passive") {
    const stat = PASSIVE_STAT[c.id];
    const syn = synergy(w, c);
    if (!stat) return { main: c.desc, syn };
    const before = passiveValue(w, c.id, c.lv - 1);
    const after = passiveValue(w, c.id, c.lv);
    return { main: c.desc, change: before === after ? undefined : `${stat.label} ${before}→${after}`, syn };
  }
  return { main: c.desc };
}
