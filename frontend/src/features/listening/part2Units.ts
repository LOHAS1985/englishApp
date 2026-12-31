/**
 * TOEIC Part 2 は、問題集では1セット5問(音声も1つ)だが、画面では1問ずつ出す。
 * 1問の ID は「セットID-設問番号」(例 l1462-3。サーバーの復習の item_id と同じ形)。
 * 記録はセットIDと設問番号で送るので、これまでの5問1セットの履歴もそのまま引き継ぐ。
 */
import timings from "./part2Timings.json";

export const PART2_TYPE = "toeic-part2";

/** 問題が切り替わってから、音声を自動で流すまでの間(利用者の要望)。練習と模試で同じにする */
export const PART2_AUTO_PLAY_DELAY_MS = 1000;

export interface Part2Unit {
  setId: string;
  /** 1 始まり */
  questionNo: number;
}

export const part2UnitId = (setId: string, questionNo: number) => `${setId}-${questionNo}`;

/** 1問の ID なら、セットIDと設問番号に分ける。セットの ID なら null */
export function parsePart2Unit(id: string): Part2Unit | null {
  const m = /^(l\d+)-(\d+)$/.exec(id);
  return m ? { setId: m[1]!, questionNo: Number(m[2]) } : null;
}

/**
 * セットの音声の中で、その問題を読んでいる区間(秒)。scripts/audio/part2_timings.py が作る。
 * 区間がまだ無いセットは null(ブラウザの読み上げで流す)
 */
export function part2Segment({ setId, questionNo }: Part2Unit): [number, number] | null {
  const segment = (timings as unknown as Record<string, [number, number][]>)[setId]?.[questionNo - 1];
  return segment ?? null;
}
