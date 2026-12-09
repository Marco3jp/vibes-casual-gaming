import { useState } from "preact/hooks";
import { DAILY_ALL_BONUS, WEEKLY_ALL_BONUS } from "../content/common";
import {
  achievementValue, badgeCounts, claimAchievement, claimMission, claimPeriodBonus, missionDef, missionProgress, periodAllDone,
} from "../core/progress";
import { allAchievements, gameById, type Period } from "../core/registry";
import { useSave } from "../core/store";
import { msToNextDay, msToNextWeek } from "../core/time";
import { Bar, Btn, List, Row, Tabs } from "./kit";
import { go } from "./router";
import { Countdown, RewardRow } from "./widgets";

function PeriodList({ period }: { period: Period }) {
  const s = useSave();
  const p = period === "daily" ? s.daily : s.weekly;
  const ms = p.missionIds.map(missionDef).filter((m) => !!m);
  const done = p.claimed.length;
  const all = periodAllDone(period);
  return (
    <>
      <div class="flex items-center gap-4 py-3">
        <div class="min-w-0 flex-1">
          <div class="flex items-baseline justify-between">
            <span class="font-bold">全達成ボーナス</span>
            <Countdown until={Date.now() + (period === "daily" ? msToNextDay() : msToNextWeek())} prefix="更新まで " />
          </div>
          <RewardRow rewards={period === "daily" ? DAILY_ALL_BONUS : WEEKLY_ALL_BONUS} size={24} />
          <Bar class="mt-2" value={done} max={ms.length} label={`${done}/${ms.length}`} />
        </div>
        <Btn small tone={all && !p.bonusClaimed ? "main" : "soft"} disabled={!all || p.bonusClaimed} onClick={() => claimPeriodBonus(period)}>
          {p.bonusClaimed ? "受取済" : "受け取る"}
        </Btn>
      </div>
      <List class="border-t border-line">
        {ms.map((m) => {
          const prog = missionProgress(m!);
          const claimed = p.claimed.includes(m!.id);
          const ready = !claimed && prog >= m!.target;
          const g = m!.game ? gameById(m!.game) : undefined;
          return (
            <Row
              icon={g?.icon ?? "⭐"}
              dim={claimed}
              action={
                claimed ? (
                  <span class="text-sm text-muted">済</span>
                ) : ready ? (
                  <Btn small onClick={() => claimMission(m!.id)}>
                    受取
                  </Btn>
                ) : g ? (
                  <Btn small tone="ghost" onClick={() => go({ name: "game", id: g.id })}>
                    挑戦
                  </Btn>
                ) : undefined
              }
            >
              <div class="font-bold">{m!.label}</div>
              <Bar class="my-1.5" value={prog} max={m!.target} label={`${prog}/${m!.target}`} />
              <RewardRow rewards={m!.rewards} size={18}>
                <span class="text-xs font-bold text-muted">パス+{m!.passXp}</span>
              </RewardRow>
            </Row>
          );
        })}
      </List>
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
    <List>
      {list.map(({ a, done, tier, v, ready }) => {
        const g = a.game ? gameById(a.game) : undefined;
        return (
          <Row
            icon={g?.icon ?? "🏆"}
            dim={!tier}
            action={
              !tier ? (
                <span class="text-sm text-muted">完</span>
              ) : (
                <Btn small disabled={!ready} onClick={() => claimAchievement(a.id)}>
                  受取
                </Btn>
              )
            }
          >
            <div class="flex items-baseline justify-between gap-2 font-bold">
              {a.label.replace("{n}", String(tier?.target ?? a.tiers[a.tiers.length - 1].target))}
              <span class="flex-none text-xs tracking-tighter text-muted">
                {"◆".repeat(done)}
                {"◇".repeat(a.tiers.length - done)}
              </span>
            </div>
            {tier && <Bar class="my-1.5" value={Math.min(v, tier.target)} max={tier.target} label={`${Math.min(v, tier.target)}/${tier.target}`} />}
            {tier && <RewardRow rewards={tier.rewards} size={18} />}
          </Row>
        );
      })}
    </List>
  );
}

export function Missions() {
  const [tab, setTab] = useState<"daily" | "weekly" | "ach">("daily");
  const b = badgeCounts();
  return (
    <div>
      <Tabs
        class="mb-2"
        value={tab}
        onChange={setTab}
        items={[
          { id: "daily", label: "デイリー", badge: b.daily },
          { id: "weekly", label: "ウィークリー", badge: b.weekly },
          { id: "ach", label: "実績", badge: b.ach },
        ]}
      />
      {tab === "ach" ? <Achievements /> : <PeriodList period={tab} />}
    </div>
  );
}
