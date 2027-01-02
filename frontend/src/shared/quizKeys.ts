import { useEffect, type RefObject } from "react";

/**
 * 問題画面のキーボード操作。どの画面も同じキーにそろえる(一覧は shared/keyHelp.ts。ヘルプ画面に出す)。
 * - 1〜9 / a〜z で選択肢を選ぶ(1 = A、2 = B …。選択肢の数を超えるキーは無視する)
 * - Enter で「解答する」「答え合わせ」「答えを見る」「次へ」。ボタンにフォーカスがあっても、この操作を優先する
 *   (再生ボタンを押した後の Enter が、再生ボタンに効いてしまわないように)。ボタンをキーで押すときは Space
 * - Space は解答後の重要語句の指定・解除(単語帳・イディオム。渡した画面だけ。ほかはボタンを押すキーのまま)
 * - P 音声 / R 録音 / E 終了する / W 単語帳に追加 / ↑↓ 設問の移動 / J・K 本文のスクロール
 * - 数字キーを選択肢より先に受け取る処理(onNumber)。単語帳・イディオムの解答後の色の切り替えに使う
 * 渡していない操作のキーには、何もしない(ブラウザの動きのまま)。
 */

/** 押したキーが指す選択肢の位置(0始まり)。選択肢でないキー・範囲外は null */
export function choiceIndexFromKey(key: string, count: number): number | null {
  let index: number;
  if (/^[1-9]$/.test(key)) index = Number(key) - 1;
  else if (/^[a-zA-Z]$/.test(key)) index = key.toLowerCase().charCodeAt(0) - "a".charCodeAt(0);
  else return null;
  return index < count ? index : null;
}

/** 文字を入力しない INPUT(押した後も、ショートカットを効かせる) */
const NON_TEXT_INPUTS = ["checkbox", "radio", "button", "submit", "range"];

/** 文字を入力中の場所(入力欄など)では、ショートカットを効かせない */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.includes(target.type);
  return target.isContentEditable || ["TEXTAREA", "SELECT"].includes(target.tagName);
}

/** Space をそのまま使う場所(文字の入力中、チェックボックス・ラジオ、問題の外) */
function keepsSpace(target: EventTarget | null): boolean {
  if (isTypingTarget(target) || isOutsideQuiz(target)) return true;
  return target instanceof HTMLInputElement && (target.type === "checkbox" || target.type === "radio");
}

/** ヘッダーのメニューや辞書・ヘルプの中の操作は、問題の操作にしない */
function isOutsideQuiz(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('header, [role="dialog"]') !== null;
}

export interface QuizKeyActions {
  /** 選択肢のキー。index は 0 始まりの表示順 */
  onChoice?: (index: number) => void;
  /**
   * Enter(押しっぱなしの繰り返しは除く)。今は押しても何も起きないときは false を返す
   * (ブラウザの動き=フォーカスのあるボタンを押す、に任せる)。
   */
  onEnter?: () => boolean | void;
  /** 1〜9 の数字キー。true を返したら処理済みとして、onChoice には渡さない */
  onNumber?: (n: number) => boolean;
  /** Space。ボタンにフォーカスがあっても、この操作を優先する(解答後は「次の問題」にフォーカスがあるため) */
  onSpace?: () => void;
  /** P: 音声を再生する・止める・聞き直す */
  onPlay?: () => void;
  /** R: 録音を始める・止める */
  onRecord?: () => void;
  /** E: 終了する(解答後だけ渡す) */
  onEnd?: () => void;
  /** W: 単語帳に追加する(解答後だけ渡す) */
  onAddWord?: () => void;
  /** ↑(-1)・↓(1): 前後の設問へ。false を返したら、ブラウザの動き(ページのスクロール)に任せる */
  onMove?: (delta: -1 | 1) => boolean | void;
  /** K(-1)・J(1): 本文を上・下へスクロールする */
  onScroll?: (delta: -1 | 1) => void;
}

/**
 * 操作に割り当てた英字。選択肢は多くても D までなので重ならない。この画面に操作が無くても選択肢の処理に渡さない
 * (同じ画面の別の部品=音声の再生ボタンなどが受け取れるように、ブラウザの動きも止めない)
 */
const RESERVED = /^[prewjk]$/i;

/** キーに対応する操作。渡されていなければ null */
function commandFor(key: string, actions: QuizKeyActions): (() => boolean | void) | null {
  const { onPlay, onRecord, onEnd, onAddWord, onMove, onScroll } = actions;
  switch (key.length === 1 ? key.toLowerCase() : key) {
    case "p":
      return onPlay ?? null;
    case "r":
      return onRecord ?? null;
    case "e":
      return onEnd ?? null;
    case "w":
      return onAddWord ?? null;
    case "ArrowUp":
      return onMove ? () => onMove(-1) : null;
    case "ArrowDown":
      return onMove ? () => onMove(1) : null;
    case "k":
      return onScroll ? () => onScroll(-1) : null;
    case "j":
      return onScroll ? () => onScroll(1) : null;
    default:
      return null;
  }
}

/**
 * @param enabled false の間はキーを受け付けない(解答済み・通信中など)
 * @param actions 最新の操作を入れた ref。呼び出し側が毎回の描画後に更新する(リスナーは作り直さない)
 */
export function useQuizKeys(enabled: boolean, actions: RefObject<QuizKeyActions>) {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (isTypingTarget(e.target) || isOutsideQuiz(e.target)) return;
      if (e.key === "Enter") {
        const onEnter = actions.current.onEnter;
        // リンクの上の Enter は、リンクを開く
        if (!onEnter || (e.target instanceof Element && e.target.closest("a") !== null)) return;
        // 押しっぱなしの繰り返しでは動かさない(「答えを見る」が続けて動き、問題を飛ばしてしまうため)。
        // ボタンにフォーカスがあるときも、繰り返しでクリックされないようにする
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        if (onEnter() !== false) e.preventDefault();
        return;
      }
      const onSpace = actions.current.onSpace;
      if (e.key === " " && onSpace && !keepsSpace(e.target)) {
        e.preventDefault();
        if (!e.repeat) onSpace();
        return;
      }
      const onNumber = actions.current.onNumber;
      if (onNumber && /^[1-9]$/.test(e.key) && onNumber(Number(e.key))) {
        e.preventDefault();
        return;
      }
      const command = commandFor(e.key, actions.current);
      if (command) {
        // 押しっぱなしで繰り返すのは、移動とスクロールだけ
        if (e.repeat && !/^(Arrow|[jkJK]$)/.test(e.key)) e.preventDefault();
        else if (command() !== false) e.preventDefault();
        return;
      }
      const handler = actions.current.onChoice;
      if (!handler || RESERVED.test(e.key)) return;
      const index = choiceIndexFromKey(e.key, 26);
      if (index !== null) {
        e.preventDefault();
        handler(index);
      }
    };
    // ブラウザによっては、Space を離したときにボタンが押されるので、そちらも止める
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " " && actions.current.onSpace && !keepsSpace(e.target)) e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [enabled, actions]);
}
