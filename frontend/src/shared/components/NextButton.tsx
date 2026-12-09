import type { ReactNode, Ref } from "react";

/**
 * 練習の「次の問題」。どの画面も同じ緑のボタンにそろえる(押すと次へ進む操作の色を画面ごとに変えない)。
 * 解答したらフォーカスを移して Enter で続けられるよう、ref を受け取る。
 */
export default function NextButton({
  onClick,
  children = "次の問題",
  disabled = false,
  buttonRef,
}: {
  onClick: () => void;
  children?: ReactNode;
  disabled?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={buttonRef}
      onClick={onClick}
      disabled={disabled}
      className="text-sm font-semibold text-white bg-[#8fae4e] rounded px-5 py-3 hover:bg-[#7a9843] disabled:opacity-50 transition-colors"
    >
      {children}
    </button>
  );
}
