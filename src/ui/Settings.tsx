import { useEffect, useRef } from "preact/hooks";
import { rollover, startOffer } from "../core/progress";
import { grant } from "../core/economy";
import { GEM, YEN } from "../core/items";
import { S, SAVE_KEY, commit, flush, freshSave, replaceSave, useSave, type SaveData } from "../core/store";
import { closeModal, openModal, Sheet } from "./modal";
import { Btn, Help, List, PageHead, Row, Section } from "./kit";
import { FONT_LIST, type FontCategory, type FontInfo } from "./fontList";
import { CATEGORY_LABEL, fontInfo, fontOf, hasBold, loadPreview, previewFamily, previewWeight, PREVIEW_TEXT, setFont, fontSlotGroups, type FontSlot } from "./fonts";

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
      <FontSettings />
    </div>
  );
}

function FontSettings() {
  useSave();
  return (
    <Section
      title={
        <span class="flex flex-wrap items-center gap-x-2">
          フォント（ベータ）
          <Help>Google Fonts から読み込みます。画面に出た文字のぶんだけ届くので、初めて開く画面は少し遅れて切り替わります。選んでいない画面は端末の丸ゴシックです。</Help>
        </span>
      }
    >
      {fontSlotGroups().map((g) => (
        <div class="mt-3 first:mt-0">
          <div class="text-sm font-bold">{g.title}</div>
          <List>
            {g.slots.map((slot) => {
              const f = fontInfo(fontOf(slot.id));
              return (
                <Row class="py-2.5" onClick={() => openFontPicker(slot, g.title)} action={<span class="text-muted">›</span>}>
                  <div class="text-xs text-muted">{slot.label}</div>
                  <div class="font-bold">{f ? <FontName f={f} /> : "端末の丸ゴシック"}</div>
                </Row>
              );
            })}
          </List>
        </div>
      ))}
    </Section>
  );
}

/** フォントの名前を、そのフォントの見本で出す。一覧に出たときに見本のフォントを読む */
function FontName({ f, sample }: { f: FontInfo; sample?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        loadPreview(f);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [f.family]);
  return (
    <span ref={ref} class="block leading-snug" style={{ fontFamily: `"${previewFamily(f)}", var(--font-base)`, fontWeight: previewWeight(f) }}>
      {sample ? PREVIEW_TEXT : f.family}
    </span>
  );
}

const CATEGORY_ORDER: FontCategory[] = ["gothic", "display", "hand", "mincho", "mono"];

function openFontPicker(slot: FontSlot, group: string) {
  const pick = (family: string | null) => {
    setFont(slot.id, family);
    closeModal();
  };
  openModal(() => {
    const current = fontOf(slot.id);
    return (
      <Sheet title={`${group}　${slot.label}`}>
        <List>
          <Row class="py-2.5" onClick={() => pick(null)} action={!current && <span class="font-bold text-selected">✓</span>}>
            <div class="font-bold">端末の丸ゴシック</div>
          </Row>
        </List>
        {CATEGORY_ORDER.map((c) => (
          <Section title={CATEGORY_LABEL[c]}>
            <List>
              {FONT_LIST.filter((f) => f.category === c).map((f) => (
                <Row class="py-2.5" onClick={() => pick(f.family)} action={current === f.family && <span class="font-bold text-selected">✓</span>}>
                  <div class="text-lg">
                    <FontName f={f} sample />
                  </div>
                  <div class="mt-0.5 flex items-center gap-2 text-xs text-muted">
                    {f.family}
                    {!hasBold(f) && <span class="rounded-selector border border-line px-1">太字なし</span>}
                  </div>
                </Row>
              ))}
            </List>
          </Section>
        ))}
      </Sheet>
    );
  });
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
      <p class="mt-0">アカウント・もちもの・すべてのゲームの進み具合が消えて、最初からになります。元に戻せません。</p>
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
      <p class="mt-0 mb-4 text-sm text-muted">セーブはこのブラウザの中だけにあります。別のブラウザや端末に移すときは、書き出したファイルを読み込んでください。</p>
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
        <Btn onClick={() => grant([{ item: "puzzle:coin", n: 5000 }, { item: "survivor:coin", n: 50000 }, { item: "rpg:gold", n: 300000 }, { item: "slots:medal", n: 5000 }], { title: "開発用" })}>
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
