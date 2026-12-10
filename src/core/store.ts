import { useEffect, useState } from "preact/hooks";
import { GEM, YEN, type GameId } from "./items";
import { dayKey } from "./time";

export interface PeriodProgress {
  key: string;
  counters: Record<string, number>;
  claimed: string[];
  missionIds: string[];
  bonusClaimed: boolean;
}

export interface SaveData {
  v: number;
  createdAt: number;
  inv: Record<string, number>;
  acct: { name: string; level: number; xp: number; title: string };
  /** 累計の数。実績の判定に使う */
  stats: Record<string, number>;
  daily: PeriodProgress;
  weekly: PeriodProgress;
  achievements: Record<string, number>;
  login: { lastDay: string; streak: number; total: number; pendingDay: number };
  pass: { season: number; xp: number; premium: boolean; plus: boolean; free: number[]; prem: number[] };
  shop: { bought: Record<string, number>; boughtKeys: Record<string, string>; firstBonusUsed: string[]; monthlyUntil: string; monthlyLast: string };
  spent: number;
  history: { t: number; id: string; price: number }[];
  offers: { id: string; until: number }[];
  roulette: { day: string; used: number };
  vipGiftDay: string;
  boostUntil: number;
  tutorialDone: boolean;
  games: Partial<Record<GameId, unknown>>;
  /** fonts は画面ごとに選んだフォント（Google Fonts のファミリー名）。キーは src/ui/fonts.ts の FontSlot */
  settings: { sound: boolean; vibrate: boolean; fonts?: Record<string, string> };
}

export const SAVE_KEY = "pocket-arcade-save-v1";
const VERSION = 1;

function emptyPeriod(key: string): PeriodProgress {
  return { key, counters: {}, claimed: [], missionIds: [], bonusClaimed: false };
}

export function freshSave(): SaveData {
  return {
    v: VERSION,
    createdAt: Date.now(),
    inv: { [YEN]: 0, [GEM]: 0 },
    acct: { name: "プレイヤー", level: 1, xp: 0, title: "ルーキー" },
    stats: {},
    daily: emptyPeriod(""),
    weekly: emptyPeriod(""),
    achievements: {},
    login: { lastDay: "", streak: 0, total: 0, pendingDay: 0 },
    pass: { season: -1, xp: 0, premium: false, plus: false, free: [], prem: [] },
    shop: { bought: {}, boughtKeys: {}, firstBonusUsed: [], monthlyUntil: "", monthlyLast: "" },
    spent: 0,
    history: [],
    offers: [],
    roulette: { day: "", used: 0 },
    vipGiftDay: "",
    boostUntil: 0,
    tutorialDone: false,
    games: {},
    settings: { sound: true, vibrate: true },
  };
}

const EMBLEM_BOX = "acct:emblem_box";

function load(): SaveData {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(SAVE_KEY) : null;
    if (!raw) return freshSave();
    const data = JSON.parse(raw) as Partial<SaveData>;
    // 項目が増えたときに古いセーブでも動くよう、足りない項目は初期値で埋める
    const base = freshSave();
    const out = { ...base, ...data, acct: { ...base.acct, ...data.acct }, shop: { ...base.shop, ...data.shop }, settings: { ...base.settings, ...data.settings } } as SaveData;
    // 紋章カプセルと紋章は今は無い。古いセーブに残っているカプセルは、同じ値打ちのジェム（1個につき60個）に替える
    const boxes = out.inv[EMBLEM_BOX] ?? 0;
    if (boxes > 0) out.inv[GEM] = (out.inv[GEM] ?? 0) + boxes * 60;
    delete out.inv[EMBLEM_BOX];
    const acct = out.acct as Record<string, unknown>;
    delete acct.emblem;
    delete acct.emblems;
    return out;
  } catch {
    return freshSave();
  }
}

let save: SaveData = load();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let notifyQueued = false;

export function S(): SaveData {
  return save;
}

/** 状態を書き換えたあとに呼ぶ。画面の再描画と保存をまとめて行う */
export function commit() {
  if (!notifyQueued) {
    notifyQueued = true;
    queueMicrotask(() => {
      notifyQueued = false;
      for (const l of listeners) l();
    });
  }
  if (typeof localStorage === "undefined") return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}

export function flush() {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

export function replaceSave(data: SaveData) {
  save = data;
  commit();
  flush();
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** セーブの変化で再描画する */
export function useSave(): SaveData {
  const [, setN] = useState(0);
  const force = () => setN((n) => n + 1);
  useEffect(() => subscribe(force), []);
  return save;
}

/** 秒単位で動く表示（カウントダウンなど）のために再描画する */
export function useTick(ms = 1000): number {
  const [n, setN] = useState(0);
  const force = () => setN((x) => x + 1);
  useEffect(() => {
    const id = setInterval(force, ms);
    return () => clearInterval(id);
  }, [ms]);
  return n;
}

export function gameState<T>(id: GameId, init: () => T): T {
  let st = save.games[id] as T | undefined;
  if (!st) {
    st = init();
    save.games[id] = st;
  }
  return st;
}

export function today() {
  return dayKey();
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
}
