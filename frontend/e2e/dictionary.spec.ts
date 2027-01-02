import { expect, test } from "@playwright/test";
import { mockApi } from "./mockApi.js";

test("問題の画面を開いたまま辞書を引ける", async ({ page }) => {
  await mockApi(page);
  await page.goto("/englishApp/grammar");

  await page.getByRole("button", { name: "📖 辞書" }).click();
  const dialog = page.getByRole("dialog", { name: "辞書" });
  await dialog.getByRole("searchbox").fill("went");
  // 同じ文字は、畳んである「辞書の意味をすべて見る」の中と、例文の強調にもあるので、完全一致と先頭(見出し語)で見る
  await expect(dialog.getByText("goの過去", { exact: true })).toBeVisible();
  await expect(dialog.getByText("go", { exact: true }).first()).toBeVisible();

  await dialog.getByRole("button", { name: "閉じる" }).click();
  await expect(dialog).toBeHidden();
});

test("辞書ページは調べた語を URL に残す", async ({ page }) => {
  await mockApi(page);
  await page.goto("/englishApp/dictionary");
  await page.getByRole("searchbox").fill("abandon");
  await expect(page.getByLabel("品詞ごとの主な意味")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("searchbox")).toHaveValue("abandon");
});
