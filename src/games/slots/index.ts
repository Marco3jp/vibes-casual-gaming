import { achievements, missions } from "./missions";
import { GAME_INFO } from "./info";
import { registerGame } from "../../core/registry";
import { S } from "../../core/store";
import { devForce } from "./dev";
import { SLOTS_ITEMS, SL } from "./items";
import { SlotsCatalog } from "./SlotsCatalog";
import { SlotsScreen } from "./Slots";
import { dailyReady, engineOf } from "./state";

registerGame({
  ...GAME_INFO,
  items: SLOTS_ITEMS,
  missions,
  achievements,
  Screen: SlotsScreen,
  Catalog: SlotsCatalog,
  badge: () => (dailyReady() ? 1 : 0),
  status: () => {
    const medals = `🪙${(S().inv[SL.medal] ?? 0).toLocaleString("ja-JP")}`;
    if (dailyReady()) return `${medals}　配布あり`;
    if (engineOf("deep").fsLeft > 0) return `${medals}　フリースピン残り${engineOf("deep").fsLeft}`;
    return `${medals}　第${engineOf("comet").chapter + 1}章`;
  },
});

// 開発サーバーのときだけ、コンソールや撮影のスクリプトから次の回転の止まる位置を指定できるようにする（dev.ts）
if (import.meta.env.DEV) Object.assign(window, { __slots: { force: devForce } });
