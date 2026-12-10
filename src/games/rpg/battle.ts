// オート戦闘。素早さでたまるゲージ順に動き、エネルギーが100たまったら必殺技を撃つ。
// DOM を使わないので、生成ツールのステージ調整でも同じものを回す
import { Rng } from "../../core/rng";
import { elemMul, type PassiveId, type Role, type SkillDef, type Stats } from "./data";
import type { Element } from "./items";

/** 戦闘の決まり。攻略wikiの「戦闘の仕組み」もここから読む */
export const BATTLE = {
  /** 必殺技に要るエネルギー */
  energyFull: 100,
  /** ふつうの攻撃1回で増えるエネルギー */
  energyAct: 25,
  /** 攻撃を受けたときに増えるエネルギー */
  energyHit: 10,
  critRate: 0.08,
  critMul: 1.5,
  /** ダメージのぶれ（±） */
  spread: 0.05,
  /** 防御無視（★5アタッカーの必殺技）で残る防御の割合 */
  pierceDef: 0.65,
  /** 防御ダウンの重ねがけの上限 */
  defDownCap: 0.6,
  /** この行動数で決着しなければ負け */
  maxActions: 240,
};

export interface CombatantInit {
  key: string;
  name: string;
  element: Element;
  role: Role;
  rarity: number;
  stats: Stats;
  skill: SkillDef;
  passives: PassiveId[];
  look: { emoji?: string; heroId?: string; boss?: boolean };
}

interface Buff {
  kind: "atk" | "spd" | "defDown" | "taunt" | "burn" | "regen";
  value: number;
  turns: number;
}

export interface Combatant extends CombatantInit {
  side: "ally" | "enemy";
  idx: number;
  hp: number;
  energy: number;
  shield: number;
  gauge: number;
  buffs: Buff[];
  alive: boolean;
  endured: boolean;
}

export interface Hit {
  target: string;
  dmg?: number;
  heal?: number;
  shield?: number;
  crit?: boolean;
  eff?: number;
  kill?: boolean;
  endure?: boolean;
}

export type BattleEvent =
  | { t: "act"; actor: string; ult: boolean; name: string; hits: Hit[]; note?: string }
  | { t: "tick"; target: string; dmg?: number; heal?: number; kind: "burn" | "regen"; kill?: boolean }
  | { t: "end"; win: boolean };

export interface BattleResult {
  win: boolean;
  events: BattleEvent[];
  actions: number;
  deaths: number;
  init: { allies: Combatant[]; enemies: Combatant[] };
}

function make(c: CombatantInit, side: "ally" | "enemy", idx: number): Combatant {
  return {
    ...c,
    side,
    idx,
    hp: c.stats.hp,
    energy: c.passives.includes("first") ? BATTLE.energyFull / 2 : 0,
    shield: 0,
    gauge: 0,
    buffs: [],
    alive: true,
    endured: false,
  };
}

const sum = (c: Combatant, k: Buff["kind"]) => c.buffs.filter((b) => b.kind === k).reduce((a, b) => a + b.value, 0);

