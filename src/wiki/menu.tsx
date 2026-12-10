// 左のメニューバー。昔の wiki の MenuBar のページにあたる
import { COMMON_PAGES } from "./common";
import { FRONT, L, leaf } from "./parts";
import { GAME_WIKIS } from "./pages";

export function MenuBar() {
  return (
    <div class="menubar">
      <form class="menu-search" method="get" action="">
        <input type="hidden" name="cmd" value="search" />
        <input type="text" name="word" placeholder="wiki内を検索" />
        <button type="submit">検索</button>
      </form>
      <ul class="menu-list">
        <li>
          <L to={FRONT} />
        </li>
        <li>
          <L to="はじめに" />
        </li>
      </ul>
      <h4>
        <L to="共通" />
      </h4>
      <ul class="menu-list">
        {COMMON_PAGES.map((p) => (
          <li>
            <L to={p}>{leaf(p)}</L>
          </li>
        ))}
      </ul>
      {GAME_WIKIS.map((g) => (
        <>
          <h4>
            {g.icon} <L to={g.menu[0]} />
          </h4>
          <ul class="menu-list">
            {g.menu.slice(1).map((p) => (
              <li>
                <L to={p}>{leaf(p)}</L>
              </li>
            ))}
          </ul>
        </>
      ))}
      <h4>その他</h4>
      <ul class="menu-list">
        <li>
          <L to="雑談" />
        </li>
        <li>
          <L to="このwikiについて" />
        </li>
        <li>
          <a href="?cmd=list">ページの一覧</a>
        </li>
        <li>
          <a href={import.meta.env.BASE_URL}>ゲームに戻る</a>
        </li>
      </ul>
    </div>
  );
}
