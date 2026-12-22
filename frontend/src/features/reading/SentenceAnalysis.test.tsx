// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import SentenceAnalysis, { type Chunk, type PassageAnalysis } from "./SentenceAnalysis";

afterEach(cleanup);

const analyses = import.meta.glob<PassageAnalysis>("../../content/readingAnalysis/*.json", {
  import: "default",
  eager: true,
});

interface Passage {
  id: string;
  passage: string;
  questions: { question: string; choices: string[] }[];
}
interface Answers {
  id: string;
  questions: { answer: string }[];
}
const load = <T,>(files: Record<string, T[]>) => Object.values(files).flat();
const passages = load(import.meta.glob<Passage[]>("../../generated/questions/reading/*.json", { import: "default", eager: true }));
const answers = load(import.meta.glob<Answers[]>("../../generated/questions/answers/reading/*.json", { import: "default", eager: true }));

/** 空所に正解を入れた本文の英数字だけ(区切り方や記号の違いは見ない) */
function expected(id: string): string {
  const passage = passages.find((p) => p.id === id)!;
  const answer = answers.find((a) => a.id === id)!;
  let text = passage.passage;
  passage.questions.forEach((q, i) => {
    if (/^\[\d+\]$/.test(q.question)) {
      text = text.replace(q.question, q.choices[answer.questions[i]!.answer.charCodeAt(0) - 65]!);
    }
  });
  return letters(text);
}
const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const chunkText = (chunks: Chunk[]) => letters(chunks.map((c) => c.en).join(""));

describe("一文ずつの文法解説", () => {
  it("どの題の解説も、文と区切りをつなげると本文と一致する(本文を直したら解説も作り直す)", () => {
    for (const [path, data] of Object.entries(analyses)) {
      expect(path).toContain(data.id);
      const sentences = data.paragraphs.flat();
      expect(letters(sentences.map((s) => s.en).join("")), data.id).toBe(expected(data.id));
      for (const s of sentences) {
        expect(chunkText(s.chunks), `${data.id}: ${s.en}`).toBe(letters(s.en));
        expect(s.pattern && s.structure && s.ja, `${data.id}: ${s.en}`).toBeTruthy();
      }
    }
  });

  it("文を押すと区切りと訳が開く", async () => {
    const user = userEvent.setup();
    render(<SentenceAnalysis passageId="r0003" />, { wrapper: MemoryRouter });
    const first = "In recent years, beekeeping has become surprisingly popular in large cities.";
    await user.click(await screen.findByText(first));
    expect(await screen.findByText("第2文型(SVC)")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "教科書で確認" }).length).toBeGreaterThan(0);
  });
});