export function simulate(allyInit: CombatantInit[], enemyInit: CombatantInit[], seed: number, maxActions = BATTLE.maxActions): BattleResult {
  const rng = new Rng(seed);
  const allies = allyInit.map((c, i) => make(c, "ally", i));
  const enemies = enemyInit.map((c, i) => make(c, "enemy", i));
  const all = [...allies, ...enemies];
  const snapshot = { allies: allies.map((c) => ({ ...c, buffs: [] })), enemies: enemies.map((c) => ({ ...c, buffs: [] })) };
  const events: BattleEvent[] = [];
  const foes = (c: Combatant) => (c.side === "ally" ? enemies : allies).filter((x) => x.alive);
  const friends = (c: Combatant) => (c.side === "ally" ? allies : enemies).filter((x) => x.alive);
  const spd = (c: Combatant) => Math.max(30, c.stats.spd + sum(c, "spd"));
  const atkOf = (c: Combatant) => c.stats.atk * (1 + sum(c, "atk")) * (c.passives.includes("desperate") && c.hp < c.stats.hp / 2 ? 1.35 : 1);
  let actions = 0;

  const pickTarget = (c: Combatant): Combatant => {
    const list = foes(c);
    const taunt = list.find((x) => x.buffs.some((b) => b.kind === "taunt"));
    if (taunt) return taunt;
    return rng.weighted(list, (x) => (x.idx < 2 ? 2 : 1) * (x.role === "tank" ? 1.6 : 1));
  };

  const damage = (src: Combatant, dst: Combatant, mult: number, pierce = false): Hit => {
    const A = atkOf(src);
    const D = dst.stats.def * (1 - Math.min(BATTLE.defDownCap, sum(dst, "defDown"))) * (pierce ? BATTLE.pierceDef : 1);
    const eff = elemMul(src.element, dst.element);
    const crit = rng.chance(BATTLE.critRate + (src.passives.includes("crit") ? 0.2 : 0));
    let dmg = A * mult * (A / (A + D)) * eff * (crit ? BATTLE.critMul : 1) * rng.range(1 - BATTLE.spread, 1 + BATTLE.spread);
    if (eff > 1 && src.passives.includes("weakhit")) dmg *= 1.3;
    dmg = Math.max(1, Math.round(dmg));
    const hit: Hit = { target: dst.key, dmg, crit, eff };
    let rest = dmg;
    if (dst.shield > 0) {
      const absorbed = Math.min(dst.shield, rest);
      dst.shield -= absorbed;
      rest -= absorbed;
    }
    dst.hp -= rest;
    dst.energy = Math.min(BATTLE.energyFull, dst.energy + BATTLE.energyHit);
    if (dst.hp <= 0 && dst.passives.includes("endure") && !dst.endured) {
      dst.endured = true;
      dst.hp = 1;
      hit.endure = true;
    }
    if (dst.hp <= 0) {
      dst.hp = 0;
      dst.alive = false;
      hit.kill = true;
    }
    if (src.passives.includes("drain")) src.hp = Math.min(src.stats.hp, src.hp + Math.round(dmg * 0.15));
    return hit;
  };

  const heal = (dst: Combatant, amount: number): Hit => {
    const h = Math.round(Math.min(dst.stats.hp - dst.hp, amount));
    dst.hp += h;
    return { target: dst.key, heal: h };
  };

  const act = (c: Combatant) => {
    // 自分の番の始めに、継続効果を進める
    for (const b of c.buffs) {
      if (b.kind === "burn") {
        const d = Math.min(c.hp, Math.round(b.value));
        c.hp -= d;
        const kill = c.hp <= 0;
        if (kill) c.alive = false;
        events.push({ t: "tick", target: c.key, dmg: d, kind: "burn", kill });
      }
      if (b.kind === "regen") {
        const h = Math.round(Math.min(c.stats.hp - c.hp, b.value));
        c.hp += h;
        events.push({ t: "tick", target: c.key, heal: h, kind: "regen" });
      }
      b.turns--;
    }
    c.buffs = c.buffs.filter((b) => b.turns > 0);
    if (!c.alive) return;
    const ult = c.energy >= BATTLE.energyFull;
    const hits: Hit[] = [];
    let note: string | undefined;
    if (ult) {
      c.energy = 0;
      const p = c.skill.power;
      switch (c.role) {
        case "attacker": {
          const list = foes(c);
          const t = [...list].sort((a, b) => a.hp - b.hp)[0];
          hits.push(damage(c, t, p, c.skill.extra === "pierce"));
          break;
        }
        case "mage":
          for (const t of foes(c)) {
            hits.push(damage(c, t, p));
            if (c.skill.extra === "burn" && t.alive) t.buffs.push({ kind: "burn", value: atkOf(c) * 0.3, turns: 3 });
          }
          if (c.skill.extra === "burn") note = "やけど";
          break;
        case "tank": {
          c.buffs.push({ kind: "taunt", value: 1, turns: 2 });
          const targets = c.skill.extra === "teamShield" ? friends(c) : [c];
          for (const t of targets) {
            const s = Math.round(c.stats.hp * (t === c ? p : 0.12));
            t.shield += s;
            hits.push({ target: t.key, shield: s });
          }
          note = "挑発";
          break;
        }
        case "healer":
          for (const t of friends(c)) {
            hits.push(heal(t, atkOf(c) * p));
            if (c.skill.extra === "regen") t.buffs.push({ kind: "regen", value: t.stats.hp * 0.08, turns: 3 });
          }
          break;
        case "support":
          for (const t of friends(c)) {
            t.buffs.push({ kind: "atk", value: p, turns: 2 });
            if (c.rarity >= 4) t.buffs.push({ kind: "spd", value: 15, turns: 2 });
            t.energy = Math.min(BATTLE.energyFull, t.energy + 15);
          }
          if (c.skill.extra === "defDown") for (const t of foes(c)) t.buffs.push({ kind: "defDown", value: 0.3, turns: 2 });
          note = `攻撃力+${Math.round(p * 100)}%`;
          break;
      }
    } else {
      const t = pickTarget(c);
      hits.push(damage(c, t, c.role === "tank" ? 0.9 : c.role === "healer" ? 0.8 : 1));
      if (c.role === "healer") {
        const low = [...friends(c)].sort((a, b) => a.hp / a.stats.hp - b.hp / b.stats.hp)[0];
        if (low && low.hp < low.stats.hp) hits.push(heal(low, atkOf(c) * 0.6));
      }
      c.energy = Math.min(BATTLE.energyFull, c.energy + BATTLE.energyAct);
    }
    events.push({ t: "act", actor: c.key, ult, name: ult ? c.skill.name : "攻撃", hits, note });
  };

  while (actions < maxActions) {
    const living = all.filter((x) => x.alive);
    if (!allies.some((x) => x.alive) || !enemies.some((x) => x.alive)) break;
    // 次に1000に届くユニットまで時間を進める
    let next = living[0];
    let best = Infinity;
    for (const c of living) {
      const need = (1000 - c.gauge) / spd(c);
      if (need < best) {
        best = need;
        next = c;
      }
    }
    for (const c of living) c.gauge += spd(c) * best;
    next.gauge = 0;
    act(next);
    actions++;
  }
  const win = !enemies.some((x) => x.alive) && allies.some((x) => x.alive);
  events.push({ t: "end", win });
  return { win, events, actions, deaths: allies.filter((x) => !x.alive).length, init: snapshot };
}

/**
 * 戦闘を画面で流す速さ（ミリ秒）。闘技場の表示と、放置の稼ぎの見積もりの両方がこの値で時間を数える。
 * 放置の稼ぎは「留守のあいだに画面で流していたら倒せた数」なので、ずれると見積もりが当てにならなくなる
 */
export const PACE = { act: 180, ult: 380, tick: 80, end: 150, done: 250, gap: 600 };

export function eventMs(ev: BattleEvent): number {
  return ev.t === "act" ? (ev.ult ? PACE.ult : PACE.act) : ev.t === "tick" ? PACE.tick : PACE.end;
}

/** 1戦を流し終えて次の戦闘が始まるまでの時間 */
export function battleMs(r: BattleResult): number {
  return r.events.reduce((a, ev) => a + eventMs(ev), 0) + PACE.done + PACE.gap;
}

/** 倒した敵の key */
export function killsOf(r: BattleResult): string[] {
  const out: string[] = [];
  for (const ev of r.events) {
    if (ev.t === "act") for (const h of ev.hits) if (h.kill && h.target.startsWith("e")) out.push(h.target);
    if (ev.t === "tick" && ev.kill && ev.target.startsWith("e")) out.push(ev.target);
  }
  return out;
}
