import { VIP_THRESHOLDS, acctLevelRewards, acctXpNeed, vipLevel, vipPerkLines } from "../content/common";
import { fmtNum, fmtYen } from "../core/items";
import { allGames } from "../core/registry";
import { S, commit, useSave } from "../core/store";
import { openVip } from "./popups";
import { go } from "./router";
import { Avatar, Bar, Btn, RewardRow } from "./widgets";

/** メニューから開くページの見出し。戻るとホームへ */
export function PageHead({ title }: { title: string }) {
  return (
    <div class="page-head">
      <button class="back" onClick={() => go({ name: "home" })}>
        ←
      </button>
      <h2>{title}</h2>
    </div>
  );
}

export function Profile() {
  const s = useSave();
  const need = acctXpNeed(s.acct.level);
  const vip = vipLevel(s.spent);
  const next = VIP_THRESHOLDS[vip + 1];
  const plays = allGames().map((g) => ({ g, n: s.stats[`play.${g.id}`] ?? 0 }));
  return (
    <div class="profile">
      <PageHead title="プロフィール" />
      <div class="prof-card">
        <Avatar name={s.acct.name} size={84} />
        <input
          class="prof-name"
          value={s.acct.name}
          maxLength={12}
          onChange={(e) => {
            S().acct.name = (e.target as HTMLInputElement).value || "プレイヤー";
            commit();
          }}
        />
        <div class="muted small">名前をタップして変えられます</div>
      </div>

      <section class="prof-sec">
        <div class="prof-sec-head">
          <b>アカウントレベル</b>
          <span class="prof-big">Lv{s.acct.level}</span>
        </div>
        <p class="muted small">どのゲームを遊んでも、ミッションを達成しても経験値が入ります。レベルが上がるたびに報酬がもらえます。</p>
        <Bar value={s.acct.xp} max={need} color="linear-gradient(90deg,#4cd3ff,#7c5cff)" label={`${fmtNum(s.acct.xp)} / ${fmtNum(need)}`} />
        <div class="prof-next">
          <small>Lv{s.acct.level + 1} の報酬</small>
          <RewardRow rewards={acctLevelRewards(s.acct.level + 1)} size={20} />
        </div>
      </section>

      <section class="prof-sec">
        <div class="prof-sec-head">
          <b>VIP</b>
          <span class="prof-big vip">VIP{vip}</span>
        </div>
        <p class="muted small">ショップで使った額の合計でランクが上がり、毎日のジェムなどの特典が増えます。</p>
        <div class="prof-vip-row">
          <span>
            累計購入額 <b>{fmtYen(s.spent)}</b>
          </span>
          {next !== undefined && <span class="muted small">VIP{vip + 1} まであと {fmtYen(next - s.spent)}</span>}
        </div>
        {vip > 0 && (
          <ul class="prof-perks">
            {vipPerkLines(vip).map((l) => (
              <li>{l}</li>
            ))}
          </ul>
        )}
        <Btn kind="ghost" small onClick={openVip}>
          ランクごとの特典を見る
        </Btn>
      </section>

      <section class="prof-sec">
        <b>記録</b>
        <div class="stat-grid">
          <div>
            <small>累計購入額</small>
            <b>{fmtYen(s.spent)}</b>
          </div>
          <div>
            <small>稼いだ残高</small>
            <b>{fmtYen(s.stats["earned.yen"] ?? 0)}</b>
          </div>
          <div>
            <small>使ったジェム</small>
            <b>💎{fmtNum(s.stats["spent.gem"] ?? 0)}</b>
          </div>
          <div>
            <small>ログイン</small>
            <b>{s.login.total}日</b>
          </div>
          {plays.map(({ g, n }) => (
            <div>
              <small>
                {g.icon} {g.name}
              </small>
              <b>{n}回</b>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
