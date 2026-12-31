/** 画面を動かすのは、利用者の操作に合わせるときだけにする(解答した直後は動かさない。単語帳の4択とイディオムは例外で、正解の欄へ送る) */

/** 次の問題へ進んだときに、問題の先頭が画面の上に隠れていたら、ページの先頭へ戻す */
export function scrollToQuestionTop() {
  // 正解の欄へ送っている最中(始まる前を含む)に次へ進んだら、その移動も止める
  if (window.scrollY > 0 || movingToResult) window.scrollTo(0, 0);
  // なめらかな移動はすぐには止まらないことがあるので、次の問題を描いた後にもう一度戻す
  if (movingToResult) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, 0)));
  movingToResult = false;
}

/** 正解の欄へ送り始めてから、次の問題へ進むまで */
let movingToResult = false;

/** 解答を終えたら、正解の欄を画面の上端へ送る(正解と語の色を、手で送らずに見られるように。単語帳の4択とイディオム) */
export function scrollToResult(element: Element | null | undefined) {
  if (!element?.scrollIntoView) return;
  movingToResult = true;
  element.scrollIntoView({ block: "start", behavior: "smooth" });
}

/** 次の設問が画面に入っていなければ、見える位置まで送る(下端に固定したボタンの分は、要素の scroll-margin で空ける) */
export function scrollIntoViewIfNeeded(element: Element | null | undefined) {
  element?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
}

/** 要素が少しでも画面に見えているか */
export function isOnScreen(element: Element | null | undefined): boolean {
  if (!element) return false;
  const rect = element.getBoundingClientRect();
  // 大きさが分からない環境(テストの jsdom など)では、見えているとみなす
  if (rect.width === 0 && rect.height === 0) return true;
  return rect.bottom > 0 && rect.top < window.innerHeight;
}

/**
 * J・K のスクロール。本文を左に並べた画面では本文の枠を、そうでなければページを送る。
 * @param passage 本文の枠(PassageSplit の本文側)。画面に無ければ null
 */
export function scrollPassage(delta: -1 | 1, passage?: HTMLElement | null) {
  if (passage && passage.scrollHeight > passage.clientHeight) {
    passage.scrollBy?.({ top: delta * passage.clientHeight * 0.4, behavior: "smooth" });
    return;
  }
  window.scrollBy?.({ top: delta * window.innerHeight * 0.4, behavior: "smooth" });
}
