import { useEffect, useRef, useState, type ReactNode } from "react";
import Otter from "./Otter";
import { otterMoodFor } from "../otterMood";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  fetchPracticeSet,
  submitPracticeAnswers,
  type QuestionSetView,
  type SetAnswerResult,
} from "../../api/client";
import { LETTERS, shuffle } from "../shuffle";
import { levelFromParams } from "../level";
import { useQuizKeys, type QuizKeyActions } from "../quizKeys";
import { addToTally, EMPTY_TALLY, type Tally } from "../sessionTally";
import Header from "./Header";
import QuestionNumber from "./QuestionNumber";
import NextButton from "./NextButton";
import SessionSummary from "./SessionSummary";
import EndButton from "./EndButton";
import PassageSplit from "./PassageSplit";
import ChoiceToggle from "./ChoiceToggle";
import { useSessionXp } from "../useSessionXp";
import SetTimer from "./SetTimer";
import { formatClock, timeLimitSeconds } from "../timedPractice";
import { ALL_SEEN_MESSAGE } from "../sessionSeen";
import { AnswerTimer, CHOICE_SECONDS_LIMIT } from "../answerTimer";
import ActionBar from "./ActionBar";
import { useAutoNext } from "../autoNext";
import { scrollPassage, scrollToQuestionTop } from "../scroll";
import { ACTIVE_QUESTION_CLASS, QUESTION_SCROLL_CLASS, useQuestionCursor } from "../useQuestionCursor";

/** 時間制限モードのオン・オフ(端末に残す。次に開いたときも同じにする) */
const TIMED_MODE_KEY = "practiceTimedMode";

