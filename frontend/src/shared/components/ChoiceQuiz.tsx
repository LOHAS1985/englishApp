import { useState, useEffect, useRef } from "react";
import Otter from "./Otter";
import { otterMoodFor } from "../otterMood";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { registerReadingWord, type GrammarQuestion, type GrammarAnswerResult } from "../../api/client";
import { bookPath, chapterOf } from "../../content/grammarBook/chapterOf";
import { bookReturnState } from "../../features/grammarBook/bookReturn";
import { writtenChapterId } from "../../features/grammarBook/loadChapter";
import { LETTERS, shuffle } from "../shuffle";
import WordCapture from "../../features/wordbook/WordCapture";
import { idiomPhraseOf, useIdiomMatch } from "../../features/dictionary/useIdiomMatch";
import { toHeadword } from "../../features/wordbook/wordbookRules";
import { useQuizKeys, type QuizKeyActions } from "../quizKeys";
import { addToTally, EMPTY_TALLY, type Tally } from "../sessionTally";
import { AnswerTimer, CHOICE_SECONDS_LIMIT } from "../answerTimer";
import Header from "./Header";
import QuestionNumber from "./QuestionNumber";
import NextButton from "./NextButton";
import SessionSummary from "./SessionSummary";
import EndButton from "./EndButton";
import { useSessionXp } from "../useSessionXp";
import { messageOf } from "../errorMessage";
import { clearQuizSnapshot, loadQuizSnapshot, saveQuizSnapshot } from "../quizResume";
import ActionBar from "./ActionBar";
import { useAutoNext } from "../autoNext";
import { scrollToQuestionTop } from "../scroll";

/** 画面に表示する選択肢。表示用の記号(label)と、採点に送る元の記号(original) */
interface DisplayChoice {
  label: string;
  text: string;
  original: string;
}

/** 正解の位置を覚えてしまわないよう、選択肢を毎回並べ替えて A〜D を振り直す */
function toDisplayChoices(question: GrammarQuestion): DisplayChoice[] {
  return shuffle(question.choices).map((c, i) => ({
    label: LETTERS[i],
    text: c.text,
    original: c.label,
  }));
}

interface ChoiceQuizProps {
  /** exclude: 画面に表示中の問題の ID(先読みで同じ問題を選ばせない)。難易度はホームで選んだもの(呼び出し側が渡す) */
  fetchQuestion: (exclude?: string | null) => Promise<GrammarQuestion>;
  submitAnswer: (
    questionId: string,
    selectedChoice: string,
    durationSeconds: number,
  ) => Promise<GrammarAnswerResult>;
  /** 解答後に、正解の語を単語帳へ追加するボタンを出す(語彙の問題。正解が英単語か5語までの語句のときだけ) */
  wordbookAdd?: boolean;
  /** 解答後に、文法の教科書の該当する節へのリンクを出す(文法の問題。語彙の point は品詞なので出さない) */
  bookLink?: boolean;
  /** 教科書の画面に出す、この問題へ戻るリンクの文言(bookLink のときだけ使う) */
  returnLabel?: string;
}

