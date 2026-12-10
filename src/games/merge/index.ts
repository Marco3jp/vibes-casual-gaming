import { achievements, missions } from "./missions";
import { GAME_INFO } from "./info";
import { registerGame, registerUse } from "../../core/registry";
import { DRINK_STAMINA, STAMINA } from "./data";
import { EV_STAMINA_PACK, MERGE_ITEMS, MG, STAMINA_PACK } from "./items";
import { MergeCatalog } from "./MergeCatalog";
import { MergeScreen } from "./Merge";
import { eventOfWeek, eventRow, homeBadge, liveEvent, mg, readyMilestones, staminaNow, useBoost, useDrink, useStaminaItem } from "./state";
import { toast } from "../../core/economy";

registerGame({
  ...GAME_INFO,
  items: MERGE_ITEMS,
  missions,
  achievements,
  Screen: MergeScreen,
  Catalog: MergeCatalog,
  badge: homeBadge,
  status: () => {
    const ev = liveEvent();
    const ready = readyMilestones().length;
    const evText = ev ? `${eventRow(ev).icon} ${ready ? "報酬あり" : `${ev.pts.toLocaleString("ja-JP")}pt`}` : `${eventOfWeek().icon} イベント開催中`;
    return `工房Lv${mg().level}　⚡ ${staminaNow("core")}/${STAMINA.core.max}　${evText}`;
  },
});

registerUse("acct:drink", {
  label: `菓子店の工房のスタミナ +${DRINK_STAMINA}`,
  run: () => useDrink() && toast(`工房のスタミナが ${DRINK_STAMINA} 戻った`, "⚡"),
});

registerUse(MG.stamina, {
  label: `使う（工房のスタミナ +${STAMINA_PACK}）`,
  run: () => useStaminaItem("core") && toast(`工房のスタミナが ${STAMINA_PACK} 戻った`, "⚡"),
});

registerUse(MG.evStamina, {
  label: `使う（イベントのスタミナ +${EV_STAMINA_PACK}）`,
  run: () => (useStaminaItem("event") ? toast(`イベントのスタミナが ${EV_STAMINA_PACK} 戻った`, "🔥") : toast("菓子店を開いてイベントを始めてから使えます", "🧃")),
});

registerUse(MG.evBoost, {
  label: "使う（イベントのポイント2倍）",
  run: () => {
    if (!useBoost()) toast("菓子店を開いてイベントを始めてから使えます", "🧧");
  },
});
