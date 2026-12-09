import { useEffect, useState } from "preact/hooks";
import { play } from "../core/audio";
import { ui } from "../core/economy";
import { GEM, YEN, type Reward } from "../core/items";
import { badgeCounts, rollover, vip } from "../core/progress";
import { gameById } from "../core/registry";
import { claimMonthly, shopBadge } from "../core/shop";
import { S, useSave } from "../core/store";
import { acctXpNeed } from "../content/common";
import { Catalog } from "./Catalog";
import { Home } from "./Home";
import { Inventory } from "./Inventory";
import { Missions } from "./Missions";
import { useHeld } from "./flight";
import { ModalHost, modalCount, openModal, closeModal } from "./modal";
import { Pass } from "./Pass";
import { openLogin, openVip, showLevelUp, showOffer, showRewards, showShortage, welcome } from "./popups";
import { Profile } from "./Profile";
import { current, go, useRoute, type Route } from "./router";
import { Shop } from "./Shop";
import { Toasts } from "./Toasts";
import { DevPage, SaveDataPage, Settings } from "./Settings";
import { Avatar, Badge, RollingNumber } from "./widgets";

const MENU: { route: Route; label: string; icon: string }[] = [
  { route: { name: "profile" }, label: "プロフィール", icon: "👤" },
  { route: { name: "settings" }, label: "設定", icon: "⚙️" },
  { route: { name: "catalog" }, label: "図鑑", icon: "📖" },
  { route: { name: "savedata" }, label: "セーブデータ", icon: "💾" },
  ...(import.meta.env.DEV ? [{ route: { name: "dev" } as Route, label: "開発用", icon: "🛠️" }] : []),
];

function AccountMenu({ close }: { close: () => void }) {
  return (
    <div class="acct-menu-back" onClick={close}>
      <nav class="acct-menu" onClick={(e) => e.stopPropagation()}>
        {MENU.map((m) => (
          <button onClick={() => (play("tap"), close(), go(m.route))}>
            <span>{m.icon}</span>
            {m.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

// 上部バーには backdrop-filter があり、中に置いた fixed の要素がバーを基準に配置されてしまうので、メニューはバーの外に置く
function TopBar({ menu, setMenu }: { menu: boolean; setMenu: (v: boolean) => void }) {
  const s = useSave();
  const need = acctXpNeed(s.acct.level);
  const heldYen = useHeld(YEN);
  const heldGem = useHeld(GEM);
  return (
    <header class="topbar">
      <button class={`tb-profile ${menu ? "on" : ""}`} onClick={() => (play("tap"), setMenu(!menu))}>
        <Avatar name={s.acct.name} />
        <div class="tb-lv">
          <span>Lv{s.acct.level}</span>
          <div class="tb-xp">
            <div style={{ width: `${(s.acct.xp / need) * 100}%` }} />
          </div>
        </div>
      </button>
      <button class="vip-chip" onClick={openVip}>
        VIP{vip()}
      </button>
      <div class="tb-spacer" />
      <button class="pill pill-yen" data-fly={YEN} onClick={() => go({ name: "shop" })}>
        <span class="pill-icon">💴</span>
        <RollingNumber value={(s.inv[YEN] ?? 0) - heldYen} prefix="¥" />
      </button>
      <button class="pill pill-gem" data-fly={GEM} onClick={() => go({ name: "shop", section: "ジェム" })}>
        <span class="pill-icon">💎</span>
        <RollingNumber value={(s.inv[GEM] ?? 0) - heldGem} />
        <span class="pill-plus">+</span>
      </button>
    </header>
  );
}

const TABS: { route: Route; label: string; icon: string; badge: () => number; fly?: string }[] = [
  { route: { name: "home" }, label: "ホーム", icon: "🏠", badge: () => badgeCounts().home },
  { route: { name: "missions" }, label: "ミッション", icon: "📋", badge: () => badgeCounts().missions },
  { route: { name: "pass" }, label: "パス", icon: "🎫", badge: () => badgeCounts().pass },
  { route: { name: "shop" }, label: "ショップ", icon: "🛒", badge: () => shopBadge() },
  { route: { name: "inventory" }, label: "もちもの", icon: "🎒", badge: () => 0, fly: "bag" },
];

function BottomNav({ route }: { route: Route }) {
  useSave();
  return (
    <nav class="bottomnav">
      {TABS.map((t) => (
        <button class={`tab ${route.name === t.route.name ? "on" : ""}`} data-fly={t.fly} onClick={() => (play("tap"), go(t.route))}>
          <span class="tab-icon">{t.icon}</span>
          <span class="tab-label">{t.label}</span>
          <Badge n={t.badge()} />
        </button>
      ))}
    </nav>
  );
}

// ゲームの画面にいる間は、¥（ウォレット残高）が見える演出とオファーを出さずに溜めておき、外に出てから出す
const deferred: (() => void)[] = [];
const hasYen = (rs: Reward[]) => rs.some((r) => r.item === YEN);
function outsideGame(show: () => void) {
  if (current().name === "game") deferred.push(show);
  else show();
}

/** 起動時や画面に戻ったときに出すポップアップを1つずつ順に出す */
function popupScheduler() {
  if (modalCount() > 0) return;
  const next = deferred.shift();
  if (next) return next();
  const s = S();
  if (!s.tutorialDone) return welcome();
  if (s.login.pendingDay) return openLogin();
  claimMonthly();
}

export function App() {
  const route = useRoute();
  const [menu, setMenu] = useState(false);
  useSave();
  useEffect(() => {
    rollover();
    const offs = [
      ui.on("rewards", (e) => {
        const show = () => showRewards(e.rewards, e.title, e.sub, e.purchase);
        hasYen(e.rewards) ? outsideGame(show) : show();
      }),
      ui.on("shortage", (e) => showShortage(e.item, e.need)),
      ui.on("offer", (e) => outsideGame(() => showOffer(e.id))),
      ui.on("levelup", (e) => {
        const show = () => showLevelUp(e.level, e.rewards);
        hasYen(e.rewards) ? outsideGame(show) : show();
      }),
      ui.on("sfx", (e) => play(e.name)),
    ];
    const id = setInterval(() => {
      rollover();
      if (route.name !== "game") popupScheduler();
    }, 1500);
    setTimeout(popupScheduler, 400);
    const onVis = () => document.visibilityState === "visible" && rollover();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      offs.forEach((o) => o());
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [route.name]);

  if (route.name === "game") {
    const g = gameById(route.id);
    if (g) {
      return (
        <div class="app in-game">
          <g.Screen exit={() => go({ name: "home" })} />
          <ModalHost />
          <Toasts />
        </div>
      );
    }
  }
  return (
    <div class="app">
      <TopBar menu={menu} setMenu={setMenu} />
      {menu && <AccountMenu close={() => setMenu(false)} />}
      <main class="main">
        {route.name === "home" && <Home />}
        {route.name === "missions" && <Missions />}
        {route.name === "pass" && <Pass />}
        {route.name === "shop" && <Shop section={route.section} />}
        {route.name === "inventory" && <Inventory />}
        {route.name === "profile" && <Profile />}
        {route.name === "catalog" && <Catalog />}
        {route.name === "settings" && <Settings />}
        {route.name === "savedata" && <SaveDataPage />}
        {import.meta.env.DEV && route.name === "dev" && <DevPage />}
      </main>
      <BottomNav route={route} />
      <ModalHost />
      <Toasts />
    </div>
  );
}

export { openModal, closeModal };
