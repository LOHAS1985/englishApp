// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const registerDevice = vi.hoisted(() => vi.fn());
const saveDeviceToken = vi.hoisted(() => vi.fn());
vi.mock("../../api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/client")>()),
  registerDevice,
  saveDeviceToken,
}));

import { DEVICE_REGISTRATION_REQUIRED_EVENT } from "../../api/client";
import DeviceGate from "./DeviceGate";

const reload = vi.fn();

beforeEach(() => {
  registerDevice.mockReset();
  saveDeviceToken.mockReset();
  reload.mockReset();
  // jsdom の location.reload は実装がないので、差し替えて呼ばれたかを見る
  vi.stubGlobal("location", { ...window.location, reload });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** サーバーが「この端末は登録されていない」と返したときに画面が受け取るイベント */
const requireRegistration = () => act(() => void window.dispatchEvent(new Event(DEVICE_REGISTRATION_REQUIRED_EVENT)));

describe("端末登録の画面(DeviceGate)", () => {
  it("登録が要るというイベントが来るまでは何も出さない", () => {
    render(<DeviceGate />);
    expect(screen.queryByText("この端末を登録してください")).toBeNull();
    requireRegistration();
    expect(screen.getByText("この端末を登録してください")).toBeTruthy();
  });

  it("合言葉が空のままでは、登録を送らない", () => {
    render(<DeviceGate />);
    requireRegistration();
    fireEvent.click(screen.getByRole("button", { name: "登録する" }));
    expect(registerDevice).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("合言葉"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "登録する" }));
    expect(registerDevice).not.toHaveBeenCalled();
  });

  it("合言葉と端末の名前(前後の空白は除く)で登録し、発行された鍵を保存して画面を読み直す", async () => {
    registerDevice.mockResolvedValue({ token: "tok-1", device: {} });
    saveDeviceToken.mockReturnValue(true);
    render(<DeviceGate />);
    requireRegistration();
    fireEvent.change(screen.getByLabelText("合言葉"), { target: { value: " secret " } });
    fireEvent.change(screen.getByLabelText("端末の名前"), { target: { value: " 自分のスマホ " } });
    fireEvent.click(screen.getByRole("button", { name: "登録する" }));

    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(registerDevice).toHaveBeenCalledWith("secret", "自分のスマホ");
    expect(saveDeviceToken).toHaveBeenCalledWith("tok-1");
  });

  it("鍵を保存できないブラウザ(プライベートモードなど)では、読み直さずに理由を知らせる", async () => {
    registerDevice.mockResolvedValue({ token: "tok-1", device: {} });
    saveDeviceToken.mockReturnValue(false);
    render(<DeviceGate />);
    requireRegistration();
    fireEvent.change(screen.getByLabelText("合言葉"), { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "登録する" }));

    await waitFor(() => expect(screen.getByText(/登録情報を保存できません/)).toBeTruthy());
    expect(reload).not.toHaveBeenCalled();
    // 送信中の表示は、終わったら戻る
    expect(screen.getByRole("button", { name: "登録する" })).toBeTruthy();
  });

  it("登録に失敗したら、サーバーの理由を出して画面は閉じない(合言葉の間違いなど)", async () => {
    registerDevice.mockRejectedValue(new Error("合言葉が違います"));
    render(<DeviceGate />);
    requireRegistration();
    fireEvent.change(screen.getByLabelText("合言葉"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "登録する" }));

    await waitFor(() => expect(screen.getByText("合言葉が違います")).toBeTruthy());
    expect(saveDeviceToken).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByText("この端末を登録してください")).toBeTruthy();
  });
});
