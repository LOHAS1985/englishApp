import { useCallback, useEffect, useRef, useState } from "react";
import { completeSpeakingSet, fetchSpeakingSet, type SpeakingScoreResult, type SpeakingSet } from "../../api/client";
import { useNavigate } from "react-router-dom";
import SessionSummary from "../../shared/components/SessionSummary";
import EndButton from "../../shared/components/EndButton";
import { useQuizSession } from "../../shared/useQuizSession";
import Header from "../../shared/components/Header";
import QuestionNumber from "../../shared/components/QuestionNumber";
import NextButton from "../../shared/components/NextButton";
import { clearDraft, loadDraft, saveDraft } from "../../shared/draft";
import { AnswerTimer, SPEAKING_SECONDS_LIMIT } from "../../shared/answerTimer";
import PartPractice, { type PartHandle } from "./PartPractice";
import ActionBar from "../../shared/components/ActionBar";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import { scrollIntoViewIfNeeded, scrollToQuestionTop } from "../../shared/scroll";
import { ACTIVE_QUESTION_CLASS, QUESTION_SCROLL_CLASS, useQuestionCursor } from "../../shared/useQuestionCursor";
import { officialTotal } from "./officialTotal";

/** 質問文を読み上げる(本番では面接委員が読み上げるため) */
function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

