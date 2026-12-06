// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadHomeSettings } from "../shared/homeSettings";
import HomeSettingsSection from "./HomeSettingsSection";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("ホームの表示の設定", () => {
  it("今日のメニューの表示は初期がオフで、切り替えると保存される", async () => {
    render(<HomeSettingsSection />);
    const box = screen.getByRole("checkbox") as HTMLInputElement;
    expect(box.checked).toBe(false);
    await userEvent.click(box);
    expect(loadHomeSettings().showTodayMenu).toBe(true);
  });
});
