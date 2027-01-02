import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Otter from "../../shared/components/Otter";
import { otterMoodFor } from "../../shared/otterMood";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  setWordbookColor,
  setWordbookImportant,
  submitWordbookChoice,
  submitWordbookFill,
  waitWithNotice,
  type WordbookAnswerResult,
  type WordbookColor,
} from "../../api/client";
import QuestionNumber from "../../shared/components/QuestionNumber";
import Header from "../../shared/components/Header";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import AnswerResultPanel from "./AnswerResultPanel";
import { type Kind, type Question, fetchQuestion } from "./wordbookQuestion";
import PronounceButton from "./PronounceButton";
import Ipa from "../dictionary/Ipa";
import { pronounce } from "./pronounce";
import { COLOR_ORDER, LEVEL_LABELS } from "./wordbookRules";
import { AnswerTimer, CHOICE_SECONDS_LIMIT } from "../../shared/answerTimer";
import { markSeen, seenIn } from "../../shared/sessionSeen";
import { messageOf } from "../../shared/errorMessage";
import { useAutoNext } from "../../shared/autoNext";
import { scrollToQuestionTop } from "../../shared/scroll";
import SessionSummary from "../../shared/components/SessionSummary";
import { useQuizSession } from "../../shared/useQuizSession";

/** ホームに戻るまでに出した語を覚える範囲(4択・穴埋めで共通。同じ語は、ホームに戻るまでどちらにも出さない) */
const SEEN_SCOPE = "wordbook";

/**
 * 重要語句だけの出題で出した語。通常の出題とは別に覚える(通常の出題で出した語も、重要語句の練習では出せるように。
 * 重要語句は数が少ないので、同じ範囲にするとすぐ出せる語が無くなる)
 */
const IMPORTANT_SEEN_SCOPE = "wordbook-important";

/** ホームに戻るまでに出した語(サーバーに exclude として渡し、出し直さない) */
const shownIds = (importantOnly: boolean) =>
  [...seenIn(importantOnly ? IMPORTANT_SEEN_SCOPE : SEEN_SCOPE)].map(Number);

