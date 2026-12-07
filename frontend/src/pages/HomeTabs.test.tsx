// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomeTabs from "./HomeTabs";

afterEach(cleanup);

describe("ホームのタブ", () => {
  it("3つのタブを出し、選んでいるものだけ aria-selected にする", () => {
    render(<HomeTabs tab="count" onChange={vi.fn()} />);
    expect(screen.getByRole("tablist", { name: "ホームの表示" })).toBeTruthy();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["学習メニュー", "問題数", "今週の学習"]);
    expect(screen.getByRole("tab", { name: "問題数" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "学習メニュー" }).getAttribute("aria-selected")).toBe("false");
    expect(screen.getByRole("tab", { name: "今週の学習" }).getAttribute("aria-selected")).toBe("false");
  });

  it("押したタブの id を onChange に渡す", () => {
    const onChange = vi.fn();
    render(<HomeTabs tab="menu" onChange={onChange} />);
    fireEvent.click(screen.getByRole("tab", { name: "今週の学習" }));
    expect(onChange).toHaveBeenCalledWith("week");
    fireEvent.click(screen.getByRole("tab", { name: "問題数" }));
    expect(onChange).toHaveBeenLastCalledWith("count");
  });
});
