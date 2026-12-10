import { allGames } from "../core/registry";
import { S, commit } from "../core/store";
import { FONT_LIST, type FontCategory, type FontInfo } from "./fontList";

/*
 * 画面ごとのフォント（設定のベータ機能）。Google Fonts から読む。
 * 選べる場所は、共通の画面（lobby）と、ゲームごとのメニュー（<id>:menu）・遊んでいる最中（<id>:play）。
 * App.tsx が .app に --font-ui と --font-play を書き、遊んでいる最中の画面の根元（.in-play）が --font-play を使う
 */

export const CATEGORY_LABEL: Record<FontCategory, string> = {
  gothic: "ゴシック",
  mincho: "明朝",
  display: "飾り文字",
  hand: "手書き",
  mono: "等幅",
};

/** 太字（700以上）を持っているか。持っていないと、ブラウザが太らせて崩れることがある */
export const hasBold = (f: FontInfo) => f.weights.some((w) => w >= 700);

export function fontInfo(family: string | undefined): FontInfo | undefined {
  return family ? FONT_LIST.find((f) => f.family === family) : undefined;
}

export function fontOf(slot: string): string | undefined {
  return S().settings.fonts?.[slot];
}

export function setFont(slot: string, family: string | null) {
  const fonts = (S().settings.fonts ??= {});
  if (family) fonts[slot] = family;
  else delete fonts[slot];
  commit();
}

export interface FontSlot {
  id: string;
  label: string;
}

export function fontSlotGroups(): { title: string; slots: FontSlot[] }[] {
  return [
    { title: "共通", slots: [{ id: "lobby", label: "ホーム・ショップなど" }] },
    ...allGames().map((g) => ({
      title: `${g.icon} ${g.name}`,
      slots: [
        { id: `${g.id}:menu`, label: "メニュー" },
        { id: `${g.id}:play`, label: "遊んでいる最中" },
      ],
    })),
  ];
}

const q = (family: string) => family.replace(/ /g, "+");

/** UI で使う太さのうち、そのフォントが持っているもの */
function usedWeights(f: FontInfo): number[] {
  const ws = f.weights.filter((w) => w >= 400);
  return ws.length > 0 ? ws : [f.weights[f.weights.length - 1]];
}

const linked = new Set<string>();

/** 画面で使うフォントを読む。断片に分かれていて、画面に出た文字を含む断片だけが届く */
export function ensureFont(family: string) {
  const f = fontInfo(family);
  if (!f || linked.has(family)) return;
  linked.add(family);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${q(family)}:wght@${usedWeights(f).join(";")}&display=swap`;
  document.head.appendChild(link);
}

/** font-family に書く値。選んだフォントに無い文字（絵文字など）は既定のフォントで出す */
export function fontStack(family: string | undefined): string {
  if (!family) return "var(--font-base)";
  ensureFont(family);
  return `"${family}", var(--font-base)`;
}

/** 太字を持たないフォントは、ブラウザに太らせると字が潰れるので太らせない */
const synth = (family: string | undefined) => {
  const f = fontInfo(family);
  return f && !hasBold(f) ? "none" : "auto";
};

/** .app に付ける変数。遊んでいる最中のフォントを選んでいなければ、メニューと同じにする */
export function fontVars(gameId?: string): Record<string, string> {
  const ui = gameId ? fontOf(`${gameId}:menu`) : fontOf("lobby");
  const play = gameId ? (fontOf(`${gameId}:play`) ?? ui) : ui;
  return { "--font-ui": fontStack(ui), "--font-play": fontStack(play), "--font-ui-synth": synth(ui), "--font-play-synth": synth(play) };
}

export const PREVIEW_TEXT = "ゲームセンター ¥1,000 PLAY!";
const previews = new Map<string, Promise<void>>();

/** 一覧の見本。見本の文字だけを含むフォントを別名で読み、画面で使うフォントとぶつからないようにする */
export const previewFamily = (f: FontInfo) => `pv ${f.family}`;
export const previewWeight = (f: FontInfo) => Math.max(...f.weights.filter((w) => w <= 900));

export function loadPreview(f: FontInfo): Promise<void> {
  const hit = previews.get(f.family);
  if (hit) return hit;
  const w = previewWeight(f);
  const p = fetch(`https://fonts.googleapis.com/css2?family=${q(f.family)}:wght@${w}&text=${encodeURIComponent(PREVIEW_TEXT)}`)
    .then((r) => r.text())
    .then(async (css) => {
      const url = css.match(/url\((.+?)\)/)?.[1];
      if (!url) return;
      const face = new FontFace(previewFamily(f), `url(${url})`, { weight: String(w) });
      document.fonts.add(await face.load());
    })
    .catch(() => {});
  previews.set(f.family, p);
  return p;
}
