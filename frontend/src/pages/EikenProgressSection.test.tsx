// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchStatsSummary } from "../api/client";
import EikenProgressSection from "./EikenProgressSection";

vi.mock("../api/client", () => ({ fetchStatsSummary: vi.fn() }));
afterEach(cleanup);

const t = (sessions: number, correct: number, total: number) => ({ sessions, seconds: 0, correct, total });

describe("英検の進み具合の欄", () => {
  it("目安に届いた区分は「到達」、届かない区分は差、解いていない区分はそう出す", async () => {
    vi.mocked(fetchStatsSummary).mockResolvedValue({
      today: t(0, 0, 0),
      skills: [],
      daily: [],
      review: {},
      types: [
        { type: "eiken-long", month: t(1, 9, 10) },
        { type: "eiken-part1", month: t(1, 5, 10) },
      ],
    });
    render(<EikenProgressSection />);

    const row = async (label: string) => (await screen.findByText(label)).closest("tr")!;
    expect((await row("長文(大問2・3)")).textContent).toContain("到達");
    expect((await row("リスニング")).textContent).toContain("あと 20 点");
    expect((await row("語彙(大問1)")).textContent).toContain("まだ解いていません");
    expect((await row("面接")).textContent).toContain("60%");
  });
});
