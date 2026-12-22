#!/usr/bin/env python3
"""読解の本文を文に分け、解説を書くための下書き(空所は正解を入れる)を作る。
使い方: python3 scripts/analysis/split.py 出力先フォルダ 問題ID..."""
import json, re, sys
from pathlib import Path

GEN = Path(__file__).resolve().parents[2] / "frontend/src/generated/questions"
ABBREVIATIONS = r"(?<!\bMr\.)(?<!\bMrs\.)(?<!\bMs\.)(?<!\bDr\.)(?<!\bSt\.)(?<!\be\.g\.)(?<!\bi\.e\.)(?<!\bU\.S\.)(?<!\bvs\.)(?<!\b[A-Z]\.)"
# "an A."(成績の A)は頭文字の省略ではなく文の終わり
BOUNDARY = re.compile(
    r"(?<=\ban A\.)\s+(?=[A-Z])|"
    + ABBREVIATIONS + r"""(?:(?<=[.!?])|(?<=[.!?]["”’']))\s+(?=["“‘(]?[A-Z0-9])""")


def passages():
    result = {}
    for path in (GEN / "reading").glob("*.json"):
        answers = {a["id"]: a for a in json.loads((GEN / "answers/reading" / path.name).read_text())}
        for q in json.loads(path.read_text()):
            text = q["passage"]
            for question, answer in zip(q["questions"], answers[q["id"]]["questions"]):
                blank = question["question"]
                if re.fullmatch(r"\[\d+\]", blank):
                    text = text.replace(blank, question["choices"][ord(answer["answer"]) - ord("A")])
            result[q["id"]] = text
    return result


def sentences(text):
    """段落ごとの文の一覧"""
    return [[s.strip() for line in p.split("\n") for s in BOUNDARY.split(line) if s.strip()]
            for p in text.split("\n\n") if p.strip()]


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    texts = passages()
    for pid in sys.argv[2:]:
        lines = []
        n = 0
        for i, paragraph in enumerate(sentences(texts[pid]), 1):
            lines.append(f"# 第{i}段落")
            for s in paragraph:
                n += 1
                lines.append(f"@{n} {s}")
        (out / f"{pid}.src").write_text("\n".join(lines) + "\n")
        print(pid, n)
