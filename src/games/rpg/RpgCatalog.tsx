import { RARITY_COLORS } from "../../art/emblem";
import { ROLE_INFO, powerOf, heroStats } from "./data";
import { HeroCard } from "./HeroCard";
import { CHAPTERS, HEROES, STAGES } from "./logic";
import { ELEMENT_INFO } from "./items";

const pct = (x?: number) => (x === undefined ? "-" : `${Math.round(x * 100)}%`);

export function RpgCatalog() {
  return (
    <div>
      {[5, 4, 3].map((r) => (
        <>
          <div style={{ color: RARITY_COLORS[r] }}>{"★".repeat(r)}</div>
          <div class="hero-grid">
            {HEROES.filter((h) => h.rarity === r).map((h) => (
              <div title={`${h.title} ${ROLE_INFO[h.role].name} 戦力Lv1 ${powerOf(heroStats(h, 1, 0, 0), h.rarity)}`}>
                <HeroCard h={h} size={52} animate={r === 5} />
              </div>
            ))}
          </div>
        </>
      ))}
      <p class="text-muted text-xs">ステージごとの勝率（生成時に想定の育成段階のチームで測った値）。有利／普通／不利の属性、不利でレベル+8</p>
      <table class="cat-table">
        <thead>
          <tr>
            <th>#</th>
            <th>章</th>
            <th>想定Lv</th>
            <th>推奨戦力</th>
            <th>有利</th>
            <th>普通</th>
            <th>不利</th>
            <th>不利+8Lv</th>
          </tr>
        </thead>
        <tbody>
          {STAGES.map((s) => (
            <tr class={s.boss ? "tier-super" : ""}>
              <td>{s.id}</td>
              <td>
                {ELEMENT_INFO[CHAPTERS[s.chapter - 1].element].icon}
                {s.chapter}-{s.index}
              </td>
              <td>{s.refLevel}</td>
              <td>{s.power.toLocaleString("ja-JP")}</td>
              <td>{pct(s.rates?.adv)}</td>
              <td>{pct(s.rates?.neutral)}</td>
              <td>{pct(s.rates?.disadv)}</td>
              <td>{pct(s.rates?.over)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
