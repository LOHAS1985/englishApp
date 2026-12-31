import { useEffect, useRef, useState, type Ref } from "react";
import { Link, useNavigate } from "react-router-dom";
import { loadParaphraseQuestions, recordParaphrase, type ParaphraseQuestion } from "../../api/client";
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
import { RETRY_AFTER, kindLabel, pickParaphrase, promptOf, splitAtTarget } from "./paraphraseRules";

const SEEN_SCOPE = "paraphrase";

/**
 * 言い換えドリル。本文の表現と、選択肢の表現を結びつける練習。
 * TOEIC Part 7 の「closest in meaning to」や、正解が本文の言い換えになっている設問、英検の長文の内容一致に効く。
 */
export default function Paraphrase() {
  const navigate = useNavigate();
  const session = useQuizSession("/");
  const [questions, setQuestions] = useState<ParaphraseQuestion[] | null>(null);
  const [question, setQuestion] = useState<ParaphraseQuestion | null>(null);
  const [error, setError] = useState("");
  const [count, setCount] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  /** 間違えた問題の出し直しの予約(何問目から出してよいか) */
  const retriesRef = useRef<{ id: string; dueNo: number }[]>([]);
  const countRef = useRef(0);
  const timerRef = useRef<AnswerTimer | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  /** 正解した解答(自動で次へ進む設定のとき使う) */
  const [solved, setSolved] = useState<object | null>(null);

  // 画面を離れるときに計測を止める(タブの表示状態を見る監視を外すため)
  useEffect(
    () => () => {
      timerRef.current?.stop();
    },
    [],
  );

  const show = (list: ParaphraseQuestion[]) => {
    const no = countRef.current + 1;
    const next = pickParaphrase(list, seenIn(SEEN_SCOPE), retriesRef.current, no);
    if (!next) {
      setQuestion(null);
      setError(ALL_SEEN_MESSAGE);
      return;
    }
    retriesRef.current = retriesRef.current.filter((r) => r.id !== next.id);
    markSeen(SEEN_SCOPE, next.id);
    timerRef.current?.stop();
    timerRef.current = new AnswerTimer({ limitSeconds: CHOICE_SECONDS_LIMIT });
    countRef.current = no;
    setCount(no);
    setQuestion(next);
    setPicked(null);
    setSolved(null);
    scrollToQuestionTop();
  };

  useEffect(() => {
    let cancelled = false;
    loadParaphraseQuestions()
      .then((list) => {
        if (cancelled) return;
        setQuestions(list);
        show(list);
      })
      .catch((e) => !cancelled && setError(messageOf(e, "言い換えの問題を読み込めませんでした")));
    return () => {
      cancelled = true;
    };
    // 最初の出題の1回だけ読む
  }, []);

  // 解答したら「次の問題」にフォーカスを移す(Enter で続けられる)
  useEffect(() => {
    if (picked) nextButtonRef.current?.focus({ preventScroll: true });
  }, [picked]);

  useAutoNext(session.finished ? null : solved, () => {
    if (questions) show(questions);
  });

  /** 採点は画面で行い、記録は裏で送る */
  const submit = (label: string) => {
    if (!question || picked) return;
    const correct = label === question.answer;
    const seconds = timerRef.current?.stop() ?? 0;
    recordParaphrase(question.id, label, seconds);
    session.record(correct, seconds);
    // 間違えた問題は、何問か後にもう一度出す
    if (!correct) retriesRef.current = [...retriesRef.current, { id: question.id, dueNo: count + RETRY_AFTER }];
    setPicked(label);
    if (correct) setSolved({ label });
  };

  // キーボード: 1〜4 / A〜D で選択、解答後は Enter で次の問題
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onChoice: (index) => {
        const choice = question?.choices[index];
        if (choice) submit(choice.label);
      },
      onEnter: () => {
        if (picked && questions) show(questions);
      },
      onEnd: picked ? session.end : undefined,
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
          <h1 className="font-sans text-xl font-bold text-slate-900 mb-4">言い換えドリル</h1>
          {count > 0 && question && !session.finished && <QuestionNumber n={count} difficulty={question.difficulty} note={kindLabel(question.kind)} />}

          {session.finished && (
            <SessionSummary tally={session.tally} xp={session.gain} onContinue={session.resume} onHome={() => navigate("/")} />
          )}

          {!session.finished && !questions && !error && (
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
              <Sentence question={question} />
              <p className="mb-3 text-sm text-slate-600">{promptOf(question)}</p>

              <ul className="mb-5 space-y-2" aria-label="選択肢">
                {question.choices.map((c) => {
                  const isAnswer = c.label === question.answer;
                  const isPicked = c.label === picked;
                  const tone = !picked
                    ? "border-slate-300 hover:bg-slate-50"
                    : isAnswer
                      ? "border-[#6a8a3e] bg-[#f2f7ea]"
                      : isPicked
                        ? "border-[#c0392b] bg-[#fbeceb]"
                        : "border-slate-200 text-slate-400";
                  return (
                    <li key={c.label}>
                      <button
                        type="button"
                        disabled={!!picked}
                        onClick={() => submit(c.label)}
                        className={`flex w-full items-baseline gap-3 rounded border px-4 py-3 text-left transition-colors ${tone}`}
                      >
                        <span className="font-mono text-xs text-slate-400">{c.label}</span>
                        <span className="font-serif text-base text-slate-900">{c.text}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {picked && (
                <ResultPanel
                  question={question}
                  correct={picked === question.answer}
                  onNext={() => questions && show(questions)}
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

/** 英文。語句の言い換えは、下線を引く語句を目立たせる */
function Sentence({ question }: { question: ParaphraseQuestion }) {
  const { before, target, after } = splitAtTarget(question.sentence, question.target);
  return (
    <p className="mb-4 rounded border border-slate-200 bg-slate-50 px-4 py-3 font-serif text-lg leading-relaxed text-slate-900">
      {before}
      {target && <span className="font-semibold underline decoration-2 underline-offset-4">{target}</span>}
      {after}
    </p>
  );
}

/** 解答後の表示。正誤・解説・和訳 */
function ResultPanel({
  question,
  correct,
  onNext,
  onEnd,
  nextButtonRef,
}: {
  question: ParaphraseQuestion;
  correct: boolean;
  onNext: () => void;
  onEnd: () => void;
  nextButtonRef: Ref<HTMLButtonElement>;
}) {
  const answer = question.choices.find((c) => c.label === question.answer);
  return (
    <div role="status" className="space-y-3 text-sm leading-relaxed">
      <p className={`font-semibold ${correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>
        {correct ? "✓ 正解" : `✗ 不正解(正解は ${question.answer}. ${answer?.text ?? ""})`}
      </p>
      <section className="rounded border border-slate-200 bg-white p-4 space-y-2">
        <p className="text-slate-700 whitespace-pre-wrap">{question.explanation}</p>
        <p className="border-t border-slate-100 pt-2 text-slate-500">訳: {question.translation}</p>
      </section>
      <ActionBar>
        <NextButton onClick={onNext} buttonRef={nextButtonRef} />
        <EndButton onClick={onEnd} />
      </ActionBar>
    </div>
  );
}
