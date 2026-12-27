import { expect, test } from "@playwright/test";
import { mockApi } from "./mockApi.ts";

const BASE = "/englishApp";
const SKILLS = ["listening", "reading", "writing", "speaking", "vocab"] as const;

const totals = (sessions = 0, seconds = 0, correct = 0, total = 0) => ({ sessions, seconds, correct, total });

/** 日本時間の今日を最後にした14日分の学習記録(今週は4日学習している) */
function statsSummary() {
  const jstNow = Date.now() + 9 * 60 * 60 * 1000;
  const seconds = (s: Partial<Record<(typeof SKILLS)[number], number>>) =>
    Object.fromEntries(SKILLS.map((k) => [k, s[k] ?? 0]));
  const perDay: Partial<Record<(typeof SKILLS)[number], number>>[] = [];
  for (let i = 0; i < 14; i++) perDay.push({});
  perDay[13] = { listening: 900, vocab: 300, reading: 600 };
  perDay[12] = { writing: 1500 };
  perDay[10] = { listening: 1200, reading: 900 };
  perDay[8] = { vocab: 420, listening: 600 };
  return {
    today: totals(3, 1800, 21, 30),
    skills: [
      { skill: "listening", week: totals(5, 2700, 36, 45), month: totals() },
      { skill: "reading", week: totals(4, 1500, 14, 20), month: totals() },
      { skill: "writing", week: totals(1, 1500, 12, 16), month: totals() },
      { skill: "speaking", week: totals(), month: totals() },
      { skill: "vocab", week: totals(6, 720, 50, 60), month: totals() },
    ],
    types: [
      { type: "toeic-part2", skill: "listening", week: totals(2, 1200, 18, 25), month: totals(2, 1200, 18, 25) },
      { type: "toeic-part3", skill: "listening", week: totals(3, 1500, 18, 20), month: totals(3, 1500, 18, 20) },
      { type: "toeic-part5", skill: "reading", week: totals(2, 700, 7, 10), month: totals(2, 700, 7, 10) },
      { type: "toeic-part7", skill: "reading", week: totals(2, 800, 7, 10), month: totals(2, 800, 7, 10) },
      { type: "eiken-opinion", skill: "writing", week: totals(1, 1500, 12, 16), month: totals() },
      { type: "wordbook-choice", skill: "vocab", week: totals(6, 720, 50, 60), month: totals() },
    ],
    daily: perDay.map((s, i) => ({
      date: new Date(jstNow - (13 - i) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      seconds: seconds(s),
    })),
    review: {},
  };
}

test.describe("ホームの今週の学習", () => {
  test("「今週の学習」タブに、弱点・技能別・日別・形式別の今週の学習が出る", async ({ page }) => {
    // 今日のメニューは設定で表示にしたときだけ出る(下で位置を比べる)
    await page.addInitScript(() => localStorage.setItem("homeSettings", JSON.stringify({ showTodayMenu: true })));
    await mockApi(page, { "GET /api/stats/summary": statsSummary(), "GET /api/review/summary": {} });
    await page.goto(`${BASE}/`);

    // 既定は「学習メニュー」。今週の学習はタブを開いたときだけ出る
    await expect(page.getByRole("region", { name: "今週の学習" })).toHaveCount(0);
    await page.getByRole("tab", { name: "今週の学習" }).click();
    const section = page.getByRole("region", { name: "今週の学習" });
    await expect(section).toBeVisible();
    // 弱点: 5問以上解いて正答率が80%未満の形式(Part 5 は 7/10)を、練習へのリンク付きで出す
    const weak = section.getByLabel("弱点", { exact: true });
    await expect(weak).toContainText("TOEIC Part 5");
    await expect(weak).not.toContainText("TOEIC Part 3");
    // 期間を直近30日に切り替えられる
    await weak.getByRole("button", { name: "直近30日" }).click();
    await expect(weak.getByRole("button", { name: "直近30日" })).toHaveAttribute("aria-pressed", "true");
    await weak.getByRole("button", { name: "今週" }).click();
    await weak.locator("li", { hasText: "TOEIC Part 5" }).getByRole("link", { name: "練習する" }).click();
    await expect(page).toHaveURL(/[/]grammar$/);
    await page.goBack();
    // 戻ると、同じタブ(今週の学習)が開いている
    await expect(page.getByRole("region", { name: "今週の学習" })).toBeVisible();
    // 技能別の表: 時間は分・問題数・正答率を、行ごとに見る
    const skills = section.getByRole("table", { name: "技能別" });
    const listening = skills.getByRole("row", { name: /リスニング/ });
    await expect(listening).toContainText("45分");
    await expect(listening).toContainText("45問");
    await expect(listening).toContainText("80%");
    // 学習していない技能(スピーキング)は「-」
    await expect(skills.getByRole("row", { name: /スピーキング/ })).toContainText("-");
    // 形式別の内訳は、既定では閉じている。開いてから表を確かめる
    await section.getByText("形式別の内訳").click();
    await expect(section.getByRole("table").getByText("TOEIC Part 3")).toBeVisible();

    // 「今日のメニュー」より下にある(設定で表示にしたときだけ出る)
    const menu = await page.getByRole("heading", { name: /今日の30分メニュー/ }).boundingBox();
    const week = await section.boundingBox();
    expect(week!.y).toBeGreaterThan(menu!.y);

    await section.screenshot({ path: "test-results/weekly-desktop.png" });
  });

  test("日を押すと、その日の記録を出す(スマホの幅)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    await mockApi(page, {
      "GET /api/stats/summary": statsSummary(),
      "GET /api/review/summary": {},
      "GET /api/stats/day": [
        { id: 7, feature: "listening", type: "toeic-part3", itemId: "l1", correct: 3, total: 3, durationSeconds: 600, createdAt: `${day}T20:10:00` },
      ],
    });
    await page.goto(`${BASE}/?tab=week`);

    const section = page.getByRole("region", { name: "今週の学習" });
    await section.getByRole("button", { name: /の記録$/ }).last().click();
    const panel = section.getByLabel(/の記録一覧$/);
    await expect(panel).toContainText("TOEIC Part 3");
    await expect(panel).toContainText("3/3・10分");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("スマホの幅でも横にはみ出さず、ダークでも見える", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await mockApi(page, { "GET /api/stats/summary": statsSummary(), "GET /api/review/summary": {} });
    await page.goto(`${BASE}/?tab=week`);

    const section = page.getByRole("region", { name: "今週の学習" });
    await expect(section).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await section.screenshot({ path: "test-results/weekly-mobile.png" });

    await page.getByRole("button", { name: "メニュー", exact: true }).click();
    await page.getByRole("group", { name: "配色" }).getByRole("button", { name: "ダーク" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await section.screenshot({ path: "test-results/weekly-mobile-dark.png" });
  });
});

test.describe("ホームの区分・トレーニングと単語帳・イディオム", () => {
  const review = { vocab: { feature: "vocab", due: 5, pending: 0 }, grammar: { feature: "grammar", due: 3, pending: 0 } };

  test("学習メニューを試験対策・語彙・文法・復習・トレーニングの区分に分けて出す", async ({ page }) => {
    await mockApi(page, { "GET /api/stats/summary": statsSummary(), "GET /api/review/summary": review });
    await page.goto(`${BASE}/`);

    // 今日のメニューは初期は非表示。試験までの日数は出る
    await expect(page.getByRole("heading", { name: /今日の30分メニュー/ })).toHaveCount(0);
    await expect(page.getByText("どの試験の対策をしますか?")).toHaveCount(0);
    await expect(page.getByText("共通", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^語彙 5問/ })).toHaveCount(0);

    const menu = page.getByRole("region", { name: "学習メニュー" });
    await expect(menu.getByRole("button", { name: /^TOEIC/ })).toBeVisible();
    await expect(menu.getByRole("button", { name: /^英検/ })).toBeVisible();
    // 学習メニューの試験のカードには、リスニング・リーディングの問題数を出さない(問題数の枠に出す)
    await expect(menu.getByText(/リスニング \d/)).toHaveCount(0);
    // 単語帳・イディオムは、入口のカードは学習メニューに、語数の情報は「問題数」の枠に出す
    await expect(menu.getByRole("button", { name: "単語帳", exact: true })).toBeVisible();
    await expect(menu.getByRole("button", { name: "イディオム", exact: true })).toBeVisible();
    const counts = page.getByRole("region", { name: "問題数" });
    await expect(counts).toHaveCount(0);
    await page.getByRole("tab", { name: "問題数" }).click();
    await expect(counts).toBeVisible();
    await expect(counts.getByRole("group", { name: "単語帳の語数" })).toBeVisible();
    await expect(counts.getByRole("group", { name: "イディオムの語数" })).toBeVisible();
    await expect(counts.getByRole("group", { name: "単語帳", exact: true })).toHaveCount(0);
    // 学習メニューのタブに戻すと、問題数の枠は隠れる
    await page.getByRole("tab", { name: "学習メニュー" }).click();
    await expect(counts).toHaveCount(0);
    await expect(menu.getByRole("button", { name: /^文法の教科書/ })).toBeVisible();
    await expect(menu.getByRole("button", { name: "間違えた問題", exact: true })).toBeVisible();
    await expect(menu.getByRole("button", { name: "トレーニング", exact: true })).toBeVisible();
    // 学習メニューの中を、3つの区分に分ける。補助の練習はホームに並べない
    await expect(menu.getByRole("heading", { level: 3 })).toHaveText([/試験対策$/, /語彙・文法$/, /復習・トレーニング$/]);
    await expect(menu.getByRole("region", { name: "語彙・文法" }).getByRole("button")).toHaveText([/語彙・文法$/, "単語帳", "イディオム", "文法の教科書"]);
    for (const name of ["音の聞き分け", "ディクテーション", "シャドーイング", "言い換えドリル", "物語"]) {
      await expect(menu.getByRole("button", { name, exact: true })).toHaveCount(0);
    }
    await page.locator("main, body").first().screenshot({ path: "test-results/home-desktop.png" });

    // カードは題名だけにそろえる(4択・穴埋め・一覧は、単語帳・イディオムの画面で選ぶ)
    await expect(menu.getByRole("button", { name: "穴埋め", exact: true })).toHaveCount(0);
    await menu.getByRole("button", { name: "単語帳", exact: true }).click();
    await expect(page).toHaveURL(/\/wordbook$/);
    await expect(page.getByRole("button", { name: /^穴埋め/ })).toBeVisible();
  });

  test("区分の見出しで開閉でき、閉じた区分は再読み込みしても閉じている", async ({ page }) => {
    await mockApi(page, { "GET /api/stats/summary": statsSummary(), "GET /api/review/summary": review });
    await page.goto(`${BASE}/`);

    const section = page.getByRole("region", { name: "語彙・文法" });
    const toggle = section.getByRole("button", { name: "語彙・文法" });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(section.getByRole("button", { name: "単語帳", exact: true })).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(section.getByRole("button", { name: "単語帳", exact: true })).toHaveCount(0);
    // ほかの区分は開いたまま
    await expect(page.getByRole("button", { name: "トレーニング", exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("region", { name: "語彙・文法" }).getByRole("button", { name: "語彙・文法" })).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("button", { name: "単語帳", exact: true })).toHaveCount(0);

    await page.getByRole("region", { name: "語彙・文法" }).getByRole("button", { name: "語彙・文法" }).click();
    await expect(page.getByRole("button", { name: "単語帳", exact: true })).toBeVisible();
  });

  test("学習メニュー・問題数・今週の学習をタブで切り替え、選んだタブは URL に残る", async ({ page }) => {
    await mockApi(page, { "GET /api/stats/summary": statsSummary(), "GET /api/review/summary": review });
    await page.goto(`${BASE}/`);

    const tabs = page.getByRole("tablist", { name: "ホームの表示" });
    await expect(tabs.getByRole("tab")).toHaveText(["学習メニュー", "問題数", "今週の学習"]);
    await expect(tabs.getByRole("tab", { name: "学習メニュー" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("region", { name: "学習メニュー" })).toBeVisible();

    await tabs.getByRole("tab", { name: "問題数" }).click();
    await expect(page).toHaveURL(/[?]tab=count$/);
    await expect(tabs.getByRole("tab", { name: "問題数" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("region", { name: "学習メニュー" })).toHaveCount(0);

    // 再読み込みしても、同じタブが開く(末尾の「/」が無い URL は、開発サーバーが /englishApp/ に直す)
    await page.reload();
    await expect(page.getByRole("region", { name: "問題数" })).toBeVisible();

    // 学習メニューに戻すと、URL の ?tab= は付かない
    await tabs.getByRole("tab", { name: "学習メニュー" }).click();
    await expect(page).not.toHaveURL(/tab=/);
  });

  test("イディオムの穴埋めに進み、答えを見ると記録が送られる", async ({ page }) => {
    await mockApi(page, { "GET /api/stats/summary": statsSummary(), "GET /api/review/summary": review });
    await page.goto(`${BASE}/`);

    await page.getByRole("button", { name: "イディオム", exact: true }).click();
    await expect(page).toHaveURL(/\/idioms$/);
    await page.getByRole("button", { name: /^穴埋め/ }).click();
    await expect(page).toHaveURL(/\/idioms\/fill$/);
    await expect(page.getByText(/^ヒント:/)).toBeVisible();

    const sent = page.waitForRequest((r) => r.url().includes("/api/idioms/fill/answer") && r.method() === "POST");
    await page.getByRole("button", { name: "答えを見る" }).click();
    await expect(page.getByRole("button", { name: "次の問題" })).toBeVisible();
    expect((await sent).postDataJSON()).toMatchObject({ answer: "" });
  });

  test("トレーニングから物語の一覧へ移り、戻るとトレーニングに戻る", async ({ page }) => {
    await mockApi(page, {
      "GET /api/stats/summary": statsSummary(),
      "GET /api/review/summary": review,
      "GET /api/stories/progress": [],
    });
    await page.goto(`${BASE}/`);

    await page.getByRole("button", { name: "トレーニング", exact: true }).click();
    await expect(page).toHaveURL(/\/training$/);
    await expect(page.getByRole("heading", { name: "トレーニング", exact: true })).toBeVisible();
    for (const name of ["音の聞き分け", "ディクテーション", "シャドーイング", "言い換えドリル", "物語"]) {
      await expect(page.getByRole("button", { name: new RegExp(`^${name}`) })).toBeVisible();
    }
    await page.getByRole("button", { name: /^物語/ }).click();

    await expect(page).toHaveURL(/\/stories$/);
    await expect(page.getByRole("heading", { name: "物語", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "← トレーニングへ戻る" }).click();
    await expect(page).toHaveURL(/\/training$/);
  });

  test("イディオムのカードからメニューへ移り、一覧で語句を絞り込める", async ({ page }) => {
    await mockApi(page, {
      "GET /api/stats/summary": statsSummary(),
      "GET /api/review/summary": review,
    });
    await page.goto(`${BASE}/`);

    await page.getByRole("button", { name: /^イディオム/ }).click();

    // 単語帳と同じく、まずメニュー(4択・穴埋め・一覧)が開く
    await expect(page).toHaveURL(/\/idioms$/);
    await expect(page.getByRole("heading", { name: "イディオム", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /^一覧/ }).click();

    await expect(page).toHaveURL(/\/idioms\/list$/);
    await expect(page.getByRole("heading", { name: "イディオム一覧" })).toBeVisible();
    await page.getByRole("searchbox", { name: "検索" }).fill("follow up on");
    await expect(page.getByText("follow up on").first()).toBeVisible();
    // 500個以上あり(語句は増えていくので件数は固定しない)、単語帳と同じ水準(点数の目安)で絞り込める
    await expect(page.getByRole("button", { name: /^すべて ([5-9]\d\d|\d{4,})$/ })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "レベル" })).toBeVisible();
  });

  test("スマホ・ダークでも単語帳・イディオムのカードが見える", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await mockApi(page, { "GET /api/stats/summary": statsSummary(), "GET /api/review/summary": review });
    await page.goto(`${BASE}/`);
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    const card = page.getByRole("button", { name: "単語帳", exact: true });
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: "test-results/home-mobile-dark.png", fullPage: true });
  });
});
