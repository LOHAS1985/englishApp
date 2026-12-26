#!/usr/bin/env python3
"""リスニング・読解の設問ごとの難易度を、docs/difficulty-criteria.md の基準で機械的に目安判定する。

設問ごとの難易度 = (セット全体の項目 + その設問自身の点)の平均を、1 章の表で難易度にしたもの。
  - セット全体の項目: 語彙・文法・情報量(文章量)・構成・専門性・解答条件など(rate_difficulty.py と同じ)
  - その設問自身の点: 推論・設問の選択肢・情報の配置(設問ごとに計算した値。セットでは平均にしていた)
TOEIC Part 2 は rate_part2.py で別に判定する。Part 1 は設問が1つなので、セットの難易度を設問に写す。

使い方(リポジトリのルートで):
    python3 scripts/questions/rate_questions.py            # 形式ごとの分布と、セットのラベルとの比較
    python3 scripts/questions/rate_questions.py --write    # 各設問に difficulty を書き込む(セットの difficulty は変えない)
"""
import collections
import json
import statistics as st
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rate_difficulty as rd  # noqa: E402

ROOT = Path(__file__).resolve().parents[2] / "backend/src/main/resources/questions"
PER_Q = ("推論", "設問選択肢", "情報配置")
TYPES = ("toeic-part3", "toeic-part4", "eiken-part1", "eiken-part2", "eiken-part3",
         "toeic-part6", "toeic-part7", "eiken-cloze", "eiken-long")


def question_levels(s):
    """設問ごとの難易度のリスト(設問の順)"""
    _, _, items = rd.rate_set(s)
    qs = rd.QSCORES[s["id"]]
    shared = {k: v for k, v in items.items() if k not in PER_Q}
    out = []
    for i in range(len(s["questions"])):
        f = dict(shared)
        for k in PER_Q:
            if k in qs:
                f[k] = max(1, min(5, qs[k][i]))
            elif k in items:
                f[k] = items[k]
        m = sum(f.values()) / len(f)
        out.append(rd.level(round(m + 1e-9, 4)))
    return out


def files():
    for d in ("listening", "reading"):
        for f in sorted((ROOT / d).glob("*.json")):
            yield f, json.loads(f.read_text(encoding="utf-8"))


def main(args):
    per_type = collections.defaultdict(collections.Counter)
    set_vs = collections.defaultdict(collections.Counter)
    changed = []
    for f, data in files():
        dirty = False
        for s in data:
            t = s["type"]
            if t == "toeic-part2":
                continue
            if t == "toeic-part1":
                lv = [s["difficulty"]] * len(s["questions"])
            elif t in TYPES:
                lv = question_levels(s)
            else:
                continue
            for l in lv:
                per_type[t][l] += 1
            for l in lv:
                set_vs[t][(s["difficulty"], l)] += 1
            if "--write" in args:
                for i, q in enumerate(s["questions"]):
                    new = {"question": q["question"], "difficulty": lv[i]}
                    new.update({k: v for k, v in q.items() if k not in ("question", "difficulty")})
                    s["questions"][i] = new
                dirty = True
        if dirty:
            changed.append(f)
            oneline = f.read_text(encoding="utf-8").lstrip().startswith('[\n  {"')
            text = ("[\n" + ",\n".join("  " + json.dumps(x, ensure_ascii=False) for x in data) + "\n]\n") if oneline \
                else json.dumps(data, ensure_ascii=False, indent=2) + "\n"
            f.write_text(text, encoding="utf-8", newline="\n")
    print("形式          設問  難易度の分布 L1〜L5 (設問ごと)")
    for t in ("toeic-part1",) + TYPES:
        c = per_type[t]
        n = sum(c.values())
        print(f"{t:12} {n:5}  " + " ".join(f"{c[l]:4}({100 * c[l] / n:2.0f}%)" for l in range(1, 6)))
    if "--write" in args:
        print(f"\n{len(changed)} ファイルの各設問に difficulty を書き込みました(セットの difficulty は変えていません)")


if __name__ == "__main__":
    main(sys.argv[1:])
