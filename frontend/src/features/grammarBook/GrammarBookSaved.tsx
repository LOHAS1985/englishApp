import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { SavedItemRef } from "../../api/grammarBook";
import { chapterById } from "../../content/grammarBook/chapters";
import type { Chapter } from "../../content/grammarBook/types";
import FeatureShell from "../../shared/components/FeatureShell";
import { ItemView, SaveButton } from "./BookParts";
import { loadChapter } from "./loadChapter";
import { itemKey, useSavedItems } from "./savedItems";

/** 保存した項目の一覧。章の順に並べ、見出しを押すとその場で解説と例文を開く */
export default function GrammarBookSaved() {
  const { items } = useSavedItems();
  // 本文は、保存した項目がある章だけを読む
  const chapterIds = [...new Set(items.map((i) => i.chapterId))]
    .filter((id) => chapterById(id))
    .sort((a, b) => chapterById(a)!.no - chapterById(b)!.no);
  const wanted = chapterIds.join(",");
  const [chapters, setChapters] = useState<Record<string, Chapter | null>>({});
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let alive = true;
    for (const id of wanted ? wanted.split(",") : []) {
      void loadChapter(id).then((chapter) => {
        if (alive) setChapters((prev) => ({ ...prev, [id]: chapter }));
      });
    }
    return () => {
      alive = false;
    };
  }, [wanted]);

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <FeatureShell title="保存した項目" summary={`${items.length}件`} back={{ to: "/grammar-book", label: "文法の教科書" }}>
      {chapterIds.length === 0 && <p className="text-sm text-slate-600">保存した項目はまだありません。</p>}
      {chapterIds.map((id) => {
        const info = chapterById(id)!;
        const chapter = chapters[id];
        return (
          <section key={id} className="mt-6 first:mt-0">
            <h2 className="mb-2 font-bold text-lg text-slate-900">
              第{info.no}章 {info.title}
            </h2>
            {chapter === undefined ? (
              <p className="text-sm text-slate-400">読み込み中…</p>
            ) : (
              <ul className="space-y-2">
                {inBookOrder(chapter, items.filter((i) => i.chapterId === id)).map((ref) => {
                  const key = itemKey(ref);
                  return (
                    <SavedRow key={key} saveRef={ref} chapter={chapter} open={open.has(key)} onToggle={() => toggle(key)} />
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </FeatureShell>
  );
}

/** 本文に出てくる順に並べる。本文に無いもの(見出しが変わった)は後ろに置く */
function inBookOrder(chapter: Chapter | null, refs: SavedItemRef[]): SavedItemRef[] {
  const keys = (chapter?.sections ?? []).flatMap((s) => s.items.map((i) => `${s.id}\n${i.heading}`));
  const order = new Map(keys.map((k, n) => [k, n]));
  const at = (r: SavedItemRef) => order.get(`${r.sectionId}\n${r.heading}`) ?? order.size;
  return [...refs].sort((a, b) => at(a) - at(b));
}

function SavedRow({
  saveRef,
  chapter,
  open,
  onToggle,
}: {
  saveRef: SavedItemRef;
  chapter: Chapter | null;
  open: boolean;
  onToggle: () => void;
}) {
  const section = chapter?.sections.find((s) => s.id === saveRef.sectionId);
  const index = section?.items.findIndex((i) => i.heading === saveRef.heading) ?? -1;

  // 本文の見出しが書き換わったものは開けないので、外すことだけできるようにする
  if (!section || index < 0) {
    return (
      <li className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <span className="text-sm text-slate-500">{saveRef.heading}(本文が変わり、開けません)</span>
        <SaveButton item={saveRef} />
      </li>
    );
  }

  const params = new URLSearchParams({ section: section.id, item: String(index) });
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-start gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:bg-slate-50"
      >
        <span aria-hidden className="text-slate-400">
          {open ? "▾" : "▸"}
        </span>
        <span className="text-sm font-semibold text-slate-900">{saveRef.heading}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <ItemView item={section.items[index]} label={section.title} saveRef={saveRef} />
          <p className="text-right">
            <Link to={`/grammar-book/${saveRef.chapterId}?${params.toString()}`} className="text-sm text-[#2463a8] hover:underline">
              本文で開く →
            </Link>
          </p>
        </div>
      )}
    </li>
  );
}
