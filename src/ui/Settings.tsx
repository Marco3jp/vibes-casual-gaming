import { rollover, startOffer } from "../core/progress";
import { grant } from "../core/economy";
import { GEM, YEN } from "../core/items";
import { S, SAVE_KEY, commit, flush, freshSave, replaceSave, useSave, type SaveData } from "../core/store";
import { closeModal, openModal, Sheet } from "./modal";
import { PageHead } from "./Profile";
import { Btn } from "./widgets";

export function Settings() {
  const s = useSave();
  const toggle = (k: "sound" | "vibrate") => (e: Event) => {
    S().settings[k] = (e.target as HTMLInputElement).checked;
    commit();
  };
  return (
    <div class="settings-page">
      <PageHead title="設定" />
      <div class="settings">
        <label>
          <input type="checkbox" checked={s.settings.sound} onChange={toggle("sound")} /> 効果音
        </label>
        <label>
          <input type="checkbox" checked={s.settings.vibrate} onChange={toggle("vibrate")} /> 振動
        </label>
      </div>
    </div>
  );
}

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

export function SaveDataPage() {
  return (
    <div class="savedata-page">
      <PageHead title="セーブデータ" />
      <p class="muted small">セーブはこのブラウザの中だけにあります。別のブラウザや端末に移すときは、書き出したファイルを読み込んでください。</p>
      <div class="col gap">
        <Btn kind="primary" onClick={exportSave}>
          ファイルに書き出す
        </Btn>
        <Btn kind="ghost" onClick={importSave}>
          ファイルから読み込む
        </Btn>
        <Btn kind="danger" onClick={confirmReset}>
          データを消して最初から
        </Btn>
      </div>
    </div>
  );
}

/** 開発サーバーのときだけメニューに出す。遊んで確かめるための近道 */
export function DevPage() {
  const s = useSave();
  const nextDay = () => {
    // 日付が変わったものとして、デイリー・ログインボーナスをやり直す
    s.daily.key = "";
    s.login.lastDay = "";
    s.login.pendingDay = 0;
    rollover();
  };
  return (
    <div class="dev-page">
      <PageHead title="開発用" />
      <div class="col gap">
        <Btn kind="ghost" onClick={() => grant([{ item: YEN, n: 10000 }], { title: "開発用" })}>
          ¥10,000 を足す
        </Btn>
        <Btn kind="ghost" onClick={() => grant([{ item: GEM, n: 10000 }], { title: "開発用" })}>
          💎10,000 を足す
        </Btn>
        <Btn kind="ghost" onClick={() => grant([{ item: "puzzle:coin", n: 5000 }, { item: "survivor:coin", n: 50000 }, { item: "rpg:gold", n: 300000 }], { title: "開発用" })}>
          各ゲームの通貨を足す
        </Btn>
        <Btn kind="ghost" onClick={nextDay}>
          次の日にする（デイリー・ログインボーナス）
        </Btn>
        <Btn kind="ghost" onClick={() => startOffer("offer.levelup", 3600_000)}>
          オファーを出す
        </Btn>
      </div>
    </div>
  );
}
