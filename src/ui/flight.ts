// 受け取ったものが画面上部の残高やもちものへ飛んでいく演出。
// 飛んでいる間は残高の表示を受け取る前の値で止めておき、届いた瞬間にカウントアップさせる
import { useEffect, useState } from "preact/hooks";
import { play, vibrate } from "../core/audio";
import { GEM, YEN, type Reward } from "../core/items";

/** 残高の表示に、まだ届いていない分として差し引いておく量 */
const held = new Map<string, number>();
const ls = new Set<() => void>();
const notify = () => ls.forEach((l) => l());

/** 上部に残高を出しているアイテム。それ以外はもちものへ飛ばす */
const SHOWN_ON_TOP = [YEN, GEM];

export function hold(rewards: Reward[]) {
  for (const r of rewards) if (SHOWN_ON_TOP.includes(r.item)) held.set(r.item, (held.get(r.item) ?? 0) + r.n);
  notify();
}

export function release(rewards: Reward[]) {
  for (const r of rewards) {
    if (!SHOWN_ON_TOP.includes(r.item)) continue;
    const left = (held.get(r.item) ?? 0) - r.n;
    if (left > 0) held.set(r.item, left);
    else held.delete(r.item);
  }
  notify();
}

export function useHeld(id: string): number {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    ls.add(f);
    return () => {
      ls.delete(f);
    };
  }, []);
  return held.get(id) ?? 0;
}

function targetOf(id: string): Element | null {
  return document.querySelector(`[data-fly="${id}"]`) ?? (SHOWN_ON_TOP.includes(id) ? null : document.querySelector(`[data-fly="bag"]`));
}

function bump(el: Element) {
  el.classList.remove("fly-bump");
  void (el as HTMLElement).offsetWidth;
  el.classList.add("fly-bump");
}

export interface FlySource {
  reward: Reward;
  el: Element;
}

/**
 * 受け取り画面の各アイコンを、行き先（data-fly 属性の付いた要素）へ飛ばす。
 * 行き先が画面に無いとき（ゲームの中など）は、その場で消して残高だけ戻す
 */
export function fly(sources: FlySource[]) {
  let delay = 0;
  for (const { reward, el } of sources) {
    const icon = el.querySelector(".icon") ?? el;
    const from = icon.getBoundingClientRect();
    const target = targetOf(reward.item);
    const to = target?.getBoundingClientRect();
    if (!to || to.width === 0 || from.width === 0) {
      release([reward]);
      continue;
    }
    // 通貨は数に応じて粒を増やし、ざらざら流れ込む感じにする
    const copies = SHOWN_ON_TOP.includes(reward.item) ? Math.min(8, 3 + Math.floor(Math.log10(Math.max(1, reward.n)) * 1.5)) : 1;
    for (let k = 0; k < copies; k++) {
      const ghost = icon.cloneNode(true) as HTMLElement;
      ghost.classList.add("fly-ghost");
      Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
      document.body.appendChild(ghost);
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      const spread = copies > 1 ? (Math.random() - 0.5) * 70 : 0;
      const lift = -60 - Math.random() * 40;
      const start = delay + k * 70;
      const last = k === copies - 1;
      const anim = ghost.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          { transform: `translate(${spread}px, ${lift}px) scale(1.25)`, opacity: 1, offset: 0.25 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.35)`, opacity: 0.9 },
        ],
        { duration: 620, delay: start, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "both" },
      );
      anim.onfinish = () => {
        ghost.remove();
        if (k === 0 || last) play("pickup");
        if (!last) return;
        release([reward]);
        if (target) bump(target);
        if (reward.item === YEN || reward.item === GEM) {
          play("coin");
          vibrate(20);
        }
      };
    }
    delay += 120;
  }
}
