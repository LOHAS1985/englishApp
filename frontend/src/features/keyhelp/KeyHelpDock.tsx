import { Fragment, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { saveAutoNext, useAutoNextSetting } from "../../shared/autoNext";
import { isTypingTarget } from "../../shared/quizKeys";
import { KEY_HELP } from "./keyHelp";
import { OPEN_KEY_HELP } from "./openKeyHelp";

/** ヘルプを出さない画面(管理画面) */
const HIDDEN_PATHS = ["/admin"];

/**
 * どの画面からでもキー操作を確かめられる、右下のボタン(PC の幅)とパネル。辞書と同じく、画面は覆わない。
 * ? キーかヘッダーのメニューの「キー操作」でも開く
 */
export default function KeyHelpDock() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const autoNext = useAutoNextSetting();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_KEY_HELP, onOpen);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_KEY_HELP, onOpen);
    };
  }, []);

  if (HIDDEN_PATHS.includes(pathname)) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden sm:block fixed right-32 bottom-[calc(var(--action-bar-height,0px)+0.75rem)] lg:bottom-3 z-30 rounded-full border border-slate-300 bg-[#16233d] px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#23365c]"
      >
        ⌨ キー操作
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="キー操作"
      className="fixed inset-x-0 bottom-0 z-45 flex max-h-[70vh] flex-col rounded-t-xl border border-slate-300 bg-white shadow-lg sm:inset-x-auto sm:right-3 sm:bottom-3 sm:max-h-[80vh] sm:w-96 sm:rounded-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
        <h2 className="text-sm font-bold text-slate-900">キー操作</h2>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-slate-500 hover:text-slate-900">
          閉じる
        </button>
      </div>
      <div className="overflow-y-auto px-4 py-3">
        {KEY_HELP.map((section) => (
          <section key={section.title} className="mb-4">
            <h3 className="mb-2 text-xs font-semibold text-slate-500">{section.title}</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              {section.rows.map(([keys, description]) => (
                <Fragment key={description}>
                  <dt className="flex flex-wrap items-start gap-1">
                    {keys.map((k) => (
                      <kbd key={k} className="rounded border border-slate-300 bg-slate-50 px-1.5 font-mono text-xs text-slate-800">
                        {k}
                      </kbd>
                    ))}
                  </dt>
                  <dd className="text-slate-700">{description}</dd>
                </Fragment>
              ))}
            </dl>
          </section>
        ))}
        <p className="mb-3 text-xs text-slate-500">ボタンをキーで押すときは Space を使います。</p>
        <label className="flex items-center gap-2 border-t border-slate-200 pt-3 text-sm text-slate-700">
          <input type="checkbox" checked={autoNext} onChange={(e) => saveAutoNext(e.target.checked)} />
          正解したら自動で次へ
        </label>
      </div>
    </div>
  );
}
