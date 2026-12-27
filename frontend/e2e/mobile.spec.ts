import { expect, test, type Page } from "@playwright/test";
import { FIXTURES, mockApi } from "./mockApi.ts";

const BASE = "/englishApp";

/** スマホの幅(小さい機種と標準の機種)。学習は隙間時間にスマホで行うので、どの画面も横にはみ出さないことを確かめる */
const WIDTHS = [360, 390] as const;

const totals = (sessions = 0, seconds = 0, correct = 0, total = 0) => ({ sessions, seconds, correct, total });
const zero = { listening: 0, reading: 0, writing: 0, speaking: 0, vocab: 0, story: 0 };

/** 表・グラフのある画面(ホーム・マイページ)が幅を超えやすいので、中身のある学習記録を返す */
const statsSummary = {
  today: totals(3, 1800, 21, 30),
  skills: [
    { skill: "listening", week: totals(5, 2700, 36, 45), month: totals(8, 5400, 60, 80) },
    { skill: "reading", week: totals(4, 1500, 14, 20), month: totals(6, 3000, 30, 40) },
    { skill: "writing", week: totals(1, 1500, 12, 16), month: totals(2, 3000, 20, 32) },
    { skill: "speaking", week: totals(), month: totals() },
    { skill: "vocab", week: totals(6, 720, 50, 60), month: totals(10, 1500, 90, 120) },
  ],
  types: [
    { type: "toeic-part2", skill: "listening", week: totals(2, 1200, 18, 25), month: totals(3, 1800, 30, 40) },
    { type: "toeic-part7", skill: "reading", week: totals(2, 800, 7, 10), month: totals(3, 1200, 20, 30) },
    { type: "eiken-opinion", skill: "writing", week: totals(1, 1500, 12, 16), month: totals(2, 3000, 20, 32) },
  ],
  daily: Array.from({ length: 14 }, (_, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, "0")}`,
    seconds: { ...zero, listening: i % 3 === 0 ? 900 : 0, reading: i % 2 === 0 ? 600 : 0 },
  })),
  review: { vocab: { feature: "vocab", due: 5, pending: 0 }, grammar: { feature: "grammar", due: 3, pending: 0 } },
};

/** [画面の名前, パス]。データを取る画面は、取れなかったとき(エラー表示)の見た目も確かめる */
const SCREENS: [string, string][] = [
  ["ホーム", "/"],
  ["ホーム(問題数)", "/?tab=count"],
  ["ホーム(今週の学習)", "/?tab=week"],
  ["TOEICのメニュー", "/toeic"],
  ["英検のメニュー", "/eiken"],
  ["ホーム(古い英検の選択の URL)", "/?exam=eiken"],
  ["マイページ", "/mypage"],
  ["単語帳", "/wordbook"],
  ["単語帳の一覧", "/wordbook/list"],
  ["単語帳の4択", "/wordbook/quiz?type=choice"],
  ["イディオム", "/idioms"],
  ["イディオムの一覧", "/idioms/list"],
  ["イディオムの4択", "/idioms/choice"],
  ["イディオムの穴埋め", "/idioms/fill"],
  ["文法", "/grammar"],
  ["英検の語彙", "/vocab"],
  ["リスニング", "/listening?type=toeic-part3"],
  ["読解", "/reading/practice?type=toeic-part7"],
  ["ライティング", "/writing?type=opinion"],
  ["スピーキング", "/speaking"],
  ["模試(TOEIC)", "/mock"],
  ["模試(英検)", "/mock/eiken"],
  ["間違えた問題", "/mistakes"],
  ["文法の教科書", "/grammar-book"],
  ["トレーニング", "/training"],
  ["物語", "/stories"],
  ["シャドーイング", "/shadowing"],
  ["言い換えドリル", "/paraphrase"],
];

/** 横にはみ出している要素(画面の幅より右にある要素)を、原因が分かるよう最大5つ返す */
async function overflowing(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const limit = document.documentElement.clientWidth;
    const out: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // 横にスクロールできる枠(表・コード)の中身は、枠の中で収まっていればよい
      let clipped = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.overflowX === "auto" || s.overflowX === "scroll" || s.overflowX === "hidden") {
          clipped = true;
          break;
        }
      }
      if (!clipped && r.right > limit + 1) {
        out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} (右端 ${Math.round(r.right)} > ${limit})`);
      }
      if (out.length >= 5) break;
    }
    return out;
  });
}

