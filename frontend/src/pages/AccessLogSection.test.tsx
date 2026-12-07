// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccessLogKeyError, type AccessLogResponse } from "../api/client";

const fetchAccessLogs = vi.hoisted(() => vi.fn());
vi.mock("../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/client")>()),
  fetchAccessLogs,
}));

import AccessLogSection from "./AccessLogSection";

const KEY = "accessLogKey";

const response = (over: Partial<AccessLogResponse> = {}): AccessLogResponse => ({
  days: 7,
  total: 5,
  summaries: [
    {
      ip: "203.0.113.5",
      count: 4,
      firstSeen: "2026-12-01T09:00:00",
      lastSeen: "2026-12-07T08:30:00",
      devices: "Windows / Chrome",
      country: "Japan",
      region: "Tokyo",
      city: "Tokyo",
      isp: "Example ISP",
    },
    {
      ip: "198.51.100.9",
      count: 1,
      firstSeen: "2026-12-03T10:00:00",
      lastSeen: "2026-12-03T10:00:00",
      devices: "iPhone / Safari",
      country: null,
      region: null,
      city: null,
      isp: null,
    },
  ],
  recent: [
    {
      createdAt: "2026-12-07T08:30:00",
      ip: "203.0.113.5",
      method: "GET",
      path: "/api/stats/summary",
      country: "Japan",
      region: "Tokyo",
      city: "Tokyo",
      device: "Windows / Chrome",
      isp: "Example ISP",
    },
  ],
  ...over,
});

beforeEach(() => {
  localStorage.clear();
  fetchAccessLogs.mockReset();
});
afterEach(cleanup);

describe("アクセス履歴(AccessLogSection)", () => {
  it("閲覧キーが無いときは、キーの入力欄だけを出し、取得しない", () => {
    render(<AccessLogSection />);
    expect(screen.getByPlaceholderText("閲覧キー")).toBeTruthy();
    expect(fetchAccessLogs).not.toHaveBeenCalled();
  });

  it("キーを入れて表示すると、前後の空白を除いて保存・取得し、IP ごとの一覧を出す", async () => {
    fetchAccessLogs.mockResolvedValue(response());
    render(<AccessLogSection />);

    fireEvent.change(screen.getByPlaceholderText("閲覧キー"), { target: { value: "  my-key  " } });
    fireEvent.click(screen.getByRole("button", { name: "表示" }));

    await screen.findByText("203.0.113.5");
    expect(fetchAccessLogs).toHaveBeenCalledWith("my-key", 7);
    expect(localStorage.getItem(KEY)).toBe("my-key");
    expect(screen.getByText("アクセス 5 件 / 接続元 2 件")).toBeTruthy();
    expect(screen.getByText("4 回")).toBeTruthy();
    // 国・地域・市が同じ語なら1つにまとめ、無ければ「不明」
    expect(screen.getByText("Japan Tokyo")).toBeTruthy();
    expect(screen.getByText("不明")).toBeTruthy();
    expect(screen.getByText("回線: Example ISP")).toBeTruthy();
    expect(screen.getByText("回線: 不明")).toBeTruthy();
    expect(screen.getByText("端末: iPhone / Safari")).toBeTruthy();
  });

  it("空のキーでは、取得しない", () => {
    render(<AccessLogSection />);
    fireEvent.change(screen.getByPlaceholderText("閲覧キー"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    expect(fetchAccessLogs).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("保存済みのキーがあれば、そのまま取得して出す。期間を切り替えると取り直す", async () => {
    localStorage.setItem(KEY, "saved");
    fetchAccessLogs.mockResolvedValue(response());
    render(<AccessLogSection />);

    await screen.findByText("203.0.113.5");
    expect(fetchAccessLogs).toHaveBeenLastCalledWith("saved", 7);

    fireEvent.click(screen.getByRole("button", { name: "直近30日" }));
    await waitFor(() => expect(fetchAccessLogs).toHaveBeenLastCalledWith("saved", 30));
  });

  it("キーが違うと(403)、保存したキーを消して入力欄に戻し、理由を出す", async () => {
    localStorage.setItem(KEY, "wrong");
    fetchAccessLogs.mockRejectedValue(new AccessLogKeyError("閲覧キーが違います"));
    render(<AccessLogSection />);

    expect(await screen.findByText("閲覧キーが違います")).toBeTruthy();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(screen.getByPlaceholderText("閲覧キー")).toBeTruthy();
  });

  it("キー以外の理由で取得に失敗したときは、キーを消さずに理由を出す", async () => {
    localStorage.setItem(KEY, "saved");
    fetchAccessLogs.mockRejectedValue(new Error("アクセス履歴の取得に失敗しました"));
    render(<AccessLogSection />);

    expect(await screen.findByText("アクセス履歴の取得に失敗しました")).toBeTruthy();
    expect(localStorage.getItem(KEY)).toBe("saved");
    expect(screen.getByRole("button", { name: "閲覧キーを消す" })).toBeTruthy();
  });

  it("アクセスが無い期間は、そのことを伝える", async () => {
    localStorage.setItem(KEY, "saved");
    fetchAccessLogs.mockResolvedValue(response({ total: 0, summaries: [], recent: [] }));
    render(<AccessLogSection />);

    expect(await screen.findByText("この期間のアクセスはありません。")).toBeTruthy();
    expect(screen.queryByText(/最近のアクセス/)).toBeNull();
  });

  it("「最近のアクセス」は押したときだけ開き、日時・IP・場所・端末・メソッドとパスを並べる", async () => {
    localStorage.setItem(KEY, "saved");
    fetchAccessLogs.mockResolvedValue(response());
    render(<AccessLogSection />);

    fireEvent.click(await screen.findByRole("button", { name: "最近のアクセス(最大100件)を見る" }));
    const item = screen.getByRole("listitem");
    expect(within(item).getByText("GET /api/stats/summary")).toBeTruthy();
    expect(within(item).getByText("Windows / Chrome")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "最近のアクセスを閉じる" }));
    expect(screen.queryByRole("listitem")).toBeNull();
  });

  it("「閲覧キーを消す」で、保存したキーと表示を消して入力欄に戻す", async () => {
    localStorage.setItem(KEY, "saved");
    fetchAccessLogs.mockResolvedValue(response());
    render(<AccessLogSection />);
    await screen.findByText("203.0.113.5");

    fireEvent.click(screen.getByRole("button", { name: "閲覧キーを消す" }));

    expect(localStorage.getItem(KEY)).toBeNull();
    expect(screen.getByPlaceholderText("閲覧キー")).toBeTruthy();
    expect(screen.queryByText("203.0.113.5")).toBeNull();
  });
});
