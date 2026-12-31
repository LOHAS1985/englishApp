import { expect, test } from "@playwright/test";
import { mockApi } from "./mockApi.ts";

const PATH = "/englishApp/reading/practice?type=toeic-part7";

const boxes = async (page: import("@playwright/test").Page) => {
  const passage = page.getByRole("region", { name: "本文" });
  const question = page.getByRole("group", { name: "設問1の選択肢" });
  await expect(question).toBeVisible();
  return { passage, question, p: (await passage.boundingBox())!, q: (await question.boundingBox())! };
};

test.describe("長文読解の並べ方", () => {
  test("PC の幅では本文と設問を左右に並べ、ページを下まで送っても本文が残る", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mockApi(page);
    await page.goto(PATH);
    const { passage, question, p, q } = await boxes(page);
    expect(q.x).toBeGreaterThanOrEqual(p.x + p.width);

    // 解答のボタンは、下まで送らなくても画面の中にある
    await expect(page.getByRole("button", { name: "解答する" })).toBeInViewport({ ratio: 1 });

    // 選択肢は最初は開いていて、設問ごとに閉じて開ける
    await expect(question).toBeVisible();
    await page.getByRole("button", { name: "設問1の選択肢を閉じる" }).click();
    await expect(question).toBeHidden();
    await page.getByRole("button", { name: "設問1の選択肢を開く" }).click();
    await expect(question).toBeVisible();

    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(300);
    const after = (await passage.boundingBox())!;
    expect(after.y).toBeGreaterThanOrEqual(0);
    expect(after.y + after.height).toBeLessThanOrEqual(720);

    // 解答して次の問題に進むと、ページも本文も先頭に戻る
    const groups = page.getByRole("group", { name: /の選択肢/ });
    for (let i = 0; i < (await groups.count()); i++) await groups.nth(i).getByRole("button").first().click();
    await page.getByRole("button", { name: "解答する" }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.getByRole("button", { name: /次の問題/ })).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: /次の問題/ }).click();
    await expect(page.getByRole("button", { name: "解答する" })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await passage.evaluate((el) => el.scrollTop)).toBe(0);
  });

  test("スマホの幅では、本文の下に設問が並ぶ", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await mockApi(page);
    await page.goto(PATH);
    const { p, q } = await boxes(page);
    expect(q.y).toBeGreaterThanOrEqual(p.y + p.height);
    // 本文を読んでいる間も、解答のボタンは画面の下端にある
    await expect(page.getByRole("button", { name: "解答する" })).toBeInViewport({ ratio: 1 });
  });
});
