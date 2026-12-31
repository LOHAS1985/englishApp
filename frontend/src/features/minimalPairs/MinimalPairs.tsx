import { useEffect, useRef, useState, type Ref } from "react";
import { Link, useNavigate } from "react-router-dom";
import { loadMinimalPairs, recordMinimalPair, type MinimalPair, type PairSide } from "../../api/client";
import { AnswerTimer, CHOICE_SECONDS_LIMIT } from "../../shared/answerTimer";
import EndButton from "../../shared/components/EndButton";
import Header from "../../shared/components/Header";
import NextButton from "../../shared/components/NextButton";
import Otter from "../../shared/components/Otter";
import QuestionNumber from "../../shared/components/QuestionNumber";
import SessionSummary from "../../shared/components/SessionSummary";
import { messageOf } from "../../shared/errorMessage";
import { otterMoodFor } from "../../shared/otterMood";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import { useAutoNext } from "../../shared/autoNext";
import { scrollToQuestionTop } from "../../shared/scroll";
import ActionBar from "../../shared/components/ActionBar";
import { ALL_SEEN_MESSAGE, markSeen, seenIn } from "../../shared/sessionSeen";
import { useQuizSession } from "../../shared/useQuizSession";
import {
  RETRY_AFTER,
  audioUrl,
  buildQuestion,
  exampleJaOf,
  exampleOf,
  ipaOf,
  otherSide,
  pickPair,
  wordOf,
  type PairQuestion,
} from "./minimalPairRules";
import { useWordAudio } from "./useWordAudio";

const SEEN_SCOPE = "minimal-pairs";

interface Result {
  correct: boolean;
  picked: PairSide;
}

