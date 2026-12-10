import { useState } from "preact/hooks";
import { Emblem, Icon } from "../art/Art";
import { RARITY_COLORS, genEmblem } from "../art/emblem";
import { allItems } from "../core/items";
import { allGames } from "../core/registry";
import { PageHead } from "./kit";

/** 生成した素材をまとめて眺めて、見た目のバランスを確かめるページ */
export function Catalog() {
  const [seed, setSeed] = useState(1);
  return (
    <div class="catalog">
      <PageHead title="図鑑" />
      <h2>図形（レア度ごと）</h2>
      <p class="text-muted text-xs">アルカナのキャラの絵に使う図形。レア度が上がるほど層と曲線の種類が増える。★4・★5 は1つ目だけ動かす</p>
      <button class="btn btn-soft btn-sm" onClick={() => setSeed((x) => x + 1)}>
        種を変える
      </button>
      {[1, 2, 3, 4, 5].map((r) => (
        <div class="cat-row">
          <span class="cat-rar" style={{ color: RARITY_COLORS[r] }}>
            {"★".repeat(r)}
          </span>
          {Array.from({ length: 6 }, (_, i) => (
            <Emblem spec={genEmblem(`cat${seed}-${i}`, r)} size={58} animate={i === 0} />
          ))}
        </div>
      ))}
      <h2>アイテム</h2>
      <div class="cat-items">
        {allItems().map((d) => (
          <div class="cat-item">
            <Icon icon={d.icon} size={36} />
            <small>{d.name}</small>
            <small class="text-muted">¥{d.yen}</small>
          </div>
        ))}
      </div>
      {allGames().map((g) =>
        g.Catalog ? (
          <>
            <h2>
              {g.icon} {g.name}
            </h2>
            <p class="text-muted text-xs">{g.tagline}</p>
            <g.Catalog />
          </>
        ) : null,
      )}
    </div>
  );
}
