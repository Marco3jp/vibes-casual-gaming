import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { item, fmtNum, YEN, type Reward } from "../core/items";
import { fmtCountdown } from "../core/time";
import { useTick } from "../core/store";

/** アカウントのアイコン。名前の1文字目を丸に入れる */
export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const ch = [...(name.trim() || "？")][0];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span class="avatar" style={{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.48}px`, "--hue": h }}>
      {ch}
    </span>
  );
}

export function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return <span class="badge">{n > 9 ? "9+" : n}</span>;
}

export function Dot({ on }: { on: boolean }) {
  return on ? <span class="dot" /> : null;
}

/** 数字が増えるときにカウントアップして見せる */
export function RollingNumber({ value, prefix = "" }: { value: number; prefix?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const t0 = performance.now();
    const dur = Math.min(1200, 300 + Math.abs(value - start) * 2);
    let raf = 0;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - u, 3);
      setShown(Math.round(start + (value - start) * e));
      if (u < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value]);
  return (
    <span class={shown !== value ? "rolling" : ""}>
      {prefix}
      {fmtNum(shown)}
    </span>
  );
}

export function RewardChip({ r, size = 22 }: { r: Reward; size?: number }) {
  const d = item(r.item);
  return (
    <span class={`chip ${r.item === YEN ? "chip-yen" : ""}`} title={d.name}>
      <Icon icon={d.icon} size={size} />
      <span>{r.item === YEN ? `¥${fmtNum(r.n)}` : `×${fmtNum(r.n)}`}</span>
    </span>
  );
}

export function RewardRow({ rewards, size }: { rewards: Reward[]; size?: number }) {
  return (
    <div class="reward-row">
      {rewards.map((r) => (
        <RewardChip key={r.item} r={r} size={size} />
      ))}
    </div>
  );
}

export function Bar({ value, max, color, label }: { value: number; max: number; color?: string; label?: ComponentChildren }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div class="bar">
      <div class="bar-fill" style={{ width: `${pct}%`, background: color }} />
      {label !== undefined && <div class="bar-label">{label}</div>}
    </div>
  );
}

export function Countdown({ until, prefix = "残り " }: { until: number; prefix?: string }) {
  useTick(1000);
  const ms = until - Date.now();
  return (
    <span class={`countdown ${ms < 3600_000 ? "hurry" : ""}`}>
      ⏰ {prefix}
      {fmtCountdown(ms)}
    </span>
  );
}

export function Ratio({ ratio }: { ratio: number }) {
  if (ratio < 1.2) return null;
  const pct = Math.round(ratio * 100);
  return (
    <div class={`ratio ${pct >= 800 ? "ratio-huge" : pct >= 400 ? "ratio-big" : ""}`}>
      <small>お得度</small>
      <b>{fmtNum(pct)}%</b>
    </div>
  );
}

export function Btn({ children, onClick, kind = "primary", disabled, small, class: cls }: { children: ComponentChildren; onClick?: () => void; kind?: "primary" | "gold" | "ghost" | "danger" | "green" | "pink"; disabled?: boolean; small?: boolean; class?: string }) {
  return (
    <button class={`btn btn-${kind} ${small ? "btn-sm" : ""} ${cls ?? ""}`} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
