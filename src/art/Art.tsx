import { useEffect, useRef } from "preact/hooks";
import { HUE_SPIN, RAYS_SPIN, RIM_SPIN, drawEmblem, drawEmblemPart, emblemParts, type EmblemSpec } from "./emblem";
import { drawGeoIcon } from "./icons";

const DPR = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
const urlCache = new Map<string, string>();

function renderToUrl(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, px: number) => void): string {
  const k = `${key}@${size}`;
  const hit = urlCache.get(k);
  if (hit) return hit;
  const c = document.createElement("canvas");
  const px = Math.round(size * DPR);
  c.width = c.height = px;
  // GPU で描いた canvas を toDataURL すると読み戻しで1枚 3〜14ms かかる。CPU で描けば 0.5ms で済む
  draw(c.getContext("2d", { willReadFrequently: true })!, px);
  const url = c.toDataURL();
  urlCache.set(k, url);
  return url;
}

export function Icon({ icon, size = 24, class: cls }: { icon: string; size?: number; class?: string }) {
  if (icon.startsWith("geo:")) {
    const [, kind, hue] = icon.split(":");
    const src = renderToUrl(icon, size, (ctx, px) => drawGeoIcon(ctx, kind, Number(hue), px));
    return <img class={`icon ${cls ?? ""}`} src={src} width={size} height={size} alt="" draggable={false} />;
  }
  return (
    <span class={`icon emoji ${cls ?? ""}`} style={{ fontSize: `${size * 0.86}px`, width: `${size}px`, height: `${size}px` }}>
      {icon}
    </span>
  );
}

// 画面の外にある動く図形は止める。見えなくても回っているあいだは GPU が描き続ける
let offscreen: IntersectionObserver | undefined;
function watchOffscreen(el: HTMLElement): () => void {
  offscreen ??= new IntersectionObserver((entries) => {
    for (const e of entries) (e.target as HTMLElement).toggleAttribute("data-off", !e.isIntersecting);
  });
  offscreen.observe(el);
  return () => offscreen!.unobserve(el);
}

// 動く図形は部品ごとに1度だけ canvas に描いて重ね、回転と色相は CSS で動かす。
// 毎フレーム描き直すと、光（shadowBlur）付きの層を全部描き直すので重い
function LiveEmblem({ spec, size, cls }: { spec: EmblemSpec; size: number; cls?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.textContent = "";
    const px = Math.round(size * DPR);
    // ★5 の色相の回転は、光の筋と層にだけかける。縁取りと文字は色を変えない
    const hue = document.createElement("div");
    hue.className = spec.rarity >= 5 ? "emb-group emb-hue" : "emb-group";
    if (spec.rarity >= 5) hue.style.animationDuration = `${360 / HUE_SPIN}s`;
    root.appendChild(hue);
    for (const part of emblemParts(spec)) {
      const c = document.createElement("canvas");
      c.width = c.height = px;
      c.className = "emb-part";
      drawEmblemPart(c.getContext("2d")!, spec, px, part);
      const spin = part === "rays" ? RAYS_SPIN : part === "rim" && spec.rarity >= 5 ? RIM_SPIN : typeof part === "number" ? spec.layers[part].spin : 0;
      if (spin) {
        c.style.animationName = "embSpin";
        c.style.animationDuration = `${((Math.PI * 2) / Math.abs(spin)).toFixed(2)}s`;
        c.style.animationDirection = spin > 0 ? "normal" : "reverse";
      }
      (part === "rim" || part === "glyph" ? root : hue).appendChild(c);
    }
  }, [spec, size]);
  useEffect(() => watchOffscreen(ref.current!), []);
  return <div ref={ref} class={`emblem emblem-live ${cls ?? ""}`} style={{ width: `${size}px`, height: `${size}px` }} />;
}

export function Emblem({ spec, size, animate = true, class: cls }: { spec: EmblemSpec; size: number; animate?: boolean; class?: string }) {
  if (animate && spec.rarity >= 4) return <LiveEmblem spec={spec} size={size} cls={cls} />;
  const src = renderToUrl(`emb:${spec.seed}:${spec.rarity}:${spec.hue}:${spec.glyph ?? ""}`, size, (ctx, px) => drawEmblem(ctx, spec, px, 0));
  return <img class={`emblem ${cls ?? ""}`} src={src} width={size} height={size} alt="" draggable={false} />;
}

