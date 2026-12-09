import { useState } from "preact/hooks";
import { Emblem, Icon } from "../../art/Art";
import { play } from "../../core/audio";
import { count } from "../../core/economy";
import { item } from "../../core/items";
import { track } from "../../core/progress";
import { commit, useSave } from "../../core/store";
import { confetti } from "../../ui/fx";
import { Btn, Join, Stats, Tabs } from "../../ui/kit";
import { MAX_RANK, PASSIVE_INFO, ROLE_INFO, levelCap, rankCost } from "./data";
import { ElemBadge, HeroCard, Stars, heroSpec } from "./HeroCard";
import { applyLevel, canRankUp, hero, planLevel, powerOfOwned, rankUp, rpg, statsOf, type OwnedHero } from "./logic";
import { ELEMENTS, ELEMENT_INFO, RP, type Element } from "./items";

/** キャラのページ。一覧の並び（ids）の中で前後のキャラへ移れる */
export function HeroPage({ id, ids, onMove, onBack }: { id: string; ids: string[]; onMove: (id: string) => void; onBack: () => void }) {
  useSave();
  const at = ids.indexOf(id);
  const prev = at > 0 ? ids[at - 1] : null;
  const next = at >= 0 && at < ids.length - 1 ? ids[at + 1] : null;
  const o = rpg().heroes[id];
  const h = hero(id);
  const st = statsOf(o);
  const cap = levelCap(o.rank);
  const plan1 = planLevel(o, o.lv + 1);
  const planMax = planLevel(o, cap);
  const inTeam = rpg().team.includes(id);
  const lvUp = (target: number) => {
    const before = o.lv;
    if (applyLevel(o, target)) {
      play("levelup");
      track("rpg.levelup", o.lv - before);
    }
  };
  const rank = () => {
    if (rankUp(o)) {
      play("reveal5");
      confetti(80);
      track("rpg.rankup");
    }
  };
  return (
    <div class={`hero-page r${h.rarity}`} style={{ "--hue": ELEMENT_INFO[h.element].hue }}>
      <div class="gs-top">
        <button class="back" onClick={onBack}>
          ←
        </button>
        <span class="gs-title">キャラ</span>
        {ids.length > 1 && <span class="text-muted text-xs">{at + 1}/{ids.length}</span>}
      </div>
      <div class={`hd-top r${h.rarity}`}>
        <div class="hd-halo" />
        <button class="hd-nav prev" disabled={!prev} onClick={() => prev && (play("tap"), onMove(prev))}>
          ‹
        </button>
        <div class="hd-art" key={id}>
          <Emblem spec={heroSpec(h)} size={220} />
        </div>
        <button class="hd-nav next" disabled={!next} onClick={() => next && (play("tap"), onMove(next))}>
          ›
        </button>
        <div class="hd-title">{h.title}</div>
        <div class="hd-name">{h.name}</div>
        <Stars n={h.rarity} />
        <div class="hd-meta">
          <ElemBadge el={h.element} /> {ROLE_INFO[h.role].icon} {ROLE_INFO[h.role].name}・戦力 <b>{powerOfOwned(o).toLocaleString("ja-JP")}</b>
        </div>
        <div class="hd-dupes">
          凸 {"◆".repeat(o.dupes)}
          {"◇".repeat(5 - o.dupes)}
        </div>
      </div>
      <Stats
        class="my-4"
        items={[
          { label: "Lv", value: `${o.lv}/${cap}` },
          { label: "HP", value: st.hp.toLocaleString("ja-JP") },
          { label: "攻撃", value: st.atk },
          { label: "防御", value: st.def },
          { label: "素早さ", value: st.spd },
          { label: "ランク", value: `${o.rank}/${MAX_RANK}` },
        ]}
      />
      <div class="hd-skill">
        <b>必殺：{h.skill.name}</b>
        <p>{h.skill.desc}</p>
        {h.passives.map((p) => (
          <p>
            <b>◇{PASSIVE_INFO[p].name}</b> {PASSIVE_INFO[p].desc}
          </p>
        ))}
      </div>
      {o.lv < cap ? (
        <div class="hd-lvup">
          <div class="text-xs text-muted">
            経験値アイテム：{[RP.exp1, RP.exp2, RP.exp3].map((x) => `${item(x).name}×${count(x)}`).join("　")}
          </div>
          <Join>
            <Btn class="join-item" disabled={plan1.lv === o.lv} onClick={() => lvUp(o.lv + 1)}>
              Lv+1
            </Btn>
            <Btn class="join-item" disabled={planLevel(o, o.lv + 5).lv === o.lv} onClick={() => lvUp(o.lv + 5)}>
              Lv+5
            </Btn>
            <Btn class="join-item" disabled={planMax.lv === o.lv} onClick={() => lvUp(cap)}>
              Lv{planMax.lv}まで
            </Btn>
          </Join>
          {plan1.lv === o.lv && <div class="text-center text-xs text-bad">経験値アイテムかゴールドが足りない。ステージの周回・放置報酬・ダンジョンで集めよう</div>}
        </div>
      ) : canRankUp(o) ? (
        <div class="hd-lvup">
          <div class="flex justify-center gap-4 text-sm tabular-nums">
            {rankCost(o.rank, h.element).map((c) => (
              <span class={count(c.item) < c.n ? "text-bad" : ""}>
                <Icon icon={item(c.item).icon} size={20} /> {count(c.item).toLocaleString("ja-JP")}/{c.n.toLocaleString("ja-JP")}
              </span>
            ))}
          </div>
          <Btn onClick={rank}>
            限界突破（上限 Lv{levelCap(o.rank + 1)}）
          </Btn>
        </div>
      ) : (
        <div class="text-center text-muted">最大まで育っている</div>
      )}
      <Btn
        act={inTeam ? "cancel" : "confirm"}
        tone={inTeam ? "soft" : "main"}
        onClick={() => {
          const team = rpg().team;
          if (inTeam) rpg().team = team.filter((x) => x !== id);
          else if (team.length < 5) team.push(id);
          else team[team.length - 1] = id;
          commit();
          play("tap");
        }}
      >
        {inTeam ? "パーティから外す" : "パーティに入れる"}
      </Btn>
    </div>
  );
}

/** 新しく手に入れた印を消す */
export function seeHero(id: string) {
  const st = rpg();
  if (!st.fresh.includes(id)) return;
  st.fresh = st.fresh.filter((x) => x !== id);
  commit();
}

export function Heroes({ onOpen }: { onOpen: (id: string, ids: string[]) => void }) {
  useSave();
  const st = rpg();
  const [el, setEl] = useState<Element | "all">("all");
  const list = Object.values(st.heroes)
    .filter((o) => el === "all" || hero(o.id).element === el)
    .sort((a, b) => hero(b.id).rarity - hero(a.id).rarity || powerOfOwned(b) - powerOfOwned(a));
  return (
    <div class="heroes">
      <Tabs<Element | "all">
        kind="line"
        class="mb-3"
        value={el}
        onChange={setEl}
        items={[{ id: "all", label: `すべて（${Object.keys(st.heroes).length}）` }, ...ELEMENTS.map((e) => ({ id: e, label: ELEMENT_INFO[e].icon }))]}
      />
      <div class="hero-grid">
        {list.map((o: OwnedHero) => (
          <HeroCard h={hero(o.id)} lv={o.lv} dupes={o.dupes} size={62} onClick={() => onOpen(o.id, list.map((x) => x.id))} sel={st.team.includes(o.id)} fresh={st.fresh.includes(o.id)} animate={false} />
        ))}
      </div>
    </div>
  );
}
