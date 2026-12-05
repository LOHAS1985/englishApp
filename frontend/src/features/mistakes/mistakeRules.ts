import type { AnswerRow } from "../../api/picker";

/** 間違えた問題(セット問題は、間違えた設問の番号をまとめる) */
export interface Mistake {
  itemId: string;
  /** 間違えた設問の番号(1 から。文法・語彙は常に [1]) */
  questionNos: number[];
}

/**
 * 解答履歴(新しい順)から、最後に解いたときに間違えた問題を新しい順に返す。
 * 同じ設問を何度も解いていれば、最後の解答だけを見る(あとで正解したものは出さない)。
 * correct が null の記録(採点の無い記録)は見ない。
 */
export function latestMistakes(rows: AnswerRow[]): Mistake[] {
  const seen = new Set<string>();
  const byItem = new Map<string, Mistake>();
  const order: Mistake[] = [];
  for (const row of rows) {
    if (row.correct === null) continue;
    const key = `${row.itemId}#${row.questionNo}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (row.correct) continue;
    let mistake = byItem.get(row.itemId);
    if (!mistake) {
      mistake = { itemId: row.itemId, questionNos: [] };
      byItem.set(row.itemId, mistake);
      order.push(mistake);
    }
    mistake.questionNos.push(row.questionNo);
  }
  for (const m of order) m.questionNos.sort((a, b) => a - b);
  return order;
}

/** 正解の記号(A〜)から、選択肢の位置(0〜) */
export const choiceIndex = (letter: string) => letter.trim().toUpperCase().charCodeAt(0) - 65;
