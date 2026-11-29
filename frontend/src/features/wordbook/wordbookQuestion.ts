import { fetchWordbookChoice, fetchWordbookFill, type WordbookChoiceQuestion, type WordbookFillQuestion } from "../../api/client";

export type Kind = "choice" | "fill";

export type Question =
  | { kind: "choice"; data: WordbookChoiceQuestion }
  | { kind: "fill"; data: WordbookFillQuestion };

/** 直近に出した語(exclude)を避けて1問取る */
export function fetchQuestion(kind: Kind, exclude: number[]): Promise<Question> {
  return kind === "fill"
    ? fetchWordbookFill(exclude).then((data) => ({ kind, data }))
    : fetchWordbookChoice(exclude).then((data) => ({ kind, data }));
}
