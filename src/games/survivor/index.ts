import { achievements, missions } from "./missions";
import { registerGame } from "../../core/registry";
import { META, metaCost } from "./data";
import { SURVIVOR_ITEMS, SV } from "./items";
import { STAGES, sv } from "./state";
import { SurvivorCatalog } from "./SurvivorCatalog";
import { SurvivorScreen } from "./Survivor";
import { S } from "../../core/store";

registerGame({
  id: "survivor",
  name: "ネオンサバイバー",
  tagline: "押し寄せる図形の群れを5分しのげ。弱点を突く武器選びがカギ",
  genre: "ミドル",
  icon: "🔺",
  hue: 185,
  theme: "neon",
  items: SURVIVOR_ITEMS,
  missions,
  achievements,
  Screen: SurvivorScreen,
  Catalog: SurvivorCatalog,
  badge: () => {
    const st = sv();
    const coins = S().inv[SV.coin] ?? 0;
    return META.some((m) => (st.meta[m.id] ?? 0) < m.max && coins >= metaCost(m, st.meta[m.id] ?? 0)) ? 1 : 0;
  },
  status: () => {
    const st = sv();
    const cleared = Object.keys(st.cleared).length;
    return `クリア ${cleared}/${STAGES.length}　🪙${(S().inv[SV.coin] ?? 0).toLocaleString("ja-JP")}`;
  },
});
