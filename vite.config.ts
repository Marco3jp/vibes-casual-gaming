import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages ではリポジトリ名の下に置かれるので、ビルド時にパスを渡す
  base: process.env.BASE_PATH ?? "/",
  plugins: [tailwindcss()],
  oxc: {
    jsx: { runtime: "automatic", importSource: "preact" },
  },
  define: {
    // 攻略wikiの「最終更新」に出す。wiki の数字は表から作るので、作り直した日時がそのまま更新日になる
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, "index.html"), wiki: resolve(import.meta.dirname, "wiki/index.html") },
    },
  },
});
