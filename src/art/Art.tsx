import { useEffect, useRef } from "preact/hooks";
import { drawEmblem, genEmblem, type EmblemSpec } from "./emblem";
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
  draw(c.getContext("2d")!, px);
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

// 動く紋章は1本の requestAnimationFrame でまとめて描く
const animated = new Set<{ canvas: HTMLCanvasElement; spec: EmblemSpec }>();
let rafId = 0;
function loop(now: number) {
  rafId = 0;
  const t = now / 1000;
  for (const a of animated) {
    if (!a.canvas.isConnected) continue;
    const r = a.canvas.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.width === 0) continue;
    drawEmblem(a.canvas.getContext("2d")!, a.spec, a.canvas.width, t);
  }
  if (animated.size) rafId = requestAnimationFrame(loop);
}

export function Emblem({ spec, size, animate = true, class: cls }: { spec: EmblemSpec; size: number; animate?: boolean; class?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = animate && spec.rarity >= 4;
  useEffect(() => {
    if (!live || !ref.current) return;
    const entry = { canvas: ref.current, spec };
    animated.add(entry);
    if (!rafId) rafId = requestAnimationFrame(loop);
    return () => {
      animated.delete(entry);
    };
  }, [live, spec]);
  if (live) {
    const px = Math.round(size * DPR);
    return <canvas ref={ref} class={`emblem ${cls ?? ""}`} width={px} height={px} style={{ width: `${size}px`, height: `${size}px` }} />;
  }
  const src = renderToUrl(`emb:${spec.seed}:${spec.rarity}:${spec.hue}:${spec.glyph ?? ""}`, size, (ctx, px) => drawEmblem(ctx, spec, px, 0));
  return <img class={`emblem ${cls ?? ""}`} src={src} width={size} height={size} alt="" draggable={false} />;
}

/** プロフィール紋章の ID は "レア度:種" */
export function profileEmblem(id: string | null): EmblemSpec {
  if (!id) return genEmblem("default", 1, 220);
  const [r, seed] = id.split(":");
  return genEmblem(seed, Number(r));
}
