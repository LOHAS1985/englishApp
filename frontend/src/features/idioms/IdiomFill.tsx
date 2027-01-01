import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { recordIdiomFill, type Idiom } from "../../api/client";
import QuestionNumber from "../../shared/components/QuestionNumber";
import Header from "../../shared/components/Header";
import Otter from "../../shared/components/Otter";
import { AnswerTimer, CHOICE_SECONDS_LIMIT } from "../../shared/answerTimer";
import SessionSummary from "../../shared/components/SessionSummary";
import { useQuizSession } from "../../shared/useQuizSession";
import { messageOf } from "../../shared/errorMessage";
import { otterMoodFor } from "../../shared/otterMood";
import { ALL_SEEN_MESSAGE, markSeen, seenIn } from "../../shared/sessionSeen";
import { COLOR_ORDER, LEVEL_LABELS } from "../wordbook/wordbookRules";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import IdiomResultPanel from "./IdiomResultPanel";
import { loadWithMine } from "./loadWithMine";
import { colorOf, pickIdiom, todayJst } from "./idiomProgress";
import { useIdiomProgress } from "./useIdiomProgress";
import { blankOf, fillHint, hasBlank, isFillCorrect, splitAtBlank } from "./idiomRules";
import { useAutoNext } from "../../shared/autoNext";
import { scrollToQuestionTop } from "../../shared/scroll";
import { pronounce } from "../wordbook/pronounce";

/** ホームに戻るまでに出したイディオム(同じイディオムは、ホームに戻るまで出し直さない) */
const SEEN_SCOPE = "idiom-fill";

interface Result {
  correct: boolean;
  /** 「答えを見る」を押した(「不正解」ではなく「答え」と出す) */
  revealed: boolean;
}

