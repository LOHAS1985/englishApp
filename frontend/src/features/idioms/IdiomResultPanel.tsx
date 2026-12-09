import type { Ref } from "react";
import type { Idiom, IdiomColor } from "../../api/client";
import EndButton from "../../shared/components/EndButton";
import ColorButtons from "../wordbook/ColorButtons";
import PronounceButton from "../wordbook/PronounceButton";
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
  onNext: () => void;
  onEnd: () => void;
  /** 解答したら「次の問題」にフォーカスを移す(Enter で続けられる)ため */
  nextButtonRef: Ref<HTMLButtonElement>;
}

/** 正解を強調する囲み(単語帳の AnswerResultPanel と同じ) */
const CORRECT_MARK = "rounded border border-[#6a8a3e] bg-[#f1f7e8] px-2 font-semibold text-slate-900";

/** イディオムの解答後の表示。単語帳の AnswerResultPanel と同じ並び(語句・訳 → 例文 → 色 → 次の問題) */
export default function IdiomResultPanel({ idiom, kind, correct, revealed, color, onColorChange, onNext, onEnd, nextButtonRef }: Props) {
  return (
    <div role="status" className="mt-6 space-y-3 text-sm leading-relaxed">
      <section className="rounded border border-slate-200 bg-white p-4">
        {!revealed && (
          <p className={`font-semibold ${correct ? "text-[#6a8a3e]" : "text-[#c0392b]"}`}>{correct ? "✓ 正解" : "✗ 不正解"}</p>
        )}
        <p className={`flex flex-wrap items-center gap-2 text-slate-700 ${revealed ? "" : "mt-2"}`}>
          <PronounceButton word={idiom.phrase} />
          {kind === "fill" ? <span className={CORRECT_MARK}>{idiom.phrase}</span> : idiom.phrase}
          {kind === "choice" ? (
            <span className={`ml-2 ${CORRECT_MARK}`}>{idiom.meaningJa}</span>
          ) : (
            <span className="ml-2 text-slate-500">{idiom.meaningJa}</span>
          )}
        </p>
      </section>

      <section className="rounded border border-slate-200 bg-white p-4">
        <div className="text-slate-600 flex items-start gap-2">
          <IdiomExample example={idiom.example} className="flex-1" />
          <PronounceButton word={plainExample(idiom.example)} label="例文を再生" />
        </div>
        <p className="text-slate-500 mt-1">{idiom.exampleJa}</p>
      </section>

      <section className="rounded border border-slate-200 bg-white p-4">
        <p className="text-xs text-slate-500 mb-2">このイディオムの色</p>
        <ColorButtons value={color} onChange={onColorChange} />
      </section>

      <div className="flex flex-wrap gap-3">
        <button
          ref={nextButtonRef}
          onClick={onNext}
          className="text-sm font-semibold text-white bg-[#8fae4e] rounded px-5 py-3 hover:bg-[#7a9843] transition-colors"
        >
          次の問題
        </button>
        <EndButton onClick={onEnd} />
      </div>
    </div>
  );
}
