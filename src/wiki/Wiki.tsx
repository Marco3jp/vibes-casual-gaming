// 攻略wikiの外枠。上にサイト名とメニューの行、左にメニューバー、下に更新日時とカウンター
import { render } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { addComment, comments, countVisit, lastName, recentComments, removeComment, SITE } from "./local";
import { FRONT, Footnotes, L, fmtDate, href, leaf, resetNotes, type WikiPage } from "./parts";
import { MenuBar } from "./menu";
import { GAME_WIKIS, PAGES, pageByName } from "./pages";

const SITE_NAME = "ポケットアーケード攻略wiki";
const GAME_URL = import.meta.env.BASE_URL;

type View = { k: "page"; page: WikiPage } | { k: "missing"; name: string } | { k: "list" } | { k: "search"; word: string } | { k: "recent" };

function readView(): View {
  const q = location.search.slice(1);
  if (q.startsWith("cmd=")) {
    const p = new URLSearchParams(q);
    const cmd = p.get("cmd");
    if (cmd === "list") return { k: "list" };
    if (cmd === "search") return { k: "search", word: p.get("word") ?? "" };
    if (cmd === "recent") return { k: "recent" };
  }
  const name = q ? decodeURIComponent(q.replace(/\+/g, " ")) : FRONT;
  const page = pageByName(name);
  return page ? { k: "page", page } : { k: "missing", name };
}

/** パンくず。上の階層のページがあればリンクにする */
function Crumbs({ name }: { name: string }) {
  const parts = name.split("/");
  return (
    <span class="topicpath">
      <L to={FRONT}>トップ</L>
      {parts.map((p, i) => {
        const path = parts.slice(0, i + 1).join("/");
        const last = i === parts.length - 1;
        return (
          <>
            {" / "}
            {last || !pageByName(path) ? p : <L to={path}>{p}</L>}
          </>
        );
      })}
    </span>
  );
}

function Header({ title, name }: { title: string; name?: string }) {
  return (
    <div id="header">
      <a class="site-logo" href={href(FRONT)}>
        <span class="logo-mark">🎮</span>
        <span class="logo-text">
          {SITE_NAME}
          <small>{GAME_WIKIS.map((g) => g.name).join("・")}の攻略情報まとめ</small>
        </span>
      </a>
      <h1 class="title">{title}</h1>
      {name && name !== FRONT && <Crumbs name={name} />}
    </div>
  );
}

function Navigator() {
  return (
    <div id="navigator">
      [ <a href={href(FRONT)}>トップ</a> ] &nbsp;[ <a href="?cmd=list">一覧</a> | <a href="?cmd=search">単語検索</a> | <a href="?cmd=recent">最近の書き込み</a> |{" "}
      <L to="このwikiについて">ヘルプ</L> ] &nbsp;[ <a href={GAME_URL}>ゲームに戻る</a> ] &nbsp;
      <a class="nav-menu-jump" href="#menubar">
        ▼メニュー
      </a>
    </div>
  );
}

// ---- コメント ----

export function Comments({ page }: { page: string }) {
  const [, setN] = useState(0);
  const [name, setName] = useState(lastName());
  const [text, setText] = useState("");
  const list = comments(page);
  const post = (e: Event) => {
    e.preventDefault();
    if (!text.trim()) return;
    addComment(page, name.trim() || "名無しさん", text.trim());
    setText("");
    setN((x) => x + 1);
  };
  return (
    <div class="wk-comments">
      <ul class="list1">
        {list.map((c) => (
          <li>
            {c.text} -- <span class="comment-name">{c.name}</span> <span class="comment_date">{fmtDate(c.at)}</span>{" "}
            <button
              class="comment-del"
              onClick={() => {
                if (!confirm("この書き込みを消しますか？")) return;
                removeComment(page, c.at);
                setN((x) => x + 1);
              }}
            >
              [消す]
            </button>
          </li>
        ))}
      </ul>
      <form class="comment-form" onSubmit={post}>
        <label>
          お名前: <input type="text" size={12} value={name} placeholder="名無しさん" onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        </label>
        <input type="text" class="comment-text" value={text} onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        <button type="submit">コメントの挿入</button>
      </form>
      <p class="small comment-note">書き込みはこの端末のブラウザにだけ残ります。自分用のメモにどうぞ</p>
    </div>
  );
}

// ---- 特別なページ ----

function PageList() {
  const groups = new Map<string, WikiPage[]>();
  for (const p of PAGES) {
    const head = p.name === FRONT ? "トップ" : p.name.split("/")[0];
    if (!groups.has(head)) groups.set(head, []);
    groups.get(head)!.push(p);
  }
  return (
    <>
      <p>
        このwikiには <b>{PAGES.length}</b> ページあります。
      </p>
      {[...groups].map(([head, list]) => (
        <>
          <h3>{head}</h3>
          <ul class="list1">
            {list.map((p) => (
              <li>
                <L to={p.name}>{p.name === FRONT ? "トップページ" : p.name}</L>
              </li>
            ))}
          </ul>
        </>
      ))}
    </>
  );
}

let searchIndex: { name: string; text: string }[] | null = null;

