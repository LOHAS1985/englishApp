import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  fetchShadowingFeedback,
  loadDictationSets,
  recordShadowing,
  shadowingAttempts,
  type DictationSet,
  type ShadowingFeedback,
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
import { DICTATION_GROUPS, grade, pickSet, type DictationGroupKey, type Graded } from "../dictation/dictationGrade";
import { useSegmentAudio } from "../dictation/useSegmentAudio";
import { pregeneratedAudioUrl } from "../listening/audioUrl";
import { recordingToWavBase64 } from "../speaking/audioWav";
import Recorder from "../speaking/Recorder";
import { getRecognitionConstructor } from "../speaking/speechRecognition";
import { feedbackLabel, isPassed, maxRecordSeconds, PASS_RATE } from "./shadowingRules";

const SEEN_SCOPE = "shadowing";
/** ゆっくり聞くときの速さ */
const SLOW_RATE = 0.75;

type AiState = { status: "idle" } | { status: "loading" } | { status: "done"; feedback: ShadowingFeedback } | { status: "failed"; message: string };

/**
 * シャドーイング。リスニング問題の音声を1文ずつ聞き、原音のあとについて声に出して録音する。
 * 言えた語はブラウザの音声認識で判定し(無料・すぐ出る)、発音・リズムは録音を AI に聞かせて確かめられる(参考値)。
 * TOEIC Part 3・4 や英検リスニングの聞き取りと、英検二次の音読・発話に効く。
 */