/** 聞き分け。音声だけを聞いて、音が似た2語のどちらだったかを選ぶ(TOEIC Part 1・2 の聞き違いを減らす) */
export default function MinimalPairs() {
  const navigate = useNavigate();
  const session = useQuizSession("/");
  const { play } = useWordAudio();
  const [pairs, setPairs] = useState<MinimalPair[] | null>(null);
  const [question, setQuestion] = useState<PairQuestion | null>(null);
  const [error, setError] = useState("");
  const [count, setCount] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  /** 間違えたペアの出し直しの予約(何問目から出してよいか) */
  const retriesRef = useRef<{ pairId: string; dueNo: number }[]>([]);
  const countRef = useRef(0);
  const timerRef = useRef<AnswerTimer | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  /** 正解した解答(自動で次へ進む設定のとき使う) */
  const [solved, setSolved] = useState<Result | null>(null);

  // 画面を離れるときに計測を止める(タブの表示状態を見る監視を外すため)
  useEffect(
    () => () => {
      timerRef.current?.stop();
    },
    [],
  );

  const show = (list: MinimalPair[]) => {
    const no = countRef.current + 1;
    const pair = pickPair(list, seenIn(SEEN_SCOPE), retriesRef.current, no);
    if (!pair) {
      setQuestion(null);
      setError(ALL_SEEN_MESSAGE);
      return;
    }
    retriesRef.current = retriesRef.current.filter((r) => r.pairId !== pair.id);
    markSeen(SEEN_SCOPE, pair.id);
    const next = buildQuestion(pair);
    timerRef.current?.stop();
    timerRef.current = new AnswerTimer({ limitSeconds: CHOICE_SECONDS_LIMIT });
    countRef.current = no;
    setCount(no);
    setQuestion(next);
    setResult(null);
    setSolved(null);
    scrollToQuestionTop();
  };

  useEffect(() => {
    let cancelled = false;
    loadMinimalPairs()
      .then((list) => {
        if (cancelled) return;
        setPairs(list);
        show(list);
      })
      .catch((e) => !cancelled && setError(messageOf(e, "聞き分けの問題を読み込めませんでした")));
    return () => {
      cancelled = true;
    };
    // 最初の出題の1回だけ読む
  }, []);

  /** 出題された語を再生する */
  const playSpoken = () => {
    if (question) play(audioUrl(question.pair.id, question.spoken), wordOf(question.pair, question.spoken));
  };

  // 問題が出たとき、読み上げる語を自動で再生する(画面に語は出さない)
  useEffect(() => {
    if (question) play(audioUrl(question.pair.id, question.spoken), wordOf(question.pair, question.spoken));
  }, [question, play]);

  // 解答したら「次の問題」にフォーカスを移す(Enter で続けられる)
  useEffect(() => {
    if (result) nextButtonRef.current?.focus({ preventScroll: true });
  }, [result]);

  useAutoNext(session.finished ? null : solved, () => {
    if (pairs) show(pairs);
  });

  /** 採点は画面で行い、記録は裏で送る */
  const submit = (picked: PairSide) => {
    if (!question || result) return;
    const correct = picked === question.spoken;
    const seconds = timerRef.current?.stop() ?? 0;
    recordMinimalPair(question.pair.id, question.spoken, picked, seconds);
    session.record(correct, seconds);
    // 間違えたペアは、何問か後にもう一度出す
    if (!correct) retriesRef.current = [...retriesRef.current, { pairId: question.pair.id, dueNo: count + RETRY_AFTER }];
    setResult({ correct, picked });
    if (correct) setSolved({ correct, picked });
  };

  // キーボード: 1・2 / A・B で選択、解答後は Enter で次の問題
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onChoice: (index) => {
        const side = question?.order[index];
        if (side) submit(side);
      },
      onEnter: () => {
        if (result && pairs) show(pairs);
      },
      onPlay: playSpoken,
      onEnd: result ? session.end : undefined,
    };
  });
  useQuizKeys(!!question && !error && !session.finished, keyActions);

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[40rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8">
          <div className="mb-4">
            <button onClick={() => navigate("/training")} className="text-sm text-[#2463a8] hover:underline">
              ← トレーニングへ戻る
            </button>
          </div>
          <h1 className="font-sans text-xl font-bold text-slate-900 mb-4">音の聞き分け</h1>
          {count > 0 && !session.finished && <QuestionNumber n={count} note={question?.pair.category} />}

          {session.finished && (
            <SessionSummary tally={session.tally} xp={session.gain} onContinue={session.resume} onHome={() => navigate("/")} />
          )}

          {!session.finished && !pairs && !error && (
            <div className="flex items-center gap-3">
              <Otter size={40} className="shrink-0 motion-safe:animate-bounce" />
              <p className="text-sm text-slate-400">出題中…</p>
            </div>
          )}

          {!session.finished && error && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <Otter size={72} mood={otterMoodFor(error)} className="shrink-0" />
                <p className="text-sm text-slate-700">{error}</p>
              </div>
              <Link
                to="/"
                className="inline-block text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
              >
                ホームへ戻る
              </Link>
            </div>
          )}

          {!session.finished && question && !error && (
            <div>
              <div className="flex flex-wrap items-center gap-3 mb-5">
                <button
                  type="button"
                  onClick={playSpoken}
                  className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
                >
                  ▶ もう一度聞く
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-5" role="group" aria-label="聞こえた語の選択肢">
                {question.order.map((side, i) => {
                  const picked = result?.picked === side;
                  const isAnswer = side === question.spoken;
                  const tone = !result
                    ? "border-slate-300 hover:bg-slate-50"
                    : isAnswer
                      ? "border-[#6a8a3e] bg-[#f2f7ea]"
                      : picked
                        ? "border-[#c0392b] bg-[#fbeceb]"
                        : "border-slate-200 text-slate-400";
                  return (
                    <button
                      key={side}
                      type="button"
                      disabled={!!result}
                      onClick={() => submit(side)}
                      className={`border rounded px-4 py-5 text-center transition-colors ${tone}`}
                    >
                      <span className="block font-mono text-xs text-slate-400 mb-1">{i + 1}</span>
                      <span className="font-serif text-2xl text-slate-900">{wordOf(question.pair, side)}</span>
                    </button>
                  );
                })}
              </div>

              {result && (
                <ResultPanel
                  question={question}
                  result={result}
                  onPlay={(side) => play(audioUrl(question.pair.id, side), wordOf(question.pair, side))}
                  onNext={() => pairs && show(pairs)}
                  onEnd={session.end}
                  nextButtonRef={nextButtonRef}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** 解答後の表示。読み上げた語・もう一方の語を、発音記号と一緒に並べ、違いの出し方と例文を出す */
function ResultPanel({
  question,
  result,
  onPlay,
  onNext,
  onEnd,
  nextButtonRef,
}: {
  question: PairQuestion;
  result: Result;
  onPlay: (side: PairSide) => void;
  onNext: () => void;
  onEnd: () => void;
  nextButtonRef: Ref<HTMLButtonElement>;
}) {
  const { pair, spoken } = question;
  return (
    <div role="status" className="space-y-3 text-sm leading-relaxed">
      <p className={`font-semibold ${result.correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>
        {result.correct ? "✓ 正解" : `✗ 不正解(読み上げたのは ${wordOf(pair, spoken)})`}
      </p>
      <section className="rounded border border-slate-200 bg-white p-4 space-y-3">
        {[spoken, otherSide(spoken)].map((side) => (
          <div key={side}>
            <p className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onPlay(side)}
                aria-label={`${wordOf(pair, side)} を再生`}
                className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-50"
              >
                ▶ 再生
              </button>
              <span
                className={`font-semibold text-slate-900 ${side === spoken ? "rounded border border-[#6a8a3e] bg-[#f1f7e8] px-2" : ""}`}
              >
                {wordOf(pair, side)}
              </span>
              <span className="font-mono text-slate-600">{ipaOf(pair, side)}</span>
              {side === spoken && <span className="text-xs text-slate-500">(読み上げた語)</span>}
            </p>
            <p className="text-slate-600 mt-1">{exampleOf(pair, side)}</p>
            <p className="text-xs text-slate-500">{exampleJaOf(pair, side)}</p>
          </div>
        ))}
        <p className="border-t border-slate-100 pt-3 text-slate-700">
          <span className="mr-2 text-xs font-semibold text-slate-500">違いのポイント({pair.category})</span>
          {pair.tipJa}
        </p>
      </section>
      <ActionBar>
        <NextButton onClick={onNext} buttonRef={nextButtonRef} />
        <EndButton onClick={onEnd} />
      </ActionBar>
    </div>
  );
}
