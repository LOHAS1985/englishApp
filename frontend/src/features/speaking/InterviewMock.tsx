import { useEffect, useRef, useState } from "react";
import { useExamLock } from "../dictionary/examLock";
import { useNavigate } from "react-router-dom";
import { fetchSpeakingSet, scoreSpeakingAnswer, type SpeakingScoreResult, type SpeakingSet } from "../../api/client";
import Header from "../../shared/components/Header";
import { messageOf } from "../../shared/errorMessage";
import Recorder from "./Recorder";
import ActionBar from "../../shared/components/ActionBar";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import { recordingToWavBase64 } from "./audioWav";
import { getRecognitionConstructor } from "./speechRecognition";
import {
  NARRATION_SECONDS,
  PASS_PERCENT,
  PREP_SECONDS,
  QUESTION_SECONDS,
  maxOfPart,
  mockTotal,
  partLabel,
  partsOf,
  passedByGuide,
  type PartAnswer,
} from "./interviewRules";

/** 面接委員の質問を読み上げる(本番では面接委員が読む) */
function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

/** intro → prep(カードの準備)→ 数字(parts の何番目のパートか)→ scoring → result */
type Stage = "intro" | "prep" | number | "scoring" | "result";

const EMPTY: PartAnswer = { transcript: "", seconds: undefined, audio: null };

const CRITERIA: { key: "content" | "structure" | "vocabulary" | "grammar"; label: string }[] = [
  { key: "content", label: "内容" },
  { key: "structure", label: "構成" },
  { key: "vocabulary", label: "語彙" },
  { key: "grammar", label: "文法" },
];

/**
 * 英検準1級 二次面接の通し模試。本番の順番と制限時間で、止めずにナレーションと質疑応答を行い、
 * 最後にまとめて AI 採点する(採点は途中では見せない)。録音は採点に添えるだけで、保存しない。
 */
