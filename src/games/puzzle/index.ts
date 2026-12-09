import { achievements, missions } from "./missions";
import { addRaw, pay, toast } from "../../core/economy";
import { registerGame, registerUse } from "../../core/registry";
import { commit } from "../../core/store";
import { PUZZLE_ITEMS, PZ } from "./items";
import { PuzzleScreen } from "./Puzzle";
import { PuzzleCatalog } from "./PuzzleCatalog";
import { currentStage, infinite, maxLives, pz, syncLives } from "./state";

registerGame({
  id: "puzzle",
  name: "プリズムポップ",
  tagline: "3つそろえて消すパズル。氷と箱を壊して進もう",
  genre: "ライト",
  icon: "💠",
  hue: 320,
  theme: "prism",
  items: PUZZLE_ITEMS,
  missions,
  achievements,
  Screen: PuzzleScreen,
  Catalog: PuzzleCatalog,
  badge: () => {
    syncLives();
    return pz().lives >= maxLives() ? 1 : 0;
  },
  status: () => {
    syncLives();
    return `ステージ ${currentStage()}　${infinite() ? "💗∞" : `❤️ ${pz().lives}/${maxLives()}`}`;
  },
});

registerUse("acct:drink", {
  label: "パズルのライフを全回復",
  run: () => {
    if (!pay([{ item: "acct:drink", n: 1 }])) return;
    pz().lives = maxLives();
    commit();
    toast("ライフが全回復した", "❤️");
  },
});

registerUse(PZ.inf30, {
  label: "使う（30分ライフ無限）",
  run: () => {
    addRaw(PZ.inf30, -1);
    const st = pz();
    st.infUntil = Math.max(Date.now(), st.infUntil) + 30 * 60_000;
    commit();
    toast("ライフ無限 発動中！", "💗");
  },
});

