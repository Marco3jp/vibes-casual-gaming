import { achievements, missions } from "./missions";
import { pay } from "../../core/economy";
import { DRINK_FARM_H } from "../../core/items";
import { GAME_INFO } from "./info";
import { registerGame, registerUse } from "../../core/registry";
import { msToNextWeek } from "../../core/time";
import { go } from "../../ui/router";
import { ELEMENT_INFO, RPG_ITEMS } from "./items";
import { awayHours, canAscend, farmNow, pickupHero, rpg } from "./logic";
import { RpgCatalog } from "./RpgCatalog";
import { RpgScreen } from "./Rpg";

registerGame({
  ...GAME_INFO,
  items: RPG_ITEMS,
  missions,
  achievements,
  Screen: RpgScreen,
  Catalog: RpgCatalog,
  badge: () => (awayHours() >= 4 ? 1 : 0) + (rpg().fresh.length > 0 ? 1 : 0),
  status: () => {
    const st = rpg();
    return `ステージ ${st.stage}${st.asc.n ? `　転生${st.asc.n}回` : ""}${canAscend() ? "　転生できる" : ""}`;
  },
  banner: () => {
    const h = pickupHero();
    return {
      title: `ピックアップ召喚：${h.name}`,
      sub: `${ELEMENT_INFO[h.element].icon} ${h.title}　★5確率UP`,
      icon: "🔮",
      hue: ELEMENT_INFO[h.element].hue,
      until: Date.now() + msToNextWeek(),
      onClick: () => go({ name: "game", id: "rpg" }),
    };
  },
});

registerUse("acct:drink", {
  label: `アルカナのファーム${DRINK_FARM_H}時間ぶんを受け取る`,
  run: () => {
    if (!pay([{ item: "acct:drink", n: 1 }])) return;
    farmNow(DRINK_FARM_H, "万能ドリンク");
  },
});