export default function InterviewMock() {
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>("intro");
  useExamLock(stage !== "intro" && stage !== "result");
  const [set, setSet] = useState<SpeakingSet | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, PartAnswer>>({});
  const [results, setResults] = useState<Record<number, SpeakingScoreResult>>({});
  const [scoreErrors, setScoreErrors] = useState<Record<number, string>>({});
  const [prepLeft, setPrepLeft] = useState(PREP_SECONDS);
  const [showQuestion, setShowQuestion] = useState(false);
  const recordingSupported = getRecognitionConstructor() !== null;
  const scoringRef = useRef(false);

  const parts = set ? partsOf(set) : [];
  const answerOf = (part: number) => answers[part] ?? EMPTY;
  const patch = (part: number, next: Partial<PartAnswer>) =>
    setAnswers((prev) => ({ ...prev, [part]: { ...(prev[part] ?? EMPTY), ...next } }));

  const start = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      // 続けて解くときは、前のセットと違うセットを出す
      const data = await fetchSpeakingSet(set?.id);
      setSet(data);
      setAnswers({});
      setResults({});
      setScoreErrors({});
      setPrepLeft(PREP_SECONDS);
      setStage("prep");
    } catch (e) {
      setLoadError(messageOf(e, "問題の取得に失敗しました"));
    } finally {
      setLoading(false);
    }
  };

  // 準備時間のカウントダウン(0 になったら自動でナレーションへ進む)
  useEffect(() => {
    if (stage !== "prep") return;
    if (prepLeft <= 0) {
      setStage(0);
      return;
    }
    const id = window.setTimeout(() => setPrepLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [stage, prepLeft]);

  // 質疑応答に進んだら、面接委員役として質問を読み上げる(質問文は初めは隠す)
  const index = typeof stage === "number" ? stage : -1;
  const currentPart = index >= 0 ? parts[index] : undefined;
  const currentQuestion = set && currentPart && currentPart > 1 ? set.questions.find((q) => q.no === currentPart) : undefined;
  useEffect(() => {
    setShowQuestion(false);
    if (currentQuestion) speak(currentQuestion.question);
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, [currentQuestion]);

  /** 答えたパートを、まだ採点できていないものだけ順に採点する(失敗したパートは「もう一度採点」で取り直す) */
  const scoreAll = async (target: SpeakingSet) => {
    if (scoringRef.current) return;
    scoringRef.current = true;
    setStage("scoring");
    for (const part of partsOf(target)) {
      const a = answers[part];
      if (!a || a.transcript.trim() === "" || results[part]) continue;
      try {
        let wav: string | undefined;
        if (a.audio) {
          try {
            wav = await recordingToWavBase64(a.audio);
          } catch {
            wav = undefined;
          }
        }
        const scored = await scoreSpeakingAnswer(target.id, part, a.transcript, a.seconds, wav);
        setResults((prev) => ({ ...prev, [part]: scored }));
        setScoreErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => Number(k) !== part)));
      } catch (e) {
        setScoreErrors((prev) => ({ ...prev, [part]: messageOf(e, "採点に失敗しました") }));
      }
    }
    scoringRef.current = false;
    setStage("result");
  };

  const next = () => {
    if (!set) return;
    if (index >= 0 && index + 1 < parts.length) setStage(index + 1);
    else void scoreAll(set);
  };

  // キーボード: Enter で始める・次へ、R で録音、P で質問をもう一度聞く
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onEnter: () => {
        if (stage === "intro") {
          if (!loading) void start();
        } else if (stage === "prep") setStage(0);
        else if (typeof stage === "number") next();
      },
      onPlay: currentQuestion ? () => speak(currentQuestion.question) : undefined,
    };
  });
  useQuizKeys(stage !== "scoring" && stage !== "result", keyActions);

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[47.5rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8">
          <button onClick={() => navigate("/speaking")} className="text-sm text-[#2463a8] hover:underline">
            ← スピーキングへ戻る
          </button>
          <h1 className="mt-3 font-bold text-2xl text-slate-900">英検準1級 二次面接の通し模試</h1>

          {stage === "intro" && (
            <div className="mt-4">
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-700">
                <li>本番の順番と制限時間で、止めずに進みます: カードの準備 1分 → ナレーション 2分 → 質疑応答(1問 1分)</li>
                <li>質疑応答の質問は、面接委員役として英語で読み上げます(質問文は初めは隠れています)</li>
                <li>採点は最後にまとめて行います。途中で点は見られません</li>
                <li>録音は採点に添えるだけで、サーバーには保存しません。静かな場所で、マイクを許可してから始めてください</li>
                <li>このアプリの質疑応答は3問です(本番は4問)。点数は本番の配点での目安で、参考値です</li>
              </ul>
              {!recordingSupported && (
                <p className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-slate-700">
                  このブラウザは音声認識に対応していません。録音はできますが、文字起こしを自分で入力する必要があります(Chrome・Edge・Safari をおすすめします)。
                </p>
              )}
              <button
                onClick={start}
                disabled={loading}
                className="mt-5 text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] disabled:bg-slate-400 transition-colors"
              >
                {loading ? "準備中…" : "模試を始める"}
              </button>
              {loadError && <p className="mt-3 text-sm text-[#c0392b]">{loadError}</p>}
            </div>
          )}

          {set && (stage === "prep" || currentPart === 1) && (
            <section className="mt-4 border border-slate-200 rounded-md p-4" aria-label="ナレーションのカード">
              <h2 className="font-serif text-lg text-slate-900 mb-2">{set.title}</h2>
              <p className="text-sm text-slate-600 mb-3">{set.instruction}</p>
              <ol className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {set.scenes.map((scene, i) => (
                  <li key={i} className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded p-3 leading-relaxed">
                    {scene}
                  </li>
                ))}
              </ol>
              {stage !== "prep" && (
                <p className="mt-3 text-sm text-slate-900 bg-amber-50 border border-amber-200 rounded p-3">
                  書き出し: <span className="font-serif">{set.firstSentence}</span>
                </p>
              )}
            </section>
          )}

          {set && stage === "prep" && (
            <div className="mt-4">
              <p className="text-sm text-slate-700">カードを黙読して、話の準備をしてください(声は出さない)。</p>
              <p className="my-3 font-mono text-3xl font-semibold text-slate-900" role="timer" aria-label="準備時間の残り">
                {prepLeft}
                <span className="text-base text-slate-400"> 秒</span>
              </p>
              <button
                onClick={() => setStage(0)}
                className="text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded px-5 py-3 hover:border-slate-400 transition-colors"
              >
                準備を終えて、ナレーションへ
              </button>
            </div>
          )}

          {set && currentPart !== undefined && (
            <div className="mt-4">
              <h2 className="font-bold text-lg text-slate-900 mb-2">
                {partLabel(currentPart)}
                <span className="ml-2 font-normal text-slate-500">
                  ({index + 1} / {parts.length}・制限 {currentPart === 1 ? NARRATION_SECONDS : QUESTION_SECONDS}秒)
                </span>
              </h2>
              {currentQuestion && (
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => speak(currentQuestion.question)}
                    className="text-sm border border-slate-300 rounded px-3 py-1.5 hover:border-[#16233d]"
                  >
                    🔊 質問をもう一度聞く
                  </button>
                  <button onClick={() => setShowQuestion((v) => !v)} className="text-sm text-[#2463a8] underline">
                    {showQuestion ? "質問文を隠す" : "質問文を見る"}
                  </button>
                  {showQuestion && <p className="w-full font-serif text-sm text-slate-800">{currentQuestion.question}</p>}
                </div>
              )}
              <Recorder
                hotkey
                key={currentPart}
                maxSeconds={currentPart === 1 ? NARRATION_SECONDS : QUESTION_SECONDS}
                onTranscript={(text) => patch(currentPart, { transcript: text })}
                onStop={(seconds) => patch(currentPart, { seconds })}
                onRecorded={(audio) => patch(currentPart, { audio })}
              />
              <label className="mt-4 block font-mono text-xs font-semibold tracking-wide text-slate-400 mb-1.5" htmlFor="mock-transcript">
                文字起こし(AI 採点の対象。違っていたら直せます)
              </label>
              <textarea
                id="mock-transcript"
                value={answerOf(currentPart).transcript}
                onChange={(e) => patch(currentPart, { transcript: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  next();
                }}
                rows={4}
                placeholder={recordingSupported ? "録音すると、ここに文字起こしされます" : "音声認識に対応していないため、ここに入力してください"}
                className="w-full font-serif text-[0.9375rem] leading-7 text-slate-900 border border-slate-200 rounded px-3 py-2 resize-y focus:outline-2 focus:outline-[#8fae4e] focus:outline-offset-1"
              />
              <ActionBar>
                <button
                  onClick={next}
                  className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
                >
                  {index + 1 < parts.length ? "次へ" : "終わって、採点する"}
                </button>
              </ActionBar>
              {answerOf(currentPart).transcript.trim() === "" && (
                <p className="mt-2 text-xs text-slate-500">答えが空のまま進むと、このパートは未回答(0点)になります。</p>
              )}
            </div>
          )}

          {stage === "scoring" && (
            <p className="mt-6 text-sm text-slate-600" role="status">
              採点しています…(1パートずつ、数十秒かかることがあります)
            </p>
          )}

          {set && stage === "result" && (
            <Result
              parts={parts}
              answers={answers}
              results={results}
              errors={scoreErrors}
              onRetry={() => void scoreAll(set)}
              onAgain={() => setStage("intro")}
              onBack={() => navigate("/")}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Result({
  parts,
  answers,
  results,
  errors,
  onRetry,
  onAgain,
  onBack,
}: {
  parts: number[];
  answers: Record<number, PartAnswer>;
  results: Record<number, SpeakingScoreResult>;
  errors: Record<number, string>;
  onRetry: () => void;
  onAgain: () => void;
  onBack: () => void;
}) {
  const answered = parts.filter((p) => (answers[p]?.transcript ?? "").trim() !== "");
  const total = mockTotal(results, parts, answered);
  const failed = answered.filter((p) => !results[p]);
  const percent = Math.round((total.score / total.max) * 100);

  return (
    <div className="mt-4">
      <section className="border border-slate-200 rounded-md p-4" aria-label="模試の合計">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-semibold text-slate-900">英検の配点での合計(目安)</span>
          <span className="font-mono text-3xl font-semibold text-slate-900">
            {total.score}
            <span className="text-base text-slate-400"> / {total.max}</span>
          </span>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          {percent}%。
          {total.complete && failed.length === 0
            ? passedByGuide(total)
              ? `合格ラインの目安(${PASS_PERCENT}%)を超えています。`
              : `合格ラインの目安(${PASS_PERCENT}%)にはあと少しです。`
            : "採点できなかったパートがあるため、合計は確定していません。"}
          本番の採点とは換算が違うので、参考値です。
        </p>
        {failed.length > 0 && (
          <div className="mt-3">
            <ul className="text-sm text-[#c0392b]">
              {failed.map((p) => (
                <li key={p}>
                  {partLabel(p)}: {errors[p] ?? "採点できませんでした"}
                </li>
              ))}
            </ul>
            <button onClick={onRetry} className="mt-2 text-sm font-semibold text-[#2463a8] hover:underline">
              採点できなかったパートをもう一度採点する
            </button>
          </div>
        )}
      </section>

      <ol className="mt-4 space-y-3">
        {parts.map((p) => {
          const r = results[p];
          const unanswered = !answered.includes(p);
          return (
            <li key={p} className="border border-slate-200 rounded-md p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-slate-900">{partLabel(p)}</span>
                <span className="font-mono text-sm text-slate-600">
                  {unanswered ? `未回答 0 / ${maxOfPart(p)}` : r?.official ? `${r.official.score} / ${r.official.max}` : r ? "配点の目安なし" : "未採点"}
                </span>
              </div>
              {r && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-[#2463a8]">講評と直した例を見る</summary>
                  <div className="mt-2 space-y-2 text-sm text-slate-700">
                    {r.official && <p>{r.official.feedback}</p>}
                    {CRITERIA.map(({ key, label }) => (
                      <p key={key}>
                        <span className="font-semibold text-slate-900">
                          {label} {r[key].score} / 4:
                        </span>{" "}
                        {r[key].feedback}
                      </p>
                    ))}
                    {r.attitude && (
                      <p>
                        <span className="font-semibold text-slate-900">アティチュード {r.attitude.score} / 3:</span> {r.attitude.feedback}
                      </p>
                    )}
                    {r.pronunciation && (
                      <p>
                        <span className="font-semibold text-slate-900">発音・抑揚・間 {r.pronunciation.score} / 4(参考):</span>{" "}
                        {r.pronunciation.feedback}
                      </p>
                    )}
                    {r.betterAnswer && <p className="font-serif bg-slate-50 rounded p-3">{r.betterAnswer}</p>}
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ol>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          onClick={onAgain}
          className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
        >
          もう一度、別のセットで
        </button>
        <button
          onClick={onBack}
          className="text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded px-5 py-3 hover:border-slate-400 transition-colors"
        >
          ホームへ戻る
        </button>
      </div>
    </div>
  );
}
