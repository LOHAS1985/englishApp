import type { SpeakingScoreResult } from "../../api/client";

/** アティチュードの満点(英検準1級 二次試験の配点) */
export const ATTITUDE_MAX = 3;

/**
 * 1セットの英検の配点での合計(目安)。全パート(ナレーションと質疑応答)を採点し、どれにも英検の配点が付いたときだけ出す。
 * アティチュードは面接全体で1つなので、パートごとの目安の平均を四捨五入する(付いていないパートは除く)。
 * このアプリの質疑応答は3問なので満点は 15 + 5×3 + 3 = 33点(本番は質疑応答が4問で38点)
 */
export function officialTotal(
  byPart: Record<number, SpeakingScoreResult>,
  parts: number[],
): { score: number; max: number } | null {
  const results = parts.map((p) => byPart[p]);
  if (results.some((r) => !r?.official)) return null;
  const attitudes = results.flatMap((r) => (r.attitude ? [r.attitude.score] : []));
  const attitude = attitudes.length ? Math.round(attitudes.reduce((a, b) => a + b, 0) / attitudes.length) : 0;
  const score = results.reduce((sum, r) => sum + (r.official?.score ?? 0), 0) + attitude;
  const max = results.reduce((sum, r) => sum + (r.official?.max ?? 0), 0) + ATTITUDE_MAX;
  return { score, max };
}
