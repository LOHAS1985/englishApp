import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import Header from "../../shared/components/Header";

/** 物語の各画面の枠(ヘッダー・カード・戻りのリンク)。wide は、カードを並べる一覧用の広い枠 */
export default function StoryPage({
  children,
  back,
  wide = false,
}: {
  children: ReactNode;
  back?: { to: string; label: string };
  wide?: boolean;
}) {
  return (
    <div className="min-h-screen bg-[#f0f2f5]">
      <Header />
      <div className="flex justify-center px-4 py-8 sm:px-5 sm:py-12">
        <div
          className={`w-full ${wide ? "max-w-[64rem]" : "max-w-[47.5rem]"} question-card bg-white border border-slate-200 rounded-md p-5 sm:p-8`}
        >
          {back && (
            <p className="mb-4 text-sm">
              <Link to={back.to} className="text-[#2463a8] hover:underline">
                ← {back.label}へ戻る
              </Link>
            </p>
          )}
          {children}
          <p className="mt-10 text-xs text-slate-400">
            <Link to="/" className="underline">
              ホームに戻る
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
