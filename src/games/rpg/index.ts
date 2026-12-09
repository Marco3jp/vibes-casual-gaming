import { achievements, missions } from "./missions";
import { pay, toast } from "../../core/economy";
import { registerGame, registerUse } from "../../core/registry";
import { commit } from "../../core/store";
import { msToNextWeek } from "../../core/time";
import { go } from "../../ui/router";
import { ELEMENT_INFO, RPG_ITEMS } from "./items";
import { CHAPTERS, idlePreview, maxCleared, maxStamina, pickupHero, rpg, syncStamina } from "./logic";
import { RpgCatalog } from "./RpgCatalog";
import { RpgScreen } from "./Rpg";

registerGame({
  id: "rpg",
  name: "星紋のアルカナ",
  tagline: "紋章の英霊を召喚して育てるオートバトルRPG。属性の弱点を突け",
  genre: "ヘビー",
  icon: "✴️",
  hue: 265,
  items: RPG_ITEMS,
  missions,
  achievements,
  Screen: RpgScreen,
  Catalog: RpgCatalog,
  badge: () => (idlePreview().hours >= 4 ? 1 : 0) + (rpg().fresh.length > 0 ? 1 : 0),
  status: () => {
    syncStamina();
    const m = maxCleared();
    const ch = Math.min(CHAPTERS.length, Math.floor(m / 8) + 1);
    return `第${ch}章　⚡${rpg().stamina}/${maxStamina()}`;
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
  label: "アルカナのスタミナ+60",
  run: () => {
    if (!pay([{ item: "acct:drink", n: 1 }])) return;
    rpg().stamina += 60;
    commit();
    toast("スタミナ+60", "⚡");
  },
});
