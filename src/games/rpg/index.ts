import { achievements, missions } from "./missions";
import { pay } from "../../core/economy";
import { DRINK_FARM_H } from "../../core/items";
import { registerGame, registerUse } from "../../core/registry";
import { msToNextWeek } from "../../core/time";
import { go } from "../../ui/router";
import { ELEMENT_INFO, RPG_ITEMS } from "./items";
import { farmNow, farmStage, idlePreview, nextStage, pickupHero, rpg } from "./logic";
import { RpgCatalog } from "./RpgCatalog";
import { RpgScreen } from "./Rpg";

registerGame({
  id: "rpg",
  name: "星紋のアルカナ",
  tagline: "紋章の英霊を召喚して育てるオートバトルRPG。属性の弱点を突け",
  genre: "ヘビー",
  icon: "✴️",
  hue: 265,
  theme: "arcana",
  items: RPG_ITEMS,
  missions,
  achievements,
  Screen: RpgScreen,
  Catalog: RpgCatalog,
  badge: () => (idlePreview().hours >= 4 ? 1 : 0) + (rpg().fresh.length > 0 ? 1 : 0),
  status: () => {
    const next = nextStage();
    const farm = farmStage();
    if (!next) return `全ステージ制覇　${farm.chapter}-${farm.index} をファーム中`;
    return rpg().wall?.stage === next.id ? `${next.chapter}-${next.index} で足止め　${farm.chapter}-${farm.index} をファーム中` : `${next.chapter}-${next.index} に挑戦中`;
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
