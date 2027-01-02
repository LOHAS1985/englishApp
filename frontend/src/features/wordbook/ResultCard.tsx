import type { ReactNode, Ref } from "react";
import ActionBar from "../../shared/components/ActionBar";
import EndButton from "../../shared/components/EndButton";
import NextButton from "../../shared/components/NextButton";
import type { WordbookColor } from "../../api/client";
import ColorButtons from "./ColorButtons";
import ImportantStar from "./ImportantStar";

/**
 * 単語帳・イディオムの解答後の枠。正誤の帯 → 中身(語・意味・例文) → 色と重要語句の星 → 「次の問題」「終了する」。
 * 答えを見たときは正誤の帯を出さない
 */
export default function ResultCard({
  correct,
  revealed,
  color,
  onColorChange,
  important,
  onImportantChange,
  onNext,
  onEnd,
  nextButtonRef,
  children,
}: {
  correct: boolean;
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
  children: ReactNode;
}) {
  return (
    <>
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {!revealed && (
          <p
            className={`px-4 py-2 text-base font-semibold ${
              correct ? "bg-[#f1f7e8] text-[#6a8a3e]" : "bg-[#fbeeee] text-[#c0392b]"
            }`}
          >
            {correct ? "✓ 正解" : "✗ 不正解"}
          </p>
        )}
        <div className="space-y-3 p-4">
          {children}
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <ColorButtons value={color} onChange={onColorChange} />
            <ImportantStar value={important} onChange={onImportantChange} large />
          </div>
        </div>
      </div>
      <ActionBar>
        <div className="flex-[2] [&>button]:w-full">
          <NextButton buttonRef={nextButtonRef} onClick={onNext} />
        </div>
        <div className="flex-1 [&>button]:w-full">
          <EndButton onClick={onEnd} />
        </div>
      </ActionBar>
    </>
  );
}
