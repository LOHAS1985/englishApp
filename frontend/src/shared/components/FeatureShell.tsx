import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import Header from "./Header";

/**
 * 学習メニューから開く機能のトップ画面の枠。戻るリンク・題名・1行の要約の位置を、どの機能でもそろえる
 * (背景 #f0f2f5・幅 840px。カードを並べる一覧だけ wide で 64rem)。中身は画面ごとに渡す。
 * card を付けると、中身を白いカードに載せる(絞り込みと一覧を1枚にまとめる画面用)
 */
export default function FeatureShell({
  title,
  summary,
  back = { to: "/", label: "ホーム" },
  wide = false,
  card = false,
  children,
}: {
  title: string;
  /** 題名の右に出す1行の要約(例: 読了 3/24章) */
  summary?: ReactNode;
  /** 戻り先。既定はホーム。「← ○○へ戻る」と出す */
  back?: { to: string; label: string };
  wide?: boolean;
  card?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f0f2f5] text-slate-900">
      <Header />
      <main className={`mx-auto w-full ${wide ? "max-w-[64rem]" : "max-w-[840px]"} px-4 py-8 sm:px-6`}>
        <Link to={back.to} className="text-sm text-[#2463a8] hover:underline">
          ← {back.label}へ戻る
        </Link>
        <div className="mb-5 mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="font-bold text-2xl text-slate-900">{title}</h1>
          {summary && <p className="text-sm text-slate-600">{summary}</p>}
        </div>
        {card ? <div className="rounded-md border border-slate-200 bg-white p-5 sm:p-8">{children}</div> : children}
      </main>
    </div>
  );
}
