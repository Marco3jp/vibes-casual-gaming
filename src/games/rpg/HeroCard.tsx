import { Emblem } from "../../art/Art";
import { RARITY_COLORS, genEmblem, type EmblemSpec } from "../../art/emblem";
import { ROLE_INFO, type HeroDef } from "./data";
import { ELEMENT_INFO } from "./items";

const specCache = new Map<string, EmblemSpec>();

/** キャラの肖像。★が高いほど層が多く、光って動く紋章になる */
export function heroSpec(h: HeroDef): EmblemSpec {
  let s = specCache.get(h.id);
  if (!s) {
    const rar = h.rarity === 5 ? 5 : h.rarity === 4 ? 4 : 2;
    s = genEmblem(h.seed, rar, ELEMENT_INFO[h.element].hue, h.glyph);
    specCache.set(h.id, s);
  }
  return s;
}

export function Stars({ n }: { n: number }) {
  return (
    <span class="stars-s" style={{ color: RARITY_COLORS[n] }}>
      {"★".repeat(n)}
    </span>
  );
}

export function ElemBadge({ el }: { el: keyof typeof ELEMENT_INFO }) {
  return (
    <span class="elem" style={{ "--hue": ELEMENT_INFO[el].hue }}>
      {ELEMENT_INFO[el].icon}
    </span>
  );
}

export function HeroCard({ h, lv, dupes, size = 72, onClick, sel, fresh, animate = true }: { h: HeroDef; lv?: number; dupes?: number; size?: number; onClick?: () => void; sel?: boolean; fresh?: boolean; animate?: boolean }) {
  return (
    <button class={`hero-card r${h.rarity} ${sel ? "sel" : ""}`} onClick={onClick} style={{ width: `${size + 12}px` }}>
      <div class="hc-img">
        <Emblem spec={heroSpec(h)} size={size} animate={animate} />
        <ElemBadge el={h.element} />
        <span class="hc-role">{ROLE_INFO[h.role].icon}</span>
        {fresh && <span class="hc-new">NEW</span>}
      </div>
      <Stars n={h.rarity} />
      <div class="hc-name">{h.name}</div>
      {lv !== undefined && (
        <div class="hc-lv">
          Lv{lv}
          {dupes ? <span class="hc-dupe">+{dupes}</span> : null}
        </div>
      )}
    </button>
  );
}
