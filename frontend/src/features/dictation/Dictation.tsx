import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  dictationAttempts,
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
  grade,
  isAllCorrect,
  joinBlanks,
  missedWords,
  pickSet,
  slots as slotsOf,
  type Graded,
} from "./dictationGrade";
import { useSegmentAudio } from "./useSegmentAudio";

const SEEN_SCOPE = "dictation";
/** 遅く聞くときの速さ */
const SLOW_RATE = 0.75;

/**
 * ディクテーション。リスニング問題の音声を1文ずつ聞き、英文の語の数だけ並んだ空欄を埋める。
 * 答え合わせでは正解の語を見せず、違う空欄だけを全部合うまで解き直す(記録と正答率は1回目の結果)。
 * 空欄ごとに比べて、聞き取れなかった語・違う語を見せる(TOEIC Part 3・4、英検リスニングの細部の聞き取り)。
 */
export default function Dictation() {
  const navigate = useNavigate();
  const session = useQuizSession("/");
  const [sets, setSets] = useState<DictationSet[] | null>(null);
  const [set, setSet] = useState<DictationSet | null>(null);
  const [index, setIndex] = useState(0);
  /** 空欄に入れた語。英文の語の枠(slots)と同じ並び */
  const [values, setValues] = useState<string[]>([]);
  const [plays, setPlays] = useState(0);
  const [slow, setSlow] = useState(false);
  /** 1回目の答え合わせの結果。記録・正答率・聞き取れなかった語はこれで数える */
  const [first, setFirst] = useState<Graded | null>(null);
  /** 直近の答え合わせ。枠ごとの正誤と、そのとき入っていた語 */
  const [check, setCheck] = useState<{ ok: boolean[]; values: string[] } | null>(null);
  /** 正解を表示したか(全部合った・「答えを見る」を押した) */
  const [shown, setShown] = useState(false);
  /** このセットで解いた文の結果(セットの終わりのまとめ用) */
  const [setResults, setSetResults] = useState<Graded[]>([]);
  const [missed, setMissed] = useState<{ word: string; count: number }[]>([]);
  const [error, setError] = useState("");
  const timerRef = useRef<AnswerTimer | null>(null);
  /** 空欄の入力欄(枠の番号ごと) */
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  /** 最後に書いていた空欄(聞き直した後に戻る) */
  const lastBlankRef = useRef<number | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const { play } = useSegmentAudio();

  const sentence = set?.sentences[index] ?? null;
  /** 英文の語の枠。採点しない語は最初から表示し、ほかは空欄にする */
  const slots = set && sentence ? slotsOf(sentence.text, set.names) : [];
  /** これから書く空欄。答え合わせで合った空欄は固定して、書き直さない */
  const blanks = slots.flatMap((s, i) => (s.skipped || check?.ok[i] ? [] : [i]));
  /** 直近の答え合わせで違っていて、まだ書き直していない空欄 */
  const isWrong = (i: number) => !!check && !check.ok[i] && (values[i] ?? "") === (check.values[i] ?? "");
  const graded = shown ? first : null;
  const nothingTyped = blanks.length > 0 && blanks.every((i) => !values[i]?.trim());
  const setDone = !!set && !!graded && index === set.sentences.length - 1;

  useEffect(
    () => () => {
      timerRef.current?.stop();
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    loadDictationSets("dictation")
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
    setValues([]);
    lastBlankRef.current = null;
    setFirst(null);
    setCheck(null);
    setShown(false);
    play(pregeneratedAudioUrl(s.setId), target.start, target.end, slow ? SLOW_RATE : 1, target.text);
    setPlays(1);
  };

  const startSet = () => {
    if (!sets) return;
    const next = pickSet(sets, "all", seenIn(SEEN_SCOPE), Math.random, dictationAttempts());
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

  /** 空欄に移り、カーソルを末尾に置く。違っていた語は、打てばそのまま置き換わるように全体を選ぶ */
  const focusBlank = (i: number | undefined) => {
    const input = i === undefined ? null : inputRefs.current[i];
    if (i === undefined || !input) return;
    input.focus();
    input.setSelectionRange(isWrong(i) ? 0 : input.value.length, input.value.length);
  };

  const playSentence = () => {
    if (!set || !sentence) return;
    play(pregeneratedAudioUrl(set.setId), sentence.start, sentence.end, slow ? SLOW_RATE : 1, sentence.text);
    setPlays((n) => n + 1);
    const last = lastBlankRef.current;
    if (!graded) focusBlank(last !== null && blanks.includes(last) ? last : blanks[0]);
  };

  /**
   * 空欄の入力。空白とハイフンは語の区切りなので、次の空欄へ移る(まとめて貼り付けた語は順に入れる)。
   * スマホのキーボードはキーの種類が取れないので、キーではなく入った文字で見分ける。
   */
  const onBlankChange = (i: number, raw: string, composing: boolean) => {
    const parts = composing ? [raw] : raw.split(/[\s-]+/);
    const words = parts.filter(Boolean);
    const at = blanks.indexOf(i);
    setValues((current) => {
      const filled = [...current];
      filled[i] = parts.length === 1 ? raw : (words[0] ?? "");
      words.slice(1).forEach((word, n) => {
        const target = blanks[at + 1 + n];
        if (target !== undefined) filled[target] = word;
      });
      return filled;
    });
    if (parts.length > 1) focusBlank(blanks[Math.min(at + parts.length - 1, blanks.length - 1)]);
  };

  /**
   * 空欄のキー操作(空白で次の空欄へ移るのは onBlankChange)。
   * - Tab: フォーカスを動かさずにもう一度聞く(タイピングの手を止めないため)。Shift+Tab は今までどおり前へ戻る
   * - Enter: 答え合わせ(日本語入力の変換を確定する Enter は除く)。Ctrl(⌘)+Enter の「答えを見る」は form で受ける
   * - 空の空欄で Backspace、先頭で ←: 前の空欄へ。末尾で →: 次の空欄へ
   */
  const onBlankKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || graded) return;
    if (e.key === "Enter") {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (!e.repeat) submit();
      return;
    }
    if (e.shiftKey) return;
    const { selectionStart, selectionEnd, value } = e.currentTarget;
    const at = blanks.indexOf(i);
    const previous =
      (e.key === "Backspace" && value === "") || (e.key === "ArrowLeft" && selectionStart === 0 && selectionEnd === 0);
    const next = e.key === "ArrowRight" && selectionStart === value.length;
    if (e.key === "Tab") {
      e.preventDefault();
      playSentence();
    } else if (previous && at > 0) {
      e.preventDefault();
      focusBlank(blanks[at - 1]);
    } else if (next && at < blanks.length - 1) {
      e.preventDefault();
      focusBlank(blanks[at + 1]);
    }
  };

  // 文が出たら最初の空欄に、答え合わせをしたら「次の文」にフォーカスを移す(キーボードだけで続けられる)
  useEffect(() => {
    if (graded) {
      nextButtonRef.current?.focus({ preventScroll: true });
    } else if (set) {
      focusBlank(blanks[0]);
    }
    // blanks と focusBlank は毎回作り直すので、依存に入れない(文が変わったときだけ移す)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graded, set, index]);

  // 違う空欄が残ったら、その最初に移る(キーボードだけで解き直せる)
  useEffect(() => {
    if (check && !shown) focusBlank(blanks[0]);
    // blanks と focusBlank は毎回作り直すので、依存に入れない(答え合わせをしたときだけ移す)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!set || !sentence || shown || (!first && nothingTyped)) return;
    const typed = joinBlanks(slots, values);
    const g = grade(sentence.text, typed, set.names);
    if (!first) {
      const seconds = timerRef.current?.stop() ?? 0;
      recordDictation(set.setId, index, typed, plays, seconds, isAllCorrect(g));
      session.record(isAllCorrect(g), seconds);
      setFirst(g);
      setSetResults((r) => [...r, g]);
    }
    setCheck({ ok: g.expected.map((e) => e.ok), values });
    if (g.correctWords === g.totalWords) setShown(true);
  };

  /** 解き直しをやめて正解を見る(1回目の答え合わせの後だけ) */
  const reveal = () => {
    if (!set || !sentence || !first || shown) return;
    const g = grade(sentence.text, joinBlanks(slots, values), set.names);
    setCheck({ ok: g.expected.map((e) => e.ok), values });
    setShown(true);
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
      : { onEnter: startSet };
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
                リスニング問題の音声を1文ずつ聞き、聞こえた語を空欄に入れます。大文字・小文字と句読点、数字の書き方(twelve と 12)は区別しません。
              </p>
              <button
                type="button"
                onClick={startSet}
                className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
              >
                始める
              </button>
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
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} />
                  ゆっくり(0.75倍)
                </label>
                <span className="text-xs text-slate-500">再生 {plays} 回</span>
              </div>

              <form
                onSubmit={submit}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  reveal();
                }}
                className="mb-4"
              >
                {!graded && (
                  <div role="group" aria-label="聞こえた英文" className="mb-4 flex flex-wrap items-end gap-x-2 gap-y-3 font-serif text-base">
                    {slots.map((slot, i) =>
                      slot.skipped ? (
                        <span key={i} className="leading-8 text-slate-500">
                          {slot.token.display}
                        </span>
                      ) : check?.ok[i] ? (
                        <span key={i} className="min-w-[4.5rem] border-b-2 border-[#6a8a3e] px-1 text-center leading-8 text-[#6a8a3e]">
                          {values[i]}
                        </span>
                      ) : (
                        <input
                          key={`${set.setId}:${index}:${i}`}
                          ref={(el) => {
                            inputRefs.current[i] = el;
                          }}
                          type="text"
                          aria-label={`${i + 1}語目`}
                          aria-invalid={isWrong(i)}
                          value={values[i] ?? ""}
                          onChange={(e) => onBlankChange(i, e.target.value, (e.nativeEvent as InputEvent).isComposing === true)}
                          onKeyDown={(e) => onBlankKeyDown(i, e)}
                          onFocus={() => {
                            lastBlankRef.current = i;
                          }}
                          autoComplete="off"
                          autoCapitalize="off"
                          autoCorrect="off"
                          spellCheck={false}
                          // 幅は語の長さを教えないように同じにし、長い語を書いたときだけ広げる
                          style={{ width: `max(4.5rem, ${(values[i]?.length ?? 0) + 2}ch)` }}
                          className={`h-8 max-w-full border-b-2 bg-transparent px-1 text-center outline-none focus:border-[#2463a8] focus:bg-[#eef4fb] ${
                            isWrong(i) ? "border-[#c0392b] text-[#c0392b]" : "border-slate-300 text-slate-900"
                          }`}
                        />
                      ),
                    )}
                  </div>
                )}
                {!graded && check && (
                  <p role="status" className="sr-only">
                    {blanks.length}語が違います
                  </p>
                )}
                {!graded && (
                  <ActionBar>
                    <button
                      type="submit"
                      disabled={!first && nothingTyped}
                      className="text-sm font-semibold text-white bg-[#8fae4e] rounded px-5 py-3 hover:bg-[#7a9843] disabled:opacity-50 transition-colors"
                    >
                      答え合わせ
                    </button>
                    {first && (
                      <button
                        type="button"
                        onClick={reveal}
                        className="text-sm font-semibold text-slate-800 border border-slate-300 rounded px-5 py-3 hover:bg-slate-50 transition-colors"
                      >
                        答えを見る
                      </button>
                    )}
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
                    <ul aria-label="空欄ごとの結果" className="flex flex-wrap items-start gap-x-2 gap-y-3 font-serif text-base">
                      {graded.expected.map((e, i) => (
                        <li key={i} className="flex flex-col items-center">
                          {e.skipped ? (
                            <span className="leading-8 text-slate-500">{e.token.display}</span>
                          ) : check?.ok[i] ? (
                            // 解き直して合った語は、1回目に違ったことが分かるように下線だけ赤くする
                            <span
                              className={`min-w-[4.5rem] border-b-2 px-1 text-center leading-8 ${
                                e.ok ? "border-[#6a8a3e] text-[#6a8a3e]" : "border-[#c0392b] text-slate-900"
                              }`}
                            >
                              {!e.ok && <span className="sr-only">1回目は違いました: </span>}
                              {values[i]}
                            </span>
                          ) : (
                            <>
                              <span className="min-w-[4.5rem] border-b-2 border-[#c0392b] px-1 text-center leading-8 text-[#c0392b]">
                                <span className="sr-only">あなたの答え: </span>
                                {values[i]?.trim() || "未入力"}
                              </span>
                              <span className="text-sm font-semibold text-slate-900">
                                <span className="sr-only">正しい語: </span>
                                {e.token.display}
                              </span>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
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
