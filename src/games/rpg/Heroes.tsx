import { useState } from "preact/hooks";
import { Emblem, Icon } from "../../art/Art";
import { play } from "../../core/audio";
import { count } from "../../core/economy";
import { item } from "../../core/items";
import { commit, useSave } from "../../core/store";
import { confetti } from "../../ui/fx";
import { Btn, Section, Stats, Tabs } from "../../ui/kit";
import { openModal } from "../../ui/modal";
import { GEAR_SLOTS, GEAR_SLOT_INFO, LEVEL, MAX_RANK, PASSIVE_INFO, ROLE_INFO, SKILL_MAX, SKILL_STEP, AWAKEN_STEP, awakenCost, fmtBig, nextMilestone, skillCost, skillMul } from "./data";
import { GearPicker, gearSpec, pct } from "./Gear";
import { Forge } from "./Gear";
import { gearValue } from "./data";
import { ElemBadge, HeroCard, Stars, heroSpec } from "./HeroCard";
import { awaken, gearById, hero, powerOfOwned, rpg, skillUp, statsOf, type OwnedHero } from "./logic";
import { ELEMENTS, ELEMENT_INFO, RP, type Element } from "./items";
import { LvModeSwitch, LvUpButton, TeamEdit, useLvMode } from "./Rpg";

/** スキルの説明の数字を、スキルレベルの倍率を掛けた値に書き換える */
function skillDesc(desc: string, sk: number): string {
  return desc.replace(/(\d+)%/, (_, n) => `${Math.round(Number(n) * skillMul(sk))}%`);
}

