import { Icon } from "../art/Art";
import { item, fmtYen, YEN } from "../core/items";
import { PASS, claimAllPass, claimPass, passLevel } from "../core/progress";
import { product } from "../core/shop";
import { useSave } from "../core/store";
import { seasonEnd } from "../core/time";
import { confirmBuy } from "./popups";
import { Bar, Btn, Countdown, Ratio } from "./widgets";
import type { Reward } from "../core/items";

function Cell({ rewards, state, onClick }: { rewards: Reward[]; state: "locked" | "ready" | "got" | "future"; onClick: () => void }) {
  return (
    <button class={`pass-cell ${state}`} onClick={onClick} disabled={state === "got" || state === "future"}>
      {rewards.map((r) => (
        <span class={`pc-item ${r.item === YEN ? "yen" : ""}`}>
          <Icon icon={item(r.item).icon} size={26} />
          <small>{r.item === YEN ? fmtYen(r.n) : `×${r.n.toLocaleString("ja-JP")}`}</small>
        </span>
      ))}
      {state === "locked" && <span class="lock">🔒</span>}
      {state === "got" && <span class="check">✔</span>}
    </button>
  );
}

export function Pass() {
  const s = useSave();
  const lv = passLevel();
  const pass = product("pass")!;
  const plus = product("passplus")!;
  const yenBack = PASS.premium.flat().filter((r) => r.item === YEN).reduce((a, r) => a + r.n, 0);
  return (
    <div class="pass">
      <div class="pass-head">
        <div class="ph-title">シーズンパス</div>
        <Countdown until={seasonEnd()} prefix="シーズン終了まで " />
        <div class="ph-lv">
          <span class="ph-lvnum">Lv{lv}</span>
          <Bar value={lv >= PASS.levels ? PASS.xpPerLevel : s.pass.xp % PASS.xpPerLevel} max={PASS.xpPerLevel} label={`${s.pass.xp % PASS.xpPerLevel}/${PASS.xpPerLevel}`} color="linear-gradient(90deg,#ffd75e,#ff8a3d)" />
        </div>
        <div class="muted small">ゲームを遊ぶ・ミッションを達成するとパス経験値が貯まる</div>
      </div>
      {!s.pass.premium ? (
        <div class="pass-buy">
          <div class="pb-yenback">
            <b>{fmtYen(yenBack)}</b> が戻ってくる！
            <br />
            <span class="jisshitsu">実質無料</span>
          </div>
          <div class="pass-buy-btns">
            <div class="pbb">
              <Ratio ratio={pass.ratio} />
              <Btn kind="gold" onClick={() => confirmBuy(pass)}>
                プレミアム {fmtYen(pass.price)}
              </Btn>
            </div>
            <div class="pbb">
              <Ratio ratio={plus.ratio} />
              <Btn kind="pink" onClick={() => confirmBuy(plus)}>
                プレミアム+ {fmtYen(plus.price)}
              </Btn>
            </div>
          </div>
        </div>
      ) : (
        <div class="pass-on">👑 プレミアムパス有効{s.pass.plus ? "（+）" : ""}</div>
      )}
      <Btn kind="primary" onClick={claimAllPass}>
        まとめて受け取る
      </Btn>
      <div class="pass-cols">
        <span>Lv</span>
        <span>無料</span>
        <span class="prem">プレミアム</span>
      </div>
      <div class="pass-track">
        {PASS.free.map((f, i) => {
          const L = i + 1;
          const reached = L <= lv;
          const fs = s.pass.free.includes(L) ? "got" : reached ? "ready" : "future";
          const ps = !s.pass.premium ? "locked" : s.pass.prem.includes(L) ? "got" : reached ? "ready" : "future";
          return (
            <div class={`pass-row ${reached ? "reached" : ""} ${L % 10 === 0 ? "milestone" : ""}`}>
              <div class="pr-lv">{L}</div>
              <Cell rewards={f} state={fs} onClick={() => claimPass("free", L)} />
              <Cell rewards={PASS.premium[i]} state={ps} onClick={() => (s.pass.premium ? claimPass("prem", L) : confirmBuy(pass))} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
