import { useEffect, useRef, type Ref } from "react";
import { scrollToResult } from "../../shared/scroll";
import type { WordbookAnswerResult, WordbookColor } from "../../api/client";
import ColorButtons from "./ColorButtons";
import ImportantButton from "./ImportantButton";
import EndButton from "../../shared/components/EndButton";
import NextButton from "../../shared/components/NextButton";
import ActionBar from "../../shared/components/ActionBar";
import PronounceButton from "./PronounceButton";
import SenseList from "./SenseList";

interface Props {
  result: WordbookAnswerResult;
  /** 4択(英単語を見て訳を選ぶ)か、穴埋め(英単語を入力する)か。正解の場所を決めるため */
  kind: "choice" | "fill";
  /** 答えずに「答えを見る」を押した(「不正解」とは出さず、正解だけを出す) */
  revealed: boolean;
  color: WordbookColor;
  onColorChange: (color: WordbookColor) => void;
  important: boolean;
  onImportantChange: (important: boolean) => void;
  onNext: () => void;
  /** 「終了する」(解答後だけ出す) */
  onEnd: () => void;
  /** 解答したら「次の問題」にフォーカスを移す(Enter で続けられる)ため */
  nextButtonRef: Ref<HTMLButtonElement>;
}

/** 正解を強調する囲み。正解は単語の領域の中だけに出す */
const CORRECT_MARK = "rounded border border-[#6a8a3e] bg-[#f1f7e8] px-2 font-semibold text-slate-900";

/** 単語帳の解答後の表示。単語の領域に正誤と正解を出し、例文・色・次の問題を続ける */
export default function AnswerResultPanel({
  result,
  kind,
  revealed,
  color,
  onColorChange,
  important,
  onImportantChange,
  onNext,
  onEnd,
  nextButtonRef,
}: Props) {
  // 4択は、解答したら正解の欄(と、その下の色の切り替え)が見える位置へ送る
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (kind === "choice") scrollToResult(panelRef.current);
  }, [kind]);

  return (
    <div ref={panelRef} className="mt-6 scroll-mt-3 space-y-3 text-sm leading-relaxed">
      {/* 単語: 正誤、語・訳(正解を強調)、品詞ごとの意味 */}
      <section className="rounded border border-slate-200 bg-white p-4">
        {!revealed && (
          <p className={`font-semibold ${result.correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>
            {result.correct ? "✓ 正解" : "✗ 不正解"}
          </p>
        )}
        <p className={`flex flex-wrap items-center gap-2 text-slate-700 ${revealed ? "" : "mt-2"}`}>
          <PronounceButton word={result.word} />
          {kind === "fill" ? <span className={CORRECT_MARK}>{result.word}</span> : result.word}
          {result.meaningJa &&
            (kind === "choice" ? (
              <span className={`ml-2 ${CORRECT_MARK}`}>{result.meaningJa}</span>
            ) : (
              <span className="ml-2 text-slate-500">{result.meaningJa}</span>
            ))}
        </p>
        {result.senses && result.senses.length > 0 && (
          <div className="mt-3">
            {/* 出題の意味だけで覚えないよう、ほかの品詞・意味も出す */}
            <p className="text-xs text-slate-500 mb-1">品詞ごとの意味</p>
            <SenseList senses={result.senses} />
          </div>
        )}
      </section>

      {/* 例文: 英文と訳 */}
      {(result.exampleEn || result.exampleJa) && (
        <section className="rounded border border-slate-200 bg-white p-4">
          {result.exampleEn && (
            <p className="text-slate-600 flex items-start gap-2">
              <span className="flex-1">{result.exampleEn}</span>
              <PronounceButton word={result.exampleEn} label="例文を再生" />
            </p>
          )}
          {result.exampleJa && <p className="text-slate-500 mt-1">{result.exampleJa}</p>}
        </section>
      )}

      {/* この単語の扱い: 色(切り替え方は今のまま)と重要語句の指定 */}
      <section className="rounded border border-slate-200 bg-white p-4">
        <p className="text-xs text-slate-500 mb-2">この単語の色</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ColorButtons value={color} onChange={onColorChange} />
          <ImportantButton value={important} onChange={onImportantChange} />
        </div>
      </section>

      <ActionBar>
        <NextButton buttonRef={nextButtonRef} onClick={onNext} />
        <EndButton onClick={onEnd} />
      </ActionBar>
    </div>
  );
}
