/** 文法と語彙の問題の API(出題・採点)。形式が同じなので1ファイルにまとめる。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { excludeParam } from "./common";
import { getJson, postJson } from "./http";
import { gradeChoiceQuestion, pickChoiceQuestion } from "./localQuestions";

interface GrammarChoice {
  label: string;
  text: string;
}

export interface GrammarQuestion {
  id: string;
  sentence: string;
  choices: GrammarChoice[];
  /** 1=基礎 / 2=標準 / 3=発展 / 4=難関 / 5=最難関 */
  difficulty: number;
  /** 文法項目(例:「関係代名詞」)。解答後に、文法の教科書の該当する節へリンクするために使う */
  point?: string;
}

/** level(1〜3)を省略すると、サーバーが直近の正答率に合わせて難易度を選ぶ */
const levelParam = (level?: number) => (level ? `&level=${level}` : "");

export interface GrammarAnswerResult {
  correct: boolean;
  correctChoice: string;
  explanation: string;
  translation: string;
}

/**
 * 通常の出題は画面に同梱した問題集から選ぶ(サーバーの起動を待たない)。
 * review: true のときだけ、復習日の管理(review_items)を持つサーバーに問い合わせる
 * (無ければエラー「今日の復習はすべて終わりました」)。
 */
async function fetchChoiceQuestion(
  feature: "grammar" | "vocab",
  exclude: string | null | undefined,
  review: boolean,
  level: number | undefined,
  topic?: "idiom",
) {
  if (!review) return pickChoiceQuestion(feature, exclude, level, topic);
  return getJson<GrammarQuestion>(
    `/api/${feature}/question?review=true&${excludeParam(exclude)}${levelParam(level)}`,
    "問題の取得に失敗しました",
  );
}

/** 画面で採点してすぐ結果を返し、記録は裏でサーバーに送る(問題集に無い問題だけサーバーで採点) */
async function submitChoiceAnswer(
  feature: "grammar" | "vocab",
  questionId: string,
  selectedChoice: string,
  durationSeconds?: number,
) {
  const local = await gradeChoiceQuestion(feature, questionId, selectedChoice, durationSeconds);
  if (local) return local;
  return postJson<GrammarAnswerResult>(
    `/api/${feature}/answer`,
    { questionId, selectedChoice, durationSeconds },
    "採点に失敗しました",
  );
}

export async function fetchGrammarQuestion(exclude?: string | null, review = false, level?: number) {
  return fetchChoiceQuestion("grammar", exclude, review, level);
}

export async function submitGrammarAnswer(
  questionId: string,
  selectedChoice: string,
  durationSeconds?: number,
) {
  return submitChoiceAnswer("grammar", questionId, selectedChoice, durationSeconds);
}

// 語彙問題(形は文法問題と同じ)
export async function fetchVocabQuestion(exclude?: string | null, review = false, level?: number, topic?: "idiom") {
  return fetchChoiceQuestion("vocab", exclude, review, level, topic);
}

export async function submitVocabAnswer(
  questionId: string,
  selectedChoice: string,
  durationSeconds?: number,
) {
  return submitChoiceAnswer("vocab", questionId, selectedChoice, durationSeconds);
}
