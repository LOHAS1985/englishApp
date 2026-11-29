import { describe, expect, it } from "vitest";
import { AnswerTimer } from "./answerTimer";

/** 手で時刻を進められる時計と、表示状態を切り替えられる文書 */
function setup(limitSeconds: number) {
  let t = 0;
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const timer = new AnswerTimer({ limitSeconds, now: () => t, doc: doc as unknown as Document });
  const hide = () => {
    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
  };
  const show = () => {
    doc.hidden = false;
    doc.dispatchEvent(new Event("visibilitychange"));
  };
  return { timer, advance: (ms: number) => (t += ms), hide, show };
}

describe("AnswerTimer(解答時間の計測)", () => {
  it("表示されている間の時間を、秒で数える", () => {
    const { timer, advance } = setup(180);
    advance(12_000);
    expect(timer.seconds()).toBe(12);
  });

  it("画面を隠している間は数えない", () => {
    const { timer, advance, hide, show } = setup(180);
    advance(10_000);
    hide();
    advance(600_000); // 10 分、別の作業をしていた
    show();
    advance(5_000);
    expect(timer.stop()).toBe(15);
  });

  it("1問の上限を超えた分は数えない", () => {
    const { timer, advance } = setup(180);
    advance(3_600_000); // 1時間、席を外していた
    expect(timer.seconds()).toBe(180);
  });

  it("stop() の後は、監視を外し、同じ値を返す", () => {
    const { timer, advance, hide, show } = setup(180);
    advance(20_000);
    expect(timer.stop()).toBe(20);
    advance(30_000);
    hide();
    show();
    expect(timer.stop()).toBe(20);
  });

  it("上限は、問題の数に応じて渡せる(練習セットの例: 3問 × 180秒)", () => {
    const { timer, advance } = setup(3 * 180);
    advance(400_000);
    expect(timer.seconds()).toBe(400);
    advance(400_000);
    expect(timer.seconds()).toBe(540);
  });
});