for (const width of WIDTHS) {
  test.describe(`スマホの幅 ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const [name, path] of SCREENS) {
      test(`${name}は横にはみ出さない`, async ({ page }) => {
        await mockApi(page, {
          "GET /api/stats/summary": statsSummary,
          "GET /api/review/summary": statsSummary.review,
          "GET /api/speaking/question": FIXTURES.speakingSet,
          "GET /api/writing/question": FIXTURES.writingQuestion,
        });
        await page.goto(`${BASE}${path}`);
        // 画面が出そろうまで待つ(読み込み中の表示は含めず、見出しか本文が出てから測る)
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(300);

        const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(scrollWidth, `横スクロールが出ている: ${(await overflowing(page)).join(" / ")}`).toBeLessThanOrEqual(0);
        // 要素ごとにも確かめる(overflow-x で隠れて、見えない文字が切れていないか)
        expect(await overflowing(page)).toEqual([]);
        if (width === 360) await page.screenshot({ path: `test-results/mobile-${encodeURIComponent(name)}.png`, fullPage: true });
      });
    }
  });
}

test.describe("スマホの押しやすさ", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("ホームのカードと区分の見出しは、指で押せる高さ(36px 以上)", async ({ page }) => {
    await mockApi(page, { "GET /api/stats/summary": statsSummary, "GET /api/review/summary": statsSummary.review });
    await page.goto(`${BASE}/`);
    for (const name of ["単語帳", "イディオム", "トレーニング"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox();
      expect(box!.height, `${name}のカード`).toBeGreaterThanOrEqual(36);
    }
    for (const name of ["試験対策", "語彙・文法", "復習・トレーニング"]) {
      const box = await page.getByRole("region", { name }).getByRole("button", { name }).boundingBox();
      expect(box!.height, `${name}の見出し`).toBeGreaterThanOrEqual(24);
    }
  });
});

/** 難易度別の正答率の表。桁が多いとき(解いた数が4桁)でも幅に収まることを確かめる */
const difficultyReport = {
  items: [
    ["grammar", "toeic-part5"],
    ["vocab", "vocab"],
    ["reading", "toeic-part7"],
    ["reading", "eiken-cloze"],
    ["listening", "toeic-part2"],
    ["listening", "eiken-part3"],
  ].map(([feature, type]) => ({
    feature,
    type,
    levels: [1, 2, 3, 4, 5].map((level) => ({
      level,
      available: level === 5 && type === "eiken-cloze" ? 0 : 1200,
      answered: level === 5 ? 0 : 1100,
      correct: level === 5 ? 0 : 1100,
    })),
  })),
  uncounted: 1234,
};

for (const width of WIDTHS) {
  test.describe(`難易度別の正答率 ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("形式ごとの内訳を開いても横にはみ出さない", async ({ page }) => {
      await mockApi(page, {
        "GET /api/stats/summary": statsSummary,
        "GET /api/stats/difficulty-levels": difficultyReport,
      });
      await page.goto(`${BASE}/mypage`);
      await page.getByRole("tab", { name: "弱点" }).click();
      await page.getByRole("button", { name: "形式ごとに見る" }).click();
      await expect(page.getByRole("rowheader", { name: "TOEIC Part 7" })).toBeVisible();

      expect(await overflowing(page)).toEqual([]);
      const table = page.getByRole("region", { name: "難易度別の正答率" }).locator("table");
      expect(await table.evaluate((t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth)).toBeLessThanOrEqual(0);
    });
  });
}
