import { VIP_THRESHOLDS, acctLevelRewards, acctXpNeed, vipLevel, vipPerkLines } from "../content/common";
import { fmtNum, fmtYen } from "../core/items";
import { allGames } from "../core/registry";
import { S, commit, useSave } from "../core/store";
import { Bar, Btn, Help, PageHead, Section, Stats } from "./kit";
import { openVip } from "./popups";
import { Avatar, RewardRow } from "./widgets";

export function Profile() {
  const s = useSave();
  const need = acctXpNeed(s.acct.level);
  const vip = vipLevel(s.spent);
  const next = VIP_THRESHOLDS[vip + 1];
  return (
    <div>
      <PageHead title="プロフィール" />
      <div class="flex flex-col items-center gap-2 py-4">
        <Avatar name={s.acct.name} size={84} />
        <label class="flex items-center gap-1">
          <input
            class="w-40 border-b border-transparent bg-transparent text-center text-xl font-black outline-none focus:border-line"
            value={s.acct.name}
            maxLength={12}
            onChange={(e) => {
              S().acct.name = (e.target as HTMLInputElement).value || "プレイヤー";
              commit();
            }}
          />
          <span class="text-muted">✎</span>
        </label>
      </div>

      <Section class="panel p-3">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span class="txt-edge font-black">アカウントレベル</span>
          <Help>どのゲームを遊んでも、ミッションを達成しても経験値が入ります。レベルが上がるたびに報酬がもらえます。</Help>
          <span class="txt-edge ml-auto text-2xl font-black">Lv{s.acct.level}</span>
        </div>
        <Bar class="mt-2" value={s.acct.xp} max={need} label={`${fmtNum(s.acct.xp)} / ${fmtNum(need)}`} />
        <div class="mt-2 flex items-center justify-between text-sm">
          <span class="text-muted">Lv{s.acct.level + 1} の報酬</span>
          <RewardRow rewards={acctLevelRewards(s.acct.level + 1)} size={20} />
        </div>
      </Section>

      <Section class="panel p-3">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span class="txt-edge font-black">VIP</span>
          <Help>ショップで使った額の合計でランクが上がり、毎日のジェムなどの特典が増えます。</Help>
          <span class="txt-edge ml-auto text-2xl font-black text-yen">VIP{vip}</span>
        </div>
        <div class="mt-2 flex items-baseline justify-between text-sm">
          <span>
            累計購入額 <b class="text-yen">{fmtYen(s.spent)}</b>
          </span>
          {next !== undefined && <span class="text-muted">VIP{vip + 1} まであと {fmtYen(next - s.spent)}</span>}
        </div>
        {vip > 0 && (
          <ul class="mt-2 list-disc pl-5 text-sm">
            {vipPerkLines(vip).map((l) => (
              <li>{l}</li>
            ))}
          </ul>
        )}
        <Btn class="mt-3" onClick={openVip}>
          ランクごとの特典を見る
        </Btn>
      </Section>

      <Section title="記録">
        <Stats
          items={[
            { label: "稼いだ残高", value: <span class="text-yen">{fmtYen(s.stats["earned.yen"] ?? 0)}</span> },
            { label: "使ったジェム", value: `💎${fmtNum(s.stats["spent.gem"] ?? 0)}` },
            { label: "ログイン", value: `${s.login.total}日` },
            ...allGames().map((g) => ({ label: `${g.icon} ${g.name}`, value: `${s.stats[`play.${g.id}`] ?? 0}回` })),
          ]}
        />
      </Section>
    </div>
  );
}
