import { useEffect, useState } from "preact/hooks";
import { Emblem } from "../../art/Art";
import { RARITY_COLORS } from "../../art/emblem";
import { play, vibrate } from "../../core/audio";
import { count } from "../../core/economy";
import { GEM } from "../../core/items";
import { startOffer, track } from "../../core/progress";
import { useSave } from "../../core/store";
import { msToNextWeek } from "../../core/time";
import { confetti } from "../../ui/fx";
import { Countdown, Btn } from "../../ui/widgets";
import { ROLE_INFO } from "./data";
import { ElemBadge, HeroCard, Stars, heroSpec } from "./HeroCard";
import { HARD_PITY, PULL_GEMS, SOFT_PITY, pickupFours, pickupHero, pull, rpg, type PullResult } from "./logic";
import { ELEMENT_INFO, RP } from "./items";

function Reveal({ results, onDone, again }: { results: PullResult[]; onDone: () => void; again: () => void }) {
  const best = Math.max(...results.map((r) => r.hero.rarity));
  const fake = best === 5 && results.some((r) => r.hero.rarity === 5 && r.fakeout);
  const [phase, setPhase] = useState<"orb" | "crack" | "cards">("orb");
  const [shown, setShown] = useState(0);
  const orbColor = phase === "orb" && fake ? RARITY_COLORS[4] : RARITY_COLORS[best === 3 ? 3 : best];
  useEffect(() => {
    play("charge");
    const t1 = setTimeout(() => {
      if (fake) {
        setPhase("crack");
        play("reveal4");
        vibrate([30, 30, 30]);
      }
    }, 1300);
    const t2 = setTimeout(() => setPhase("cards"), fake ? 2600 : 1500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);
  useEffect(() => {
    if (phase !== "cards" || shown >= results.length) return;
    const r = results[shown];
    const t = setTimeout(
      () => {
        if (r.hero.rarity === 5) {
          play("reveal5");
          confetti(180);
          vibrate([60, 40, 120]);
        } else play(r.hero.rarity === 4 ? "reveal4" : "reveal3");
        setShown((n) => n + 1);
      },
      shown === 0 ? 100 : results.length === 1 ? 0 : results[shown].hero.rarity === 5 ? 700 : 180,
    );
    return () => clearTimeout(t);
  }, [phase, shown]);
  const skip = () => {
    if (phase !== "cards") setPhase("cards");
    else setShown(results.length);
  };
  const single = results.length === 1 ? results[0] : null;
  return (
    <div class="summon-reveal" onClick={skip}>
      {phase !== "cards" ? (
        <div class={`orb-wrap ${phase}`}>
          <div class="orb" style={{ "--c": orbColor }} />
          {phase === "crack" && <div class="orb-crack">✨ 昇格！ ✨</div>}
          <div class="tap-hint">タップでスキップ</div>
        </div>
      ) : single ? (
        <div class={`single-card r${single.hero.rarity}`}>
          {single.hero.rarity === 5 && <div class="ssr-rays" />}
          <Emblem spec={heroSpec(single.hero)} size={220} />
          <Stars n={single.hero.rarity} />
          <div class="sc-title">{single.hero.title}</div>
          <div class="sc-name">{single.hero.name}</div>
          <div class="sc-meta">
            <ElemBadge el={single.hero.element} /> {ROLE_INFO[single.hero.role].name}
          </div>
          <div class={`sc-kind ${single.kind}`}>{single.kind === "new" ? "NEW!" : single.kind === "dupe" ? "凸+1" : `星屑 +${single.dust}`}</div>
        </div>
      ) : (
        <div class="ten-grid">
          {results.map((r, k) => (
            <div class={`ten-cell ${k < shown ? "on" : ""} r${r.hero.rarity}`}>
              {k < shown ? (
                <>
                  <HeroCard h={r.hero} size={54} animate={r.hero.rarity === 5} />
                  <span class={`tc-kind ${r.kind}`}>{r.kind === "new" ? "NEW" : r.kind === "dupe" ? "凸+1" : `✨${r.dust}`}</span>
                </>
              ) : (
                <div class="tc-back" />
              )}
            </div>
          ))}
        </div>
      )}
      {phase === "cards" && shown >= results.length && (
        <div class="reveal-actions" onClick={(e) => e.stopPropagation()}>
          <Btn kind="gold" onClick={again}>
            もう一度{results.length === 10 ? "10連" : "1回"}
          </Btn>
          <Btn kind="ghost" onClick={onDone}>
            閉じる
          </Btn>
        </div>
      )}
    </div>
  );
}

export function Summon() {
  const s = useSave();
  const st = rpg();
  const [banner, setBanner] = useState<"pickup" | "standard">("pickup");
  const [reveal, setReveal] = useState<PullResult[] | null>(null);
  const feat = pickupHero();
  const f4 = pickupFours();
  const ticket = banner === "pickup" ? RP.pticket : RP.ticket;
  const tickets = count(ticket);
  const doPull = (n: number) => {
    const r = pull(n, banner);
    if (!r) return;
    track("rpg.summon", n);
    setReveal(r);
  };
  const close = () => {
    const had5 = reveal?.some((r) => r.hero.rarity === 5);
    if (reveal && reveal.length === 10 && !had5 && st.pity >= 40) startOffer("offer.rpg_unlucky", 3600_000);
    setReveal(null);
  };
  if (reveal) return <Reveal results={reveal} onDone={close} again={() => (setReveal(null), setTimeout(() => doPull(reveal.length), 50))} />;
  const costLabel = (n: number) => (tickets >= n ? `${banner === "pickup" ? "🎟️" : "🎫"}×${n}` : `💎${(PULL_GEMS * n).toLocaleString("ja-JP")}`);
  return (
    <div class="summon">
      <div class="seg">
        <button class={banner === "pickup" ? "on" : ""} onClick={() => setBanner("pickup")}>
          ピックアップ
        </button>
        <button class={banner === "standard" ? "on" : ""} onClick={() => setBanner("standard")}>
          常設
        </button>
      </div>
      {banner === "pickup" ? (
        <div class="banner-card" style={{ "--hue": ELEMENT_INFO[feat.element].hue }}>
          <div class="bc-tag">★5 確率UP！</div>
          <Emblem spec={heroSpec(feat)} size={170} />
          <div class="bc-title">{feat.title}</div>
          <div class="bc-name">{feat.name}</div>
          <div class="bc-meta">
            <ElemBadge el={feat.element} /> {ROLE_INFO[feat.role].name} ・ {feat.skill.name}
          </div>
          <div class="bc-four">
            {f4.map((h) => (
              <HeroCard h={h} size={40} animate={false} />
            ))}
          </div>
          <Countdown until={Date.now() + msToNextWeek()} prefix="終了まで " />
        </div>
      ) : (
        <div class="banner-card std">
          <div class="bc-tag">常設召喚</div>
          <div class="bc-name">すべてのアルカナが登場</div>
          <div class="muted small">★5 {Math.round(0.03 * 100)}%・★4 15%・★3 82%</div>
        </div>
      )}
      <div class="pity">
        <div>
          ★5確定まで あと <b>{HARD_PITY - st.pity}</b> 回
        </div>
        <div class="pity-bar">
          <div style={{ width: `${(st.pity / HARD_PITY) * 100}%` }} />
          <span style={{ left: `${(SOFT_PITY / HARD_PITY) * 100}%` }} />
        </div>
        {banner === "pickup" && st.guaranteed && <div class="pity-g">次の★5はピックアップ確定！</div>}
        {st.pulls === 0 && <div class="pity-g">初めての10連は★5が1人確定！</div>}
      </div>
      <div class="summon-btns">
        <Btn kind="primary" onClick={() => doPull(1)}>
          1回 {costLabel(1)}
        </Btn>
        <Btn kind="gold" onClick={() => doPull(10)}>
          10連 {costLabel(10)}
        </Btn>
      </div>
      <div class="muted small center">
        💎{(s.inv[GEM] ?? 0).toLocaleString("ja-JP")}　🎟️{count(RP.pticket)}　🎫{count(RP.ticket)}
      </div>
      <details class="rates">
        <summary>提供割合</summary>
        <p>★5 3%（74回目から1回ごとに+6%、90回目で必ず★5）／★4 15%／★3 82%。10連の10回目は★4以上が確定。</p>
        <p>ピックアップ：★5が出たとき50%でピックアップ。外れたら次の★5はピックアップ確定。★4は50%でピックアップの3人から。</p>
        <p>同じキャラが出たら凸（最大5）。凸が最大なら星屑に変わる（★5:50／★4:10／★3:2）。</p>
      </details>
    </div>
  );
}
