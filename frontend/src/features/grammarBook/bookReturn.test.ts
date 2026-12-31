import { describe, expect, it } from "vitest";
import { bookReturnState, readBookReturn } from "./bookReturn";

describe("教科書から元の問題へ戻る情報", () => {
  it("リンクに載せた戻り先を取り出せる", () => {
    const state = bookReturnState("/grammar?level=2", "Part 5 の問題に戻る");
    expect(readBookReturn(state)).toEqual({ path: "/grammar?level=2", label: "Part 5 の問題に戻る" });
  });

  it("state が無い・形が違うときは null(戻るリンクを出さない)", () => {
    expect(readBookReturn(undefined)).toBeNull();
    expect(readBookReturn(null)).toBeNull();
    expect(readBookReturn("x")).toBeNull();
    expect(readBookReturn({})).toBeNull();
    expect(readBookReturn({ bookReturn: { path: "/grammar" } })).toBeNull();
    expect(readBookReturn({ bookReturn: { path: "/grammar", label: "" } })).toBeNull();
  });

  it("アプリの外や教科書の中への戻り先は受け付けない", () => {
    expect(readBookReturn(bookReturnState("https://example.com", "戻る"))).toBeNull();
    expect(readBookReturn(bookReturnState("//example.com", "戻る"))).toBeNull();
    expect(readBookReturn(bookReturnState("/grammar-book/relative", "戻る"))).toBeNull();
  });
});
