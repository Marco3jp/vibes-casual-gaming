import { rollover, startOffer } from "../core/progress";
import { grant } from "../core/economy";
import { GEM, YEN } from "../core/items";
import { S, SAVE_KEY, commit, flush, freshSave, replaceSave, useSave, type SaveData } from "../core/store";
import { closeModal, openModal, Sheet } from "./modal";
import { Btn, List, PageHead, Row } from "./kit";

export function Settings() {
  const s = useSave();
  const toggle = (k: "sound" | "vibrate") => (e: Event) => {
    S().settings[k] = (e.target as HTMLInputElement).checked;
    commit();
  };
  return (
    <div>
      <PageHead title="設定" />
      <List>
        <label class="block cursor-pointer">
          <Row action={<input type="checkbox" class="toggle" checked={s.settings.sound} onChange={toggle("sound")} />}>効果音</Row>
        </label>
        <label class="block cursor-pointer">
          <Row action={<input type="checkbox" class="toggle" checked={s.settings.vibrate} onChange={toggle("vibrate")} />}>振動</Row>
        </label>
      </List>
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
      <p class="mt-0">アカウント・もちもの・3つのゲームの進み具合がすべて消えて、最初からになります。元に戻せません。</p>
      <Btn
        act="danger"
        tone="main"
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
    <div>
      <PageHead title="セーブデータ" />
      <p class="mt-0 text-sm text-muted">セーブはこのブラウザの中だけにあります。別のブラウザや端末に移すときは、書き出したファイルを読み込んでください。</p>
      <div class="flex flex-col gap-2">
        <Btn tone="main" onClick={exportSave}>
          ファイルに書き出す
        </Btn>
        <Btn onClick={importSave}>ファイルから読み込む</Btn>
        <Btn act="danger" tone="ghost" class="mt-6" onClick={confirmReset}>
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
    <div>
      <PageHead title="開発用" />
      <div class="flex flex-col gap-2">
        <Btn onClick={() => grant([{ item: YEN, n: 10000 }], { title: "開発用" })}>
          ¥10,000 を足す
        </Btn>
        <Btn onClick={() => grant([{ item: GEM, n: 10000 }], { title: "開発用" })}>
          💎10,000 を足す
        </Btn>
        <Btn onClick={() => grant([{ item: "puzzle:coin", n: 5000 }, { item: "survivor:coin", n: 50000 }, { item: "rpg:gold", n: 300000 }], { title: "開発用" })}>
          各ゲームの通貨を足す
        </Btn>
        <Btn onClick={nextDay}>
          次の日にする（デイリー・ログインボーナス）
        </Btn>
        <Btn onClick={() => startOffer("offer.levelup", 3600_000)}>
          オファーを出す
        </Btn>
      </div>
    </div>
  );
}
