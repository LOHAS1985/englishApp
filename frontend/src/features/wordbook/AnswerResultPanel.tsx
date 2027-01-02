import { useEffect, useRef, type Ref } from "react";
import { scrollToResult } from "../../shared/scroll";
import type { WordbookAnswerResult, WordbookColor } from "../../api/client";
import Ipa from "../dictionary/Ipa";
import HighlightedExample from "./HighlightedExample";
import PronounceButton from "./PronounceButton";
import ResultCard from "./ResultCard";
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
const CORRECT_MARK = "rounded border border-[#6a8a3e] bg-[#f1f7e8] px-2 text-slate-900";

/** 単語帳の解答後の表示。単語と意味を大きく出し、品詞ごとの意味・例文を続ける */
export default function AnswerResultPanel({ result, kind, ...rest }: Props) {
  // 4択は、解答したら正解の欄(と、その下の色の切り替え)が見える位置へ送る
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (kind === "choice") scrollToResult(panelRef.current);
  }, [kind]);

  return (
    <div ref={panelRef} className="mt-6 scroll-mt-3 text-sm leading-relaxed">
      <ResultCard correct={result.correct} {...rest}>
        <div>
          <p className="flex flex-wrap items-center gap-2">
            <span className={`text-2xl font-bold ${kind === "fill" ? CORRECT_MARK : "text-slate-900"}`}>{result.word}</span>
            <Ipa word={result.word} />
            <PronounceButton word={result.word} />
          </p>
          {result.meaningJa && (
            <p className="mt-1 text-xl font-semibold">
              <span className={kind === "choice" ? CORRECT_MARK : "text-slate-900"}>{result.meaningJa}</span>
            </p>
          )}
        </div>
        {/* 出題の意味だけで覚えないよう、ほかの品詞・意味も出す */}
        <SenseList senses={result.senses} />
        {(result.exampleEn || result.exampleJa) && (
          <div className="border-t border-slate-200 pt-3">
            {result.exampleEn && (
              <div className="flex items-start gap-2">
                <HighlightedExample
                  text={result.exampleEn}
                  word={result.exampleAnswer}
                  className="flex-1 text-base text-slate-700"
                />
                <PronounceButton word={result.exampleEn} label="例文を再生" />
              </div>
            )}
            {result.exampleJa && <p className="mt-1 text-slate-500">{result.exampleJa}</p>}
          </div>
        )}
      </ResultCard>
    </div>
  );
}