/** 短文の空所に4択で答える問題(文法・語彙)の共通画面。問題文と選択肢だけを表示する */
export default function ChoiceQuiz({
  fetchQuestion,
  submitAnswer,
  wordbookAdd = false,
  bookLink = false,
  returnLabel = "問題に戻る",
}: ChoiceQuizProps) {
  const navigate = useNavigate();
  const location = useLocation();
  /** 教科書から戻ったときに続きから出すための識別(画面の種類+?review・?level) */
  const resumeKey = `${location.pathname}${location.search}`;

  const [question, setQuestion] = useState<GrammarQuestion | null>(null);
  const [choices, setChoices] = useState<DisplayChoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<GrammarAnswerResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** 出題できなかったときの文言(復習モードで「今日の復習はすべて終わりました」など) */
  const [error, setError] = useState("");
  /** この画面で何問目か */
  const [count, setCount] = useState(1);
  /** 表示中の問題の解答時間。出題のたびに作り直し、解答したときに秒数を受け取る(学習時間の記録用) */
  const timerRef = useRef<AnswerTimer | null>(null);
  /** 今回の練習の集計と、終了後のまとめの表示 */
  const [tally, setTally] = useState<Tally>(EMPTY_TALLY);
  const [finished, setFinished] = useState(false);
  const { gain: xpGain, measure: measureXp } = useSessionXp();
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  /** 正解した採点の結果(自動で次へ進む設定のとき使う。教科書から戻って復元した結果では進まない) */
  const [solved, setSolved] = useState<GrammarAnswerResult | null>(null);
  /** 単語帳へ追加した結果の表示(問題ごと) */
  const [wordbookNote, setWordbookNote] = useState<{ questionId: string; text: string; done: boolean } | null>(null);
  const [addingWord, setAddingWord] = useState(false);

  // 解答したら次の問題を先読みしておき、「次の問題」を押したら待たずに表示する。
  // 解答の前に選ぶと、いま解く問題の正誤が出題(難易度の目標・間違えた問題の出し直し)に反映されない
  const prefetchRef = useRef<Promise<GrammarQuestion | null> | null>(null);

  /** 問題を表示した時点から解答時間を数え直す(前の問題の計測は止める) */
  const startTimer = () => {
    timerRef.current?.stop();
    timerRef.current = new AnswerTimer({ limitSeconds: CHOICE_SECONDS_LIMIT });
  };

  // 画面を離れるときに計測を止める(タブの表示状態を見る監視を外すため)
  useEffect(() => () => {
    timerRef.current?.stop();
  }, []);

  const showQuestion = (data: GrammarQuestion) => {
    setQuestion(data);
    setChoices(toDisplayChoices(data));
    startTimer();
    prefetchRef.current = null;
  };

  const loadQuestion = async () => {
    clearQuizSnapshot();
    scrollToQuestionTop();
    setSolved(null);
    setLoading(true);
    setQuestion(null);
    setResult(null);
    setSelected(null);
    try {
      const prefetched = prefetchRef.current ? await prefetchRef.current : null;
      prefetchRef.current = null;
      showQuestion(prefetched ?? (await fetchQuestion(question?.id)));
      setCount((c) => c + 1);
    } catch (e) {
      setError(messageOf(e, "出題に失敗しました"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      setResult(null);
      setSelected(null);
      // 教科書を見に行って戻ってきたときは、新しい問題を出さず、同じ問題(解答済みなら結果つき)から続ける
      const saved = bookLink ? loadQuizSnapshot(resumeKey) : null;
      if (saved) {
        // 教科書のページで下まで読んでいても、戻ったら問題の先頭から見せる
        scrollToQuestionTop();
        setCount(saved.count);
        setTally(saved.tally);
        setQuestion(saved.question);
        setChoices(saved.choices);
        setSelected(saved.selected);
        setResult(saved.result);
        if (saved.result) {
          prefetchRef.current = fetchQuestion(saved.question.id).catch(() => null);
        } else {
          startTimer();
        }
        setLoading(false);
        return;
      }
      try {
        const data = await fetchQuestion();
        if (!cancelled) {
          setCount(1);
          setQuestion(data);
          setChoices(toDisplayChoices(data));
          startTimer();
          prefetchRef.current = null;
        }
      } catch (e) {
        if (!cancelled) setError(messageOf(e, "出題に失敗しました"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  // resumeKey・bookLink は画面を開いた時点の値で足りる(問題の取り直しは fetchQuestion の変更だけで行う)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchQuestion]);

  const handleSelect = async (choice: DisplayChoice) => {
    if (!question || result) return;
    setSelected(choice.label);
    setSubmitting(true);
    try {
      const seconds = timerRef.current?.stop() ?? 0;
      const data = await submitAnswer(question.id, choice.original, seconds);
      setResult(data);
      if (data.correct) setSolved(data);
      prefetchRef.current = fetchQuestion(question.id).catch(() => null);
      setTally((t) => addToTally(t, { total: 1, correct: data.correct ? 1 : 0, seconds }));
    } catch {
      alert("採点に失敗しました");
    } finally {
      setSubmitting(false);
    }
  };

  // 正解は元の記号で返るので、画面上の記号に読み替える
  const correctLabel = result
    ? choices.find((c) => c.original === result.correctChoice)?.label
    : undefined;

  // 正解の語(英単語か5語までの語句のときだけ単語帳に追加できる。空所を正解で埋めた文を例文にする)
  const correctText = result ? choices.find((c) => c.original === result.correctChoice)?.text.trim() : undefined;
  const addableWord = wordbookAdd && correctText && toHeadword(correctText) === correctText ? correctText : null;
  const addableIdiom = useIdiomMatch(addableWord ?? "");
  const noteForThisQuestion = wordbookNote && question && wordbookNote.questionId === question.id ? wordbookNote : null;

  const addToWordbook = async () => {
    if (!question || !addableWord) return;
    setAddingWord(true);
    try {
      // イディオムの一覧にある語句は、単語帳に入れない
      const phrase = await idiomPhraseOf(addableWord);
      if (phrase) {
        setWordbookNote({ questionId: question.id, text: `「${phrase}」はすでにイディオムにあります`, done: true });
        return;
      }
      const sentence = question.sentence.replace(/-{3,}|_{3,}/, addableWord);
      const added = await registerReadingWord(addableWord.toLowerCase(), sentence);
      setWordbookNote({
        questionId: question.id,
        text: added.added
          ? `「${added.word.word}」を単語帳に追加しました(訳は毎日7時に調べます)`
          : `「${added.word.word}」はすでに単語帳にあります`,
        done: true,
      });
    } catch (e) {
      setWordbookNote({
        questionId: question.id,
        text: messageOf(e, "追加に失敗しました"),
        done: false,
      });
    } finally {
      setAddingWord(false);
    }
  };

  const handleFinish = () => {
    clearQuizSnapshot();
    navigate("/");
  };

  // 1問も解いていなければまとめは出さずにホームへ戻る
  const handleEnd = () => {
    if (tally.answered === 0) return handleFinish();
    setFinished(true);
    void measureXp();
  };

  const handleContinue = () => {
    setFinished(false);
    setSolved(null);
    if (result) void loadQuestion();
  };

  // 解答したら「次の問題」にフォーカスを移す(読み上げでも結果の次の操作が分かる)。画面は動かさない
  useEffect(() => {
    if (result) nextButtonRef.current?.focus({ preventScroll: true });
  }, [result]);

  useAutoNext(finished ? null : solved, () => void loadQuestion());

  // キーボード: 1〜4 / A〜D で選択、Enter で次の問題。解答後は E で終了、W で単語帳に追加
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onChoice: (index) => {
        if (result || index >= choices.length) return;
        void handleSelect(choices[index]);
      },
      onEnter: () => {
        if (result) void loadQuestion();
      },
      onEnd: result ? handleEnd : undefined,
      onAddWord:
        result && addableWord && !addingWord && !noteForThisQuestion?.done ? () => void addToWordbook() : undefined,
    };
  });
  useQuizKeys(!loading && !finished && !!question && !submitting, keyActions);

  // 文法の問題は、解いている途中の状態を保存しておく。教科書(リンクやメニュー)へ移って戻っても、同じ問題から続けられる。
  // 次の問題へ進む・終了する・ホームを開くと消える
  useEffect(() => {
    if (!bookLink || !question || loading || finished) return;
    saveQuizSnapshot({ key: resumeKey, question, choices, count, tally, selected, result, savedAt: Date.now() });
  }, [bookLink, resumeKey, question, choices, count, tally, selected, result, loading, finished]);

  const bookChapter = bookLink && question ? writtenChapterId(chapterOf(question.point)) : null;

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[40rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8">
          <div className="mb-4">
            <button onClick={handleFinish} className="text-sm text-[#2463a8] hover:underline">
              ← ホームへ戻る
            </button>
          </div>
          {loading && <p className="text-sm text-slate-400">出題中…</p>}
          {!loading && error && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <Otter size={72} mood={otterMoodFor(error)} className="shrink-0" />
                <p className="text-sm text-slate-700">{error}</p>
              </div>
              <button
                onClick={handleFinish}
                className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
              >
                ホームに戻る
              </button>
            </div>
          )}

          {finished && (
            <SessionSummary
              tally={tally}
              xp={xpGain}
              onContinue={handleContinue}
              onHome={handleFinish}
            />
          )}

          {!loading && !finished && question && (
            <WordCapture>
            <div>
              <QuestionNumber n={count} difficulty={question.difficulty} />
              <p className="font-serif text-lg text-slate-900 leading-relaxed mb-6">
                {question.sentence}
              </p>

              <div className="space-y-2" role="group" aria-label="選択肢">
                {choices.map((choice) => {
                  const isSelected = selected === choice.label;
                  const isCorrectChoice = correctLabel === choice.label;

                  let style = "border-slate-200 hover:border-[#8fae4e]";
                  if (result) {
                    if (isCorrectChoice) {
                      style = "border-[#8fae4e] bg-[#f2f7ea]";
                    } else if (isSelected && !isCorrectChoice) {
                      style = "border-[#c0392b] bg-[#fbeceb]";
                    } else {
                      style = "border-slate-200 opacity-60";
                    }
                  }

                  return (
                    <button
                      key={choice.label}
                      onClick={() => handleSelect(choice)}
                      disabled={!!result || submitting}
                      aria-pressed={isSelected}
                      className={`w-full text-left border rounded px-4 py-3 text-sm transition-colors ${style}`}
                    >
                      <span className="font-mono font-semibold mr-2">
                        ({choice.label})
                      </span>
                      {choice.text}
                      {/* 正誤を色だけで伝えないよう、文字でも示す */}
                      {result && isCorrectChoice && (
                        <span className="ml-2 text-xs font-semibold text-[#6a8a3e]">✓ 正解</span>
                      )}
                      {result && isSelected && !isCorrectChoice && (
                        <span className="ml-2 text-xs font-semibold text-[#c0392b]">✕ あなたの選択</span>
                      )}
                    </button>
                  );
                })}
              </div>


              {result && (
                <div className="mt-6 border border-slate-200 rounded-md p-5" role="status" aria-live="polite">
                  <p
                    className={`text-sm font-semibold mb-3 ${
                      result.correct ? "text-[#6a8a3e]" : "text-[#c0392b]"
                    }`}
                  >
                    {result.correct
                      ? "正解です"
                      : `不正解です(正解: ${correctLabel})`}
                  </p>
                  <p className="text-sm text-slate-600 leading-relaxed mb-3">
                    {result.explanation}
                  </p>
                  <p className="text-sm text-slate-500 leading-relaxed border-t border-slate-100 pt-3">
                    {result.translation}
                  </p>

                  {bookChapter && (
                    <p className="mt-3 text-sm">
                      <Link
                        to={bookPath(bookChapter, question.point)}
                        state={bookReturnState(resumeKey, returnLabel)}
                        className="text-[#2463a8] hover:underline">
                        この項目の解説を読む →
                      </Link>
                    </p>
                  )}

                  {addableWord && (
                    <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                      <button
                        type="button"
                        onClick={addToWordbook}
                        disabled={addingWord || noteForThisQuestion?.done === true}
                        className="text-[#2463a8] border border-slate-300 rounded px-3 py-1.5 hover:bg-slate-100 disabled:opacity-50"
                      >
                        {addableIdiom ? "イディオムに追加" : "単語帳に追加"}「{addableWord}」
                        <span aria-hidden="true" className="hidden sm:inline ml-2 text-xs text-slate-400">W</span>
                      </button>
                      {noteForThisQuestion && <span className="text-slate-600">{noteForThisQuestion.text}</span>}
                    </div>
                  )}

                </div>
              )}

              {result && (
                <ActionBar>
                  <NextButton buttonRef={nextButtonRef} onClick={loadQuestion} />
                  <EndButton onClick={handleEnd} />
                </ActionBar>
              )}
            </div>
            </WordCapture>
          )}
        </div>
      </div>
    </div>
  );
}
