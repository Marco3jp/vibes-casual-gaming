import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { item, fmtNum, YEN, type Reward } from "../core/items";
import { fmtCountdown } from "../core/time";
import { useTick } from "../core/store";

/** アカウントのアイコン。名前の1文字目を丸に入れる。色は名前から決める */
export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const ch = [...(name.trim() || "？")][0];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span class="inline-grid flex-none place-items-center rounded-full font-black text-white" style={{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.48}px`, background: `oklch(52% 0.12 ${h})` }}>
      {ch}
    </span>
  );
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
    <span class={`inline-flex items-center gap-1 font-bold tabular-nums ${r.item === YEN ? "text-yen" : ""}`} title={d.name}>
      <Icon icon={d.icon} size={size} />
      <span>{r.item === YEN ? `¥${fmtNum(r.n)}` : `×${fmtNum(r.n)}`}</span>
    </span>
  );
}

export function RewardRow({ rewards, size, children }: { rewards: Reward[]; size?: number; children?: ComponentChildren }) {
  return (
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      {rewards.map((r) => (
        <RewardChip key={r.item} r={r} size={size} />
      ))}
      {children}
    </div>
  );
}

export function Countdown({ until, prefix = "残り " }: { until: number; prefix?: string }) {
  useTick(1000);
  const ms = until - Date.now();
  return (
    <span class={`text-xs tabular-nums ${ms < 3600_000 ? "font-bold text-hurry" : "text-muted"}`}>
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

/** アイテムのマス。くぼみにアイコンを入れ、数を右下に重ね、名前をマスの下に出す */
export function Slot({ icon, count, label, yen, size = 40 }: { icon: string; count: ComponentChildren; label?: ComponentChildren; yen?: boolean; size?: number }) {
  return (
    <span class="flex min-w-0 flex-col items-center gap-1">
      <span class="well relative grid aspect-square w-full place-items-center">
        <Icon icon={icon} size={size} />
        <span class={`txt-edge absolute right-1.5 bottom-0.5 text-xs font-black tabular-nums ${yen ? "text-yen" : ""}`}>{count}</span>
      </span>
      {label !== undefined && <span class="line-clamp-2 text-center text-[11px] leading-tight text-muted">{label}</span>}
    </span>
  );
}
