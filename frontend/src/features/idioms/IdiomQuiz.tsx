import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { loadIdioms, recordIdiomAnswer, type Idiom, type IdiomQuizKind } from "../../api/client";
import { historyRows } from "../../api/outbox";
import Header from "../../shared/components/Header";
import { AnswerTimer, CHOICE_SECONDS_LIMIT } from "../../shared/answerTimer";
import { messageOf } from "../../shared/errorMessage";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import { ALL_SEEN_MESSAGE, markSeen, seenIn } from "../../shared/sessionSeen";
import { buildChoiceOptions, hintOf, isFillCorrect, pickIdiom, type ChoiceOption } from "./idiomQuiz";

/** ホームに戻るまでに出したイディオム(4択・穴埋めで共通) */
const SEEN_SCOPE = "idiom";

interface Shown {
  idiom: Idiom;
  options: ChoiceOption[];
}

interface Outcome {
  correct: boolean;
  /** 答えを見た(「不正解」ではなく「答え」と出す) */
  revealed: boolean;
  selectedId: string | null;
}

/** イディオムの4択(日本語訳を選ぶ)・穴埋め(語句を入力)。?type=choice(既定)か ?type=fill。単語帳と同じ形式 */
export default function IdiomQuiz() {
  const [searchParams] = useSearchParams();
  const kind: IdiomQuizKind = searchParams.get("type") === "fill" ? "fill" : "choice";
  // 形式が変わったら、状態を作り直す(key)
  return <Quiz key={kind} kind={kind} />;
}

