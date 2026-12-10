// スロットの絵柄の絵。ゲームの画面・図鑑・攻略wikiから使う
import { Emblem } from "../../art/Art";
import { genEmblem, type EmblemSpec } from "../../art/emblem";
import type { Machine } from "./engine";

const cache = new Map<string, EmblemSpec>();

/** 絵柄の図形。複雑さ（レア度）は配当の高さ（tier）に合わせ、真ん中に絵文字を置く */
export function symbolSpec(m: Machine, s: number): EmblemSpec {
  const key = `${m.id}:${s}`;
  let spec = cache.get(key);
  if (!spec) {
    const d = m.symbols[s];
    spec = genEmblem(`slots:${m.id}:${d.id}`, d.tier, d.hue, d.glyph);
    cache.set(key, spec);
  }
  return spec;
}

/** live にすると★4・★5相当の図形が動く。リールの中は止まった絵で描く */
export function Sym({ m, s, size, live = false }: { m: Machine; s: number; size: number; live?: boolean }) {
  return <Emblem spec={symbolSpec(m, s)} size={size} animate={live} />;
}