export default function Shadowing() {
  const navigate = useNavigate();
  const session = useQuizSession("/");
  const [sets, setSets] = useState<DictationSet[] | null>(null);
  const [group, setGroup] = useState<DictationGroupKey>("toeic");
  const [set, setSet] = useState<DictationSet | null>(null);
  const [index, setIndex] = useState(0);
  const [plays, setPlays] = useState(0);
  const [slow, setSlow] = useState(false);
  const [hideText, setHideText] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [audio, setAudio] = useState<Blob | null>(null);
  const [result, setResult] = useState<Graded | null>(null);
  const [ai, setAi] = useState<AiState>({ status: "idle" });
  /** このセットで言えた文の数(セットの終わりのまとめ用) */
  const [setResults, setSetResults] = useState<Graded[]>([]);
  const [error, setError] = useState("");
  const timerRef = useRef<AnswerTimer | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const { play } = useSegmentAudio();
  const canRecognize = getRecognitionConstructor() !== null;

  const sentence = set?.sentences[index] ?? null;
  const setDone = !!set && index === set.sentences.length - 1;

  useEffect(
    () => () => {
      timerRef.current?.stop();
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    loadDictationSets("shadowing")
      .then((list) => !cancelled && setSets(list))
      .catch((e) => !cancelled && setError(messageOf(e, "シャドーイングの問題を読み込めませんでした")));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (result) nextButtonRef.current?.focus({ preventScroll: true });
  }, [result]);

  /** 文を出して1回再生する(ボタンを押した処理の中で呼ぶ) */
  const startSentence = (s: DictationSet, i: number) => {
    timerRef.current?.stop();
    timerRef.current = new AnswerTimer({ limitSeconds: CHOICE_SECONDS_LIMIT });
    setTranscript("");
    setAudio(null);
    setResult(null);
    setAi({ status: "idle" });
    const target = s.sentences[i];
    play(pregeneratedAudioUrl(s.setId), target.start, target.end, slow ? SLOW_RATE : 1, target.text);
    setPlays(1);
  };

  const startSet = (g: DictationGroupKey = group) => {
    if (!sets) return;
    const next = pickSet(sets, g, seenIn(SEEN_SCOPE), Math.random, shadowingAttempts());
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
  };

  /** 録音を止めたあと、音声認識の文字起こしで言えた語を判定して記録する */
  const showResult = () => {
    if (!set || !sentence || result || !transcript.trim()) return;
    const g = grade(sentence.text, transcript);
    const seconds = timerRef.current?.stop() ?? 0;
    recordShadowing(set.setId, index, transcript.trim(), plays, seconds, isPassed(g));
    session.record(isPassed(g), seconds);
    setResult(g);
    setSetResults((r) => [...r, g]);
  };

  const askAi = () => {
    if (!set || !audio || ai.status === "loading") return;
    setAi({ status: "loading" });
    recordingToWavBase64(audio)
      .then((wav) => fetchShadowingFeedback(set.setId, index, wav))
      .then((feedback) => setAi({ status: "done", feedback }))
      .catch((e: unknown) => setAi({ status: "failed", message: messageOf(e, "AI に聞いてもらえませんでした。もう一度お試しください。") }));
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

  // 「言えた」判定なら自動で次の文へ(設定がオンのとき)
  useAutoNext(!session.finished && result && isPassed(result) ? result : null, next);

  // キーボード: 始める前は数字で形式。P で聞き直し、R で録音、Enter で結果を見る・次の文、E で終了
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = set
      ? {
          onPlay: playSentence,
          onEnter: () => {
            if (result) next();
            else if (audio && canRecognize) showResult();
          },
          onEnd: result ? session.end : undefined,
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
          <h1 className="font-sans text-xl font-bold text-slate-900 mb-4">シャドーイング</h1>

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
                リスニング問題の音声を1文ずつ聞き、原音のあとについて声に出して録音します。言えた語は音声認識で判定し、発音やリズムは録音を AI に聞いてもらって確かめられます。
              </p>
              <ul className="list-disc space-y-1 pl-5 text-slate-600">
                <li>イヤホンをつけて練習してください(スピーカーの音が録音に入ると、判定がずれます)。</li>
                <li>慣れるまでは「ゆっくり」で聞き、英文を見ながら言ってみましょう。慣れたら英文を隠します。</li>
                {!canRecognize && <li className="text-[#c0392b]">このブラウザは音声認識に対応していないため、語の判定はできません(AI に聞いてもらうことはできます)。</li>}
              </ul>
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
            </div>
          )}

          {!session.finished && set && sentence && !error && (
            <div>
              <p className="mb-3 text-xs text-slate-500">
                {TYPE_LABELS[set.type] ?? set.type}
                {set.title ? `・${set.title}` : ""} ／ {index + 1} / {set.sentences.length} 文目
              </p>

              <p className="mb-4 rounded border border-slate-200 bg-slate-50 px-4 py-3 font-serif text-base leading-relaxed text-slate-900">
                {hideText && !result ? (
                  <span className="text-slate-400">(英文は隠しています。聞こえた通りに言ってみましょう)</span>
                ) : result ? (
                  result.expected.map((e, i) => (
                    <span key={i} className={e.ok ? "" : "rounded bg-[#fbeceb] px-0.5 font-semibold text-[#c0392b]"}>
                      {e.token.display}{" "}
                    </span>
                  ))
                ) : (
                  sentence.text
                )}
              </p>

              <div className="flex flex-wrap items-center gap-3 mb-4">
                <button
                  type="button"
                  onClick={playSentence}
                  className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
                >
                  ▶ もう一度聞く
                </button>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} />
                  ゆっくり(0.75倍)
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={hideText} onChange={(e) => setHideText(e.target.checked)} />
                  英文を隠す
                </label>
                <span className="text-xs text-slate-500">再生 {plays} 回</span>
              </div>

              {!result && (
                <div className="mb-4 space-y-3">
                  <p className="text-xs text-slate-500">聞いたら録音を始めて、原音のあとについて言い、終わったら止めます。</p>
                  <Recorder
                    hotkey
                    key={`${set.setId}-${index}`}
                    maxSeconds={maxRecordSeconds(sentence)}
                    onTranscript={setTranscript}
                    onRecorded={setAudio}
                  />
                </div>
              )}

              {audio && (
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  {!result && canRecognize && (
                    <button
                      type="button"
                      onClick={showResult}
                      disabled={!transcript.trim()}
                      className="text-sm font-semibold text-white bg-[#8fae4e] rounded px-5 py-3 hover:bg-[#7a9843] disabled:opacity-50 transition-colors"
                    >
                      結果を見る
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={askAi}
                    disabled={ai.status === "loading"}
                    className="text-sm font-semibold text-[#2463a8] border border-[#2463a8] rounded px-5 py-3 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                  >
                    {ai.status === "loading" ? "AI が聞いています…" : "AI に発音を聞いてもらう"}
                  </button>
                  {!result && canRecognize && !transcript.trim() && (
                    <p className="w-full text-xs text-slate-500">音声を認識できていません。もう一度録音するか、AI に聞いてもらってください。</p>
                  )}
                </div>
              )}

              {ai.status === "failed" && (
                <p role="alert" className="mb-4 text-sm text-[#c0392b]">
                  {ai.message}
                </p>
              )}
              {ai.status === "done" && <AiFeedback feedback={ai.feedback} />}

              {result && (
                <div role="status" className="mb-4 space-y-3 text-sm leading-relaxed">
                  <p className={`font-semibold ${isPassed(result) ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>
                    {result.totalWords} 語のうち {result.correctWords} 語を言えました
                    {isPassed(result) ? "(言えた判定)" : `(${Math.round(PASS_RATE * 100)}% 以上で言えた判定。赤い語をもう一度聞いて、言い直してみましょう)`}
                  </p>
                  <p className="text-xs text-slate-500">
                    音声認識の判定なので、発音が合っていても外れることがあります。発音の確認には、AI に聞いてもらってください。
                  </p>
                  {setDone && <SetSummary results={setResults} />}
                </div>
              )}

              <ActionBar>
                {result ? (
                  <NextButton onClick={next} buttonRef={nextButtonRef}>
                    {setDone ? "次のセット" : "次の文"}
                  </NextButton>
                ) : (
                  <button type="button" onClick={next} className="text-sm text-[#2463a8] hover:underline">
                    {setDone ? "次のセットへ" : "この文は飛ばす"}
                  </button>
                )}
                <EndButton onClick={session.end} />
              </ActionBar>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** AI のフィードバック(参考値) */
function AiFeedback({ feedback }: { feedback: ShadowingFeedback }) {
  return (
    <section className="mb-4 space-y-2 rounded border border-slate-200 p-4 text-sm leading-relaxed">
      <p className="font-semibold text-slate-900">
        AI の目安: {feedback.score} / 4 ・ {feedbackLabel(feedback.score)}
      </p>
      {feedback.unclearWords.length > 0 && (
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">聞き取りにくかった語</span>
          {feedback.unclearWords.map((w) => (
            <span key={w} className="rounded bg-[#fbeceb] px-1.5 py-0.5 font-serif font-semibold text-[#c0392b]">
              {w}
            </span>
          ))}
        </p>
      )}
      <p className="text-slate-700">{feedback.feedback}</p>
      {feedback.tip && <p className="text-slate-700">次に試すこと: {feedback.tip}</p>}
      <p className="text-xs text-slate-500">AI の判定は参考値です。実際の試験官や話者の聞こえ方とは違うことがあります。</p>
    </section>
  );
}

/** セットの終わりのまとめ */
function SetSummary({ results }: { results: Graded[] }) {
  const passed = results.filter(isPassed).length;
  const words = results.reduce((n, r) => n + r.totalWords, 0);
  const correct = results.reduce((n, r) => n + r.correctWords, 0);
  const rate = words === 0 ? 0 : Math.round((correct / words) * 100);
  return (
    <p className="rounded border border-[#6a8a3e] bg-[#f2f7ea] px-4 py-3 text-slate-800">
      このセットは {results.length} 文を言い、{passed} 文が言えた判定でした(語の一致 {rate}%)。
    </p>
  );
}
