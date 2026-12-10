import { Icon } from "../art/Art";
import { item, fmtYen, YEN } from "../core/items";
import { PASS, claimAllPass, claimPass, passLevel } from "../core/progress";
import { product } from "../core/shop";
import { useSave } from "../core/store";
import { seasonEnd } from "../core/time";
import { Bar, Btn } from "./kit";
import { confirmBuy } from "./popups";
import { Countdown, Ratio } from "./widgets";
import type { Reward } from "../core/items";

/** プレミアムパスで戻ってくる ¥ の合計 */
export const passYenBack = () =>
  PASS.premium
    .flat()
    .filter((r) => r.item === YEN)
    .reduce((a, r) => a + r.n, 0);

type CellState = "locked" | "ready" | "got" | "future";

/** 受け取れるマスだけ浮かせ、ほかはくぼみにする */
function Cell({ rewards, state, onClick }: { rewards: Reward[]; state: CellState; onClick: () => void }) {
  return (
    <button
      class={`pass-cell w-full ${state === "ready" ? "pass-cell-ready" : "well"} ${state === "future" || state === "got" ? "opacity-45" : ""}`}
      onClick={onClick}
      disabled={state === "got" || state === "future"}
    >
      {rewards.map((r) => (
        <span class={`flex flex-col items-center text-xs font-bold tabular-nums ${r.item === YEN ? "text-yen" : ""}`}>
          <Icon icon={item(r.item).icon} size={24} />
          {r.item === YEN ? fmtYen(r.n) : `×${r.n.toLocaleString("ja-JP")}`}
        </span>
      ))}
      {state === "got" && <span class="absolute right-1 bottom-0.5 text-xs">✔</span>}
      {state === "ready" && <span class="absolute top-1 right-1 size-2 rounded-full bg-notice" />}
    </button>
  );
}

export function Pass() {
  const s = useSave();
  const lv = passLevel();
  const pass = product("pass")!;
  const plus = product("passplus")!;
  const xp = lv >= PASS.levels ? PASS.xpPerLevel : s.pass.xp % PASS.xpPerLevel;
  return (
    <div class="flex flex-col gap-5">
      <div>
        <div class="flex items-baseline justify-between">
          <h2 class="txt-edge m-0 text-xl font-black">シーズンパス</h2>
          <Countdown until={seasonEnd()} prefix="終了まで " />
        </div>
        <div class="mt-2 flex items-center gap-3">
          <span class="txt-edge text-2xl font-black tabular-nums">Lv{lv}</span>
          <Bar class="flex-1" value={xp} max={PASS.xpPerLevel} label={`${xp}/${PASS.xpPerLevel}`} />
        </div>
      </div>

      {!s.pass.premium ? (
        <div class="text-center">
          <div class="text-lg font-black">
            <span class="text-3xl text-yen">{fmtYen(passYenBack())}</span> が戻ってくる！
          </div>
          <div class="jisshitsu mt-1">実質無料</div>
          <div class="mt-2 grid grid-cols-2 gap-3">
            <div class="relative pt-12">
              <Ratio ratio={pass.ratio} />
              <Btn act="buyYen" tone="main" onClick={() => confirmBuy(pass)}>
                プレミアム {fmtYen(pass.price)}
              </Btn>
            </div>
            <div class="relative pt-12">
              <Ratio ratio={plus.ratio} />
              <Btn act="buyYen" onClick={() => confirmBuy(plus)}>
                プレミアム+ {fmtYen(plus.price)}
              </Btn>
            </div>
          </div>
        </div>
      ) : (
        <div class="text-center font-bold text-yen">👑 プレミアムパス有効{s.pass.plus ? "（+）" : ""}</div>
      )}

      <Btn tone={s.pass.premium ? "main" : "soft"} onClick={claimAllPass}>
        まとめて受け取る
      </Btn>

      <div class="panel px-2 pt-2 pb-3">
        <div class="grid grid-cols-[2.5rem_1fr_1fr] gap-2 pb-2 text-center">
          <span />
          <span class="sec-title justify-self-center">無料</span>
          <span class={`sec-title justify-self-center ${s.pass.premium ? "text-yen" : ""}`}>{s.pass.premium ? "プレミアム" : "🔒 プレミアム"}</span>
        </div>
        <div>
          {PASS.free.map((f, i) => {
            const L = i + 1;
            const reached = L <= lv;
            const fs: CellState = s.pass.free.includes(L) ? "got" : reached ? "ready" : "future";
            const ps: CellState = !s.pass.premium ? "locked" : s.pass.prem.includes(L) ? "got" : reached ? "ready" : "future";
            return (
              <div class="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-2 py-1.5">
                <span class={`pass-lv ${reached ? "pass-lv-reached" : ""} ${L < PASS.free.length && L + 1 <= lv ? "pass-rail-reached" : ""}`}>
                  <span class={`pass-node tabular-nums ${L % 10 === 0 ? "pass-node-big" : ""}`}>{L}</span>
                </span>
                <Cell rewards={f} state={fs} onClick={() => claimPass("free", L)} />
                <div class={s.pass.premium ? "" : "opacity-50"}>
                  <Cell rewards={PASS.premium[i]} state={ps} onClick={() => (s.pass.premium ? claimPass("prem", L) : confirmBuy(pass))} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