function readTimedMode(): boolean {
  try {
    return localStorage.getItem(TIMED_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

function saveTimedMode(on: boolean) {
  try {
    localStorage.setItem(TIMED_MODE_KEY, on ? "1" : "0");
  } catch {
    // 保存できなくても練習は続けられる(次に開いたときは既定のオフ)
  }
}

interface PracticeSetPageProps {
  feature: "reading" | "listening";
  /** 形式(type)の一覧。?type= が無いときは先頭の形式を出す */
  types: string[];
  /** セットの題名を出すか(リスニングは題名で内容が分かってしまうので出さない) */
  showTitle: boolean;
  /** 時間制限モードを出すとき、1問あたりの目安の秒数(読解だけ。リスニングは音声の長さで決まるので出さない) */
  timedSecondsPerQuestion?: number;
  /** PC の幅で、教材(読解の本文)を左、設問を右に並べる */
  splitOnWide?: boolean;
  /** 設問の上に表示する教材(読解の本文、リスニングの再生ボタンなど) */
  renderMaterial: (set: QuestionSetView, result: SetAnswerResult | null) => ReactNode;
  /** 解答後に、設問ごとに表示する教材(TOEIC Part 2 の各問題の台本など) */
  renderQuestionNote?: (set: QuestionSetView, result: SetAnswerResult, qi: number) => ReactNode;
  /** 解答後に、文字が空で届いた設問・選択肢(TOEIC Part 2 は音声だけ)の英文を、台本から補って画面に出す */
  revealText?: (set: QuestionSetView, result: SetAnswerResult, qi: number) => { question?: string; choices?: string[] } | null;
  /** 解答後に、設問の後ろに表示する教材(台本・和訳など) */
  renderAfterAnswer?: (set: QuestionSetView, result: SetAnswerResult) => ReactNode;
  /**
   * 選択肢を選ばずに「答えを見る」を出すセット(TOEIC Part 2。利用者の要望)。設問が1問のセットだけに効く
   * (複数のセットは、空のまま「解答する」を押せる)
   */
  canReveal?: (set: QuestionSetView) => boolean;
  /** 次のセットを先に選んだとき(解答した時点)に呼ぶ。リスニングは、ここで次の音声の準備を始める */
  onNextPicked?: (next: QuestionSetView) => void;
}

/**
 * 文章または音声1つに複数の設問が付くセット問題(読解・リスニング)の共通画面。
 * 形式(?type=)と難易度(?level=)はホームで選ぶので、ここでは教材と設問だけを表示する。
 */
export default function PracticeSetPage({
  feature,
  types,
  showTitle,
  timedSecondsPerQuestion,
  splitOnWide = false,
  renderMaterial,
  renderQuestionNote,
  revealText,
  renderAfterAnswer,
  canReveal,
  onNextPicked,
}: PracticeSetPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedType = searchParams.get("type");
  const type = requestedType && types.includes(requestedType) ? requestedType : types[0];
  const level = levelFromParams(searchParams);
  /** ?review=1 のときは、今日復習する設問を含むセットを出す(間違えた設問の復習)。セットは復習日で決まる */
  const review = searchParams.get("review") === "1";
  const [set, setSet] = useState<QuestionSetView | null>(null);
  /** 解答(元の記号)。採点にはこの記号を送る */
  const [answers, setAnswers] = useState<string[]>([]);
  /** 設問ごとの選択肢の表示順(元の位置の並び)。正解の位置を覚えないよう毎回並べ替える */
  const [order, setOrder] = useState<number[][]>([]);
  const [result, setResult] = useState<SetAnswerResult | null>(null);
  /** 選択肢を閉じた設問の番号(PC の幅の長文読解だけ)。次の問題と解答のときは、全部開き直す */
  const [closed, setClosed] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  /** この画面で何問目(何セット目)か */
  const [count, setCount] = useState(1);
  /** 表示中のセットの解答時間(問題の数 × 1問の上限)。表示のたびに作り直し、解答したときに秒数を受け取る(学習時間の記録用) */
  const timerRef = useRef<AnswerTimer | null>(null);
  // 画面を離れるときに計測を止める(タブの表示状態を見る監視を外すため)
  useEffect(() => () => {
    timerRef.current?.stop();
  }, []);
  /** 今回の練習の集計(解いたセット数も数える)と、終了後のまとめの表示 */
  const [tally, setTally] = useState<Tally>(EMPTY_TALLY);
  const [setsDone, setSetsDone] = useState(0);
  const [finished, setFinished] = useState(false);
  const { gain: xpGain, measure: measureXp } = useSessionXp();
  /** 時間制限モード(オンのとき、設問数に応じた制限時間を表示する。過ぎても解答はできる) */
  const [timed, setTimed] = useState(() => timedSecondsPerQuestion !== undefined && readTimedMode());
  /** セットを表示した時刻(制限時間の表示の開始)。shownAtRef と同じ値を state にも持つ */
  const [shownAt, setShownAt] = useState(0);
  /** 解答までにかかった秒数と、制限時間(解答後に、制限内だったかを出す) */
  const [timedSummary, setTimedSummary] = useState<{ seconds: number; limit: number } | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  /** 全問正解した採点の結果(自動で次へ進む設定のとき使う。台本が後から届いても変わらない) */
  const [perfect, setPerfect] = useState<SetAnswerResult | null>(null);
  const questionCount = set?.questions.length ?? 0;
  /** 設問が複数あるとき、数字キーが効く設問。↑↓で移り、選んだら次へ進む */
  const cursor = useQuestionCursor(questionCount, set?.id);
  /** いま表示しているセットの ID。遅れて届いた台本を、別のセットの結果に付けないために使う */
  const shownSetIdRef = useRef<string | null>(null);

  /** @param failure 出題に失敗した理由(ホームに戻るまでに出し切ったときは、その文言を出す) */
  const showSet = (data: QuestionSetView | null, failure?: unknown) => {
    shownSetIdRef.current = data?.id ?? null;
    // 前のセットの計測は止め、表示したセットの分だけ数える(1問ごとの上限を問題の数に掛ける)
    timerRef.current?.stop();
    timerRef.current = data ? new AnswerTimer({ limitSeconds: data.questions.length * CHOICE_SECONDS_LIMIT }) : null;
    setShownAt(Date.now());
    setSet(data);
    setAnswers(data ? data.questions.map(() => "") : []);
    // 選択肢が音声だけの形式(TOEIC Part 2)は文字が空で届き、音声の (A)〜(C) の順と合わせるため並べ替えない
    setOrder(
      data
        ? data.questions.map((q) =>
            q.choices.every((c) => c === "")
              ? q.choices.map((_, i) => i)
              : shuffle(q.choices.map((_, i) => i)),
          )
        : [],
    );
    setResult(null);
    setPerfect(null);
    setClosed([]);
    setTimedSummary(null);
    setError(
      data
        ? ""
        : failure instanceof Error && failure.message === ALL_SEEN_MESSAGE
          ? ALL_SEEN_MESSAGE
          : review
            ? "今日の復習はすべて終わりました。"
            : "問題の取得に失敗しました。この形式の問題がまだ無い可能性があります。",
    );
    setLoading(false);
  };

  /**
   * 次のセットの先読み。解答した時点で選んでおき(解答の記録が付いた後なので、「次の問題」を押してから選ぶのと同じ)、
   * リスニングならその音声の準備も始める。形式・難易度が変わったら使わない
   */
  const nextRef = useRef<{ key: string; promise: Promise<QuestionSetView | null> } | null>(null);
  const nextKey = `${feature}|${type}|${level ?? ""}|${review ? "review" : ""}`;

  // 「次の問題」用。表示中のセットは候補から外す
  const loadNext = async () => {
    // ページの位置を先頭に戻す(下まで送ったままだと、次の問題の上が切れて見える)
    scrollToQuestionTop();
    setLoading(true);
    const prefetched = nextRef.current?.key === nextKey ? nextRef.current.promise : null;
    nextRef.current = null;
    try {
      const data = (prefetched ? await prefetched : null) ?? (await fetchPracticeSet(feature, type, set?.id, level, review));
      showSet(data);
      if (data) setCount((c) => c + 1);
    } catch (e) {
      showSet(null, e);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchPracticeSet(feature, type, undefined, level, review)
      .then((data) => {
        if (cancelled) return;
        setCount(1);
        showSet(data);
      })
      .catch((e) => !cancelled && showSet(null, e));
    return () => {
      cancelled = true;
    };
    // showSet は描画ごとに作り直すが、中で使うのは state の setter と review だけなので、出題の条件の変化だけで動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feature, type, level, review]);

  /** @param given 解答。設問が1問のセットは、選んだ瞬間にその値で解答する */
  const handleSubmit = async (given: string[] = answers) => {
    if (!set || submitting) return;
    setSubmitting(true);
    try {
      const seconds = timerRef.current?.stop() ?? 0;
      if (timedSecondsPerQuestion !== undefined) {
        setTimedSummary({ seconds, limit: timeLimitSeconds(set.questions.length, timedSecondsPerQuestion) });
      }
      const submittedId = set.id;
      const data = await submitPracticeAnswers(feature, submittedId, given, seconds, (reveal) => {
        // 採点結果は先に出していて、台本と和訳は遅れて届く
        if (shownSetIdRef.current === submittedId) setResult((prev) => (prev ? { ...prev, ...reveal } : prev));
      });
      setResult(data);
      if (data.total > 0 && data.score === data.total) setPerfect(data);
      // 正誤は選択肢に印を付けて示すので、閉じていた設問も開く
      setClosed([]);
      const promise = fetchPracticeSet(feature, type, set.id, level, review).catch(() => null);
      nextRef.current = { key: nextKey, promise };
      void promise.then((next) => next && onNextPicked?.(next));
      setTally((t) => addToTally(t, { total: data.total, correct: data.score, seconds }));
      setSetsDone((n) => n + 1);
    } catch {
      alert("採点に失敗しました");
    } finally {
      setSubmitting(false);
    }
  };

  const allAnswered = answers.length > 0 && answers.every((a) => a !== "");

  /** 選ばずに答えを見られるセットか。空の解答を送るので、不正解として記録し復習に回る */
  const revealable = set !== null && questionCount === 1 && (canReveal?.(set) ?? false);
  const showReveal = revealable && answers[0] === "";

  /** 設問 qi の選択肢を選ぶ。設問が1問のセットはそのまま解答し、複数なら次の未解答の設問へ移る */
  const choose = (qi: number, original: string) => {
    if (result || submitting) return;
    const next = answers.map((a, i) => (i === qi ? original : a));
    setAnswers(next);
    if (next.length === 1) void handleSubmit(next);
    else cursor.advance(qi, answers.map((a) => a !== ""));
  };

  // 解答したら「次の問題」にフォーカスを移す(読み上げでも次の操作が分かる)。画面は動かさない
  useEffect(() => {
    if (result) nextButtonRef.current?.focus({ preventScroll: true });
  }, [result]);

  useAutoNext(finished ? null : perfect, () => void loadNext());

  const handleEnd = () => {
    // 1問も解いていなければ、まとめは出さずにホームへ戻る
    if (tally.answered === 0) return navigate("/");
    setFinished(true);
    void measureXp();
  };

  // キーボード: 1〜4 / A〜D でいまの設問の選択肢を選ぶ。↑↓で設問を移る。Enter で解答・次の問題
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onChoice: (index) => {
        if (result || !set) return;
        const qi = cursor.active;
        const qOrder = order[qi] ?? set.questions[qi]?.choices.map((_, i) => i) ?? [];
        if (index >= qOrder.length) return;
        choose(qi, LETTERS[qOrder[index]!]!);
      },
      onEnter: () => {
        if (result) void loadNext();
        else if ((allAnswered || showReveal) && !submitting) void handleSubmit();
      },
      onEnd: result ? handleEnd : undefined,
      onMove: questionCount > 1 ? cursor.move : undefined,
      onScroll: (delta) => scrollPassage(delta, document.querySelector<HTMLElement>("[data-passage]")),
    };
  });
  const keysEnabled = !loading && !finished && set !== null;
  useQuizKeys(keysEnabled, keyActions);

  const handleContinue = () => {
    setFinished(false);
    setPerfect(null);
    if (result) void loadNext();
  };
  /** 左右に並べる画面は、問題を出している間だけカードを広げる(まとめやエラーの文は、いつもの幅) */
  const wide = splitOnWide && !finished && !error;
  /** 左右に並べる画面は、PC の幅でも解答・次の問題のボタンを下端に固定して、いつも見えるようにする */
  const barClass = splitOnWide ? "lg:border-t lg:border-slate-200" : "";
  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className={`flex justify-center px-4 py-8 sm:px-5 sm:py-12 ${wide ? "lg:py-4" : ""}`}>
        <div
          className={`w-full max-w-[47.5rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8 ${
            wide ? "lg:max-w-[90rem] lg:p-6" : ""
          }`}
        >
          <div className="mb-4">
            <button onClick={() => navigate("/")} className="text-sm text-[#2463a8] hover:underline">
              ← ホームへ戻る
            </button>
          </div>
          {loading && (
            <div className="flex items-center gap-3">
              <Otter size={40} className="shrink-0 motion-safe:animate-bounce" />
              <p className="text-sm text-slate-400">出題中…</p>
            </div>
          )}
          {error && (
            <div className="flex items-center gap-3">
              <Otter size={72} mood={otterMoodFor(error)} className="shrink-0" />
              <p className="text-sm text-slate-700">{error}</p>
            </div>
          )}

          {finished && (
            <SessionSummary
              tally={tally}
              xp={xpGain}
              extra={`${setsDone}セット`}
              onContinue={handleContinue}
              onHome={() => navigate("/")}
            />
          )}

          {!loading && !finished && set && (
            <div>
              <QuestionNumber n={count} difficulty={set.difficulty} />
              {showTitle && <h2 className="font-serif text-lg text-slate-900 mb-3">{set.title}</h2>}
              {set.situation && (
                <p className="text-sm text-slate-700 bg-amber-50 border border-amber-200 rounded p-3 mb-4">
                  <span className="font-semibold">Situation: </span>
                  {set.situation}
                </p>
              )}

              {set.image && (
                <figure className="mb-4">
                  <img
                    src={`${import.meta.env.BASE_URL}${set.image.src}`}
                    alt="問題の写真"
                    className="w-full max-h-96 object-contain rounded border border-slate-200 bg-white"
                  />
                  {/* 出典には写真のファイル名(「Mechanic repairing car engine」など)が入り、答えが分かってしまうので解答後に出す */}
                  {result && <figcaption className="mt-1 text-xs text-slate-500">写真: {set.image.credit}</figcaption>}
                </figure>
              )}

              {timedSecondsPerQuestion !== undefined && (
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  {timed && result && timedSummary ? (
                    <p className="font-mono text-sm text-slate-500">
                      解答まで {formatClock(timedSummary.seconds)}(制限 {formatClock(timedSummary.limit)}
                      {timedSummary.seconds <= timedSummary.limit ? "内" : "を超過"})
                    </p>
                  ) : timed && !result ? (
                    <SetTimer
                      key={set.id}
                      limitSeconds={timeLimitSeconds(set.questions.length, timedSecondsPerQuestion)}
                      startedAt={shownAt}
                    />
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    aria-pressed={timed}
                    onClick={() => {
                      const next = !timed;
                      setTimed(next);
                      saveTimedMode(next);
                    }}
                    className="text-xs font-semibold text-slate-500 border border-slate-300 rounded px-2 py-1 hover:bg-slate-50"
                  >
                    時間制限モード: {timed ? "オン" : "オフ"}
                  </button>
                </div>
              )}

              {(() => {
                const material = (
                  <>
                  {set.graphic && (
                    <pre className="text-xs sm:text-sm font-mono text-slate-800 bg-white border border-slate-300 rounded p-3 mb-4 overflow-x-auto">
                      {set.graphic}
                    </pre>
                  )}
                    {renderMaterial(set, result)}
                  </>
                );
                const answerArea = (
                  <>
                  <div className={`space-y-5 mt-6 ${splitOnWide ? "lg:mt-0" : ""}`}>
                    {set.questions.map((q, qi) => {
                      const r = result?.results[qi];
                      const qOrder = order[qi] ?? q.choices.map((_, i) => i);
                      const revealed = result ? revealText?.(set, result, qi) : null;
                      // 正解・選択は元の記号なので、画面上の記号に読み替えて表示する
                      const toDisplay = (original: string) =>
                        LETTERS[qOrder.indexOf(LETTERS.indexOf(original))];
                      return (
                        <div
                          key={qi}
                          ref={cursor.setElement(qi)}
                          aria-current={questionCount > 1 && !result && cursor.active === qi ? "true" : undefined}
                          className={`border border-slate-200 rounded-md p-4 ${QUESTION_SCROLL_CLASS} ${
                            questionCount > 1 && !result && cursor.active === qi ? ACTIVE_QUESTION_CLASS : ""
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <p className="text-sm font-semibold text-slate-900">
                              {/* 設問文が無いのは、音声だけで出す TOEIC Part 2(問いかけは音声で流れる) */}
                              {q.question || revealed?.question ? `Q${qi + 1}. ${q.question || revealed?.question}` : `No. ${qi + 1}`}
                            </p>
                            {splitOnWide && (
                              <ChoiceToggle
                                label={`設問${qi + 1}`}
                                open={!closed.includes(qi)}
                                selected={answers[qi] ? toDisplay(answers[qi]) : ""}
                                onToggle={() =>
                                  setClosed((prev) => (prev.includes(qi) ? prev.filter((n) => n !== qi) : [...prev, qi]))
                                }
                              />
                            )}
                          </div>
                          <div
                            className={`space-y-2 ${closed.includes(qi) ? "lg:hidden" : ""}`}
                            role="group"
                            aria-label={`設問${qi + 1}の選択肢`}
                          >
                            {qOrder.map((originalIndex, ci) => {
                              const letter = LETTERS[ci];
                              const original = LETTERS[originalIndex];
                              const choice = q.choices[originalIndex];
                              const isSelected = answers[qi] === original;
                              let style = isSelected
                                ? "border-[#8fae4e] bg-[#f2f7ea]"
                                : "border-slate-200 hover:border-[#8fae4e]";
                              if (r) {
                                if (original === r.answer) style = "border-[#8fae4e] bg-[#f2f7ea]";
                                else if (isSelected) style = "border-[#c0392b] bg-[#fbeceb]";
                                else style = "border-slate-200 opacity-60";
                              }
                              return (
                                <button
                                  key={letter}
                                  disabled={!!result}
                                  aria-pressed={isSelected}
                                  onClick={() => choose(qi, original)}
                                  className={`w-full text-left border rounded px-3 py-2.5 text-sm transition-colors ${style}`}
                                >
                                  <span className="font-mono font-semibold mr-2">({letter})</span>
                                  {choice || revealed?.choices?.[originalIndex]}
                                  {/* 正誤を色だけで伝えないよう、文字でも示す */}
                                  {r && original === r.answer && (
                                    <span className="ml-2 text-xs font-semibold text-[#6a8a3e]">✓ 正解</span>
                                  )}
                                  {r && isSelected && original !== r.answer && (
                                    <span className="ml-2 text-xs font-semibold text-[#c0392b]">✕ あなたの選択</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {r && (
                            <div className="mt-3 text-sm leading-relaxed" role="status" aria-live="polite">
                              {/* 選ばずに答えを見たときは「不正解」と出さず、答えだけを出す(単語帳・イディオムと同じ) */}
                              {revealable && r.selected === "" ? (
                                <p className="font-semibold text-slate-700">答え: {toDisplay(r.answer)}</p>
                              ) : (
                                <p className={`font-semibold ${r.correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>
                                  {r.correct ? "正解" : `不正解(正解: ${toDisplay(r.answer)})`}
                                </p>
                              )}
                              <p className="text-slate-600 mt-1 whitespace-pre-wrap">{r.explanation}</p>
                            </div>
                          )}
                          {result && renderQuestionNote?.(set, result, qi)}
                        </div>
                      );
                    })}
                  </div>

                  {/* 設問が1問のセットは選んだ瞬間に解答するので、ボタンは送れなかったときのやり直しにだけ出す */}
                  {!result && (questionCount > 1 || answers[0] !== "") && (
                    <ActionBar stickyOnWide={splitOnWide} className={barClass}>
                      <button
                        onClick={() => void handleSubmit()}
                        disabled={answers.length === 0 || submitting}
                        className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3
                                   hover:bg-[#23365c] disabled:bg-slate-400 disabled:cursor-default transition-colors"
                      >
                        {submitting ? "採点中…" : "解答する"}
                      </button>
                    </ActionBar>
                  )}

                  {!result && showReveal && (
                    <ActionBar stickyOnWide={splitOnWide} className={barClass}>
                      <button
                        type="button"
                        onClick={() => void handleSubmit()}
                        disabled={submitting}
                        className="text-sm text-slate-600 border border-slate-300 rounded px-4 py-3 hover:bg-slate-100 disabled:opacity-50 transition-colors"
                      >
                        答えを見る
                      </button>
                    </ActionBar>
                  )}

                  {result && (
                    <>
                      {renderAfterAnswer && <div className="mt-6">{renderAfterAnswer(set, result)}</div>}
                      <ActionBar stickyOnWide={splitOnWide} className={barClass}>
                        <p className="font-mono text-lg font-semibold text-slate-900">
                          {result.score} / {result.total}
                        </p>
                        <NextButton buttonRef={nextButtonRef} onClick={loadNext} />
                        <EndButton onClick={handleEnd} />
                      </ActionBar>
                    </>
                  )}
                  </>
                );
                // key はセットごとに変え、次の問題で本文のスクロール位置が先頭に戻るようにする
                return splitOnWide ? (
                  <PassageSplit key={set.id} passage={material}>
                    {answerArea}
                  </PassageSplit>
                ) : (
                  <>
                    {material}
                    {answerArea}
                  </>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
