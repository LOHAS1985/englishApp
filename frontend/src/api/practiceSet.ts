/** 読解・リスニング(設問セット)の API。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { getJson } from "./http";
import { gradeQuestionSet, localScript, pickQuestionSet } from "./localQuestions";
import { parsePart2Unit } from "../features/listening/part2Units";
import { splitPart2Script } from "../features/listening/part2Script";

// セット問題(読解・リスニング):文章や音声1つに複数の設問が付く
interface SetQuestionView {
  question: string;
  choices: string[];
}

export interface QuestionSetView {
  id: string;
  type: string;
  title: string;
  passage: string | null;
  situation: string | null;
  /** TOEIC Part 3/4 の図表問題で見る表・図。等幅フォントで表示する */
  graphic: string | null;
  /** 写真を見る問題(TOEIC Part 1)の写真。無ければ null。src は public/ からの相対パス */
  image: { src: string; credit: string } | null;
  questions: SetQuestionView[];
  /** 1=基礎 / 2=標準 / 3=発展 / 4=難関 / 5=最難関 */
  difficulty: number;
  /** 話題(英検の長文・説明文のみ) */
  theme: string | null;
}

interface SetQuestionResult {
  correct: boolean;
  selected: string;
  answer: string;
  explanation: string;
}

export interface SetAnswerResult {
  score: number;
  total: number;
  results: SetQuestionResult[];
  script: string | null;
  translation: string | null;
}

type PracticeFeature = "reading" | "listening";

/** @param review true なら、今日復習する設問を含むセットを出す(間違えた設問の復習) */
export async function fetchPracticeSet(
  feature: PracticeFeature,
  type: string,
  exclude?: string | null,
  level?: number,
  review = false,
): Promise<QuestionSetView> {
  return pickQuestionSet(feature, type, exclude, level, review);
}

export interface ListeningReveal {
  script: string | null;
  translation: string | null;
}

/**
 * @param onReveal リスニングの台本と和訳が取れたときに呼ぶ。採点結果は台本を待たずにすぐ返す
 *                 (サーバーが眠っていると取得に約1分かかり、画面が「採点中」のまま止まるため)
 */
export async function submitPracticeAnswers(
  feature: PracticeFeature,
  setId: string,
  answers: string[],
  durationSeconds?: number,
  onReveal?: (reveal: ListeningReveal) => void,
): Promise<SetAnswerResult> {
  const graded = await gradeQuestionSet(feature, setId, answers, durationSeconds);
  if (feature === "listening") {
    // リスニングの台本と和訳は画面に同梱していないので、解答後にサーバーから取る(取れなくても採点結果は出す)
    fetchListeningReveal(setId)
      .then((reveal) => onReveal?.({ script: reveal.script ?? null, translation: reveal.translation ?? null }))
      .catch(() => {});
  }
  return graded;
}

/** サーバーで台本を音声化する。結果は1ファイル(audioUrl)か行ごと(audioUrls) */
export async function synthesizeListeningAudio(setId: string) {
  return getJson<{ audioUrl?: string; audioUrls?: string[] }>(
    `/api/listening/practice/${setId}/audio`,
    "音声の生成に失敗しました",
    { method: "POST" },
    // サーバーは音声の作成を最大2分待つので、画面もそれより長く待つ
    150_000,
  );
}

/** TOEIC Part 2 の1問の ID なら、セットの台本からその問題の分だけを切り出す */
function scriptOfUnit(id: string, script: string | null): string | null {
  const unit = parsePart2Unit(id);
  return unit && script ? (splitPart2Script(script)[unit.questionNo - 1] ?? null) : script;
}

/** 解答後に見せる台本と和訳(リスニングは問題集に同梱していない) */
export async function fetchListeningReveal(id: string) {
  const reveal = await getJson<{ script: string | null; translation: string | null }>(
    `/api/listening/practice/${parsePart2Unit(id)?.setId ?? id}/reveal`,
    "台本の取得に失敗しました",
  );
  return { ...reveal, script: scriptOfUnit(id, reveal.script) };
}

/** ブラウザの読み上げ機能で再生するための台本(画面には表示しない)。音声は解答の前に聞くので、解答前にもサーバーから取る */
export async function fetchListeningScript(setId: string) {
  const script = await localScript(setId);
  if (script) return script;
  const body = await getJson<{ script: string }>(
    `/api/listening/practice/${parsePart2Unit(setId)?.setId ?? setId}/script`,
    "台本の取得に失敗しました",
  );
  return scriptOfUnit(setId, body.script) ?? body.script;
}
