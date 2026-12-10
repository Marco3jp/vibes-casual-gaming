// 攻略wikiのページを組む部品。見た目は昔の個人運営の攻略wiki（左にメニュー、水色の見出し、灰色の表）に寄せる
import type { ComponentChildren, VNode } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../art/Art";
import { fmtNum, item, YEN, type Reward } from "../core/items";

export interface WikiPage {
  /** ページ名。「/」で階層を分ける。URL は ?ページ名 */
  name: string;
  body: () => VNode;
}

export const FRONT = "FrontPage";

export function href(name: string, hash?: string): string {
  return `?${encodeURIComponent(name)}${hash ? `#${encodeURIComponent(hash)}` : ""}`;
}

/** ページ名の最後の階層。見出しやリンクの文字に使う */
export function leaf(name: string): string {
  return name === FRONT ? "トップページ" : name.slice(name.lastIndexOf("/") + 1);
}

/** ページへのリンク。文字を省くとページ名の最後の階層 */
export function L({ to, hash, children }: { to: string; hash?: string; children?: ComponentChildren }) {
  return <a href={href(to, hash)}>{children ?? leaf(to)}</a>;
}

// ---- 見出し ----

function Head({ tag: Tag, children, id }: { tag: "h2" | "h3" | "h4"; children: ComponentChildren; id?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [anchor, setAnchor] = useState(id ?? "");
  useEffect(() => {
    if (!id && ref.current) setAnchor(ref.current.firstChild?.textContent?.trim() ?? "");
  }, []);
  return (
    <Tag ref={ref} id={anchor || undefined}>
      <span>{children}</span>
      {anchor && (
        <a class="anchor_super" href={`#${encodeURIComponent(anchor)}`} title="この見出しへのリンク">
          †
        </a>
      )}
    </Tag>
  );
}

export const H2 = (p: { children: ComponentChildren; id?: string }) => <Head tag="h2" {...p} />;
export const H3 = (p: { children: ComponentChildren; id?: string }) => <Head tag="h3" {...p} />;
export const H4 = (p: { children: ComponentChildren; id?: string }) => <Head tag="h4" {...p} />;

/** そのページの h2・h3 を並べた目次。描いたあとのページから見出しを拾う */
export function Contents() {
  const ref = useRef<HTMLDivElement>(null);
  const [heads, setHeads] = useState<{ level: number; text: string; id: string }[]>([]);
  useEffect(() => {
    const body = ref.current?.closest(".wk-body");
    if (!body) return;
    // 見出しの id は見出しの側の effect で付くので、1拍おいてから拾う
    const t = setTimeout(() => {
      setHeads(
        [...body.querySelectorAll<HTMLElement>("h2[id], h3[id]")].map((h) => ({ level: h.tagName === "H2" ? 2 : 3, text: h.firstChild?.textContent ?? "", id: h.id })),
      );
    });
    return () => clearTimeout(t);
  }, []);
  return (
    <div ref={ref} class="contents">
      <p class="contents-title">目次</p>
      <ul class="list1">
        {heads.map((h) => (
          <li class={h.level === 3 ? "sub" : ""}>
            <a href={`#${encodeURIComponent(h.id)}`}>{h.text}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- 注釈 ----

let notes: ComponentChildren[] = [];

/** ページを描き始めるときに呼ぶ。注釈の番号を1から振り直す */
export function resetNotes() {
  notes = [];
}

/** 本文の注釈。番号は本文に、中身はページの下にまとめて出す */
export function Note({ children }: { children: ComponentChildren }) {
  notes.push(children);
  const n = notes.length;
  return (
    <a id={`notetext_${n}`} href={`#notefoot_${n}`} class="note_super">
      *{n}
    </a>
  );
}

export function Footnotes() {
  if (!notes.length) return null;
  return (
    <div id="note">
      <hr class="note_hr" />
      {notes.map((c, i) => (
        <p class="footnote">
          <a id={`notefoot_${i + 1}`} href={`#notetext_${i + 1}`} class="note_super">
            *{i + 1}
          </a>{" "}
          {c}
        </p>
      ))}
    </div>
  );
}

// ---- 表 ----

type Align = "l" | "c" | "r";

/**
 * 灰色の地に区切り線の表。sort に行ごとの並べ替えの値を渡すと、見出しを押して並べ替えられる
 * （昔の wiki の sortable な表）
 */
export function Table({ head, rows, align, sort, foot }: { head?: ComponentChildren[]; rows: ComponentChildren[][]; align?: Align[]; sort?: (string | number)[][]; foot?: ComponentChildren[] }) {
  const [order, setOrder] = useState<{ col: number; desc: boolean } | null>(null);
  let idx = rows.map((_, i) => i);
  if (order && sort) {
    const { col, desc } = order;
    idx = [...idx].sort((a, b) => {
      const x = sort[a][col];
      const y = sort[b][col];
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "ja");
      return desc ? -c : c;
    });
  }
  const cls = (i: number) => (align?.[i] === "r" ? "r" : align?.[i] === "c" ? "c" : undefined);
  return (
    <div class="ie5">
      <table class="style_table">
        {head && (
          <thead>
            <tr>
              {head.map((h, i) => (
                <th
                  class={`style_th ${sort ? "sortable" : ""}`}
                  onClick={sort ? () => setOrder(order?.col === i ? { col: i, desc: !order.desc } : { col: i, desc: false }) : undefined}
                >
                  {h}
                  {sort && <span class="sort-mark">{order?.col === i ? (order.desc ? "▼" : "▲") : "◇"}</span>}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {idx.map((i) => (
            <tr>
              {rows[i].map((c, k) => (
                <td class={`style_td ${cls(k) ?? ""}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr>
              {foot.map((c, k) => (
                <td class={`style_td ${cls(k) ?? ""}`}>{c}</td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** 名前と値を縦に並べる、キャラやステージのページの頭に置く表 */
export function InfoBox({ rows, title }: { rows: [ComponentChildren, ComponentChildren][]; title?: ComponentChildren }) {
  return (
    <div class="ie5">
      <table class="style_table infobox">
        {title && (
          <thead>
            <tr>
              <th class="style_th" colSpan={2}>
                {title}
              </th>
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map(([k, v]) => (
            <tr>
              <th class="style_th l">{k}</th>
              <td class="style_td">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---- 文字の飾り ----

/** 赤字。昔の wiki の COLOR(red) */
export const Red = ({ children }: { children: ComponentChildren }) => <span class="wk-red">{children}</span>;
/** 有利・不利の色 */
export const Good = ({ children }: { children: ComponentChildren }) => <span class="wk-good">{children}</span>;
export const Bad = ({ children }: { children: ComponentChildren }) => <span class="wk-bad">{children}</span>;
export const Small = ({ children }: { children: ComponentChildren }) => <span class="small">{children}</span>;

/** 注意書きの枠 */
export function Caution({ children }: { children: ComponentChildren }) {
  return <div class="wk-caution">{children}</div>;
}

// ---- 数字とアイテム ----

export const pct = (x: number | undefined, digits = 0) => (x === undefined ? "-" : `${(x * 100).toFixed(digits)}%`);
export const num = (n: number) => fmtNum(n);

export function ItemIcon({ id, size = 16 }: { id: string; size?: number }) {
  return <Icon icon={item(id).icon} size={size} class="wk-icon" />;
}

/** アイテム1つ。¥ は金額だけ、ほかはアイコン・名前・個数 */
export function ItemText({ r, link }: { r: Reward; link?: string }) {
  if (r.item === YEN) return <span class="wk-yen">¥{num(r.n)}</span>;
  const d = item(r.item);
  const name = link ? <a href={href(link, d.name)}>{d.name}</a> : d.name;
  return (
    <span class="wk-item">
      <ItemIcon id={r.item} />
      {name}
      {r.n !== 1 || d.kind === "currency" ? `×${num(r.n)}` : ""}
    </span>
  );
}

export function Rewards({ list, link }: { list: Reward[]; link?: string }) {
  if (!list.length) return <span>-</span>;
  return (
    <span class="wk-rewards">
      {list.map((r, i) => (
        <>
          {i > 0 && "、"}
          <ItemText r={r} link={link} />
        </>
      ))}
    </span>
  );
}

/** 報酬の値打ちの合計（円換算）。お得度やパスの値打ちと同じ基準 */
export function yenValue(list: Reward[]): number {
  return list.reduce((a, r) => a + item(r.item).yen * r.n, 0);
}

// ---- ゲームごとの wiki ----

/** アイテムの入手先の1件。page はそのことを詳しく書いたページ */
export interface ItemSource {
  item: string;
  where: string;
  page: string;
}

export interface GameWiki {
  id: string;
  name: string;
  icon: string;
  /** そのゲームの全ページ。最初の1つがゲームのトップページ */
  pages: WikiPage[];
  /** 左のメニューに出すページ */
  menu: string[];
  sources: ItemSource[];
}

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

/** 「2026-12-10 (木) 12:34:56」の形 */
export function fmtDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} (${WEEK[d.getDay()]}) ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
