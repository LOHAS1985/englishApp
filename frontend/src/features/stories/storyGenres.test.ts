import { describe, expect, it } from "vitest";
import { STORY_GENRES, genreOf, storyNumber, storyNumberLabel } from "./storyGenres";

describe("物語のジャンルと番号", () => {
  it("ID から番号を取り、3桁の No. 表記にする", () => {
    expect(storyNumber("st007")).toBe(7);
    expect(storyNumber("st018")).toBe(18);
    expect(storyNumberLabel("st007")).toBe("No.007");
    expect(storyNumberLabel("st123")).toBe("No.123");
    expect(storyNumberLabel("abc")).toBe("No.000");
  });

  it("ジャンルの ID は重複せず、genreOf で引ける(未知は undefined)", () => {
    const ids = STORY_GENRES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(genreOf({ genre: "twist" })?.label).toBe("どんでん返し");
    expect(genreOf({ genre: "nope" })).toBeUndefined();
  });

  it("backend の StoryBank.GENRES と同じジャンルを持つ", () => {
    expect(STORY_GENRES.map((g) => g.id)).toEqual(["drama", "fable", "mystery", "horror", "adventure", "fantasy", "twist"]);
  });
});