export default function Speaking() {
  const navigate = useNavigate();
  const session = useQuizSession("/");
  const [set, setSet] = useState<SpeakingSet | null>(null);
  const [loading, setLoading] = useState(true);
  const [prepLeft, setPrepLeft] = useState<number | null>(null);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  /** この画面で何問目か */
  const [count, setCount] = useState(1);
  /** パートごとの文字起こし(1 = ナレーション、2〜4 = Q&A)。下書きとして保存する */
  const [transcripts, setTranscripts] = useState<Record<number, string>>({});
  const [restored, setRestored] = useState(false);

  // 「次の問題」で表示中のセットが選ばれないよう、表示中の ID を覚えておく
  const currentIdRef = useRef<string | null>(null);
  // 学習ログ用。最初に模範解答を見た時点で、そのセットに取り組んだものとして記録する
  /** 表示中のセットの解答時間(録音の時間を含む。項目の数 × 1項目の上限)。セットを変えるたびに作り直す */
  const timerRef = useRef<AnswerTimer | null>(null);
  const loggedRef = useRef(false);
  useEffect(() => {
    currentIdRef.current = set?.id ?? null;
    // 前のセットの計測は止め、いま表示したセットの分だけ数える(模範解答の場面も1項目として数える)
    timerRef.current?.stop();
    timerRef.current = set
      ? new AnswerTimer({ limitSeconds: (1 + set.questions.length) * SPEAKING_SECONDS_LIMIT })
      : null;
    loggedRef.current = false;
  }, [set]);
  // 画面を離れるときに計測を止める(タブの表示状態を見る監視を外すため)
  useEffect(() => () => {
    timerRef.current?.stop();
  }, []);

  /** キー操作が効くパート(0 = ナレーション、1〜 = 質問)。↑↓で移る */
  const cursor = useQuestionCursor(set ? 1 + set.questions.length : 0, set?.id);
  const handles = useRef<(PartHandle | null)[]>([]);

  const load = useCallback(async () => {
    scrollToQuestionTop();
    setLoading(true);
    setShown({});
    setPrepLeft(null);
    setTranscripts({});
    setRestored(false);
    try {
      setSet(await fetchSpeakingSet(currentIdRef.current));
      setCount((c) => c + 1);
    } catch {
      setSet(null);
    } finally {
      setLoading(false);
    }
  }, []);

  /** 取得に失敗したときの「もう一度試す」で増やし、最初の取得をやり直す */
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // 前回の途中の文字起こしがあれば、同じセットを出し直して続きから練習できるようにする
    const draft = loadDraft<Record<number, string>>("speaking");
    fetchSpeakingSet(undefined, draft?.id)
      .then((data) => {
        if (cancelled) return;
        setSet(data);
        if (draft && data.id === draft.id) {
          setTranscripts(draft.value);
          setRestored(true);
        } else if (draft) {
          clearDraft("speaking");
        }
      })
      .catch(() => !cancelled && setSet(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (prepLeft === null || prepLeft <= 0) return;
    const id = window.setTimeout(() => setPrepLeft((s) => (s ?? 0) - 1), 1000);
    return () => window.clearTimeout(id);
  }, [prepLeft]);

  // 文字起こしが変わるたびに下書きを保存する(1つも無いときは消す)
  useEffect(() => {
    if (!set) return;
    if (Object.values(transcripts).some((t) => t.trim() !== "")) saveDraft("speaking", set.id, transcripts);
    else clearDraft("speaking");
  }, [set, transcripts]);

  const changeTranscript = (part: number, text: string) => setTranscripts((prev) => ({ ...prev, [part]: text }));

  // AI 採点した時点で学習ログが残るので、模範解答を見たときの記録(二重になる)は付けない
  /** パートごとの採点結果(セットの英検の配点の合計を出すため)。別のセットに移ったら使わない */
  const [scored, setScored] = useState<{ setId: string; byPart: Record<number, SpeakingScoreResult> }>({
    setId: "",
    byPart: {},
  });
  /** セットに取り組んだ最初の1回だけ、終了時のまとめに数える */
  const { record } = session;
  const noteDone = useCallback(() => {
    if (loggedRef.current) return;
    loggedRef.current = true;
    record(true, timerRef.current?.stop() ?? 0);
  }, [record]);
  const markLogged = (part: number) => (result: SpeakingScoreResult) => {
    noteDone();
    if (!set) return;
    const setId = set.id;
    setScored((prev) => ({
      setId,
      byPart: { ...(prev.setId === setId ? prev.byPart : {}), [part]: result },
    }));
  };
  const total = set && scored.setId === set.id
    ? officialTotal(scored.byPart, [1, ...set.questions.map((q) => q.no)])
    : null;

  /** 模範解答を開いたか、AI の採点が出たか(「終了する」は解答が出た後だけ出す) */
  const answered = Object.keys(shown).length > 0 || (set !== null && scored.setId === set.id);

  // キーボード: ↑↓でパートを移る。R で録音、Enter で AI 採点(採点済みなら次のパートへ)、P で質問の読み上げ
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    const question = set && cursor.active > 0 ? set.questions[cursor.active - 1] : null;
    keyActions.current = {
      onMove: cursor.move,
      onPlay: question ? () => speak(question.question) : undefined,
      onEnter: () => {
        if (!set || handles.current[cursor.active]?.score()) return;
        if (cursor.active < set.questions.length) {
          cursor.setActive(cursor.active + 1);
          scrollIntoViewIfNeeded(cursor.element(cursor.active + 1));
        } else if (scored.setId === set.id) void load();
      },
      onEnd: answered ? session.end : undefined,
    };
  });
  useQuizKeys(!loading && !!set && !session.finished, keyActions);

  const toggle = (key: string) => {
    if (set && !loggedRef.current) {
      loggedRef.current = true;
      const seconds = timerRef.current?.stop() ?? 0;
      session.record(true, seconds);
      completeSpeakingSet(set.id, seconds).catch(() => {});
    }
    setShown((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[47.5rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8">
          {session.finished && (
            <SessionSummary
              tally={session.tally}
              xp={session.gain}
              outputUnit="セット"
              onContinue={session.resume}
              onHome={() => navigate("/")}
            />
          )}
          <div className={session.finished ? "hidden" : undefined}>
          {loading && <p className="text-sm text-slate-400">読み込み中…</p>}
          {!loading && !set && (
            <div>
              <p className="text-sm text-[#c0392b] mb-3">
                問題の取得に失敗しました(サーバーが起動中の可能性があります)。
              </p>
              <button
                onClick={() => {
                  setLoading(true);
                  setReloadKey((k) => k + 1);
                }}
                className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
              >
                もう一度試す
              </button>
            </div>
          )}

          {!loading && set && (
            <div className="space-y-6">
              <section className="border border-slate-200 rounded-md p-4">
                <QuestionNumber n={count} />
                <h2 className="font-serif text-lg text-slate-900 mb-2">{set.title}</h2>
                {restored && <p className="text-xs text-[#6a8a3e] mb-2">前回の文字起こしの下書きを復元しました</p>}
                <p className="text-sm text-slate-600 mb-3">{set.instruction}</p>
                <p className="text-sm text-slate-900 bg-amber-50 border border-amber-200 rounded p-3 mb-4">
                  書き出し: <span className="font-serif">{set.firstSentence}</span>
                </p>
                <ol className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {set.scenes.map((scene, i) => (
                    <li key={i} className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded p-3 leading-relaxed">
                      {scene}
                    </li>
                  ))}
                </ol>
              </section>

              <section
                ref={cursor.setElement(0)}
                onFocusCapture={() => cursor.setActive(0)}
                onPointerDownCapture={() => cursor.setActive(0)}
                className={`border border-slate-200 rounded-md p-4 ${QUESTION_SCROLL_CLASS} ${cursor.active === 0 ? ACTIVE_QUESTION_CLASS : ""}`}
              >
                <h3 className="text-sm font-semibold text-slate-900 mb-3">No.1 ナレーション(2分)</h3>
                <div className="flex items-center gap-3 mb-3">
                  <button
                    onClick={() => setPrepLeft(60)}
                    className="text-sm border border-slate-300 rounded px-3 py-1.5 hover:border-[#16233d]"
                  >
                    準備時間 1分を計る
                  </button>
                  {prepLeft !== null && (
                    <span className={`font-mono text-sm ${prepLeft === 0 ? "text-[#c0392b]" : "text-slate-600"}`}>
                      {prepLeft === 0 ? "準備終了。話し始めてください" : `残り ${prepLeft} 秒`}
                    </span>
                  )}
                </div>
                <PartPractice
                  key={`${set.id}-1`}
                  ref={(handle) => {
                    handles.current[0] = handle;
                  }}
                  active={cursor.active === 0 && !session.finished}
                  setId={set.id}
                  part={1}
                  maxSeconds={120}
                  onScored={markLogged(1)}
                  initialTranscript={transcripts[1]}
                  onTranscriptChange={(text) => changeTranscript(1, text)}
                />
                <button onClick={() => toggle("narration")} className="mt-3 text-sm text-[#2463a8] underline">
                  {shown.narration ? "模範解答を隠す" : "模範解答を見る"}
                </button>
                {shown.narration && (
                  <p className="mt-2 text-sm text-slate-700 leading-relaxed bg-slate-50 rounded p-3">
                    {set.narrationSample}
                  </p>
                )}
              </section>

              {set.questions.map((q, i) => (
                <section
                  key={q.no}
                  ref={cursor.setElement(i + 1)}
                  onFocusCapture={() => cursor.setActive(i + 1)}
                  onPointerDownCapture={() => cursor.setActive(i + 1)}
                  className={`border border-slate-200 rounded-md p-4 ${QUESTION_SCROLL_CLASS} ${cursor.active === i + 1 ? ACTIVE_QUESTION_CLASS : ""}`}
                >
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">No.{q.no}</h3>
                  <div className="flex items-start gap-2 mb-3">
                    <button
                      onClick={() => speak(q.question)}
                      className="shrink-0 text-xs border border-slate-300 rounded px-2 py-1 hover:border-[#16233d]"
                      aria-label="質問を読み上げる"
                    >
                      🔊
                    </button>
                    <p className="text-sm text-slate-800 font-serif leading-relaxed">{q.question}</p>
                  </div>
                  <PartPractice
                    key={`${set.id}-${q.no}`}
                    ref={(handle) => {
                      handles.current[i + 1] = handle;
                    }}
                    active={cursor.active === i + 1 && !session.finished}
                    setId={set.id}
                    part={q.no}
                    maxSeconds={60}
                    onScored={markLogged(q.no)}
                    initialTranscript={transcripts[q.no]}
                    onTranscriptChange={(text) => changeTranscript(q.no, text)}
                  />
                  <button onClick={() => toggle(`q${q.no}`)} className="mt-3 text-sm text-[#2463a8] underline">
                    {shown[`q${q.no}`] ? "模範解答を隠す" : "模範解答を見る"}
                  </button>
                  {shown[`q${q.no}`] && (
                    <p className="mt-2 text-sm text-slate-700 leading-relaxed bg-slate-50 rounded p-3">
                      {q.sampleAnswer}
                    </p>
                  )}
                </section>
              ))}

              {total && (
                <section className="border border-slate-200 rounded-md p-4" aria-label="英検の配点の合計">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-slate-900">英検の配点の合計(目安)</span>
                    <span className="font-mono text-2xl font-semibold text-slate-900">
                      {total.score}
                      <span className="text-sm text-slate-400"> / {total.max}</span>
                    </span>
                  </div>
                </section>
              )}

              <ActionBar>
                <NextButton onClick={load} />
                {answered && <EndButton onClick={session.end} />}
              </ActionBar>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
