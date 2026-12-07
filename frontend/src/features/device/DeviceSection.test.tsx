// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeviceView } from "../../api/client";

const fetchDevices = vi.hoisted(() => vi.fn());
const deleteDevice = vi.hoisted(() => vi.fn());
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  fetchDevices,
  deleteDevice,
}));

import DeviceSection from "./DeviceSection";

const device = (id: number, name: string, current = false): DeviceView => ({
  id,
  name,
  createdAt: "2026-12-01T09:00:00",
  lastUsedAt: id === 1 ? "2026-12-07T08:30:00" : null,
  current,
});

beforeEach(() => {
  fetchDevices.mockReset();
  deleteDevice.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("登録済みの端末(DeviceSection)", () => {
  it("端末を名前・登録日・最終利用付きで並べ、いま使っている端末に印を付ける。最終利用が無ければ「—」", async () => {
    fetchDevices.mockResolvedValue([device(1, "Windows / Chrome", true), device(2, "iPhone / Safari")]);
    render(<DeviceSection />);

    const first = (await screen.findByText("Windows / Chrome")).closest("div.flex")!;
    expect(within(first as HTMLElement).getByText("この端末")).toBeTruthy();
    const second = screen.getByText("iPhone / Safari").closest("div.flex") as HTMLElement;
    expect(within(second).queryByText("この端末")).toBeNull();
    expect(second.textContent).toContain("最終利用 —");
  });

  it("端末が1台も無い(サーバーに合言葉が未設定)間は、何も出さない", async () => {
    fetchDevices.mockResolvedValue([]);
    const { container } = render(<DeviceSection />);
    await waitFor(() => expect(fetchDevices).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("取得に失敗したら、その理由を出す", async () => {
    fetchDevices.mockRejectedValue(new Error("端末の一覧の取得に失敗しました"));
    render(<DeviceSection />);
    expect(await screen.findByText("端末の一覧の取得に失敗しました")).toBeTruthy();
  });

  it("他の端末は、名前を示した確認のあとに削除し、一覧を取り直す", async () => {
    fetchDevices.mockResolvedValueOnce([device(1, "Windows / Chrome", true), device(2, "iPhone / Safari")]);
    fetchDevices.mockResolvedValueOnce([device(1, "Windows / Chrome", true)]);
    deleteDevice.mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<DeviceSection />);

    const row = (await screen.findByText("iPhone / Safari")).closest("div.flex") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "削除" }));

    await waitFor(() => expect(screen.queryByText("iPhone / Safari")).toBeNull());
    expect(confirm.mock.calls[0][0]).toContain("「iPhone / Safari」の登録を削除します");
    expect(deleteDevice).toHaveBeenCalledWith(2);
    expect(fetchDevices).toHaveBeenCalledTimes(2);
  });

  it("この端末を削除するときは、登録し直しが要ることを確認で伝える", async () => {
    fetchDevices.mockResolvedValue([device(1, "Windows / Chrome", true)]);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<DeviceSection />);

    fireEvent.click(await screen.findByRole("button", { name: "削除" }));

    expect(confirm.mock.calls[0][0]).toContain("合言葉で登録し直す必要があります");
    // 確認で取り消したら、削除しない
    expect(deleteDevice).not.toHaveBeenCalled();
  });

  it("削除に失敗したら、理由を出して一覧は残す", async () => {
    fetchDevices.mockResolvedValue([device(1, "Windows / Chrome", true)]);
    deleteDevice.mockRejectedValue(new Error("削除できません"));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<DeviceSection />);

    fireEvent.click(await screen.findByRole("button", { name: "削除" }));

    expect(await screen.findByText("削除できません")).toBeTruthy();
    expect(screen.getByText("Windows / Chrome")).toBeTruthy();
  });
});
