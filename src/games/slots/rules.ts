// 値段・配布・区切りの定数。画面を読み込まずに読めるよう、ここに置く（攻略wikiとバランス確認から読む）

/** 1ラインに賭けるメダルの段階。1回に使うメダルは ライン数×BET */
export const BETS = [1, 2, 5];

/** 毎日1回、ロビーで受け取れるメダル */
export const DAILY_MEDALS = 300;

/** ジェムとの交換。多くまとめるほど1枚が安い */
export const EXCHANGES = [
  { gems: 20, medals: 100 },
  { gems: 100, medals: 550 },
  { gems: 300, medals: 1800 },
];

/** お金を払って回した回数がこれだけたまるごとに、1回遊び終えたことにする（reportPlay） */
export const PLAY_SPINS = 80;

/** 1回で戻ったメダルが、その回のBET（1回に使うメダル）の何倍以上なら大当たりの演出にするか */
export const BIG_WIN = 10;
export const MEGA_WIN = 50;

/** オートで回す回数の選択肢と、止める条件の選択肢 */
export const AUTO_COUNTS = [10, 25, 50, 100];
export const AUTO_LOSS_LIMITS = [0, 100, 300, 1000];
export const AUTO_WIN_STOPS = [0, 10, 50];

/** メダルが足りなくなったときに出す期間限定オファー */
export const OFFER_ID = "offer.slots";
export const OFFER_MS = 30 * 60_000;

/** リールが回り始めてから1本目が止まるまでと、次のリールが止まるまでの間（ミリ秒） */
export const REEL_MS = 650;
export const REEL_GAP_MS = 200;
/** オートで、止まってから次を回すまでの間。当たったときは演出のぶん長く待つ */
export const AUTO_PAUSE_MS = 350;
export const WIN_PAUSE_MS = 900;

/** 1回転にかかる時間の目安（秒）。オートで回したとき。バランス確認で遊べる時間に直すのに使う */
export function spinSeconds(reels: number, hit: number): number {
  return (REEL_MS + REEL_GAP_MS * (reels - 1) + AUTO_PAUSE_MS + hit * WIN_PAUSE_MS) / 1000;
}
