import { Bus } from "./bus";
import { GEM, YEN, item, type Reward } from "./items";
import { S, commit } from "./store";

export interface UiEvents extends Record<string, unknown> {
  rewards: { rewards: Reward[]; title: string; sub?: string; purchase?: boolean };
  shortage: { item: string; need: number };
  toast: { text: string; icon?: string };
  offer: { id: string };
  levelup: { level: number; rewards: Reward[] };
  sfx: { name: string };
}

export const ui = new Bus<UiEvents>();

export function count(id: string): number {
  return S().inv[id] ?? 0;
}

export function addRaw(id: string, n: number) {
  const inv = S().inv;
  inv[id] = Math.max(0, (inv[id] ?? 0) + n);
}

/** 同じアイテムをまとめる */
export function mergeRewards(list: Reward[]): Reward[] {
  const m = new Map<string, number>();
  for (const r of list) m.set(r.item, (m.get(r.item) ?? 0) + r.n);
  return [...m].filter(([, n]) => n > 0).map(([item, n]) => ({ item, n }));
}

type GrantHook = (r: Reward) => boolean;
const grantHooks: GrantHook[] = [];
/** インベントリに数で持たないもの（キャラなど）を受け取る処理を足す。処理したら true を返す */
export function onGrant(h: GrantHook) {
  grantHooks.push(h);
}

export interface GrantOptions {
  title?: string;
  sub?: string;
  /** 受け取り演出を出さない */
  silent?: boolean;
  /** 購入したときの演出にする */
  purchase?: boolean;
}

export function grant(rewards: Reward[], opt: GrantOptions = {}) {
  const merged = mergeRewards(rewards);
  if (merged.length === 0) return;
  for (const r of merged) {
    if (grantHooks.some((h) => h(r))) continue;
    addRaw(r.item, r.n);
    if (r.item === YEN) S().stats["earned.yen"] = (S().stats["earned.yen"] ?? 0) + r.n;
  }
  commit();
  if (!opt.silent) ui.emit("rewards", { rewards: merged, title: opt.title ?? "獲得！", sub: opt.sub, purchase: opt.purchase });
}

export function canPay(cost: Reward[]): boolean {
  return mergeRewards(cost).every((c) => count(c.item) >= c.n);
}

/** 払えなければ不足の案内を出して false を返す */
export function pay(cost: Reward[]): boolean {
  const merged = mergeRewards(cost);
  for (const c of merged) {
    if (count(c.item) < c.n) {
      ui.emit("shortage", { item: c.item, need: c.n - count(c.item) });
      return false;
    }
  }
  for (const c of merged) {
    addRaw(c.item, -c.n);
    // progress.ts の track() を使うと読み込みが循環するので、同じ数え方をここで行う
    if (c.item === GEM) for (const counters of [S().stats, S().daily.counters, S().weekly.counters]) counters["spent.gem"] = (counters["spent.gem"] ?? 0) + c.n;
  }
  commit();
  return true;
}

export function rewardLabel(r: Reward): string {
  const d = item(r.item);
  if (r.item === YEN) return `¥${r.n.toLocaleString("ja-JP")}`;
  return `${d.name} ×${r.n.toLocaleString("ja-JP")}`;
}

export function toast(text: string, icon?: string) {
  ui.emit("toast", { text, icon });
}

export function sfx(name: string) {
  ui.emit("sfx", { name });
}
