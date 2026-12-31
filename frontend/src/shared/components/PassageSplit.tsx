import type { ReactNode } from "react";

/**
 * 長文読解の本文と設問を、PC の幅(1024px 以上)では左右に並べる。本文の側は画面に貼り付けて単独でスクロールするので、
 * 設問を読み進めても本文が画面から消えない。狭い画面では何も指定せず、本文 → 設問の順に縦に並ぶ。
 * 高さは、下に単語の登録バー(WordCapture)が出ている間はその分だけ縮める(本文の末尾がバーに隠れないようにする)。
 */
export default function PassageSplit({
  passage,
  children,
  belowToolbar = false,
}: {
  passage: ReactNode;
  children: ReactNode;
  /** 画面の上端に貼り付くバーがある画面(模試)では、本文をその下に貼り付ける */
  belowToolbar?: boolean;
}) {
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      <div
        role="region"
        aria-label="本文"
        data-passage
        className={`lg:sticky lg:overflow-y-auto lg:pr-2 ${
          belowToolbar
            ? "lg:top-20 lg:max-h-[calc(100vh-6rem-var(--word-bar-height,0px))]"
            : "lg:top-4 lg:max-h-[calc(100vh-2rem-var(--word-bar-height,0px))]"
        }`}
      >
        {passage}
      </div>
      {/* 狭い画面では箱を作らない(下端に固定する「解答する」などが、本文を読んでいる間も見えるように) */}
      <div className="min-w-0 max-lg:contents">{children}</div>
    </div>
  );
}
