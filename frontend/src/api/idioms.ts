/** イディオムの一覧。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */
import { enqueueAnswer } from "./outbox";
import { isChunkLoadError, reloadForStaleChunk } from "../shared/staleChunk";

// 一覧は画面に同梱している(src/generated/idioms.json。IdiomExportTests が書き出す)。4択の練習は語彙問題で行う。

export interface Idiom {
  id: string;
  phrase: string;
  meaningJa: string;
  example: string;
  exampleJa: string;
  /** ビジネス / 句動詞 / 慣用句 / 口語・比喩 */
  category: string;
  /** TOEIC / 英検準1級 / 物語・会話 */
  level: string;
}

const loaders = import.meta.glob<Idiom[]>("../generated/idioms.json", { import: "default" });

/** 同梱のイディオム一覧を読む。デプロイ後の古い画面で取れなかったときは、1回だけ読み込み直す */
export async function loadIdioms(): Promise<Idiom[]> {
  const loader = loaders["../generated/idioms.json"];
  if (!loader) throw new Error("イディオムの一覧が見つかりません");
  try {
    return await loader();
  } catch (e) {
    if (isChunkLoadError(e)) reloadForStaleChunk();
    throw e;
  }
}

export type IdiomQuizKind = "choice" | "fill";

/**
 * イディオムの練習の解答を、送信待ちの列に入れて記録する(採点は画面で行い、サーバーも同じ規則で採点して記録する)。
 * choice の answer は選んだ意味の持ち主のイディオム ID、fill の answer は入力した語句(答えを見るときは空)
 */
export function recordIdiomAnswer(idiom: Idiom, kind: IdiomQuizKind, answer: string, correct: boolean, durationSeconds: number) {
  enqueueAnswer(
    "idiom",
    "/api/idiom/answer",
    { idiomId: idiom.id, kind, answer, durationSeconds },
    [{ itemId: `${idiom.id}:${kind}`, questionNo: 1, correct }],
  );
}
