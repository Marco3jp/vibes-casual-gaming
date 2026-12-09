import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages ではリポジトリ名の下に置かれるので、ビルド時にパスを渡す
  base: process.env.BASE_PATH ?? "/",
  plugins: [tailwindcss()],
  oxc: {
    jsx: { runtime: "automatic", importSource: "preact" },
  },
});
