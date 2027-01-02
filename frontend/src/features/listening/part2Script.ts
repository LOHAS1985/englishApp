/**
 * TOEIC Part 2 の台本(ListeningQuestionBank.withPart2Script が組み立てる)を扱う。1セット1問なので通常は1ブロックだけ。
 * 「Narrator: Number N.」の行がある台本(古いサーバー)は、その行で分けて番号の行を外す。
 */
const NUMBER_LINE = /^Narrator: Number \d+\.$/;

export function splitPart2Script(script: string): string[] {
  const blocks: string[][] = [];
  for (const line of script.split("\n")) {
    if (NUMBER_LINE.test(line) || blocks.length === 0) blocks.push([]);
    if (!NUMBER_LINE.test(line)) blocks[blocks.length - 1].push(line);
  }
  return blocks.map((lines) => lines.join("\n").trim());
}

/** 1問ぶんの台本(問いかけの行+「(A) ...」「(B) ...」「(C) ...」の行)を、問いかけと応答の英文に分ける */
export function parsePart2Block(block: string): { question: string; choices: string[] } | null {
  const lines = block.split("\n").map((l) => l.replace(/^[A-Za-z]+( \d)?: /, ""));
  const choices = lines.slice(1).map((l) => l.replace(/^\([A-C]\) /, ""));
  return lines[0] && choices.length > 0 ? { question: lines[0], choices } : null;
}
