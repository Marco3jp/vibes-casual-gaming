import { Emblem, Icon } from "../../art/Art";
import { genEmblem, type EmblemSpec } from "../../art/emblem";
import { play } from "../../core/audio";
import { count } from "../../core/economy";
import { item } from "../../core/items";
import { useSave } from "../../core/store";
import { confetti } from "../../ui/fx";
import { Btn, Help, Section } from "../../ui/kit";
import { Sheet, closeModal, openModal } from "../../ui/modal";
import { CRAFT_ORE, CRAFT_RATES, GEAR_MAX_LV, GEAR_SLOT_INFO, gearName, gearScrap, gearUpCost, gearValue, type Gear, type GearSlot } from "./data";
import { craftGear, equip, gearUp, hero, rpg, scrapGear, wearer, type OwnedHero } from "./logic";
import { RP } from "./items";

const HUE: Record<GearSlot, number> = { weapon: 8, armor: 205, charm: 285 };
const specCache = new Map<number, EmblemSpec>();

/** 装備の絵。レア度が上がるほど層が増え、★4から光り、★5は動く */
export function gearSpec(g: Gear): EmblemSpec {
  let s = specCache.get(g.id);
  if (!s) {
    s = genEmblem(`gear:${g.id}:${g.slot}`, g.rarity, HUE[g.slot], GEAR_SLOT_INFO[g.slot].glyph);
    specCache.set(g.id, s);
  }
  return s;
}

export const pct = (x: number) => `+${Math.round(x * 100)}%`;

export function GearTile({ g, onClick, sel }: { g: Gear; onClick?: () => void; sel?: boolean }) {
  const w = wearer(g);
  return (
    <button class={`gear-tile tile ${sel ? "tile-selected" : ""}`} onClick={onClick}>
      <Emblem spec={gearSpec(g)} size={44} animate={g.rarity >= 5} />
      <span class="gear-stars">{"★".repeat(g.rarity)}</span>
      <span class="gear-lv">+{g.lv}</span>
      <span class="gear-val">{pct(gearValue(g))}</span>
      {w && <span class="gear-who">{hero(w.id).name}</span>}
    </button>
  );
}

function GearSheet({ g }: { g: Gear }) {
  useSave();
  const live = rpg().gear.find((x) => x.id === g.id);
  if (!live) return <Sheet title="装備">分解しました</Sheet>;
  const info = GEAR_SLOT_INFO[live.slot];
  const cost = gearUpCost(live);
  const w = wearer(live);
  return (
    <Sheet title={gearName(live)}>
      <div class="flex flex-col items-center gap-1">
        <Emblem spec={gearSpec(live)} size={120} />
        <div class="gear-stars text-base">{"★".repeat(live.rarity)}</div>
        <div class="txt-edge text-lg font-black">
          {info.desc} {pct(gearValue(live))}
        </div>
        <div class="text-xs text-muted">{w ? `${hero(w.id).name}が装備中` : "だれも装備していない"}</div>
      </div>
      {live.lv < GEAR_MAX_LV ? (
        <Btn
          tone="main"
          disabled={count(RP.ore) < cost}
          onClick={() => {
            if (gearUp(live)) play("levelup");
          }}
        >
          強化 +{live.lv}→+{live.lv + 1}（{info.desc} {pct(gearValue({ ...live, lv: live.lv + 1 }))}）
          <span class="ml-1 inline-flex items-center gap-0.5">
            <Icon icon={item(RP.ore).icon} size={14} />
            {cost}
          </span>
        </Btn>
      ) : (
        <div class="text-center text-muted">最大まで強化した</div>
      )}
      <Btn
        act="danger"
        tone="ghost"
        onClick={() => {
          scrapGear(live);
          closeModal();
        }}
      >
        分解する（鉱石 ×{gearScrap(live)}）
      </Btn>
    </Sheet>
  );
}

