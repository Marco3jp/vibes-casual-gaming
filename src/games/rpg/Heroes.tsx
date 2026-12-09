import { useState } from "preact/hooks";
import { Emblem, Icon } from "../../art/Art";
import { play } from "../../core/audio";
import { count } from "../../core/economy";
import { item } from "../../core/items";
import { track } from "../../core/progress";
import { commit, useSave } from "../../core/store";
import { confetti } from "../../ui/fx";
import { Sheet, closeModal, openModal } from "../../ui/modal";
import { Btn } from "../../ui/widgets";
import { MAX_RANK, PASSIVE_INFO, ROLE_INFO, levelCap, rankCost } from "./data";
import { ElemBadge, HeroCard, Stars, heroSpec } from "./HeroCard";
import { applyLevel, canRankUp, hero, planLevel, powerOfOwned, rankUp, rpg, statsOf, type OwnedHero } from "./logic";
import { ELEMENTS, ELEMENT_INFO, RP, type Element } from "./items";

function HeroDetail({ id }: { id: string }) {
  useSave();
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
    <Sheet title={`${h.title}`}>
      <div class={`hd-top r${h.rarity}`} style={{ "--hue": ELEMENT_INFO[h.element].hue }}>
        <Emblem spec={heroSpec(h)} size={150} />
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
      <div class="hd-stats">
        <div>
          <small>Lv</small>
          <b>
            {o.lv}/{cap}
          </b>
        </div>
        <div>
          <small>HP</small>
          <b>{st.hp.toLocaleString("ja-JP")}</b>
        </div>
        <div>
          <small>攻撃</small>
          <b>{st.atk}</b>
        </div>
        <div>
          <small>防御</small>
          <b>{st.def}</b>
        </div>
        <div>
          <small>素早さ</small>
          <b>{st.spd}</b>
        </div>
        <div>
          <small>ランク</small>
          <b>
            {o.rank}/{MAX_RANK}
          </b>
        </div>
      </div>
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
          <div class="muted small">
            経験値アイテム：{[RP.exp1, RP.exp2, RP.exp3].map((x) => `${item(x).name}×${count(x)}`).join("　")}
          </div>
          <div class="row gap">
            <Btn kind="primary" disabled={plan1.lv === o.lv} onClick={() => lvUp(o.lv + 1)}>
              Lv+1
            </Btn>
            <Btn kind="primary" disabled={planLevel(o, o.lv + 5).lv === o.lv} onClick={() => lvUp(o.lv + 5)}>
              Lv+5
            </Btn>
            <Btn kind="gold" disabled={planMax.lv === o.lv} onClick={() => lvUp(cap)}>
              Lv{planMax.lv}まで
            </Btn>
          </div>
          {plan1.lv === o.lv && <div class="neg small center">経験値アイテムかゴールドが足りない。ステージの周回・放置報酬・ダンジョンで集めよう</div>}
        </div>
      ) : canRankUp(o) ? (
        <div class="hd-lvup">
          <div class="row gap center">
            {rankCost(o.rank, h.element).map((c) => (
              <span class={count(c.item) < c.n ? "neg" : ""}>
                <Icon icon={item(c.item).icon} size={20} /> {count(c.item).toLocaleString("ja-JP")}/{c.n.toLocaleString("ja-JP")}
              </span>
            ))}
          </div>
          <Btn kind="gold" onClick={rank}>
            限界突破（上限 Lv{levelCap(o.rank + 1)}）
          </Btn>
        </div>
      ) : (
        <div class="muted center">最大まで育っている</div>
      )}
      <Btn
        kind={inTeam ? "ghost" : "green"}
        onClick={() => {
          const team = rpg().team;
          if (inTeam) rpg().team = team.filter((x) => x !== id);
          else if (team.length < 5) team.push(id);
          else team[team.length - 1] = id;
          commit();
          closeModal();
        }}
      >
        {inTeam ? "パーティから外す" : "パーティに入れる"}
      </Btn>
    </Sheet>
  );
}

export function openHero(id: string) {
  const st = rpg();
  st.fresh = st.fresh.filter((x) => x !== id);
  commit();
  openModal(() => <HeroDetail id={id} />);
}

export function Heroes() {
  useSave();
  const st = rpg();
  const [el, setEl] = useState<Element | "all">("all");
  const list = Object.values(st.heroes)
    .filter((o) => el === "all" || hero(o.id).element === el)
    .sort((a, b) => hero(b.id).rarity - hero(a.id).rarity || powerOfOwned(b) - powerOfOwned(a));
  return (
    <div class="heroes">
      <div class="chips-scroll">
        <button class={`chip-tab ${el === "all" ? "on" : ""}`} onClick={() => setEl("all")}>
          すべて（{Object.keys(st.heroes).length}）
        </button>
        {ELEMENTS.map((e) => (
          <button class={`chip-tab ${el === e ? "on" : ""}`} onClick={() => setEl(e)}>
            {ELEMENT_INFO[e].icon}
          </button>
        ))}
      </div>
      <div class="hero-grid">
        {list.map((o: OwnedHero) => (
          <HeroCard h={hero(o.id)} lv={o.lv} dupes={o.dupes} size={62} onClick={() => openHero(o.id)} sel={st.team.includes(o.id)} fresh={st.fresh.includes(o.id)} animate={false} />
        ))}
      </div>
    </div>
  );
}
