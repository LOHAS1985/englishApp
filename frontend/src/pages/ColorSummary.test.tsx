// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchIdiomProgress, fetchWordbookSummary } from "../api/client";
import { IdiomSummaryLine, WordbookSummaryLine } from "./ColorSummary";
import { QUESTION_COUNTS } from "../shared/questionCounts";

vi.mock("../api/client", () => ({ fetchIdiomProgress: vi.fn(), fetchWordbookSummary: vi.fn() }));

beforeEach(() => vi.resetAllMocks());

describe("単語帳・イディオムのカードの要約", () => {
  it("単語帳は語数と、無色・青・黄・赤の個数を出す", async () => {
    vi.mocked(fetchWordbookSummary).mockResolvedValue({
      total: 1400, none: 1000, blue: 200, yellow: 120, red: 80, pendingTranslation: 0, due: 0, unseen: 0,
    });
    render(<WordbookSummaryLine />);
    expect(await screen.findByLabelText("1,400語(無色 1,000・青 200・黄 120・赤 80)")).toBeTruthy();
  });

  it("イディオムは同梱の数から、色の付いた分を引いて無色にする", async () => {
    const row = (idiomId: string, color: string) => ({ idiomId, color });
    vi.mocked(fetchIdiomProgress).mockResolvedValue([row("a", "RED"), row("b", "RED"), row("c", "BLUE"), row("d", "NONE")] as never);
    render(<IdiomSummaryLine />);
    const total = QUESTION_COUNTS.idioms;
    expect(await screen.findByLabelText(`${total.toLocaleString("ja-JP")}個(無色 ${(total - 3).toLocaleString("ja-JP")}・青 1・黄 0・赤 2)`)).toBeTruthy();
  });

  it("取れなければ何も出さない", async () => {
    vi.mocked(fetchWordbookSummary).mockRejectedValue(new Error("down"));
    const { container } = render(<WordbookSummaryLine />);
    await waitFor(() => expect(fetchWordbookSummary).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});
