// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import NextButton from "./NextButton";

afterEach(cleanup);

describe("NextButton", () => {
  it("既定は「次の問題」で、どの画面も同じ緑のボタンにそろえる", async () => {
    const onClick = vi.fn();
    render(<NextButton onClick={onClick} />);
    const button = screen.getByRole("button", { name: "次の問題" });
    expect(button.className).toContain("bg-[#8fae4e]");
    await userEvent.setup().click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("文言を変えられ、無効のときは押せない", () => {
    render(
      <NextButton onClick={() => undefined} disabled>
        次のお題
      </NextButton>,
    );
    expect((screen.getByRole("button", { name: "次のお題" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
