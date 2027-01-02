import {
  fetchWordbookChoice,
  fetchWordbookFill,
  type SendOptions,
  type WordbookChoiceQuestion,
  type WordbookFillQuestion,
} from "../../api/client";

export type Kind = "choice" | "fill";

export type Question =
  | { kind: "choice"; data: WordbookChoiceQuestion }
  | { kind: "fill"; data: WordbookFillQuestion };

/** 直近に出した語(exclude)を避けて1問取る */
export function fetchQuestion(
  kind: Kind,
  exclude: number[],
  options?: SendOptions,
  importantOnly = false,
): Promise<Question> {
  return kind === "fill"
    ? fetchWordbookFill(exclude, options, importantOnly).then((data) => ({ kind, data }))
    : fetchWordbookChoice(exclude, options, importantOnly).then((data) => ({ kind, data }));
}