/** キャラのページ。一覧の並び（ids）の中で前後のキャラへ移れる */
export function HeroPage({ id, ids, onMove, onBack }: { id: string; ids: string[]; onMove: (id: string) => void; onBack: () => void }) {
  useSave();
  const [mode, setMode] = useLvMode();
  const at = ids.indexOf(id);
  const prev = at > 0 ? ids[at - 1] : null;
  const next = at >= 0 && at < ids.length - 1 ? ids[at + 1] : null;
  const o = rpg().heroes[id];
  const h = hero(id);
  const st = statsOf(o);
  const sk = o.sk ?? 1;
  const inTeam = rpg().team.includes(id);
  const ms = nextMilestone(o.lv);
  const doAwaken = () => {
    if (awaken(o)) {
      play("reveal5");
      confetti(80);
    }
  };
  const doSkill = () => {
    if (skillUp(o)) play("levelup");
  };
  return (
    <div class={`hero-page r${h.rarity}`} style={{ "--hue": ELEMENT_INFO[h.element].hue }}>
      <div class="gs-top">
        <button class="back" onClick={onBack}>
          ←
        </button>
        <span class="gs-title">キャラ</span>
        {ids.length > 1 && (
          <span class="text-muted text-xs">
            {at + 1}/{ids.length}
          </span>
        )}
      </div>
      <div class={`hd-top r${h.rarity}`}>
        <div class="hd-halo" />
        <button class="hd-nav prev" disabled={!prev} onClick={() => prev && (play("tap"), onMove(prev))}>
          ‹
        </button>
        <div class="hd-art" key={id}>
          <Emblem spec={heroSpec(h)} size={200} />
        </div>
        <button class="hd-nav next" disabled={!next} onClick={() => next && (play("tap"), onMove(next))}>
          ›
        </button>
        <div class="hd-title">{h.title}</div>
        <div class="hd-name">{h.name}</div>
        <Stars n={h.rarity} />
        <div class="hd-meta">
          <ElemBadge el={h.element} /> {ROLE_INFO[h.role].icon} {ROLE_INFO[h.role].name}・戦力 <b>{fmtBig(powerOfOwned(o))}</b>
        </div>
        <div class="hd-dupes">
          凸 {"◆".repeat(o.dupes)}
          {"◇".repeat(5 - o.dupes)}
        </div>
      </div>
      <Stats
        class="my-4"
        cols={3}
        items={[
          { label: "HP", value: fmtBig(st.hp) },
          { label: "攻撃", value: fmtBig(st.atk) },
          { label: "防御", value: fmtBig(st.def) },
        ]}
      />

      <Section title={`レベル ${o.lv}`} aside={<span class="text-xs text-muted">Lv{ms}で能力×{LEVEL.milestoneMul}・転生で戻る</span>}>
        <div class="flex items-center justify-between gap-2">
          <LvModeSwitch mode={mode} setMode={setMode} />
          <LvUpButton o={o} mode={mode} />
        </div>
      </Section>

      <Section title={`覚醒 ${"✦".repeat(o.rank)}${"✧".repeat(MAX_RANK - o.rank)}`} aside={<span class="text-xs text-muted">1段ごとに能力+{Math.round(AWAKEN_STEP * 100)}%</span>}>
        {o.rank < MAX_RANK ? (
          <div class="flex items-center justify-between gap-2">
            {awakenCost(o.rank, h.element).map((c) => (
              <span class={`inline-flex items-center gap-1 text-sm tabular-nums ${count(c.item) < c.n ? "text-bad" : ""}`}>
                <Icon icon={item(c.item).icon} size={20} /> {count(c.item).toLocaleString("ja-JP")}/{c.n}
              </span>
            ))}
            <Btn small disabled={awakenCost(o.rank, h.element).some((c) => count(c.item) < c.n)} onClick={doAwaken}>
              覚醒する
            </Btn>
          </div>
        ) : (
          <div class="text-sm text-muted">最大まで覚醒した</div>
        )}
      </Section>

      <Section title={`必殺：${h.skill.name}`} aside={<span class="text-xs text-muted">スキルLv{sk}/{SKILL_MAX}</span>}>
        <p class="my-1 text-sm">{skillDesc(h.skill.desc, sk)}</p>
        {h.passives.map((p) => (
          <p class="my-1 text-sm">
            <b>◇{PASSIVE_INFO[p].name}</b> {PASSIVE_INFO[p].desc}
          </p>
        ))}
        {sk < SKILL_MAX ? (
          <div class="flex items-center justify-between gap-2">
            <span class={`inline-flex items-center gap-1 text-sm tabular-nums ${count(RP.book) < skillCost(sk) ? "text-bad" : ""}`}>
              <Icon icon={item(RP.book).icon} size={20} /> {count(RP.book)}/{skillCost(sk)}
            </span>
            <Btn small disabled={count(RP.book) < skillCost(sk)} onClick={doSkill}>
              スキルLv+1（効果+{Math.round(SKILL_STEP * 100)}%）
            </Btn>
          </div>
        ) : (
          <div class="text-sm text-muted">スキルは最大</div>
        )}
      </Section>

      <Section title="装備">
        <div class="grid grid-cols-3 gap-2">
          {GEAR_SLOTS.map((slot) => {
            const g = gearById(o.gear?.[slot]);
            return (
              <button class="gear-slot tile" onClick={() => openModal(() => <GearPicker o={o} slot={slot} />)}>
                {g ? <Emblem spec={gearSpec(g)} size={40} animate={g.rarity >= 5} /> : <span class="gear-empty">{GEAR_SLOT_INFO[slot].icon}</span>}
                <small>{g ? `${GEAR_SLOT_INFO[slot].desc}${pct(gearValue(g))}` : `${GEAR_SLOT_INFO[slot].name}なし`}</small>
              </button>
            );
          })}
        </div>
      </Section>

      <Btn
        act={inTeam ? "cancel" : "confirm"}
        tone="soft"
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
  const [view, setView] = useState<"list" | "gear">("list");
  return (
    <div>
      <Tabs
        class="mb-3"
        value={view}
        onChange={setView}
        items={[
          { id: "list", label: "キャラ" },
          { id: "gear", label: "装備" },
        ]}
      />
      {view === "list" ? <HeroList onOpen={onOpen} /> : <Forge />}
    </div>
  );
}

function HeroList({ onOpen }: { onOpen: (id: string, ids: string[]) => void }) {
  useSave();
  const st = rpg();
  const [el, setEl] = useState<Element | "all">("all");
  const list = Object.values(st.heroes)
    .filter((o) => el === "all" || hero(o.id).element === el)
    .sort((a, b) => hero(b.id).rarity - hero(a.id).rarity || powerOfOwned(b) - powerOfOwned(a));
  return (
    <div class="heroes">
      <Btn class="mb-3" block tone="soft" onClick={() => openModal(() => <TeamEdit />)}>
        パーティ編成（{st.team.length}/5）
      </Btn>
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
