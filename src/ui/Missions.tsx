import { useState } from "preact/hooks";
import { DAILY_ALL_BONUS, WEEKLY_ALL_BONUS } from "../content/common";
import {
  achievementValue, claimAchievement, claimMission, claimPeriodBonus, missionDef, missionProgress, periodAllDone,
} from "../core/progress";
import { allAchievements, gameById, type Period } from "../core/registry";
import { useSave } from "../core/store";
import { msToNextDay, msToNextWeek } from "../core/time";
import { go } from "./router";
import { Bar, Btn, Countdown, RewardRow } from "./widgets";

function PeriodList({ period }: { period: Period }) {
  const s = useSave();
  const p = period === "daily" ? s.daily : s.weekly;
  const ms = p.missionIds.map(missionDef).filter((m) => !!m);
  const done = p.claimed.length;
  const all = periodAllDone(period);
  return (
    <>
      <div class={`allbonus ${all && !p.bonusClaimed ? "ready" : ""}`}>
        <div>
          <div class="ab-title">全達成ボーナス</div>
          <RewardRow rewards={period === "daily" ? DAILY_ALL_BONUS : WEEKLY_ALL_BONUS} size={26} />
        </div>
        <div class="ab-right">
          <Bar value={done} max={ms.length} label={`${done}/${ms.length}`} color="linear-gradient(90deg,#ffd75e,#ff6aa2)" />
          <Btn kind="gold" small disabled={!all || p.bonusClaimed} onClick={() => claimPeriodBonus(period)}>
            {p.bonusClaimed ? "受取済" : "受け取る"}
          </Btn>
        </div>
      </div>
      <div class="reset-at">
        <Countdown until={Date.now() + (period === "daily" ? msToNextDay() : msToNextWeek())} prefix="更新まで " />
      </div>
      {ms.map((m) => {
        const prog = missionProgress(m!);
        const claimed = p.claimed.includes(m!.id);
        const ready = !claimed && prog >= m!.target;
        const g = m!.game ? gameById(m!.game) : undefined;
        return (
          <div class={`mission ${ready ? "ready" : ""} ${claimed ? "claimed" : ""}`}>
            <div class="m-icon">{g?.icon ?? "⭐"}</div>
            <div class="m-body">
              <div class="m-label">{m!.label}</div>
              <Bar value={prog} max={m!.target} label={`${prog}/${m!.target}`} />
              <div class="m-rewards">
                <RewardRow rewards={m!.rewards} size={20} />
                <span class="m-passxp">パス+{m!.passXp}</span>
              </div>
            </div>
            {claimed ? (
              <div class="m-done">済</div>
            ) : ready ? (
              <Btn kind="gold" small onClick={() => claimMission(m!.id)}>
                受取
              </Btn>
            ) : g ? (
              <Btn kind="ghost" small onClick={() => go({ name: "game", id: g.id })}>
                挑戦
              </Btn>
            ) : (
              <div />
            )}
          </div>
        );
      })}
    </>
  );
}

function Achievements() {
  const s = useSave();
  const list = allAchievements()
    .map((a) => {
      const done = s.achievements[a.id] ?? 0;
      const tier = a.tiers[done];
      const v = achievementValue(a.key);
      return { a, done, tier, v, ready: !!tier && v >= tier.target };
    })
    .sort((x, y) => Number(y.ready) - Number(x.ready) || Number(!x.tier) - Number(!y.tier));
  return (
    <>
      {list.map(({ a, done, tier, v, ready }) => {
        const g = a.game ? gameById(a.game) : undefined;
        return (
          <div class={`mission ${ready ? "ready" : ""} ${!tier ? "claimed" : ""}`}>
            <div class="m-icon">{g?.icon ?? "🏆"}</div>
            <div class="m-body">
              <div class="m-label">
                {a.label.replace("{n}", String(tier?.target ?? a.tiers[a.tiers.length - 1].target))}
                <span class="tier">
                  {"◆".repeat(done)}
                  {"◇".repeat(a.tiers.length - done)}
                </span>
              </div>
              {tier && <Bar value={Math.min(v, tier.target)} max={tier.target} label={`${Math.min(v, tier.target)}/${tier.target}`} />}
              {tier && <RewardRow rewards={tier.rewards} size={20} />}
            </div>
            {!tier ? (
              <div class="m-done">完</div>
            ) : (
              <Btn kind="gold" small disabled={!ready} onClick={() => claimAchievement(a.id)}>
                受取
              </Btn>
            )}
          </div>
        );
      })}
    </>
  );
}

export function Missions() {
  const [tab, setTab] = useState<"daily" | "weekly" | "ach">("daily");
  return (
    <div class="missions">
      <div class="seg">
        {(
          [
            ["daily", "デイリー"],
            ["weekly", "ウィークリー"],
            ["ach", "実績"],
          ] as const
        ).map(([k, l]) => (
          <button class={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      {tab === "ach" ? <Achievements /> : <PeriodList period={tab} />}
    </div>
  );
}
