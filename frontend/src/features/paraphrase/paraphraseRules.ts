import type { ParaphraseQuestion } from "../../api/client";

/** 間違えた問題を、このあと何問目に出し直すか */
export const RETRY_AFTER = 4;

/** 乱数。テストで差し替えられるよう、引数で受ける */
export type Random = () => number;

/**
 * 次に出す問題を選ぶ。出し直しの予約(間違えた問題)が出番なら、それを先に出す。
 * なければ、まだ出していない問題から無作為に選ぶ(出し切ったら null)。
 * @param questionNo これから出す問題が何問目か(1 始まり)
 * @param retries 出し直しの予約。問題 ID と、何問目から出してよいか
 */
export function pickParaphrase(
  questions: readonly ParaphraseQuestion[],
  seen: ReadonlySet<string>,
  retries: readonly { id: string; dueNo: number }[],
  questionNo: number,
  random: Random = Math.random,
): ParaphraseQuestion | null {
  const due = retries.find((r) => r.dueNo <= questionNo);
  if (due) {
    const retry = questions.find((q) => q.id === due.id);
    if (retry) return retry;
  }
  const unseen = questions.filter((q) => !seen.has(q.id));
  if (unseen.length === 0) return null;
  return unseen[Math.floor(random() * unseen.length)];
}

/** 英文を、下線を引く語句の前・語句・後ろに分ける。語句が無い(文の言い換え)・見つからないときは全体を前に入れる */
export function splitAtTarget(sentence: string, target: string | null): { before: string; target: string; after: string } {
  const i = target ? sentence.indexOf(target) : -1;
  if (!target || i < 0) return { before: sentence, target: "", after: "" };
  return { before: sentence.slice(0, i), target, after: sentence.slice(i + target.length) };
}

/** 問題文(何を答えるか) */
export function promptOf(question: Pick<ParaphraseQuestion, "kind">): string {
  return question.kind === "word"
    ? "下線の表現に最も近い意味を表すものを選んでください。"
    : "この文と同じ内容を表しているものを選んでください。";
}

/** 画面に出す種類の名前 */
export function kindLabel(kind: ParaphraseQuestion["kind"]): string {
  return kind === "word" ? "語句の言い換え" : "文の言い換え";
}