function Quiz({ kind }: { kind: IdiomQuizKind }) {
  const navigate = useNavigate();

  const [all, setAll] = useState<Idiom[] | null>(null);
  const [error, setError] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const [count, setCount] = useState(0);
  const [typed, setTyped] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const timerRef = useRef<AnswerTimer | null>(null);

  const show = (list: Idiom[]) => {
    const idiom = pickIdiom(list, kind, historyRows("idiom"), seenIn(SEEN_SCOPE), Math.random);
    if (!idiom) {
      setShown(null);
      setError(ALL_SEEN_MESSAGE);
      return;
    }
    markSeen(SEEN_SCOPE, idiom.id);
    timerRef.current?.stop();
    timerRef.current = new AnswerTimer({ limitSeconds: CHOICE_SECONDS_LIMIT });
    setShown({ idiom, options: kind === "choice" ? buildChoiceOptions(idiom, list, Math.random) : [] });
    setCount((c) => c + 1);
    setTyped("");
    setOutcome(null);
  };

  // 画面を開いたとき(形式が変わったとき)に一覧を読んで最初の1問を出す
  useEffect(() => {
    let cancelled = false;
    loadIdioms()
      .then((list) => {
        if (cancelled) return;
        setAll(list);
        show(list);
      })
      .catch((e) => !cancelled && setError(messageOf(e, "出題に失敗しました")));
    return () => {
      cancelled = true;
      timerRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const answer = (given: string, correct: boolean, revealed = false, selectedId: string | null = null) => {
    if (!shown || outcome) return;
    const seconds = timerRef.current?.stop() ?? 0;
    recordIdiomAnswer(shown.idiom, kind, given, correct, seconds);
    setOutcome({ correct, revealed, selectedId });
  };

  const choose = (option: ChoiceOption) => answer(option.idiomId, option.idiomId === shown?.idiom.id, false, option.idiomId);
  const submitFill = (e: FormEvent) => {
    e.preventDefault();
    if (shown && typed.trim()) answer(typed, isFillCorrect(shown.idiom, typed));
  };
  const reveal = () => answer("", false, true);
  const next = () => all && show(all);

  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onChoice: (index) => {
        if (kind === "choice" && !outcome && shown && index < shown.options.length) choose(shown.options[index]);
      },
      onEnter: () => {
        if (outcome) next();
      },
    };
  });
  useQuizKeys(!!shown, keyActions);

  const idiom = shown?.idiom;
  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[40rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-9">
          <p className="text-xs text-slate-500 mb-4">
            イディオム {kind === "choice" ? "4択(日本語訳を選ぶ)" : "穴埋め"} ・ {count}問目
          </p>
          {!all && !error && <p className="text-sm text-slate-400">出題中…</p>}
          {error && <p className="text-sm text-slate-700 mb-4">{error}</p>}

          {idiom && kind === "choice" && (
            <div>
              <p className="font-serif text-xl text-slate-900 mb-6">{idiom.phrase}</p>
              <div className="space-y-2" role="group" aria-label="選択肢">
                {shown.options.map((option, i) => {
                  const isCorrect = option.idiomId === idiom.id;
                  const isChosen = outcome?.selectedId === option.idiomId;
                  let style = "border-slate-200 hover:border-[#8fae4e]";
                  if (outcome) {
                    if (isCorrect) style = "border-[#8fae4e] bg-[#f2f7ea]";
                    else if (isChosen) style = "border-[#c0392b] bg-[#fbeceb]";
                    else style = "border-slate-200 opacity-60";
                  }
                  return (
                    <button
                      key={option.idiomId}
                      onClick={() => choose(option)}
                      disabled={!!outcome}
                      className={`w-full text-left border rounded px-4 py-3 text-sm transition-colors ${style}`}
                    >
                      <span className="font-mono font-semibold mr-2">({"ABCD"[i]})</span>
                      {option.text}
                      {outcome && isCorrect && <span className="ml-2 text-xs font-semibold text-[#6a8a3e]">✓ 正解</span>}
                      {outcome && isChosen && !isCorrect && (
                        <span className="ml-2 text-xs font-semibold text-[#c0392b]">✕ あなたの選択</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {idiom && kind === "fill" && (
            <form onSubmit={submitFill}>
              <p className="text-sm text-slate-600 mb-1">意味</p>
              <p className="font-serif text-xl text-slate-900 mb-3">{idiom.meaningJa}</p>
              <p className="text-sm text-slate-500 mb-4">{idiom.exampleJa}</p>
              <p className="text-sm text-slate-600 mb-2">
                ヒント: <span className="font-mono tracking-wider">{hintOf(idiom.phrase)}</span>
              </p>
              <input
                type="text"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={!!outcome}
                autoFocus
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-label="イディオムを入力"
                className="w-full border border-slate-300 rounded px-3 py-2 text-base"
              />
              {!outcome && (
                <div className="mt-3 flex items-center gap-4">
                  <button
                    type="submit"
                    disabled={!typed.trim()}
                    className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-2 disabled:opacity-40"
                  >
                    解答する
                  </button>
                  <button type="button" onClick={reveal} className="text-sm text-[#2463a8] hover:underline">
                    答えを見る
                  </button>
                </div>
              )}
            </form>
          )}

          {idiom && outcome && (
            <div className="mt-6 border border-slate-200 rounded-md p-5" role="status" aria-live="polite">
              <p className={`text-sm font-semibold mb-3 ${outcome.correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>
                {outcome.correct ? "正解です" : outcome.revealed ? "答え" : "不正解です"}
              </p>
              <p className="text-base font-semibold text-slate-900">{idiom.phrase}</p>
              <p className="text-sm text-slate-700 mb-2">{idiom.meaningJa}</p>
              <p className="text-sm text-slate-600">{idiom.example}</p>
              <p className="text-sm text-slate-500">{idiom.exampleJa}</p>
              <div className="mt-4 flex items-center gap-4">
                <button
                  onClick={next}
                  autoFocus
                  className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-2"
                >
                  次の問題
                </button>
                <button onClick={() => navigate("/idioms")} className="text-sm text-slate-500 hover:underline">
                  終了する
                </button>
              </div>
            </div>
          )}

          <p className="mt-10 text-xs text-slate-400">
            <Link to="/idioms" className="underline">
              イディオムの一覧へ
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
