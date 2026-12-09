/** 日付の切り替わりは朝4時。スマホゲームでよくある時刻に合わせる */
export const RESET_HOUR = 4;

const pad = (n: number) => String(n).padStart(2, "0");

export function shifted(now: number): Date {
  return new Date(now - RESET_HOUR * 3600_000);
}

export function dayKey(now = Date.now()): string {
  const d = shifted(now);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 月曜始まりの週。その週の月曜の dayKey を返す */
export function weekKey(now = Date.now()): string {
  const d = shifted(now);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 次の切り替わりまでのミリ秒 */
export function msToNextDay(now = Date.now()): number {
  const d = new Date(now);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), RESET_HOUR, 0, 0, 0);
  if (next.getTime() <= now) next.setDate(next.getDate() + 1);
  return next.getTime() - now;
}

export function msToNextWeek(now = Date.now()): number {
  let ms = msToNextDay(now);
  let t = now + ms;
  while (new Date(t - RESET_HOUR * 3600_000).getDay() !== 1) {
    ms += 86400_000;
    t += 86400_000;
  }
  return ms;
}

/** シーズン（パス）は 2026-01-05（月）から 28日ごと */
const SEASON_EPOCH = new Date(2026, 0, 5, RESET_HOUR).getTime();
export const SEASON_DAYS = 28;

export function seasonIndex(now = Date.now()): number {
  return Math.floor((now - SEASON_EPOCH) / (SEASON_DAYS * 86400_000));
}

export function seasonEnd(now = Date.now()): number {
  return SEASON_EPOCH + (seasonIndex(now) + 1) * SEASON_DAYS * 86400_000;
}

/** dayKey どうしの日数差 */
export function daysBetween(a: string, b: string): number {
  const pa = a.split("-").map(Number);
  const pb = b.split("-").map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400_000);
}

export function fmtCountdown(ms: number): string {
  if (ms <= 0) return "00:00:00";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}日 ${pad(h)}:${pad(m)}`;
  return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

export function fmtMinSec(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}
