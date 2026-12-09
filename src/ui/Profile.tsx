import { Emblem, profileEmblem } from "../art/Art";
import { RARITY_COLORS } from "../art/emblem";
import { fmtNum, fmtYen } from "../core/items";
import { vip } from "../core/progress";
import { allGames } from "../core/registry";
import { S, SAVE_KEY, commit, flush, freshSave, replaceSave, useSave, type SaveData } from "../core/store";
import { closeModal, openModal, Sheet } from "./modal";
import { openCapsule, openVip } from "./popups";
import { go } from "./router";
import { Btn } from "./widgets";

function exportSave() {
  flush();
  const blob = new Blob([localStorage.getItem(SAVE_KEY) ?? "{}"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `pocket-arcade-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
}

function importSave() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json";
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text()) as SaveData;
      if (typeof data.v !== "number" || !data.inv) throw new Error("bad");
      replaceSave({ ...freshSave(), ...data });
      location.reload();
    } catch {
      alert("セーブデータを読み込めませんでした");
    }
  };
  input.click();
}

function confirmReset() {
  openModal(() => (
    <Sheet title="データを消す">
      <p>アカウント・もちもの・3つのゲームの進み具合がすべて消えて、最初からになります。元に戻せません。</p>
      <Btn
        kind="danger"
        onClick={() => {
          replaceSave(freshSave());
          closeModal();
          location.reload();
        }}
      >
        消して最初から
      </Btn>
    </Sheet>
  ));
}

export function Profile() {
  const s = useSave();
  const emblems = [...s.acct.emblems].sort((a, b) => Number(b.split(":")[0]) - Number(a.split(":")[0]));
  const plays = allGames().map((g) => ({ g, n: s.stats[`play.${g.id}`] ?? 0 }));
  return (
    <div class="profile">
      <div class="prof-card">
        <Emblem spec={profileEmblem(s.acct.emblem)} size={120} />
        <input
          class="prof-name"
          value={s.acct.name}
          maxLength={12}
          onChange={(e) => {
            S().acct.name = (e.target as HTMLInputElement).value || "プレイヤー";
            commit();
          }}
        />
        <div class="prof-meta">
          Lv{s.acct.level} ・ <button class="link" onClick={openVip}>VIP{vip()}</button>
        </div>
      </div>
      <div class="stat-grid">
        <div>
          <small>累計購入額</small>
          <b>{fmtYen(s.spent)}</b>
        </div>
        <div>
          <small>稼いだ残高</small>
          <b>{fmtYen(s.stats["earned.yen"] ?? 0)}</b>
        </div>
        <div>
          <small>使ったジェム</small>
          <b>💎{fmtNum(s.stats["spent.gem"] ?? 0)}</b>
        </div>
        <div>
          <small>ログイン</small>
          <b>{s.login.total}日</b>
        </div>
        {plays.map(({ g, n }) => (
          <div>
            <small>
              {g.icon} {g.name}
            </small>
            <b>{n}回</b>
          </div>
        ))}
      </div>
      <h3>
        紋章コレクション（{emblems.length}）
        <Btn small kind="gold" onClick={openCapsule} disabled={(s.inv["acct:emblem_box"] ?? 0) === 0}>
          🔮 カプセルを開ける（{s.inv["acct:emblem_box"] ?? 0}）
        </Btn>
      </h3>
      <div class="emblem-grid">
        {emblems.map((id) => {
          const sp = profileEmblem(id);
          return (
            <button class={`emb-cell ${s.acct.emblem === id ? "on" : ""}`} style={{ borderColor: RARITY_COLORS[sp.rarity] }} onClick={() => ((S().acct.emblem = id), commit())}>
              <Emblem spec={sp} size={64} />
              <span style={{ color: RARITY_COLORS[sp.rarity] }}>{"★".repeat(sp.rarity)}</span>
            </button>
          );
        })}
        {emblems.length === 0 && <p class="muted">カプセルを開けると紋章が手に入る</p>}
      </div>
      <h3>設定</h3>
      <div class="settings">
        <label>
          <input type="checkbox" checked={s.settings.sound} onChange={(e) => ((S().settings.sound = (e.target as HTMLInputElement).checked), commit())} /> 効果音
        </label>
        <label>
          <input type="checkbox" checked={s.settings.vibrate} onChange={(e) => ((S().settings.vibrate = (e.target as HTMLInputElement).checked), commit())} /> 振動
        </label>
      </div>
      <div class="row gap wrap">
        <Btn kind="ghost" small onClick={() => go({ name: "catalog" })}>
          📖 素材の図鑑
        </Btn>
        <Btn kind="ghost" small onClick={exportSave}>
          セーブを書き出す
        </Btn>
        <Btn kind="ghost" small onClick={importSave}>
          セーブを読み込む
        </Btn>
        <Btn kind="danger" small onClick={confirmReset}>
          データを消す
        </Btn>
      </div>
    </div>
  );
}
