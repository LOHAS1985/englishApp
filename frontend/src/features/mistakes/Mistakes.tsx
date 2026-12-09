import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchListeningReveal, type ListeningReveal } from "../../api/client";
import { findChoiceQuestion, findQuestionSet, type LocalChoiceQuestion, type LocalQuestionSet } from "../../api/localQuestions";
import { historyRows, refreshHistory, type PracticeFeature } from "../../api/outbox";
import Header from "../../shared/components/Header";
import { TYPE_LABELS } from "../../shared/exams";
import { messageOf } from "../../shared/errorMessage";
import ListeningPlayer from "../listening/ListeningPlayer";
import { choiceIndex, latestMistakes, type Mistake } from "./mistakeRules";

const TABS: { feature: PracticeFeature; label: string; reviewPath: string }[] = [
  { feature: "grammar", label: "文法", reviewPath: "/grammar?review=1" },
  { feature: "vocab", label: "語彙", reviewPath: "/vocab?review=1" },
  { feature: "reading", label: "読解", reviewPath: "/reading/practice?review=1" },
  { feature: "listening", label: "リスニング", reviewPath: "/listening?review=1" },
];

/** 一度に出す数(残りは「もっと見る」) */
const PAGE = 20;

const mistakesOf = (feature: PracticeFeature) => latestMistakes(historyRows(feature));

/** 選択肢を、正解に印を付けて並べる */
function ChoiceList({ choices, answer }: { choices: string[]; answer: string }) {
  const correct = choiceIndex(answer);
  return (
    <ul className="mt-2 space-y-1">
      {choices.map((c, i) => (
        <li
          key={i}
          className={`rounded border px-3 py-1.5 text-sm ${
            i === correct ? "border-[#8fae4e] bg-[#f2f7ea] font-semibold text-slate-900" : "border-slate-200 text-slate-700"
          }`}
        >
          {String.fromCharCode(65 + i)}. {c}
          {i === correct && <span className="ml-2 text-xs text-[#6a8a3e]">✓ 正解</span>}
        </li>
      ))}
    </ul>
  );
}

function Explanation({ text }: { text: string }) {
  return <p className="mt-2 text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{text}</p>;
}

/** 文法・語彙の1問 */
function ChoiceMistake({ feature, id }: { feature: "grammar" | "vocab"; id: string }) {
  const [q, setQ] = useState<LocalChoiceQuestion | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    findChoiceQuestion(feature, id)
      .then((found) => !cancelled && setQ(found ?? null))
      .catch(() => !cancelled && setQ(null));
    return () => {
      cancelled = true;
    };
  }, [feature, id]);
  if (q === undefined) return <p className="text-sm text-slate-400">読み込み中…</p>;
  if (q === null) return <p className="text-sm text-slate-500">{id}: 問題集から外れた問題です</p>;
  return (
    <>
      {q.point && <p className="text-xs text-slate-500">{q.point}</p>}
      <p className="font-serif text-slate-900 leading-relaxed">{q.sentence}</p>
      <ChoiceList choices={q.choices.map((c) => c.text)} answer={q.answer} />
      <Explanation text={q.explanation} />
      {q.translation && <p className="mt-1 text-sm text-slate-500">訳: {q.translation}</p>}
    </>
  );
}

/** リスニングの台本と和訳(問題集に同梱していないので、開いたときだけサーバーから取る) */
function RevealButton({ setId }: { setId: string }) {
  const [reveal, setReveal] = useState<ListeningReveal | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const [error, setError] = useState("");
  if (reveal) {
    return (
      <div className="mt-2 space-y-2">
        {reveal.script && <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{reveal.script}</p>}
        {reveal.translation && <p className="text-sm text-slate-500 whitespace-pre-wrap leading-relaxed">{reveal.translation}</p>}
      </div>
    );
  }
  return (
    <div className="mt-2">
      <button
        disabled={state === "loading"}
        onClick={() => {
          setState("loading");
          fetchListeningReveal(setId)
            .then((r) => setReveal({ script: r.script ?? null, translation: r.translation ?? null }))
            .catch((e: unknown) => {
              setError(messageOf(e, "台本の取得に失敗しました"));
              setState("failed");
            });
        }}
        className="text-sm text-[#2463a8] hover:underline"
      >
        {state === "loading" ? "台本を取得中…" : "台本と和訳を見る"}
      </button>
      {state === "failed" && <p className="text-sm text-[#c0392b]">{error}</p>}
    </div>
  );
}

