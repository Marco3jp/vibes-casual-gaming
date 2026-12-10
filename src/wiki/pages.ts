// 攻略wikiの全ページ。ゲームを足したら、そのゲームの wiki.tsx をここの GAME_WIKIS に足す
import { registerItems } from "../core/items";
import { PUZZLE_ITEMS } from "../games/puzzle/items";
import { puzzleWiki } from "../games/puzzle/wiki";
import { RPG_ITEMS } from "../games/rpg/items";
import { rpgWiki } from "../games/rpg/wiki";
import { SURVIVOR_ITEMS } from "../games/survivor/items";
import { survivorWiki } from "../games/survivor/wiki";
import { MERGE_ITEMS } from "../games/merge/items";
import { mergeWiki } from "../games/merge/wiki";
import { SLOTS_ITEMS } from "../games/slots/items";
import { slotsWiki } from "../games/slots/wiki";
import { commonPages } from "./common";
import type { GameWiki, WikiPage } from "./parts";

// ゲームの画面を読み込まないので、アイテムの名前とアイコンはここで登録する
registerItems([...PUZZLE_ITEMS, ...SURVIVOR_ITEMS, ...RPG_ITEMS, ...MERGE_ITEMS, ...SLOTS_ITEMS]);

export const GAME_WIKIS: GameWiki[] = [puzzleWiki, survivorWiki, rpgWiki, mergeWiki, slotsWiki];

export const PAGES: WikiPage[] = [...commonPages(GAME_WIKIS), ...GAME_WIKIS.flatMap((g) => g.pages)];

const BY_NAME = new Map(PAGES.map((p) => [p.name, p]));

export function pageByName(name: string): WikiPage | undefined {
  return BY_NAME.get(name);
}
