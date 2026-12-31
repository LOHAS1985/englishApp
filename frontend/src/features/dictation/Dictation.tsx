import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  fetchDictationHistory,
  loadDictationSets,
  recordDictation,
  type DictationSet,
} from "../../api/client";
import { AnswerTimer, CHOICE_SECONDS_LIMIT } from "../../shared/answerTimer";
import EndButton from "../../shared/components/EndButton";
import Header from "../../shared/components/Header";
import NextButton from "../../shared/components/NextButton";
import ActionBar from "../../shared/components/ActionBar";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import { useAutoNext } from "../../shared/autoNext";
import { scrollToQuestionTop } from "../../shared/scroll";
import Otter from "../../shared/components/Otter";
import SessionSummary from "../../shared/components/SessionSummary";
import { TYPE_LABELS } from "../../shared/exams";
import { messageOf } from "../../shared/errorMessage";
import { otterMoodFor } from "../../shared/otterMood";
import { ALL_SEEN_MESSAGE, markSeen, seenIn } from "../../shared/sessionSeen";
import { useQuizSession } from "../../shared/useQuizSession";
import { pregeneratedAudioUrl } from "../listening/audioUrl";
import {
  DICTATION_GROUPS,
  grade,
  isAllCorrect,
  missedWords,
  pickSet,
  skippedPrefill,
  type DictationGroupKey,
  type Graded,
} from "./dictationGrade";
import { useSegmentAudio } from "./useSegmentAudio";

const SEEN_SCOPE = "dictation";
/** 遅く聞くときの速さ */
const SLOW_RATE = 0.75;

/**
 * ディクテーション。リスニング問題の音声を1文ずつ聞き、聞いた英文をそのまま書く。
 * 1語ずつ比べて、聞き取れなかった語・違う語を見せる(TOEIC Part 3・4、英検リスニングの細部の聞き取り)。
 */
