import { useEffect, useRef, type Ref } from "react";
import { scrollToResult } from "../../shared/scroll";
import type { Idiom, IdiomColor } from "../../api/client";
import PronounceButton from "../wordbook/PronounceButton";
import ResultCard from "../wordbook/ResultCard";
import IdiomExample from "./IdiomExample";
import { plainExample } from "./idiomRules";

interface Props {
  idiom: Idiom;
  /** 4択(語句を見て訳を選ぶ)か、穴埋め(語句を入力する)か。正解の場所を決めるため */
  kind: "choice" | "fill";
  correct: boolean;
  /** 答えずに「答えを見る」を押した(「不正解」とは出さず、正解だけを出す) */
  revealed: boolean;
  color: IdiomColor;
  onColorChange: (color: IdiomColor) => void;
  important: boolean;
  onImportantChange: (important: boolean) => void;
  onNext: () => void;
  onEnd: () => void;
  /** 解答したら「次の問題」にフォーカスを移す(Enter で続けられる)ため */
  nextButtonRef: Ref<HTMLButtonElement>;
}

/** 正解を強調する囲み(単語帳の AnswerResultPanel と同じ) */
const CORRECT_MARK = "rounded border border-[#6a8a3e] bg-[#f1f7e8] px-2 text-slate-900";

/** イディオムの解答後の表示。単語帳の AnswerResultPanel と同じ作り(発音記号と品詞ごとの意味は無い) */
export default function IdiomResultPanel({ idiom, kind, ...rest }: Props) {
  // 解答したら正解の欄(と、その下の色の切り替え)が見える位置へ送る
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollToResult(panelRef.current);
  }, []);

  return (
    <div ref={panelRef} role="status" className="mt-6 scroll-mt-3 text-sm leading-relaxed">
      <ResultCard {...rest}>
        <div>
          <p className="flex flex-wrap items-center gap-2">
            <span className={`text-2xl font-bold ${kind === "fill" ? CORRECT_MARK : "text-slate-900"}`}>{idiom.phrase}</span>
            <PronounceButton word={idiom.phrase} />
          </p>
          <p className="mt-1 text-xl font-semibold">
            <span className={kind === "choice" ? CORRECT_MARK : "text-slate-900"}>{idiom.meaningJa}</span>
          </p>
        </div>
        <div className="border-t border-slate-200 pt-3">
          <div className="flex items-start gap-2">
            <IdiomExample example={idiom.example} className="flex-1 text-base text-slate-700" />
            <PronounceButton word={plainExample(idiom.example)} label="例文を再生" />
          </div>
          <p className="mt-1 text-slate-500">{idiom.exampleJa}</p>
        </div>
      </ResultCard>
    </div>
  );
}
