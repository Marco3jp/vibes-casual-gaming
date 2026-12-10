import { render } from "preact";
import "./games/puzzle";
import "./games/survivor";
import "./games/rpg";
import "./games/merge";
import "./games/slots";
import "./core/progress";
import { App } from "./ui/App";
import { grant } from "./core/economy";
import { S, commit } from "./core/store";
import "./theme.css";

// 開発サーバーのときだけ、動作確認のスクリプトから所持品を足せるようにする
if (import.meta.env.DEV) Object.assign(window, { __pa: { grant, S, commit } });

render(<App />, document.getElementById("root")!);