export default function Dictation() {
  const navigate = useNavigate();
  const session = useQuizSession("/");
  const [sets, setSets] = useState<DictationSet[] | null>(null);
  const [group, setGroup] = useState<DictationGroupKey>("toeic");
  const [set, setSet] = useState<DictationSet | null>(null);
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [plays, setPlays] = useState(0);
  const [slow, setSlow] = useState(false);
  const [graded, setGraded] = useState<Graded | null>(null);
  /** このセットで解いた文の結果(セットの終わりのまとめ用) */
  const [setResults, setSetResults] = useState<Graded[]>([]);
  const [missed, setMissed] = useState<{ word: string; count: number }[]>([]);
  const [error, setError] = useState("");
  const timerRef = useRef<AnswerTimer | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const { play } = useSegmentAudio();

  const sentence = set?.sentences[index] ?? null;
  /** 採点しない語は、回答欄に最初から入れてある。それだけでは、書き取ったことにしない */
  const prefill = set && sentence ? skippedPrefill(sentence.text, set.names) : "";
  const nothingTyped = !typed.trim() || typed.trim() === prefill.trim();
  const setDone = !!set && !!graded && index === set.sentences.length - 1;

  useEffect(
    () => () => {
      timerRef.current?.stop();
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    loadDictationSets()
      .then((list) => !cancelled && setSets(list))
      .catch((e) => !cancelled && setError(messageOf(e, "ディクテーションの問題を読み込めませんでした")));
    // 聞き取れなかった語は参考の表示なので、取れなくても出題は続ける
    // 人名・地名などの採点しない語は、聞き取れなかった語に数えない(セットごとの names で除く)
    Promise.all([loadDictationSets(), fetchDictationHistory()])
      .then(([list, h]) => !cancelled && setMissed(missedWords(h, 20, new Map(list.map((s) => [s.setId, s.names ?? []])))))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  /** 文を出して1回再生する(ボタンを押した処理の中で呼ぶ) */
  const startSentence = (s: DictationSet, i: number) => {
    timerRef.current?.stop();
    timerRef.current = new AnswerTimer({ limitSeconds: CHOICE_SECONDS_LIMIT });
    const target = s.sentences[i];
    setTyped(skippedPrefill(target.text, s.names));
    setGraded(null);
    play(pregeneratedAudioUrl(s.setId), target.start, target.end, slow ? SLOW_RATE : 1, target.text);
    setPlays(1);
  };

  const startSet = (g: DictationGroupKey = group) => {
    if (!sets) return;
    const next = pickSet(sets, g, seenIn(SEEN_SCOPE));
    if (!next) {
      setSet(null);
      setError(ALL_SEEN_MESSAGE);
      return;
    }
    markSeen(SEEN_SCOPE, next.setId);
    setError("");
    setSet(next);
    setIndex(0);
    setSetResults([]);
    startSentence(next, 0);
  };

  const playSentence = () => {
    if (!set || !sentence) return;
    play(pregeneratedAudioUrl(set.setId), sentence.start, sentence.end, slow ? SLOW_RATE : 1, sentence.text);
    setPlays((n) => n + 1);
    if (!graded) inputRef.current?.focus();
  };

  /**
   * 入力欄のキー操作。
   * - Tab: フォーカスを動かさずにもう一度聞く(タイピングの手を止めないため)。Shift+Tab は今までどおり前へ戻る
   * - Enter: 答え合わせ(日本語入力の変換を確定する Enter は除く)。Shift+Enter は改行
   */
  const onInputKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.shiftKey || e.nativeEvent.isComposing || graded) return;
    if (e.key === "Tab") {
      e.preventDefault();
      playSentence();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) submit();
    }
  };

  // 入力欄は、書いた分だけ縦に伸ばす(長い文でも全部見えるように)。画面の幅が変わったら折り返しが変わるので測り直す
  useLayoutEffect(() => {
    const fit = () => {
      const el = inputRef.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [typed, set, index]);

  // 文が出たら入力欄に、答え合わせをしたら「次の文」にフォーカスを移す(キーボードだけで続けられる)
  useEffect(() => {
    if (graded) {
      nextButtonRef.current?.focus({ preventScroll: true });
    } else if (set) {
      const input = inputRef.current;
      input?.focus();
      // 最初から入れてある語の後ろから書き始められるよう、カーソルを末尾に置く
      input?.setSelectionRange(input.value.length, input.value.length);
    }
  }, [graded, set, index]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!set || !sentence || graded || nothingTyped) return;
    const g = grade(sentence.text, typed, set.names);
    const seconds = timerRef.current?.stop() ?? 0;
    recordDictation(set.setId, index, typed.trim(), plays, seconds);
    session.record(isAllCorrect(g), seconds);
    setGraded(g);
    setSetResults((r) => [...r, g]);
  };

  const next = () => {
    if (!set) return;
    scrollToQuestionTop();
    if (setDone) {
      startSet();
      return;
    }
    setIndex(index + 1);
    startSentence(set, index + 1);
  };

  // 全部書き取れたら自動で次の文へ(設定がオンのとき)
  useAutoNext(!session.finished && graded && isAllCorrect(graded) ? graded : null, next);

  // キーボード(入力欄の外): 始める前は数字で形式、Enter で答え合わせ・次の文、P で聞き直し、E で終了
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = set
      ? {
          onEnter: () => {
            if (graded) next();
            else submit();
          },
          onPlay: playSentence,
          onEnd: graded ? session.end : undefined,
        }
      : {
          onChoice: (index) => {
            const g = DICTATION_GROUPS[index];
            if (!g) return;
            setGroup(g.key);
            startSet(g.key);
          },
        };
  });
  useQuizKeys(!!sets && !error && !session.finished, keyActions);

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
          <h1 className="font-sans text-xl font-bold text-slate-900 mb-4">ディクテーション</h1>

          {session.finished && (
            <SessionSummary tally={session.tally} xp={session.gain} onContinue={session.resume} onHome={() => navigate("/")} />
          )}

          {!session.finished && !sets && !error && (
            <div className="flex items-center gap-3">
              <Otter size={40} className="shrink-0 motion-safe:animate-bounce" />
              <p className="text-sm text-slate-400">読み込み中…</p>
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

          {!session.finished && sets && !set && !error && (
            <div className="space-y-5 text-sm">
              <p className="text-slate-700 leading-relaxed">
                リスニング問題の音声を1文ずつ聞き、聞こえた英文をそのまま書きます。大文字・小文字と句読点、数字の書き方(twelve と 12)は区別しません。
              </p>
              <div className="flex flex-wrap gap-3" role="group" aria-label="出題する形式">
                {DICTATION_GROUPS.map((g) => (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => {
                      setGroup(g.key);
                      startSet(g.key);
                    }}
                    className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
                  >
                    {g.label}で始める
                  </button>
                ))}
              </div>
              <MissedWords missed={missed} />
            </div>
          )}

          {!session.finished && set && sentence && !error && (
            <div>
              <p className="mb-3 text-xs text-slate-500">
                {TYPE_LABELS[set.type] ?? set.type}
                {set.title ? `・${set.title}` : ""} ／ {index + 1} / {set.sentences.length} 文目
              </p>
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <button
                  type="button"
                  onClick={playSentence}
                  className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
                >
                  ▶ {plays === 0 ? "聞く" : "もう一度聞く"}
                </button>
                <span className="basis-full text-xs text-slate-500">
                  入力欄で Tab キーを押してももう一度聞けます(答え合わせの後は P キー)。Enter で答え合わせ、Shift+Enter で改行します。人名・会社名・地名・数字・略語・言いよどみ(Hmm など)は採点せず、入力欄に最初から入れてあります。残りの語を続けて書いてください。
                </span>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} />
                  ゆっくり(0.75倍)
                </label>
                <span className="text-xs text-slate-500">再生 {plays} 回</span>
              </div>

              <form onSubmit={submit} className="mb-4">
                <label htmlFor="dictation-input" className="block text-xs text-slate-500 mb-1">
                  聞こえた英文
                </label>
                <textarea
                  id="dictation-input"
                  ref={inputRef}
                  rows={2}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={onInputKeyDown}
                  disabled={!!graded}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full rounded border border-slate-300 px-3 py-3 font-serif text-base text-slate-900 resize-none disabled:opacity-70"
                />
                {!graded && (
                  <ActionBar>
                    <button
                      type="submit"
                      disabled={nothingTyped}
                      className="text-sm font-semibold text-white bg-[#8fae4e] rounded px-5 py-3 hover:bg-[#7a9843] disabled:opacity-50 transition-colors"
                    >
                      答え合わせ
                    </button>
                  </ActionBar>
                )}
              </form>

              {graded && (
                <div role="status" className="space-y-3 text-sm leading-relaxed">
                  <p className={`font-semibold ${isAllCorrect(graded) ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>
                    {isAllCorrect(graded)
                      ? "✓ 全部書き取れました"
                      : `${graded.totalWords} 語のうち ${graded.correctWords} 語を書き取れました`}
                  </p>
                  <section className="rounded border border-slate-200 bg-white p-4 space-y-2">
                    <p className="text-xs font-semibold text-slate-500">
                      英文(赤は書き取れなかった語{graded.expected.some((e) => e.skipped) ? "、灰色の点線は採点しない語" : ""})
                    </p>
                    <p className="font-serif text-base">
                      {graded.expected.map((e, i) => (
                        <span
                          key={i}
                          className={
                            e.skipped
                              ? "text-slate-500 underline decoration-dotted"
                              : e.ok
                                ? "text-slate-900"
                                : "rounded bg-[#fbeceb] px-0.5 font-semibold text-[#c0392b]"
                          }
                        >
                          {e.token.display}{" "}
                        </span>
                      ))}
                    </p>
                    <p className="border-t border-slate-100 pt-2 text-xs font-semibold text-slate-500">あなたの答え(取り消し線は合わなかった語)</p>
                    <p className="font-serif text-base">
                      {graded.typed.map((t, i) => (
                        <span key={i} className={t.skipped ? "text-slate-500" : t.ok ? "text-slate-700" : "text-slate-400 line-through"}>
                          {t.token.display}{" "}
                        </span>
                      ))}
                    </p>
                    {sentence.ja && (
                      <>
                        <p className="border-t border-slate-100 pt-2 text-xs font-semibold text-slate-500">日本語訳</p>
                        <p className="text-sm text-slate-700">{sentence.ja}</p>
                      </>
                    )}
                  </section>
                  {setDone && <SetSummary results={setResults} />}
                  <ActionBar>
                    <NextButton onClick={next} buttonRef={nextButtonRef}>
                      {setDone ? "次のセット" : "次の文"}
                    </NextButton>
                    <EndButton onClick={session.end} />
                  </ActionBar>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** セットの終わりのまとめ。全部書き取れた文の数と、語の割合 */
function SetSummary({ results }: { results: Graded[] }) {
  const perfect = results.filter(isAllCorrect).length;
  const words = results.reduce((n, r) => n + r.totalWords, 0);
  const correct = results.reduce((n, r) => n + r.correctWords, 0);
  const rate = words === 0 ? 0 : Math.round((correct / words) * 100);
  return (
    <p className="rounded border border-[#6a8a3e] bg-[#f2f7ea] px-4 py-3 text-slate-800">
      このセットは {results.length} 文中 {perfect} 文を全部書き取れました(語の正答率 {rate}%)。
    </p>
  );
}

/** 最近(直近100文)聞き取れなかった語 */
function MissedWords({ missed }: { missed: { word: string; count: number }[] }) {
  if (missed.length === 0) return null;
  return (
    <section className="rounded border border-slate-200 p-4">
      <h2 className="mb-2 text-xs font-semibold text-slate-500">最近聞き取れなかった語(直近100文)</h2>
      <ul className="flex flex-wrap gap-2">
        {missed.map((m) => (
          <li key={m.word} className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-serif text-slate-800">
            {m.word}
            <span className="ml-1 font-sans text-xs text-slate-500">×{m.count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
