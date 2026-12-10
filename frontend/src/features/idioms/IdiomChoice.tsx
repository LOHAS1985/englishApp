import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { loadIdioms, recordIdiomChoice, type Idiom } from "../../api/client";
import Header from "../../shared/components/Header";
import Otter from "../../shared/components/Otter";
import { AnswerTimer, CHOICE_SECONDS_LIMIT } from "../../shared/answerTimer";
import SessionSummary from "../../shared/components/SessionSummary";
import EndButton from "../../shared/components/EndButton";
import { useQuizSession } from "../../shared/useQuizSession";
import { messageOf } from "../../shared/errorMessage";
import { otterMoodFor } from "../../shared/otterMood";
import { ALL_SEEN_MESSAGE, markSeen, seenIn } from "../../shared/sessionSeen";
import PronounceButton from "../wordbook/PronounceButton";
import { pronounce } from "../wordbook/pronounce";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import { LEVEL_LABELS } from "../wordbook/wordbookRules";
import IdiomExample from "./IdiomExample";
import ColorButtons from "../wordbook/ColorButtons";
import { colorOf, pickIdiom, todayJst } from "./idiomProgress";
import { useIdiomProgress } from "./useIdiomProgress";
import { buildChoiceOptions, plainExample } from "./idiomRules";

/** ホームに戻るまでに出したイディオム(同じイディオムは、ホームに戻るまで出し直さない) */
const SEEN_SCOPE = "idiom-choice";

interface Result {
  correct: boolean;
  /** 選んだ訳を持つイディオムの ID */
  picked: string;
}

/** イディオムの4択。英語の語句を見て、日本語訳を4つから選ぶ */
export default function IdiomChoice() {
  const navigate = useNavigate();
  const session = useQuizSession("/idioms");
  const idiomProgress = useIdiomProgress();
  const [idioms, setIdioms] = useState<Idiom[] | null>(null);
  const [current, setCurrent] = useState<Idiom | null>(null);
  const [error, setError] = useState("");
  const [count, setCount] = useState(0);
  const [options, setOptions] = useState<Idiom[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  /** 表示中の問題の解答時間。出題のたびに作り直し、解答したときに秒数を受け取る(学習時間の記録用) */
  const timerRef = useRef<AnswerTimer | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);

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
    setOptions(buildChoiceOptions(list, next));
    setResult(null);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadIdioms(), idiomProgress.load()])
      .then(([list]) => {
        if (cancelled) return;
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
    if (result) nextButtonRef.current?.focus();
  }, [result]);

  // 問題が出たときに語句を自動で読み上げる(単語帳の4択と同じ)
  useEffect(() => {
    if (current) void pronounce(current.phrase);
  }, [current]);

  /** 採点は画面で行い、記録は裏で送る */
  const submit = (pickedId: string) => {
    if (!current || result) return;
    const correct = pickedId === current.id;
    idiomProgress.answered(current.id, correct);
    const seconds = timerRef.current?.stop() ?? 0;
    recordIdiomChoice(current.id, pickedId, seconds);
    session.record(correct, seconds);
    setResult({ correct, picked: pickedId });
  };

  // キーボード: 1〜4 / A〜D で選択、解答後は Enter で次の問題(単語帳の4択と同じ)
  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onChoice: (index) => {
        const option = options[index];
        if (option) submit(option.id);
      },
      onEnter: () => {
        if (result && idioms) show(idioms);
      },
    };
  });
  useQuizKeys(!!current && !error && !session.finished, keyActions);

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-5 py-12">
        <div className="w-full max-w-[40rem] question-card bg-white border border-slate-200 rounded-md p-9">
          <div className="flex items-center justify-between mb-6">
            <button onClick={() => navigate("/idioms")} className="text-sm text-[#2463a8] hover:underline">
              ← イディオムへ戻る
            </button>
            {count > 0 && !session.finished && (
              <span className="text-sm text-slate-500">
                {count}問目
                {/* 水準(単語帳と同じ。問題を見て、どの水準の語句かが分かるように) */}
                {current && <span className="ml-2">{LEVEL_LABELS[current.difficulty]}</span>}
              </span>
            )}
          </div>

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
                to="/idioms"
                className="inline-block text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
              >
                一覧で確認する
              </Link>
            </div>
          )}

          {!session.finished && current && !error && (
            <div>
              <p className="font-serif text-2xl text-slate-900 mb-1 flex flex-wrap items-center gap-2">
                {current.phrase}
                <PronounceButton word={current.phrase} />
              </p>
              <p className="text-sm text-slate-500 mb-5">この語句の日本語訳を選んでください</p>

              <div className="grid gap-2 mb-5" role="group" aria-label="日本語訳の選択肢">
                {options.map((o) => {
                  const isAnswer = o.id === current.id;
                  const picked = result?.picked === o.id;
                  const tone = !result
                    ? "border-slate-300 hover:bg-slate-50"
                    : isAnswer
                      ? "border-[#6a8a3e] bg-[#f2f7ea]"
                      : picked
                        ? "border-[#c0392b] bg-[#fbeceb]"
                        : "border-slate-200 text-slate-400";
                  return (
                    <button
                      key={o.id}
                      type="button"
                      disabled={!!result}
                      onClick={() => submit(o.id)}
                      className={`text-left text-sm border rounded px-4 py-3 transition-colors ${tone}`}
                    >
                      {o.meaningJa}
                    </button>
                  );
                })}
              </div>

              {result && (
                <div role="status">
                  <p className={`font-semibold mb-3 ${result.correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>
                    {result.correct ? "正解!" : "不正解"}
                  </p>
                  <div className="flex items-start gap-2 mb-5">
                    <IdiomExample example={current.example} className="text-sm text-slate-600" />
                    <PronounceButton word={plainExample(current.example)} label="例文を再生" />
                  </div>
                  <p className="text-sm text-slate-600 mb-5">{current.exampleJa}</p>
                  <div className="mb-5">
                    <p className="text-xs text-slate-500 mb-2">色を付ける(間違えると赤になり、色によって出る頻度が変わります)</p>
                    <ColorButtons
                      value={colorOf(idiomProgress.progress, current.id)}
                      onChange={(color) => idiomProgress.changeColor(current.id, color)}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      ref={nextButtonRef}
                      onClick={() => idioms && show(idioms)}
                      className="text-sm font-semibold text-white bg-[#16233d] rounded px-5 py-3 hover:bg-[#23365c] transition-colors"
                    >
                      次の問題
                    </button>
                    <EndButton onClick={session.end} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
