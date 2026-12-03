import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addToTally, EMPTY_TALLY } from "./sessionTally";
import { useSessionXp } from "./useSessionXp";

/**
 * 1問ずつ解く画面(単語帳・イディオムなど)の「終了する」。
 * 解いた数・正解数・時間と、増えた経験値を集めて、終了時にまとめ(SessionSummary)を出すために使う。
 * 1問も解いていなければ、まとめは出さずに homePath へ戻る。
 */
export function useQuizSession(homePath = "/") {
  const navigate = useNavigate();
  const [tally, setTally] = useState(EMPTY_TALLY);
  const [finished, setFinished] = useState(false);
  const { gain, measure } = useSessionXp();

  const record = useCallback((correct: boolean, seconds: number) => {
    setTally((t) => addToTally(t, { total: 1, correct: correct ? 1 : 0, seconds }));
  }, []);

  const end = useCallback(() => {
    if (tally.answered === 0) {
      navigate(homePath);
      return;
    }
    setFinished(true);
    void measure();
  }, [tally.answered, navigate, homePath, measure]);

  const resume = useCallback(() => setFinished(false), []);

  return { tally, finished, gain, record, end, resume };
}