/** 単語帳の4択・穴埋め。?type=choice(既定)か ?type=fill、&only=important で重要語句だけ。問題と結果だけを出す */
export default function WordbookQuiz() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const kind: Kind = searchParams.get("type") === "fill" ? "fill" : "choice";
  const importantOnly = searchParams.get("only") === "important";

  const session = useQuizSession("/wordbook");
  const [question, setQuestion] = useState<Question | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  /** 解答・色の変更に失敗したときの文言。問題は消さずに、問題の下に出す */
  const [actionError, setActionError] = useState("");
  const [count, setCount] = useState(0);
  const [result, setResult] = useState<WordbookAnswerResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [typed, setTyped] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  /** 答えずに「答えを見る」を押した(結果を「不正解」ではなく「答え」と出す) */
  const [revealed, setRevealed] = useState(false);
  /** 正解した解答(自動で次へ進む設定のとき使う) */
  const [solved, setSolved] = useState<WordbookAnswerResult | null>(null);
  const [color, setColor] = useState<WordbookColor>("NONE");
  const [important, setImportant] = useState(false);
  /** 表示中の問題の解答時間。出題のたびに作り直し、解答したときに秒数を受け取る(学習時間の記録用) */
  const timerRef = useRef<AnswerTimer | null>(null);

  /**
   * 次の問題の先読み。問題を出した時点で取りに行き、「次の問題」を押したら待たずに出す
   * (1問ごとにサーバーの応答を待っていたため)。形式が変わったら使わない
   */
  const prefetchRef = useRef<{ kind: Kind; importantOnly: boolean; promise: Promise<Question | null> } | null>(null);

  /** 問題を出し、その次の問題を先読みする */
  // 画面を離れるときに計測を止める(タブの表示状態を見る監視を外すため)
  useEffect(() => () => {
    timerRef.current?.stop();
  }, []);

  const show = (next: Question, importantOnly: boolean) => {
    markSeen(SEEN_SCOPE, next.data.wordId);
    if (importantOnly) markSeen(IMPORTANT_SEEN_SCOPE, next.data.wordId);
    // 問題を表示した時点から解答時間を数え直す(前の問題の計測は止める)
    timerRef.current?.stop();
    timerRef.current = new AnswerTimer({ limitSeconds: CHOICE_SECONDS_LIMIT });
    setQuestion(next);
    setCount((c) => c + 1);
    // 表示中の語も出した語に入っているので、先読みで同じ語は選ばれない
    // 先読みは裏の通信なので、遅くても起動中の通知を出さない(答えを読んでいる間に出て、待たされているように見えるため)
    prefetchRef.current = {
      kind: next.kind,
      importantOnly,
      promise: fetchQuestion(next.kind, shownIds(importantOnly), { background: true }, importantOnly).catch(() => null),
    };
  };

  // 画面を開いたとき(形式が変わったとき)に最初の1問を出す
  useEffect(() => {
    let cancelled = false;
    async function start() {
      prefetchRef.current = null;
      setCount(0);
      setLoading(true);
      setError("");
      setResult(null);
      try {
        const next = await fetchQuestion(kind, shownIds(importantOnly), undefined, importantOnly);
        if (cancelled) return;
        show(next, importantOnly);
      } catch (e) {
        if (cancelled) return;
        setQuestion(null);
        setError(messageOf(e, "出題に失敗しました"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [kind, importantOnly]);

  const nextQuestion = async () => {
    scrollToQuestionTop();
    setSolved(null);
    setError("");
    setActionError("");
    setResult(null);
    setSelected(null);
    setTyped("");
    setRevealed(false);
    const ahead = prefetchRef.current;
    const prefetched = ahead?.kind === kind && ahead.importantOnly === importantOnly ? ahead.promise : null;
    prefetchRef.current = null;
    setLoading(true);
    try {
      // 先読みが失敗していたら(null)、その場で取り直す
      // 先読みがまだ終わっていなければ、ここから待つことになるので、待たせている間だけ通知を出す
      show(
        (prefetched ? await waitWithNotice(prefetched) : null) ??
          (await fetchQuestion(kind, shownIds(importantOnly), undefined, importantOnly)),
        importantOnly,
      );
    } catch (e) {
      setQuestion(null);
      setError(messageOf(e, "出題に失敗しました"));
    } finally {
      setLoading(false);
    }
  };

  /**
   * 解答を送って結果を出す。4択・穴埋め・「答えを見る」で共通。
   * 答えを見るときは空の答えを送る(サーバーで必ず不正解になり、分からなかった語として翌日の復習に回る)。
   * 失敗しても問題は消さず、問題の下にエラーを出して、もう一度答えられるようにする
   */
  const submit = async (answer: string, options: { reveal?: boolean } = {}) => {
    if (!question || result || submitting) return;
    if (question.kind === "choice" && !options.reveal) setSelected(answer);
    setSubmitting(true);
    setActionError("");
    try {
      const seconds = timerRef.current?.stop() ?? 0;
      const data =
        question.kind === "fill"
          ? await submitWordbookFill(question.data.wordId, answer, seconds)
          : await submitWordbookChoice(question.data.wordId, answer, seconds);
      setRevealed(options.reveal === true);
      session.record(data.correct, seconds);
      setResult(data);
      if (data.correct) setSolved(data);
      setColor(data.color);
      setImportant(data.important === true);
    } catch (e) {
      // 4択は選び直せるよう選択を外す。穴埋めは入力した答えを残す
      setSelected(null);
      setActionError(messageOf(e, "採点に失敗しました"));
    } finally {
      setSubmitting(false);
    }
  };

  const answerChoice = (meaning: string) => submit(meaning);

  const answerFill = (e: FormEvent) => {
    e.preventDefault();
    if (typed.trim() === "") return;
    void submit(typed);
  };

  const reveal = () => submit("", { reveal: true });

  /** 何も入力していない入力欄で Enter を押したら「答えを見る」(回答のボタンは空のあいだ押せず、Enter では送信されないため) */
  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.repeat || e.nativeEvent.isComposing || typed.trim() !== "") return;
    e.preventDefault();
    void reveal();
  };

  const revealButton = !result && (
    <button
      type="button"
      onClick={reveal}
      disabled={submitting}
      className="text-sm text-slate-600 border border-slate-300 rounded px-4 py-3 hover:bg-slate-100 disabled:opacity-50 transition-colors"
    >
      答えを見る
    </button>
  );

  // 解答したら「次の問題」にフォーカスを移す(Enter で続けられる)
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (result) nextButtonRef.current?.focus({ preventScroll: true });
  }, [result]);

  useAutoNext(session.finished ? null : solved, () => void nextQuestion());

  // 4択は、問題が出たときに英単語を自動で読み上げる(穴埋めは答えが分かるので対象外)
  useEffect(() => {
    if (question?.kind === "choice") void pronounce(question.data.word);
  }, [question]);

  /** 色を保存している途中か。保存が終わるまで、続けて変えない */
  const colorPendingRef = useRef(false);

  const changeColor = async (next: WordbookColor) => {
    if (!question || colorPendingRef.current || next === color) return;
    const previous = color;
    colorPendingRef.current = true;
    // 保存の応答を待たず、先に画面の色を変える
    setColor(next);
    try {
      await setWordbookColor(question.data.wordId, next);
    } catch (e) {
      // 保存できなかったら、元の色に戻す
      setColor(previous);
      setActionError(messageOf(e, "色の変更に失敗しました"));
    } finally {
      colorPendingRef.current = false;
    }
  };

  /** 重要語句の指定を保存している途中か。保存が終わるまで、続けて変えない */
  const importantPendingRef = useRef(false);

  const changeImportant = async (next: boolean) => {
    if (!question || importantPendingRef.current) return;
    importantPendingRef.current = true;
    setImportant(next);
    try {
      await setWordbookImportant(question.data.wordId, next);
    } catch (e) {
      setImportant(!next);
      setActionError(messageOf(e, "重要語句の変更に失敗しました"));
    } finally {
      importantPendingRef.current = false;
    }
  };

  // キーボード: 4択は 1〜4 / A〜D で選択(穴埋めは入力欄があるので使わない)。Enter は答えを見る(解答前)・次の問題(解答後)。解答後は 1〜4 で色
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onChoice: (index) => {
        if (question?.kind !== "choice" || result) return;
        const choice = question.data.choices[index];
        if (choice !== undefined) void answerChoice(choice);
      },
      // Enter: 解答前は「答えを見る」、解答後は次の問題
      onEnter: () => {
        if (result) void nextQuestion();
        else void reveal();
      },
      // 解答後は 1〜4 で色を切り替える(色のボタンと同じ並び: 無色・赤・黄・青)
      onNumber: (n) => {
        const next = COLOR_ORDER[n - 1];
        if (!result || !next) return false;
        void changeColor(next);
        return true;
      },
      // Space: 解答後は重要語句の指定・解除
      onSpace: result ? () => void changeImportant(!important) : undefined,
      // P: 単語の読み上げ(穴埋めは答えが分かるので解答後だけ)
      onPlay: result
        ? () => void pronounce(result.word)
        : question?.kind === "choice"
          ? () => void pronounce(question.data.word)
          : undefined,
      onEnd: result ? session.end : undefined,
    };
  });
  useQuizKeys(!loading && !error && question !== null && !submitting && !session.finished, keyActions);

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[40rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8">
          <div className="mb-4">
            <button onClick={() => navigate("/wordbook")} className="text-sm text-[#2463a8] hover:underline">
              ← 単語帳へ戻る
            </button>
          </div>
          {importantOnly && !session.finished && <p className="mb-2 text-xs text-slate-500">★ 重要語句だけを出題中</p>}
          {count > 0 && !session.finished && (
            // 水準(登録した語には無い)
            <QuestionNumber n={count} note={question?.data.level != null ? LEVEL_LABELS[question.data.level] : null} />
          )}

          {session.finished && (
            <SessionSummary
              tally={session.tally}
              xp={session.gain}
              onContinue={session.resume}
              onHome={() => navigate("/")}
            />
          )}

          {!session.finished && loading && (
            <div className="flex items-center gap-3">
              <Otter size={40} className="shrink-0 motion-safe:animate-bounce" />
              <p className="text-sm text-slate-400">出題中…</p>
            </div>
          )}

          {!session.finished && !loading && error && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <Otter size={72} mood={otterMoodFor(error)} className="shrink-0" />
                <p className="text-sm text-slate-700">{error}</p>
              </div>
              <button
                onClick={() => navigate("/wordbook/list")}
                className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
              >
                一覧で単語を確認する
              </button>
            </div>
          )}

          {!session.finished && !loading && !error && question?.kind === "choice" && (
            <div>
              <div className="flex items-center gap-3 mb-6">
                <p className="font-serif text-3xl text-slate-900">{question.data.word}</p>
                <Ipa word={question.data.word} />
                {/* 4択は英単語を見せる問題なので、解答前から読み方を聞ける(穴埋めは答えが分かるので解答後だけ) */}
                <PronounceButton word={question.data.word} />
              </div>
              <div className="space-y-2">
                {question.data.choices.map((choice) => (
                  <button
                    key={choice}
                    disabled={result !== null || submitting}
                    aria-pressed={selected === choice}
                    onClick={() => answerChoice(choice)}
                    className={`w-full text-left border rounded px-4 py-3 text-sm transition-colors ${choiceStyle(
                      choice,
                      result?.correctAnswer ?? (selected !== null ? question.data.answer : undefined),
                      selected,
                    )}`}
                  >
                    {choice}
                  </button>
                ))}
              </div>
              {/* 採点の結果(例文・色など)が届く前でも、選んだ瞬間に正誤を出す */}
              {!result && selected !== null && question.data.answer !== undefined && (
                <p
                  role="status"
                  className={`mt-3 text-sm font-semibold ${selected === question.data.answer ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}
                >
                  {selected === question.data.answer ? "✓ 正解" : "✗ 不正解"}
                </p>
              )}
              {revealButton && <div className="mt-3">{revealButton}</div>}
              <ActionError message={actionError} />
            </div>
          )}

          {!session.finished && !loading && !error && question?.kind === "fill" && (
            <div>
              <p className="font-serif text-lg text-slate-900 leading-8 mb-3">{question.data.sentence}</p>
              <p className="text-sm text-slate-600 mb-3">{question.data.translation}</p>
              <p className="text-sm text-slate-500 mb-6">
                ヒント: <span className="font-mono">{question.data.hint}</span>
              </p>
              {!result && (
                <form onSubmit={answerFill} className="flex flex-wrap gap-3">
                  <input
                    autoFocus
                    aria-label="英単語"
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    onKeyDown={onInputKeyDown}
                    disabled={submitting}
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="flex-1 border border-slate-300 rounded px-4 py-3 text-base"
                  />
                  <button
                    type="submit"
                    disabled={submitting || typed.trim() === ""}
                    className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] disabled:opacity-50 transition-colors"
                  >
                    回答
                  </button>
                  {revealButton}
                </form>
              )}
              <ActionError message={actionError} />
            </div>
          )}

          {!session.finished && !loading && !error && result && (
            <AnswerResultPanel
              result={result}
              kind={kind}
              revealed={revealed}
              color={color}
              onColorChange={changeColor}
              important={important}
              onImportantChange={changeImportant}
              onNext={nextQuestion}
              onEnd={session.end}
              nextButtonRef={nextButtonRef}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** 解答・色の変更に失敗したときの文言(問題は消さずに、問題の下に出す) */
function ActionError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-4 text-sm text-[#c0392b]">
      {message}
    </p>
  );
}

/** 4択の選択肢の見た目。解答後は正解を緑、選んだ誤答を赤にする */
function choiceStyle(choice: string, correctAnswer: string | undefined, selected: string | null) {
  if (correctAnswer === undefined) return "border-slate-300 hover:bg-slate-100";
  if (choice === correctAnswer) return "border-[#6a8a3e] bg-[#f1f7e8] text-slate-900";
  if (choice === selected) return "border-[#c0392b] bg-[#fbeeee] text-slate-900";
  return "border-slate-200 text-slate-400";
}
