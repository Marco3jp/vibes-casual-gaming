import type { ComponentType } from "preact";
import { registerItems, type GameId, type ItemDef, type Reward } from "./items";

export type Period = "daily" | "weekly";

export interface MissionDef {
  id: string;
  period: Period;
  game?: GameId;
  /** track() で数える項目の名前 */
  key: string;
  target: number;
  label: string;
  rewards: Reward[];
  passXp: number;
}

export interface AchievementDef {
  id: string;
  game?: GameId;
  key: string;
  /** {n} が目標の数に置き換わる */
  label: string;
  tiers: { target: number; rewards: Reward[] }[];
}

export interface HomeBanner {
  title: string;
  sub: string;
  icon: string;
  hue: number;
  until?: number;
  onClick: () => void;
}

export interface GameModule {
  id: GameId;
  name: string;
  tagline: string;
  genre: "ライト" | "ミドル" | "ヘビー";
  icon: string;
  hue: number;
  /** ゲームの画面で使うテーマ。src/theme.css の daisyui/theme の name */
  theme: string;
  items: ItemDef[];
  missions: MissionDef[];
  achievements: AchievementDef[];
  Screen: ComponentType<{ exit: () => void }>;
  /** ホームの筐体に出す赤丸の数 */
  badge?: () => number;
  /** ホームの筐体の画面に出す状態（ライフ・スタミナなど）。全角スペース（「　」）で区切ると、そこで行を分ける */
  status?: () => string;
  /** ホームのバナーに出す告知（ピックアップ召喚など） */
  banner?: () => HomeBanner | null;
  /** 図鑑ページに出す、このゲームの素材の一覧 */
  Catalog?: ComponentType;
}

/** ゲームの名前と見た目。画面を読み込まずに使えるよう、各ゲームの info.ts に置く（攻略wikiから読む） */
export type GameInfo = Pick<GameModule, "id" | "name" | "tagline" | "genre" | "icon" | "hue" | "theme">;

export interface UseAction {
  label: string;
  run: () => void;
}

const useActions = new Map<string, UseAction[]>();

/** もちものの画面から「使う」でできることを足す */
export function registerUse(itemId: string, action: UseAction) {
  const list = useActions.get(itemId) ?? [];
  list.push(action);
  useActions.set(itemId, list);
}

export function usesOf(itemId: string): UseAction[] {
  return useActions.get(itemId) ?? [];
}

const games: GameModule[] = [];
const extraMissions: MissionDef[] = [];
const extraAchievements: AchievementDef[] = [];

export function registerGame(g: GameModule) {
  if (games.some((x) => x.id === g.id)) return;
  games.push(g);
  registerItems(g.items);
}

export function registerCommon(missions: MissionDef[], achievements: AchievementDef[]) {
  extraMissions.push(...missions);
  extraAchievements.push(...achievements);
}

export function allGames(): GameModule[] {
  return games;
}

export function gameById(id: GameId): GameModule | undefined {
  return games.find((g) => g.id === id);
}

export function allMissions(): MissionDef[] {
  return [...extraMissions, ...games.flatMap((g) => g.missions)];
}

export function allAchievements(): AchievementDef[] {
  return [...extraAchievements, ...games.flatMap((g) => g.achievements)];
}
