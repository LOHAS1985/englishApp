import { useEffect, useRef, type ReactNode } from "react";

/**
 * 「解答する」「次の問題」などの操作の列。スマホ・タブレット(1024px 未満)では画面の下端に固定して、
 * スクロールしなくても押せるようにする(単語の登録バーが出ている間は、その上に置く)。
 * sticky が効く範囲は親の要素の中なので、問題全体を囲む要素の直下に置く。
 * 右下の「辞書」ボタンが重ならないように、列の高さを --action-bar-height に出す。
 *
 * bg-white は、ダークの色の置き換えが効くよう、幅の指定(max-lg: など)を付けない
 */
export default function ActionBar({
  children,
  stickyOnWide = false,
  className = "",
}: {
  children: ReactNode;
  /** 本文と設問を左右に並べる画面は、PC の幅でも下端に固定する */
  stickyOnWide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = ref.current;
    if (!bar || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty("--action-bar-height", `${bar.offsetHeight}px`));
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--action-bar-height");
    };
  }, []);
  const sticky = stickyOnWide
    ? "sticky bottom-[var(--word-bar-height,0px)] z-20"
    : "max-lg:sticky max-lg:bottom-[var(--word-bar-height,0px)] max-lg:z-20";
  return (
    <div ref={ref} data-action-bar className={`mt-4 bg-white py-3 ${sticky} ${className}`}>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}