/** イディオムの穴埋め。例文の語句を空欄にし、例文の形(活用形)で答える。語ごとの頭文字と文字数がヒント */
export default function IdiomFill() {
  const navigate = useNavigate();
  const session = useQuizSession("/idioms");
  const idiomProgress = useIdiomProgress();
  const [idioms, setIdioms] = useState<Idiom[] | null>(null);
  const [current, setCurrent] = useState<Idiom | null>(null);
  const [error, setError] = useState("");
  const [count, setCount] = useState(0);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  /** 表示中の問題の解答時間。出題のたびに作り直し、解答したときに秒数を受け取る(学習時間の記録用) */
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

  const show = (list: Idiom[]) => {
    const next = pickIdiom(list, idiomProgress.progressRef.current, seenIn(SEEN_SCOPE), todayJst());
    if (!next) {
      setCurrent(null);
      setError(ALL_SEEN_MESSAGE);
      return;
    }
    markSeen(SEEN_SCOPE, next.id);
    timerRef.current?.stop();
    timerRef.current = new AnswerTimer({ limitSeconds: CHOICE_SECONDS_LIMIT });
    setCurrent(next);
    setCount((c) => c + 1);
    setTyped("");
    setResult(null);
    setSolved(null);
    scrollToQuestionTop();
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadWithMine(), idiomProgress.load()])
      .then(([all]) => {
        if (cancelled) return;
        // 例文の無い語句(追加した語句)は穴埋めにできない
        const list = all.filter(hasBlank);
        setIdioms(list);
        show(list);
      })
      .catch((e) => !cancelled && setError(messageOf(e, "イディオムを読み込めませんでした")));
    return () => {
      cancelled = true;
    };
    // 最初の出題の1回だけ読む(show と idiomProgress は毎回作り直されるが、読むのは最新の値)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 解答したら「次の問題」にフォーカスを移す(Enter で続けられる)
  useEffect(() => {
    if (result) nextButtonRef.current?.focus({ preventScroll: true });
  }, [result]);

  useAutoNext(session.finished ? null : solved, () => {
    if (idioms) show(idioms);
  });

  // キーボード: 解答後は 1〜4 で色を切り替える(単語帳と同じ。解答前は入力欄なので数字は入力に使う)
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onNumber: (n) => {
        const next = COLOR_ORDER[n - 1];
        if (!result || !current || !next) return false;
        idiomProgress.changeColor(current.id, next);
        return true;
      },
      onEnter: () => {
        if (idioms) show(idioms);
      },
      // 解答前は答え(語句)が分かるので、読み上げは解答後だけ
      onPlay: current ? () => void pronounce(current.phrase) : undefined,
      onEnd: session.end,
    };
  });
  useQuizKeys(!!current && !!result && !session.finished, keyActions);

  /** 採点は画面で行い、記録は裏で送る。答えを見るときは空の答えを送る(不正解として記録する) */
  const submit = (answer: string, revealed: boolean) => {
    if (!current || result) return;
    const correct = isFillCorrect(current, answer);
    idiomProgress.answered(current.id, correct);
    const seconds = timerRef.current?.stop() ?? 0;
    recordIdiomFill(current.id, answer, seconds);
    session.record(correct, seconds);
    setResult({ correct, revealed });
    if (correct) setSolved({ correct, revealed });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (typed.trim() !== "") submit(typed, false);
  };

  /** 何も入力していない入力欄で Enter を押したら「答えを見る」(回答のボタンは空のあいだ押せず、Enter では送信されないため) */
  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.repeat || e.nativeEvent.isComposing || typed.trim() !== "") return;
    e.preventDefault();
    submit("", true);
  };

  const blank = current ? splitAtBlank(current.example) : null;

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[40rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8">
          <div className="mb-4">
            <button onClick={() => navigate("/idioms")} className="text-sm text-[#2463a8] hover:underline">
              ← イディオムへ戻る
            </button>
          </div>
          {count > 0 && !session.finished && (
            // 水準(単語帳と同じ。問題を見て、どの水準の語句かが分かるように)
            <QuestionNumber n={count} note={current ? LEVEL_LABELS[current.difficulty] : null} />
          )}

          {session.finished && (
            <SessionSummary
              tally={session.tally}
              xp={session.gain}
              onContinue={session.resume}
              onHome={() => navigate("/")}
            />
          )}

          {!session.finished && !idioms && !error && (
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
                to="/idioms/list"
                className="inline-block text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
              >
                一覧でイディオムを確認する
              </Link>
            </div>
          )}

          {!session.finished && current && blank && !error && (
            <div>
              <p className="font-serif text-lg text-slate-900 leading-8 mb-3">
                {blank.before}
                <span className="inline-block min-w-[6rem] border-b-2 border-slate-400 align-baseline mx-1">
                  {result ? <strong className="text-[#6a8a3e]">{blankOf(current)}</strong> : <>&nbsp;</>}
                </span>
                {blank.after}
              </p>
              <p className="text-sm text-slate-600 mb-3">{current.exampleJa}</p>
              <p className="text-sm text-slate-500 mb-6">
                ヒント: <span className="font-mono">{fillHint(current)}</span>
              </p>

              {!result && (
                <form onSubmit={onSubmit} className="flex flex-wrap gap-3">
                  <input
                    autoFocus
                    aria-label="空欄に入る語句"
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    onKeyDown={onInputKeyDown}
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="flex-1 min-w-[10rem] border border-slate-300 rounded px-4 py-3 text-base"
                  />
                  <button
                    type="submit"
                    disabled={typed.trim() === ""}
                    className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] disabled:opacity-50 transition-colors"
                  >
                    回答
                  </button>
                  <button
                    type="button"
                    onClick={() => submit("", true)}
                    className="text-sm text-slate-600 border border-slate-300 rounded px-4 py-3 hover:bg-slate-100 transition-colors"
                  >
                    答えを見る
                  </button>
                </form>
              )}

              {result && (
                <IdiomResultPanel
                  idiom={current}
                  kind="fill"
                  correct={result.correct}
                  revealed={result.revealed}
                  color={colorOf(idiomProgress.progress, current.id)}
                  onColorChange={(color) => idiomProgress.changeColor(current.id, color)}
                  onNext={() => idioms && show(idioms)}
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
