// 盤面のアイテムの絵。段の珍しさに合わせた図形の台座に、品の絵文字を載せる。
// 図形は src/art/emblem.ts の紋章で、段が上がるほど層と曲線が増え、★4から光り、★5は動いて色が回る
import { Emblem } from "../../art/Art";
import { genEmblem, type EmblemSpec } from "../../art/emblem";
import type { ChainRow } from "./engine";

// 同じ図形を描き直さないよう、紋章の仕様は1つの品につき1度だけ作る（Emblem は仕様が変わると描き直す）
const specs = new Map<string, EmblemSpec>();

export function itemSpec(chain: ChainRow, tier: number): EmblemSpec {
  const key = `${chain.id}:${tier}`;
  let s = specs.get(key);
  if (!s) {
    s = genEmblem(`merge:${key}`, chain.tiers[tier - 1].rarity, chain.hue);
    specs.set(key, s);
  }
  return s;
}

export function MergeIcon({ chain, tier, size, animate = true }: { chain: ChainRow; tier: number; size: number; animate?: boolean }) {
  const row = chain.tiers[tier - 1];
  return (
    <span class={`mg-icon rar-${row.rarity}`} style={{ width: `${size}px`, height: `${size}px`, "--hue": chain.hue }}>
      <Emblem spec={itemSpec(chain, tier)} size={size} animate={animate} />
      <span class="mg-glyph" style={{ fontSize: `${Math.round(size * 0.5)}px` }}>
        {row.glyph}
      </span>
    </span>
  );
}
