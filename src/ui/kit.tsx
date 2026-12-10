import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { play } from "../core/audio";
import { go } from "./router";

/*
 * 画面を組み立てる部品。色は src/theme.css の役割の変数から取る。
 * - 枠で囲むのは、押せるものと、ひとまとまりで扱うもの（Card）だけ。並べた項目は List と Row で区切り線を引く
 * - 塗りのボタン（tone="main"）は1つの画面に1つ
 */

/** 押したときに起きること。色はこれで決まる */
export type Act = "confirm" | "cancel" | "danger" | "buyYen" | "buyGem";
/** 目立たせ方。main は塗り、soft は薄い塗り、ghost は文字だけ */
export type Tone = "main" | "soft" | "ghost";

const ACT_CLASS: Record<Act, string> = {
  confirm: "btn-confirm",
  cancel: "btn-cancel",
  danger: "btn-danger",
  buyYen: "btn-buy-yen",
  buyGem: "btn-buy-gem",
};
const TONE_CLASS: Record<Tone, string> = { main: "", soft: "btn-soft", ghost: "btn-ghost" };

export function Btn({
  children,
  onClick,
  act = "confirm",
  tone = "soft",
  small,
  block = !small,
  disabled,
  class: cls,
}: {
  children: ComponentChildren;
  onClick?: () => void;
  act?: Act;
  tone?: Tone;
  small?: boolean;
  block?: boolean;
  disabled?: boolean;
  class?: string;
}) {
  return (
    <button class={`btn ${ACT_CLASS[act]} ${TONE_CLASS[tone]} ${small ? "btn-sm" : ""} ${block ? "btn-block" : ""} ${cls ?? ""}`} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

/** 横に連結したボタン。中身は Btn に class="join-item" を付けて並べる */
export function Join({ children, class: cls }: { children: ComponentChildren; class?: string }) {
  return <div class={`join w-full *:flex-1 ${cls ?? ""}`}>{children}</div>;
}

export interface TabItem<T extends string> {
  id: T;
  label: ComponentChildren;
  badge?: number;
}

/** タブ。box は四角に収めた切り替え、line は下線の切り替え（横にはみ出たらスクロール） */
export function Tabs<T extends string>({ items, value, onChange, kind = "box", class: cls }: { items: TabItem<T>[]; value: T; onChange: (v: T) => void; kind?: "box" | "line"; class?: string }) {
  return (
    <div role="tablist" class={`tabs ${kind === "box" ? "tabs-box" : "tabs-border no-scrollbar flex-nowrap overflow-x-auto"} ${cls ?? ""}`}>
      {items.map((it) => (
        <button role="tab" class={`tab relative flex-1 whitespace-nowrap ${it.id === value ? "tab-active" : ""}`} onClick={() => (play("tap"), onChange(it.id))}>
          {it.label}
          <Badge n={it.badge ?? 0} />
        </button>
      ))}
    </div>
  );
}

/** メニューから開くページの見出し。戻るとホームへ */
export function PageHead({ title, onBack = () => go({ name: "home" }) }: { title: ComponentChildren; onBack?: () => void }) {
  return (
    <div class="mb-3 flex items-center gap-1">
      <button class="btn btn-ghost btn-sm btn-square text-lg" onClick={onBack} aria-label="もどる">
        ←
      </button>
      <h2 class="m-0 text-xl font-bold">{title}</h2>
    </div>
  );
}

/** 見出しつきのまとまり。見出しは小さく、中身を目立たせる */
export function Section({ title, aside, children, class: cls }: { title?: ComponentChildren; aside?: ComponentChildren; children: ComponentChildren; class?: string }) {
  return (
    <section class={`mt-6 first:mt-0 ${cls ?? ""}`}>
      {(title || aside) && (
        <div class="mb-2 flex items-baseline justify-between gap-2">
          <h3 class="m-0 text-sm font-bold text-muted">{title}</h3>
          {aside && <div class="text-sm text-muted">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** ひとまとまりで扱うものの枠。押せるなら onClick を渡す */
export function Card({ children, onClick, class: cls, style }: { children: ComponentChildren; onClick?: () => void; class?: string; style?: Record<string, string | number> }) {
  const base = `rounded-box bg-surface ${cls ?? ""}`;
  return onClick ? (
    <button class={`block w-full text-left active:brightness-110 ${base}`} style={style} onClick={onClick}>
      {children}
    </button>
  ) : (
    <div class={base} style={style}>
      {children}
    </div>
  );
}

/** 区切り線で並べる一覧 */
export function List({ children, class: cls }: { children: ComponentChildren; class?: string }) {
  return <div class={`divide-y divide-line ${cls ?? ""}`}>{children}</div>;
}

/** 一覧の1行。左にアイコン、真ん中に中身、右に操作 */
export function Row({ icon, children, action, dim, class: cls, onClick }: { icon?: ComponentChildren; children: ComponentChildren; action?: ComponentChildren; dim?: boolean; class?: string; onClick?: () => void }) {
  return (
    <div class={`flex items-center gap-3 py-3 ${dim ? "opacity-45" : ""} ${onClick ? "cursor-pointer" : ""} ${cls ?? ""}`} onClick={onClick}>
      {icon !== undefined && <div class="grid w-9 flex-none place-items-center text-2xl">{icon}</div>}
      <div class="min-w-0 flex-1">{children}</div>
      {action !== undefined && <div class="flex-none">{action}</div>}
    </div>
  );
}

/** 名前と値を並べる。枠は付けない */
export function Stats({ items, cols = 2, class: cls }: { items: { label: ComponentChildren; value: ComponentChildren }[]; cols?: 2 | 3; class?: string }) {
  return (
    <dl class={`m-0 grid gap-x-6 gap-y-3 ${cols === 3 ? "grid-cols-3" : "grid-cols-2"} ${cls ?? ""}`}>
      {items.map((it) => (
        <div class="min-w-0">
          <dt class="text-xs text-muted">{it.label}</dt>
          <dd class="m-0 text-lg font-bold tabular-nums">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 通知の数。親に relative を付けて右上に重ねる */
export function Badge({ n, class: cls }: { n: number; class?: string }) {
  if (n <= 0) return null;
  return <span class={`badge badge-notice badge-xs absolute -top-1 -right-1 min-w-4 px-1 font-bold ${cls ?? ""}`}>{n > 9 ? "9+" : n}</span>;
}

/** 数を出すほどでもない通知。親に relative を付けて右上に重ねる */
export function Dot({ on, class: cls }: { on: boolean; class?: string }) {
  return on ? <span class={`absolute top-1 right-1 size-2.5 rounded-full bg-notice ${cls ?? ""}`} /> : null;
}

/** 進み具合のバー。label を渡すとバーの右に数字を出す */
export function Bar({ value, max, label, class: cls }: { value: number; max: number; label?: ComponentChildren; class?: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div class={`flex items-center gap-2 ${cls ?? ""}`}>
      <div class="gauge-track h-1.5 flex-1 overflow-hidden rounded-full bg-(--ui-bar-track)">
        <div class="gauge-fill h-full rounded-full bg-(--ui-bar) transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      {label !== undefined && <span class="flex-none text-xs text-muted tabular-nums">{label}</span>}
    </div>
  );
}

/** 毎回は読まない解説。「？」を押したときだけ出す */
export function Help({ children }: { children: ComponentChildren }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button class={`btn btn-ghost btn-xs btn-circle text-muted ${open ? "bg-base-content/10" : ""}`} onClick={() => setOpen(!open)} aria-label="説明">
        ？
      </button>
      {open && <p class="m-0 basis-full text-sm text-muted">{children}</p>}
    </>
  );
}