/** 読解・リスニングの1セット(間違えた設問だけ、答えと解説を出す) */
function SetMistake({ feature, mistake }: { feature: "reading" | "listening"; mistake: Mistake }) {
  const [set, setSet] = useState<LocalQuestionSet | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    findQuestionSet(feature, mistake.itemId)
      .then((found) => !cancelled && setSet(found ?? null))
      .catch(() => !cancelled && setSet(null));
    return () => {
      cancelled = true;
    };
  }, [feature, mistake.itemId]);
  if (set === undefined) return <p className="text-sm text-slate-400">読み込み中…</p>;
  if (set === null) return <p className="text-sm text-slate-500">{mistake.itemId}: 問題集から外れた問題です</p>;
  return (
    <>
      <p className="text-xs text-slate-500">
        {TYPE_LABELS[set.type] ?? set.type}
        {feature === "reading" && <span className="ml-2 font-serif text-sm text-slate-900">{set.title}</span>}
      </p>
      {set.image && (
        <img src={`${import.meta.env.BASE_URL}${set.image.src}`} alt="問題の写真" className="mt-2 w-full max-w-xs rounded border border-slate-200" />
      )}
      {feature === "reading" && set.passage && (
        <details className="mt-2 rounded border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">本文を見る</summary>
          <p className="mt-2 font-serif text-sm text-slate-800 whitespace-pre-wrap leading-7">{set.passage}</p>
        </details>
      )}
      {feature === "listening" && (
        <details className="mt-2 rounded border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">音声と台本</summary>
          <div className="mt-2">
            <ListeningPlayer setId={set.id} />
            <RevealButton setId={set.id} />
          </div>
        </details>
      )}
      {mistake.questionNos.map((no) => {
        const q = set.questions[no - 1];
        if (!q) return null;
        return (
          <div key={no} className="mt-3">
            <p className="text-sm font-semibold text-slate-900">
              Q{no}. {q.question || "(問いかけは音声のみ)"}
            </p>
            <ChoiceList choices={q.choices} answer={q.answer} />
            <Explanation text={q.explanation} />
          </div>
        );
      })}
    </>
  );
}

/**
 * 間違えた問題の一覧。文法・語彙・読解・リスニングで、最後に解いたときに間違えた問題を新しい順に出し、
 * 答えと解説で見直せるようにする。解答履歴(ブラウザに保存している出題用の履歴)と同梱の問題集から作るので、
 * サーバーを待たずに出る(履歴は裏で取り直し、別の端末で解いた分も反映する)。
 */
export default function Mistakes() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<PracticeFeature>("grammar");
  const [lists, setLists] = useState(() => Object.fromEntries(TABS.map((t) => [t.feature, mistakesOf(t.feature)])) as Record<PracticeFeature, Mistake[]>);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    let cancelled = false;
    for (const t of TABS) {
      void refreshHistory(t.feature).then(() => {
        if (!cancelled) setLists((prev) => ({ ...prev, [t.feature]: mistakesOf(t.feature) }));
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const current = TABS.find((t) => t.feature === tab)!;
  const items = lists[tab];

  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div className="w-full max-w-[47.5rem] question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8">
          <button onClick={() => navigate("/")} className="text-sm text-[#2463a8] hover:underline">
            ← ホームへ戻る
          </button>
          <h1 className="mt-3 font-serif text-2xl text-slate-900">間違えた問題</h1>
          <p className="mt-1 mb-4 text-sm text-slate-600">最後に解いたときに間違えた問題です。あとで正解すると一覧から消えます。</p>

          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="技能">
            {TABS.map((t) => (
              <button
                key={t.feature}
                role="tab"
                aria-selected={tab === t.feature}
                onClick={() => {
                  setTab(t.feature);
                  setLimit(PAGE);
                }}
                className={`rounded-md border px-3 py-2 text-sm transition-colors ${
                  tab === t.feature ? "border-[#2463a8] bg-[#2463a8]/5 font-semibold text-slate-900" : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {t.label} <span className="font-mono">{lists[t.feature].length}</span>
              </button>
            ))}
          </div>

          {items.length === 0 ? (
            <p className="text-sm text-slate-600">{current.label}の間違えた問題はありません。</p>
          ) : (
            <>
              <button onClick={() => navigate(current.reviewPath)} className="mb-4 text-sm font-semibold text-white bg-[#16233d] rounded px-4 py-2 hover:bg-[#23365c] transition-colors">
                {current.label}の復習を解く
              </button>
              <ol className="space-y-4">
                {items.slice(0, limit).map((m) => (
                  <li key={m.itemId} className="rounded-md border border-slate-200 p-4">
                    {tab === "grammar" || tab === "vocab" ? (
                      <ChoiceMistake feature={tab} id={m.itemId} />
                    ) : (
                      <SetMistake feature={tab} mistake={m} />
                    )}
                  </li>
                ))}
              </ol>
              {items.length > limit && (
                <button onClick={() => setLimit((l) => l + PAGE)} className="mt-4 text-sm text-[#2463a8] hover:underline">
                  もっと見る(残り {items.length - limit} 件)
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
