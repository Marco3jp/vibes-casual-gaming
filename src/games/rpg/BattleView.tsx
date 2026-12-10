import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Emblem } from "../../art/Art";
import { play, vibrate } from "../../core/audio";
import type { BattleEvent, BattleResult, Combatant } from "./battle";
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
  speed: number;
  setSpeed: (n: number) => void;
  onDone: () => void;
  /** 背景の景色の属性 */
  el: Element;
  /** 冒険のホームに埋め込む小さめの闘技場 */
  compact?: boolean;
  /** 闘技場の上に重ねる表示 */
  children?: ComponentChildren;
}

export function BattleView({ result, speed, setSpeed, onDone, el, compact, children }: Props) {
  const units = [...result.init.allies, ...result.init.enemies];
  const [hp, setHp] = useState<Record<string, number>>(() => Object.fromEntries(units.map((u) => [u.key, u.hp])));
  const [en, setEn] = useState<Record<string, number>>(() => Object.fromEntries(units.map((u) => [u.key, u.energy])));
  const [shield, setShield] = useState<Record<string, number>>({});
  const [actor, setActor] = useState<string | null>(null);
  const [hitKeys, setHitKeys] = useState<string[]>([]);
  const [banner, setBanner] = useState<{ name: string; side: string; k: number } | null>(null);
  const [floats, setFloats] = useState<Float[]>([]);
  const [i, setI] = useState(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (i >= result.events.length) {
      if (done.current) return;
      done.current = true;
      const t = setTimeout(() => onDoneRef.current(), 500);
      return () => clearTimeout(t);
    }
    const ev = result.events[i];
    const sp = speedRef.current;
    let wait = 120;
    if (ev.t === "act") {
      setActor(ev.actor);
      const u = units.find((x) => x.key === ev.actor)!;
      if (ev.ult) {
        setBanner({ name: ev.name, side: u.side, k: Date.now() });
        play(u.side === "ally" ? "reveal4" : "charge");
      } else play("hit");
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
          fl.push({ id: ++fid, key: h.target, text: `${weak ? "弱点！" : resist ? "いまひとつ " : ""}${h.dmg}${h.crit ? "!!" : ""}`, cls: weak ? "weak" : h.crit ? "crit" : resist ? "resist" : "" });
          if (h.endure) fl.push({ id: ++fid, key: h.target, text: "不屈！", cls: "heal" });
        }
        if (h.heal) {
          nh[h.target] = (nh[h.target] ?? 0) + h.heal;
          fl.push({ id: ++fid, key: h.target, text: `+${h.heal}`, cls: "heal" });
        }
        if (h.shield) {
          ns[h.target] = (ns[h.target] ?? 0) + h.shield;
          fl.push({ id: ++fid, key: h.target, text: `🛡${h.shield}`, cls: "shield" });
        }
      }
      if (ev.note) fl.push({ id: ++fid, key: ev.actor, text: ev.note, cls: "note" });
      setHitKeys(ev.hits.filter((h) => h.dmg !== undefined).map((h) => h.target));
      if (ev.hits.some((h) => h.kill)) vibrate(40);
      setHp(nh);
      setShield(ns);
      setEn(ne);
      setFloats((f) => [...f.slice(-14), ...fl]);
      wait = ev.ult ? 1000 : 520;
    } else if (ev.t === "tick") {
      setHp((h) => ({ ...h, [ev.target]: Math.max(0, (h[ev.target] ?? 0) - (ev.dmg ?? 0) + (ev.heal ?? 0)) }));
      setFloats((f) => [...f.slice(-14), { id: ++fid, key: ev.target, text: ev.dmg ? `🔥${ev.dmg}` : `+${ev.heal}`, cls: ev.dmg ? "burn" : "heal" }]);
      wait = 220;
    } else {
      play(ev.win ? "win" : "lose");
      wait = 300;
    }
    const t = setTimeout(() => setI((x) => x + 1), wait / sp);
    return () => clearTimeout(t);
  }, [i]);

  const skip = () => {
    // 最後の状態まで一気に進める
    const final: Record<string, number> = { ...hp };
    for (let k = i; k < result.events.length; k++) {
      const ev = result.events[k];
      if (ev.t === "act") for (const h of ev.hits) {
        if (h.dmg !== undefined) final[h.target] = h.kill ? 0 : Math.max(h.endure ? 1 : 0, (final[h.target] ?? 0) - h.dmg);
        if (h.heal) final[h.target] = (final[h.target] ?? 0) + h.heal;
      }
      if (ev.t === "tick") final[ev.target] = Math.max(0, (final[ev.target] ?? 0) - (ev.dmg ?? 0) + (ev.heal ?? 0));
    }
    setHp(final);
    setI(result.events.length);
  };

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
      <div class="bt-controls">
        {[1, 2, 4].map((s) => (
          <button class={speed === s ? "on" : ""} onClick={() => setSpeed(s)}>
            ×{s}
          </button>
        ))}
        <button onClick={skip}>スキップ ⏭</button>
      </div>
    </div>
  );
}

export type { BattleEvent };
