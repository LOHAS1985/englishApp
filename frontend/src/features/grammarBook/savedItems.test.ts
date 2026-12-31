// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchSavedItems, putSavedItem } from "../../api/grammarBook";
import { applyChanges, parseSaved, resetSavedItemsForTest, setSaved, syncSavedItems } from "./savedItems";

vi.mock("../../api/grammarBook", () => ({ fetchSavedItems: vi.fn(), putSavedItem: vi.fn() }));

const who = { chapterId: "relative", sectionId: "pronoun", heading: "主格の who" };
const where = { chapterId: "relative", sectionId: "adverb", heading: "where" };
const stored = () => parseSaved(localStorage.getItem("grammarBook.saved"));

beforeEach(() => {
  localStorage.clear();
  resetSavedItemsForTest();
  vi.mocked(fetchSavedItems).mockReset().mockResolvedValue([]);
  vi.mocked(putSavedItem).mockReset().mockResolvedValue(undefined);
});

describe("保存した項目", () => {
  it("壊れた値は空として扱う", () => {
    expect(parseSaved("{")).toEqual({ items: [], pending: [] });
    expect(parseSaved('{"items":[1,{"heading":"x"}]}')).toEqual({ items: [], pending: [] });
  });

  it("変更を順に重ねる。同じ保存は二重にならない", () => {
    expect(applyChanges([who], [{ ...who, saved: true }, { ...where, saved: true }])).toEqual([who, where]);
    expect(applyChanges([who, where], [{ ...who, saved: false }])).toEqual([where]);
  });

  it("押すと控えてから送り、送れたら送信待ちから消す", async () => {
    await setSaved(who, true);

    expect(putSavedItem).toHaveBeenCalledWith(who, true);
    expect(stored()).toEqual({ items: [who], pending: [] });
  });

  it("通信できなければ残し、次に開いたときに送ってからサーバーの一覧に合わせる", async () => {
    vi.mocked(putSavedItem).mockRejectedValueOnce(new Error("offline"));
    await setSaved(who, true);
    expect(stored().pending).toEqual([{ ...who, saved: true }]);

    vi.mocked(fetchSavedItems).mockResolvedValue([where, who]);
    await syncSavedItems();

    expect(putSavedItem).toHaveBeenCalledTimes(2);
    expect(stored()).toEqual({ items: [where, who], pending: [] });
  });

  it("送れていない「外す」は、サーバーの一覧より優先する", async () => {
    vi.mocked(putSavedItem).mockRejectedValue(new Error("offline"));
    await setSaved(who, false);
    vi.mocked(fetchSavedItems).mockResolvedValue([who, where]);
    await syncSavedItems();

    expect(stored().items).toEqual([where]);
  });

  it("すぐ開き直しても、サーバーからは読み直さない", async () => {
    await syncSavedItems(10_000_000);
    await syncSavedItems(10_001_000);

    expect(fetchSavedItems).toHaveBeenCalledTimes(1);
  });
});
