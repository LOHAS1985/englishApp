/**
 * 時間制限モード(読解の練習で、本番に近い時間の目安を出す)の計算。画面の部品から使う純粋関数。
 */

/** 読解の目安: TOEIC の本番(Part 6・7 の計 75 分・100 問)を 1 問あたりに直した秒数 */
export const READING_SECONDS_PER_QUESTION = 45;

/** セットの制限時間(秒)。設問数に 1 問あたりの秒数をかける */
export function timeLimitSeconds(questionCount: number, secondsPerQuestion: number): number {
  return Math.max(0, questionCount) * secondsPerQuestion;
}

/** 秒を「m:ss」にする(負の値は 0 とみなす) */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * 制限時間に対する残り・超過。制限を過ぎても解答はできるので、超過は「止める」ではなく「知らせる」だけに使う。
 */
export function remainingOf(limitSeconds: number, elapsedSeconds: number): { text: string; over: boolean } {
  const left = limitSeconds - elapsedSeconds;
  if (left >= 0) {
    return { text: `残り ${formatClock(left)}`, over: false };
  }
  return { text: `超過 ${formatClock(-left)}`, over: true };
}
