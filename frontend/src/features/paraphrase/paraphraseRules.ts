import type { ParaphraseQuestion } from "../../api/client";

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
