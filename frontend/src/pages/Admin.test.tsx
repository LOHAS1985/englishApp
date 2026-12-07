// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

// 中の部品(端末・アクセス記録)は、それぞれのテストで確かめる。ここでは画面の組み立てと移動だけを見る
vi.mock("../shared/components/Header", () => ({ default: () => <header>ヘッダー</header> }));
vi.mock("../features/device/DeviceSection", () => ({ default: () => <section>端末の一覧</section> }));
vi.mock("./AccessLogSection", () => ({ default: () => <section>アクセス記録</section> }));

import Admin from "./Admin";

afterEach(cleanup);

describe("管理画面(Admin)", () => {
  it("登録済みの端末とアクセス記録だけを出す(英語学習の内容は扱わない)", () => {
    render(
      <MemoryRouter>
        <Admin />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "管理画面" })).toBeTruthy();
    expect(screen.getByText("端末の一覧")).toBeTruthy();
    expect(screen.getByText("アクセス記録")).toBeTruthy();
  });

  it("「学習記録へ」でマイページに移る", () => {
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route path="/admin" element={<Admin />} />
          <Route path="/mypage" element={<p>マイページ</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "学習記録へ" }));
    expect(screen.getByText("マイページ")).toBeTruthy();
  });
});
