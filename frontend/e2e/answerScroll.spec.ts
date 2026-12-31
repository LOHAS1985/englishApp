import { expect, test } from "@playwright/test";
import { mockApi } from "./mockApi.ts";

const SIZES = { "スマホ": { width: 390, height: 700 }, "PC": { width: 1280, height: 640 } };

/** 単語帳の問題はサーバーから取るので、固定のデータを返す */
const WORDBOOK = {
  "GET /api/wordbook/quiz/choice": {
    wordId: 1,
    word: "allocate",
    choices: ["を割り当てる", "を延期する", "を見積もる", "を拒否する"],
    level: 2,
    answer: "を割り当てる",
  },
  "POST /api/wordbook/quiz/choice/answer": {
    correct: false,
    word: "allocate",
    meaningJa: "を割り当てる",
    correctAnswer: "を割り当てる",
    exampleEn: "The committee will allocate more money to public transport next year.",
    exampleJa: "委員会は来年、公共交通により多くの資金を割り当てる。",
    color: "RED",
  },
};

const SCREENS = [
  { name: "単語帳の4択", path: "/wordbook/quiz?type=choice", color: "この単語の色" },
  { name: "イディオムの4択", path: "/idioms/choice", color: "このイディオムの色" },
  { name: "イディオムの穴埋め", path: "/idioms/fill", color: "このイディオムの色" },
];

for (const [device, viewport] of Object.entries(SIZES)) {
  test.describe(`解答後の移動(${device})`, () => {
    test.use({ viewport });

    for (const screen of SCREENS) {
      test(`${screen.name}は、正解の欄と色が見える位置へ移り、次の問題では先頭に戻る`, async ({ page }) => {
        await mockApi(page, WORDBOOK);
        await page.goto(`/englishApp${screen.path}`);
        await expect(page.getByRole("button", { name: "答えを見る" })).toBeVisible();

        await page.getByRole("button", { name: "答えを見る" }).click();
        await expect(page.getByText(screen.color)).toBeInViewport({ ratio: 1 });
        // 正解の欄(緑の囲み)も画面の中にある
        await expect(page.locator("span.font-semibold.border").first()).toBeInViewport({ ratio: 1 });

        await page.keyboard.press("Enter");
        await expect(page.getByRole("button", { name: "答えを見る" })).toBeInViewport();
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      });
    }
  });
}