/** 全ページの文字。ページを画面の外で1度描いて文字だけ取り出す。重いので、はじめて検索したときに作る */
function buildIndex(): { name: string; text: string }[] {
  if (searchIndex) return searchIndex;
  const box = document.createElement("div");
  searchIndex = PAGES.map((p) => {
    resetNotes();
    render(p.body(), box);
    // textContent だと表のマスの文字がつながるので、文字の断片ごとに空白で区切る
    const parts: string[] = [];
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) parts.push(walker.currentNode.textContent ?? "");
    const text = `${p.name}\n${parts.join(" ")}`;
    render(null, box);
    return { name: p.name, text };
  });
  return searchIndex;
}

function Search({ word: initial }: { word: string }) {
  const [word, setWord] = useState(initial);
  const hits = useMemo(() => {
    const words = initial.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    return buildIndex().filter((p) => words.every((w) => p.text.toLowerCase().includes(w.toLowerCase())));
  }, [initial]);
  return (
    <>
      <form class="search-form" method="get" action="">
        <input type="hidden" name="cmd" value="search" />
        <input type="text" name="word" size={24} value={word} onInput={(e) => setWord((e.target as HTMLInputElement).value)} />
        <button type="submit">検索</button>
        <span class="small">（スペースで区切ると、すべてを含むページを探します）</span>
      </form>
      {hits && (
        <>
          <p>
            <b>{initial}</b> を含むページは <b>{hits.length}</b> ページ見つかりました。
          </p>
          <ul class="list1">
            {hits.map((h) => {
              const i = h.text.toLowerCase().indexOf(initial.trim().split(/\s+/)[0].toLowerCase());
              const around = h.text.slice(Math.max(0, i - 30), i + 60).replace(/\s+/g, " ");
              return (
                <li>
                  <L to={h.name}>{h.name === FRONT ? "トップページ" : h.name}</L>
                  <br />
                  <span class="small search-around">…{around}…</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

function Recent() {
  const list = recentComments();
  return (
    <>
      <p>この端末で書き込んだコメントの新しい順です。</p>
      {list.length === 0 ? (
        <p>まだ書き込みがありません。各ページの下のコメント欄から書き込めます。</p>
      ) : (
        <ul class="list1">
          {list.slice(0, 50).map(({ page, c }) => (
            <li>
              <span class="comment_date">{fmtDate(c.at)}</span> - <L to={page}>{page === FRONT ? "トップページ" : page}</L>
              <br />
              <span class="small">
                {c.text} -- {c.name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---- 外枠 ----

function Body({ view }: { view: View }) {
  if (view.k === "list") return <PageList />;
  if (view.k === "search") return <Search word={view.word} />;
  if (view.k === "recent") return <Recent />;
  if (view.k === "missing")
    return (
      <>
        <p>
          <b>{view.name}</b> というページはまだありません。
        </p>
        <p>
          <a href="?cmd=list">ページの一覧</a>から探すか、<a href={`?cmd=search&word=${encodeURIComponent(leaf(view.name))}`}>「{leaf(view.name)}」で検索</a>してみてください。
        </p>
      </>
    );
  resetNotes();
  return (
    <>
      {view.page.body()}
      <Footnotes />
    </>
  );
}

function titleOf(view: View): string {
  if (view.k === "page") return leaf(view.page.name);
  if (view.k === "missing") return leaf(view.name);
  return { list: "ページの一覧", search: "単語検索", recent: "最近の書き込み" }[view.k];
}

function Footer({ page }: { page?: string }) {
  const [c] = useState(() => (page ? countVisit(page) : null));
  return (
    <div id="footer">
      {c && (
        <div id="lastmodified">
          最終更新: {fmtDate(new Date(__BUILD_TIME__).getTime())}
          <span class="small">（数字はゲームの表から自動で作っています。表を作り直すと更新されます）</span>
          <br />
          Counter: {c.total}, today: {c.today}, yesterday: {c.yesterday}
        </div>
      )}
      <hr class="full_hr" />
      <address>
        {SITE_NAME} — <a href={GAME_URL}>ポケットアーケード</a>の非公式攻略wiki
      </address>
    </div>
  );
}

export function Wiki() {
  const view = readView();
  const pageName = view.k === "page" ? view.page.name : undefined;
  const [site] = useState(() => countVisit(SITE));
  useEffect(() => {
    document.title = `${titleOf(view)} - ${SITE_NAME}`;
    // 本文を描いたあとに、URL の # の見出しへ移る
    if (location.hash) setTimeout(() => document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(), 30);
  }, []);
  return (
    <div class="wk">
      <Header title={titleOf(view)} name={pageName} />
      <Navigator />
      <hr class="full_hr" />
      <div class="wk-cols">
        <div class="wk-body" id="body">
          <Body view={view} />
          {pageName && (
            <>
              <h2 id="comment">
                <span>コメント</span>
              </h2>
              <Comments page={pageName} />
            </>
          )}
        </div>
        <div id="menubar">
          <MenuBar />
          <Counter site={site} />
        </div>
      </div>
      <Footer page={pageName} />
    </div>
  );
}

function Counter({ site }: { site: { total: number; today: number; yesterday: number } }) {
  return (
    <div class="menu-counter">
      <h4>カウンター</h4>
      <p>
        合計: {site.total}
        <br />
        今日: {site.today}
        <br />
        昨日: {site.yesterday}
      </p>
    </div>
  );
}

