// 攻略wikiの書き込み（コメント）と訪問カウンター。ゲームのセーブ（SAVE_KEY）とは別のキーに置き、ゲームのデータには触らない
import { dayKey } from "../core/time";

const KEY = "pocket-arcade-wiki-v1";

export interface WikiComment {
  name: string;
  text: string;
  at: number;
}

interface Counter {
  total: number;
  day: string;
  today: number;
  yesterday: number;
}

interface WikiLocal {
  comments: Record<string, WikiComment[]>;
  counters: Record<string, Counter>;
  /** 前に書いたときの名前。次に書くときの初期値にする */
  lastName: string;
}

function load(): WikiLocal {
  try {
    const raw = localStorage.getItem(KEY);
    const d = raw ? (JSON.parse(raw) as Partial<WikiLocal>) : {};
    return { comments: d.comments ?? {}, counters: d.counters ?? {}, lastName: d.lastName ?? "" };
  } catch {
    return { comments: {}, counters: {}, lastName: "" };
  }
}

const data = load();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // 書き込めない（容量切れ・プライベートブラウズ）ときは、そのページを開いている間だけ残る
  }
}

/** サイト全体のカウンターに使うキー。ページ名と重ならないよう記号で始める */
export const SITE = ":site";

/** 開いたときに1回だけ数える。日付は朝5時に切り替わる（ゲームと同じ） */
export function countVisit(page: string): Counter {
  const today = dayKey();
  const c = data.counters[page] ?? { total: 0, day: today, today: 0, yesterday: 0 };
  if (c.day !== today) {
    const prev = new Date(`${today}T00:00:00`);
    prev.setDate(prev.getDate() - 1);
    const y = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}-${String(prev.getDate()).padStart(2, "0")}`;
    c.yesterday = c.day === y ? c.today : 0;
    c.today = 0;
    c.day = today;
  }
  c.total++;
  c.today++;
  data.counters[page] = c;
  save();
  return c;
}

export function comments(page: string): WikiComment[] {
  return data.comments[page] ?? [];
}

export function addComment(page: string, name: string, text: string) {
  (data.comments[page] ??= []).push({ name, text, at: Date.now() });
  data.lastName = name;
  save();
}

export function removeComment(page: string, at: number) {
  data.comments[page] = comments(page).filter((c) => c.at !== at);
  save();
}

export function lastName(): string {
  return data.lastName;
}

/** 書き込みのあるページ。新しい書き込みが先 */
export function recentComments(): { page: string; c: WikiComment }[] {
  return Object.entries(data.comments)
    .flatMap(([page, list]) => list.map((c) => ({ page, c })))
    .sort((a, b) => b.c.at - a.c.at);
}
