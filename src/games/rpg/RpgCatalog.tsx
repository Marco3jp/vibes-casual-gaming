import { RARITY_COLORS } from "../../art/emblem";
import { ROLE_INFO, fmtBig, heroStats, powerOf } from "./data";
import { HeroCard } from "./HeroCard";
import { HEROES, TUNE, stage } from "./logic";
import { ELEMENT_INFO } from "./items";

const SHOWN = [1, 8, 9, 16, 20, 40, 60, 80, 100, 150, 200, 300];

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
      <p class="text-muted text-xs">
        ステージの敵の強さ。推奨戦力は、レベルがステージの番号くらいの★5・★4・★4・★3・★3のチーム。調整の倍率：
        {Object.entries(TUNE)
          .map(([k, v]) => `${k} ×${v}`)
          .join("、")}
      </p>
      <table class="cat-table">
        <thead>
          <tr>
            <th>#</th>
            <th>章</th>
            <th>敵</th>
            <th>強さ</th>
            <th>推奨戦力</th>
          </tr>
        </thead>
        <tbody>
          {SHOWN.map((n) => {
            const s = stage(n);
            return (
              <tr class={s.boss ? "tier-super" : ""}>
                <td>{s.id}</td>
                <td>
                  {ELEMENT_INFO[s.element].icon}
                  {s.chapter}-{s.index}
                </td>
                <td>{s.enemies.length}</td>
                <td>×{fmtBig(s.scale)}</td>
                <td>{fmtBig(s.power)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