/** キャラの装備の枠を押したときの選択。同じ部位の装備から選ぶ */
export function GearPicker({ o, slot }: { o: OwnedHero; slot: GearSlot }) {
  useSave();
  const list = rpg()
    .gear.filter((g) => g.slot === slot)
    .sort((a, b) => gearValue(b) - gearValue(a));
  const cur = o.gear?.[slot];
  return (
    <Sheet title={`${GEAR_SLOT_INFO[slot].name}を選ぶ`}>
      {list.length === 0 ? (
        <p class="text-sm text-muted">{GEAR_SLOT_INFO[slot].name}を持っていない。キャラのタブの「装備」で、鉱石から作れる</p>
      ) : (
        <div class="gear-grid">
          {list.map((g) => (
            <GearTile
              g={g}
              sel={g.id === cur}
              onClick={() => {
                play("tap");
                equip(o, slot, g.id === cur ? undefined : g);
                closeModal();
              }}
            />
          ))}
        </div>
      )}
    </Sheet>
  );
}

function CraftResult({ g }: { g: Gear }) {
  return (
    <Sheet title={g.rarity >= 4 ? "GET!!" : "できあがり"}>
      <div class={`flex flex-col items-center gap-1 ${g.rarity >= 4 ? "craft-glow" : ""}`}>
        <Emblem spec={gearSpec(g)} size={150} />
        <div class="gear-stars text-lg">{"★".repeat(g.rarity)}</div>
        <div class="txt-edge text-xl font-black">{gearName(g)}</div>
        <div class="text-sm">
          {GEAR_SLOT_INFO[g.slot].desc} {pct(gearValue(g))}
        </div>
      </div>
      <Btn
        tone="main"
        disabled={count(RP.ore) < CRAFT_ORE}
        onClick={() => {
          closeModal();
          craft();
        }}
      >
        もう1つ作る（鉱石 ×{CRAFT_ORE}）
      </Btn>
    </Sheet>
  );
}

function craft() {
  const g = craftGear();
  if (!g) return;
  play(g.rarity >= 4 ? "reveal5" : "reward");
  if (g.rarity >= 4) confetti(g.rarity === 5 ? 200 : 90);
  openModal(() => <CraftResult g={g} />);
}

/** キャラのタブの「装備」。鉱石で作り、持っている装備を並べる */
export function Forge() {
  useSave();
  const list = [...rpg().gear].sort((a, b) => b.rarity - a.rarity || b.lv - a.lv);
  return (
    <div class="forge">
      <div class="forge-head panel">
        <span class="forge-anvil">⚒️</span>
        <div class="flex-1">
          <div class="txt-edge font-black">装備を作る</div>
          <div class="text-xs text-muted">
            武器・防具・護符のどれかができる
            <Help>
              レア度の確率：{CRAFT_RATES.map((r, k) => `★${k + 1} ${Math.round(r * 100)}%`).join("／")}。武器は攻撃、防具は HP と防御、護符はすべての能力を上げる（護符は半分の効果）。強化は +{GEAR_MAX_LV} まで。分解すると、作った分と強化した分の鉱石の半分が戻る。
            </Help>
          </div>
        </div>
        <Btn tone="main" block={false} disabled={count(RP.ore) < CRAFT_ORE} onClick={craft}>
          <Icon icon={item(RP.ore).icon} size={16} /> {CRAFT_ORE}
        </Btn>
      </div>
      <div class="text-right text-xs text-muted">
        <Icon icon={item(RP.ore).icon} size={14} /> 鉱石 {count(RP.ore).toLocaleString("ja-JP")}
      </div>
      <Section title={`持っている装備（${list.length}）`}>
        {list.length === 0 ? (
          <p class="text-sm text-muted">まだ無い。鉱石は鉱石の坑道（ダンジョン）とボスの初回の報酬で手に入る</p>
        ) : (
          <div class="gear-grid">
            {list.map((g) => (
              <GearTile g={g} onClick={() => openModal(() => <GearSheet g={g} />)} />
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
