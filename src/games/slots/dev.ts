// 開発サーバーのときだけ使う、次の回転の止まる位置の指定。撮影のスクリプトから当たり・フリースピンを起こすのに使う。
// 止まる位置を決めるだけで、判定はふつうの回転と同じ engine.ts の step() が行う
import type { Machine } from "./engine";

export type DevForce = "big" | "bonus";

let next: DevForce | null = null;

export function devForce(kind: DevForce | null) {
  next = kind;
}

/** 指定があれば、その止まる位置を返して指定を消す */
export function takeDevStops(m: Machine): number[] | undefined {
  if (!import.meta.env.DEV || !next) return undefined;
  const kind = next;
  next = null;
  if (kind === "bonus" && m.scatter >= 0) {
    // 真ん中の段に🦪が来るよう、左の3本を止める。残りは🦪の無いところ
    return m.strips.map((s, r) => {
      const i = s.indexOf(m.scatter);
      return r < 3 ? (i - 1 + s.length) % s.length : (i + 5) % s.length;
    });
  }
  // 配当がいちばん高い絵柄を真ん中の段にそろえる
  const top = m.symbols.reduce((best, s, i) => (s.kind === "normal" && (s.pays?.[m.reels] ?? 0) > (m.symbols[best].pays?.[m.reels] ?? 0) ? i : best), 0);
  return m.strips.map((s) => {
    const i = s.indexOf(top) >= 0 ? s.indexOf(top) : s.indexOf(m.wild);
    return (i - 1 + s.length) % s.length;
  });
}
