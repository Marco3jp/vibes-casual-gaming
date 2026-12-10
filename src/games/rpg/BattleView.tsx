import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Emblem } from "../../art/Art";
import { play, vibrate } from "../../core/audio";
import { PACE, eventMs, type BattleEvent, type BattleResult, type Combatant } from "./battle";
import { fmtBig } from "./data";
import { heroSpec } from "./HeroCard";
import { hero } from "./logic";
import { ArenaBg } from "./ArenaBg";
import { ELEMENT_INFO, type Element } from "./items";

interface Float {
  id: number;
  key: string;
  text: string;
  cls: string;
}

let fid = 0;

interface Props {
  result: BattleResult;
  onDone: () => void;
  /** 敵を倒したとき。手に入ったゴールドを返すと、倒した敵の上に出す */
  onKill?: (key: string) => { gold: number; gem: boolean } | void;
  /** 背景の景色の属性 */
  el: Element;
  /** 冒険のホームに埋め込む闘技場 */
  compact?: boolean;
  /** 闘技場の上に重ねる表示 */
  children?: ComponentChildren;
}

export function BattleView({ result, onDone, onKill, el, compact, children }: Props) {
  const units = [...result.init.allies, ...result.init.enemies];
  const [hp, setHp] = useState<Record<string, number>>(() => Object.fromEntries(units.map((u) => [u.key, u.hp])));
  const [en, setEn] = useState<Record<string, number>>(() => Object.fromEntries(units.map((u) => [u.key, u.energy])));
  const [shield, setShield] = useState<Record<string, number>>({});
  const [actor, setActor] = useState<string | null>(null);
  const [hitKeys, setHitKeys] = useState<string[]>([]);
  const [banner, setBanner] = useState<{ name: string; side: string; k: number } | null>(null);
  const [floats, setFloats] = useState<Float[]>([]);
  const [i, setI] = useState(0);
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onKillRef = useRef(onKill);
  onKillRef.current = onKill;
  // 倒した敵の上にゴールドを出す
  const loot = (key: string, fl: Float[]) => {
    if (!key.startsWith("e")) return;
    const got = onKillRef.current?.(key);
    if (!got) return;
    fl.push({ id: ++fid, key, text: `+${fmtBig(got.gold)}`, cls: "gold" });
    if (got.gem) fl.push({ id: ++fid, key, text: "💎+1", cls: "gem" });
  };

  useEffect(() => {
    if (i >= result.events.length) {
      if (done.current) return;
      done.current = true;
      const t = setTimeout(() => onDoneRef.current(), PACE.done);
      return () => clearTimeout(t);
    }
    const ev = result.events[i];
    const wait = eventMs(ev);
    if (ev.t === "act") {
      setActor(ev.actor);
      const u = units.find((x) => x.key === ev.actor)!;
      if (ev.ult) {
        setBanner({ name: ev.name, side: u.side, k: Date.now() });
        play(u.side === "ally" ? "reveal4" : "charge");
      } else if (ev.hits.some((h) => h.kill || h.crit)) play("hit");
      const fl: Float[] = [];
      const nh = { ...hp };
      const ns = { ...shield };
      const ne = { ...en };
      ne[ev.actor] = ev.ult ? 0 : Math.min(100, (ne[ev.actor] ?? 0) + 25);
      for (const h of ev.hits) {
        if (h.dmg !== undefined) {
          const absorbed = Math.min(ns[h.target] ?? 0, h.dmg);
          ns[h.target] = (ns[h.target] ?? 0) - absorbed;
          nh[h.target] = h.kill ? 0 : h.endure ? 1 : Math.max(0, (nh[h.target] ?? 0) - (h.dmg - absorbed));
          ne[h.target] = Math.min(100, (ne[h.target] ?? 0) + 10);
          const weak = (h.eff ?? 1) > 1;
          const resist = (h.eff ?? 1) < 1;
          fl.push({ id: ++fid, key: h.target, text: `${weak ? "弱点！" : resist ? "いまひとつ " : ""}${fmtBig(h.dmg)}${h.crit ? "!!" : ""}`, cls: weak ? "weak" : h.crit ? "crit" : resist ? "resist" : "" });
          if (h.kill) loot(h.target, fl);
          if (h.endure) fl.push({ id: ++fid, key: h.target, text: "不屈！", cls: "heal" });
        }
        if (h.heal) {
          nh[h.target] = (nh[h.target] ?? 0) + h.heal;
          fl.push({ id: ++fid, key: h.target, text: `+${fmtBig(h.heal)}`, cls: "heal" });
        }
        if (h.shield) {
          ns[h.target] = (ns[h.target] ?? 0) + h.shield;
          fl.push({ id: ++fid, key: h.target, text: `🛡${fmtBig(h.shield)}`, cls: "shield" });
        }
      }
      if (ev.note) fl.push({ id: ++fid, key: ev.actor, text: ev.note, cls: "note" });
      setHitKeys(ev.hits.filter((h) => h.dmg !== undefined).map((h) => h.target));
      if (ev.hits.some((h) => h.kill)) vibrate(40);
      setHp(nh);
      setShield(ns);
      setEn(ne);
      setFloats((f) => [...f.slice(-14), ...fl]);
    } else if (ev.t === "tick") {
      setHp((h) => ({ ...h, [ev.target]: Math.max(0, (h[ev.target] ?? 0) - (ev.dmg ?? 0) + (ev.heal ?? 0)) }));
      const fl: Float[] = [{ id: ++fid, key: ev.target, text: ev.dmg ? `🔥${fmtBig(ev.dmg)}` : `+${fmtBig(ev.heal ?? 0)}`, cls: ev.dmg ? "burn" : "heal" }];
      if (ev.kill) loot(ev.target, fl);
      setFloats((f) => [...f.slice(-14), ...fl]);
    } else {
      play(ev.win ? "win" : "lose");
    }
    const t = setTimeout(() => setI((x) => x + 1), wait);
    return () => clearTimeout(t);
  }, [i]);

  // 関数として呼ぶ。コンポーネントにすると描き直すたびに作り直されて、数字の演出が最初からになる
  const unit = (u: Combatant) => {
    const ratio = Math.max(0, (hp[u.key] ?? 0) / u.stats.hp);
    const dead = (hp[u.key] ?? 0) <= 0;
    const isHero = !!u.look.heroId;
    return (
      <div class={`bt-unit ${u.side} ${dead ? "dead" : ""} ${actor === u.key ? "acting" : ""} ${hitKeys.includes(u.key) ? "hit" : ""} ${u.look.boss ? "boss" : ""}`} key={u.key}>
        <div class="bt-face" style={{ "--hue": ELEMENT_INFO[u.element].hue }}>
          {isHero ? <Emblem spec={heroSpec(hero(u.look.heroId!))} size={52} /> : <span class="bt-emoji">{u.look.emoji}</span>}
          <span class="bt-el">{ELEMENT_INFO[u.element].icon}</span>
        </div>
        <div class="bt-hp">
          <div style={{ width: `${ratio * 100}%` }} />
          {(shield[u.key] ?? 0) > 0 && <div class="bt-shield" style={{ width: `${Math.min(100, ((shield[u.key] ?? 0) / u.stats.hp) * 100)}%` }} />}
        </div>
        <div class="bt-en">
          <div class={(en[u.key] ?? 0) >= 100 ? "full" : ""} style={{ width: `${Math.min(100, en[u.key] ?? 0)}%` }} />
        </div>
        <div class="bt-name">{u.name}</div>
        {floats
          .filter((f) => f.key === u.key)
          .map((f) => (
            <span class={`bt-float ${f.cls}`} key={f.id}>
              {f.text}
            </span>
          ))}
      </div>
    );
  };

  return (
    <div class={`battle in-play ${compact ? "compact" : ""}`}>
      <ArenaBg el={el} />
      {children}
      <div class="bt-row enemies">{result.init.enemies.map(unit)}</div>
      {banner && (
        <div class={`bt-banner ${banner.side}`} key={banner.k}>
          {banner.name}
        </div>
      )}
      <div class="bt-row allies">{result.init.allies.map(unit)}</div>
    </div>
  );
}

export type { BattleEvent };
