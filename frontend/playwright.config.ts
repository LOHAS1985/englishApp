import { defineConfig } from "@playwright/test";

const PORT = 5199;

/**
 * 画面の通し確認(e2e)。バックエンドは動かさず、各テストで /api/** を固定データに差し替える(e2e/mockApi.ts)。
 * ブラウザは端末に入っている Chrome を使う(Playwright のブラウザのダウンロードは不要。GitHub Actions の ubuntu にも Chrome が入っている)。
 * 開発サーバーが起動していればそれを使い回すので、2回目以降は起動を待たない。
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  // CI(GitHub Actions)では、test.only の置き忘れで一部しか走らないのを防ぎ、たまたまの失敗は1回だけやり直す
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/englishApp/`,
    // API のアドレスを空にして、API を画面と同じオリジンの /api/... に向ける(e2e/mockApi.ts がそれを差し替える)。
    // frontend/.env が無い環境(CI や新しいクローン)でも、API が /englishApp/undefined/api/... に飛ばないようにする
    env: { VITE_API_BASE_URL: "" },
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
