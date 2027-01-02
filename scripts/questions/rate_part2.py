#!/usr/bin/env python3
"""TOEIC Part 2(応答問題)の難易度を、設問(問いかけ1つと応答3つ)ごとに機械的に目安判定する。

使い方(リポジトリのルートで):
    python3 scripts/questions/rate_part2.py            # 全設問の分布と、セットの現在の難易度との比較
    python3 scripts/questions/rate_part2.py --write    # 各設問に difficulty を書き込む(セットの difficulty は変えない)
    python3 scripts/questions/rate_part2.py --show 10  # 判定の高い・低い設問の例を出す

基準は docs/difficulty-criteria.md の「6. 設問ごとの難易度(TOEIC Part 2)」。
語の頻度の判定に rate_difficulty.py(wordfreq が必要)を使う。簡易な判定で、人の判断の代わりにはならない。
"""
import collections
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rate_difficulty as rd  # noqa: E402

BANK = Path(__file__).resolve().parents[2] / "backend/src/main/resources/questions/listening"

TAG = re.compile(r"(,|\?)\s*(right|correct|isn't it|don't you|doesn't it|aren't you|didn't you|won't you|haven't you)\??$", re.I)
NEG = re.compile(r"^(isn't|aren't|wasn't|weren't|don't|doesn't|didn't|haven't|hasn't|won't|couldn't|shouldn't|wouldn't|can't)\b", re.I)
WH_SIMPLE = re.compile(r"^(when|where|who|whose|how many|how much|how long|how often|how far|what time)\b", re.I)
WH_COMPLEX = re.compile(r"^(why|how|what|which)\b", re.I)
REQUEST = re.compile(r"^(would you|could you|can you|will you|would you mind|why don't|how about|shall|do you mind|would you like)\b", re.I)
STOP = set("the a an and or but of to in on at for with from by as is are was were be been it its this that these those i you he she we they me him her us them my your his our their do does did have has had will would can could should may might not no so if then than there here what when where who why how which about into over after before up down out off just very too also more most some any all each one two three get got go going".split())


def stem(w):
    return re.sub(r"(ing|ed|es|s|e)$", "", w) if len(w) > 4 else w


def content_words(t):
    return {stem(w) for w in (x.lower() for x in rd.tokens(t)) if len(w) >= 3 and w not in STOP}


def qtype(q):
    x = q.strip()
    if not x.endswith("?"):
        return "stmt"
    if TAG.search(x) or NEG.match(x):
        return "neg/tag"
    if WH_SIMPLE.match(x):
        return "wh-simple"
    if WH_COMPLEX.match(x):
        return "wh-complex"
    if REQUEST.match(x):
        return "request"
    if " or " in x:
        return "choice"
    return "yn"


QTYPE_SCORE = {"wh-simple": 1, "wh-complex": 2, "yn": 2, "request": 3, "choice": 3, "neg/tag": 4, "stmt": 4}
QTYPE_LABEL = {"wh-simple": "疑問詞(When・Where・Who・数)", "wh-complex": "疑問詞(Why・How・What・Which)", "yn": "Yes/No",
               "request": "依頼・提案・勧誘", "choice": "選択疑問", "neg/tag": "否定疑問・付加疑問", "stmt": "平叙文"}


def directness(q, qt):
    """正解の応答の直接性。解説に書かれた応答の型から判定する"""
    e = q["explanation"]
    s = 1
    if "賛成" in e or "同意" in e or "承諾" in e or "了承" in e:
        s = 2
    if "聞いて" in e:
        s = 3
    if "質問で返" in e or "遠回し" in e or "分から" in e:
        s = 4
    if qt == "stmt":
        s = max(s, 4)
    return s


def trap_strength(q):
    """誤答のひっかけの強さ。解説に書かれた型の数と、似た音の有無から判定する"""
    e = q["explanation"]
    pts = 1.0
    if "似た音" in e:
        pts += 1.5
    if "同じ語" in e:
        pts += 1.0
    for k in ("連想", "Yes", "疑問詞", "時制", "主語", "期間", "別の"):
        if k in e:
            pts += 0.5
    return min(5, round(pts + 1e-9))


def wording(q):
    """語彙と長さ。問いかけと応答の語数、語の頻度から判定する"""
    right = q["choices"]["ABC".index(q["answer"])]
    text = q["question"] + " " + " ".join(q["choices"])
    n = len(rd.tokens(text))
    rare = rd.rare_rate(text)
    return round((rd.band(n, [24, 30, 36, 44]) + rd.band(rare, [4, 8, 12, 16])) / 2 + 0.01)


def paraphrase(q):
    """正解が問いかけの語をそのまま使うと易しく、使わない(言い換える)と難しい"""
    right = q["choices"]["ABC".index(q["answer"])]
    shared = content_words(q["question"]) & content_words(right)
    return 1 if shared else 3


def rate(q):
    qt = qtype(q["question"])
    items = {
        "問いかけの型": QTYPE_SCORE[qt],
        "応答の直接性": directness(q, qt),
        "語彙・長さ": wording(q),
        "ひっかけ": trap_strength(q),
        "言い換え": paraphrase(q),
    }
    m = sum(items.values()) / len(items)
    return round(m, 2), rd.level(round(m + 1e-9, 4)), items, qt


def load():
    out = []
    for f in sorted(BANK.glob("*.json")):
        data = json.loads(f.read_text(encoding="utf-8"))
        for s in data:
            if s["type"] == "toeic-part2":
                out.append((f, s))
    return out


def main(args):
    sets = load()
    rows = []
    for f, s in sets:
        for i, q in enumerate(s["questions"]):
            sc, lv, items, qt = rate(q)
            rows.append({"id": s["id"], "no": i + 1, "set": s["difficulty"], "score": sc, "level": lv, "items": items, "qt": qt, "q": q})
    dist = collections.Counter(r["level"] for r in rows)
    n = len(rows)
    print(f"設問 {n} 問({len({r['id'] for r in rows})}セット)  難易度の分布: " + " ".join(f"L{l}:{dist[l]}({100 * dist[l] / n:.0f}%)" for l in range(1, 6)))
    by_set = collections.defaultdict(list)
    for r in rows:
        by_set[r["id"]].append(r["level"])
    same = sum(1 for sid, ls in by_set.items() if round(sum(ls) / len(ls)) == next(r["set"] for r in rows if r["id"] == sid))
    print(f"セットの平均(四捨五入)と、現在のセットのラベルが一致: {same} / {len(by_set)}")
    cross = collections.Counter((r["set"], r["level"]) for r in rows)
    print("セットのラベル(行) × 設問の判定(列)")
    for sl in range(1, 6):
        print(f"  S{sl}: " + " ".join(f"{cross[(sl, l)]:4}" for l in range(1, 6)))
    tcount = collections.Counter(r["qt"] for r in rows)
    print("問いかけの型: " + ", ".join(f"{QTYPE_LABEL[k]}={v}" for k, v in tcount.most_common()))
    if "--show" in args:
        k = int(args[args.index("--show") + 1])
        for lv in (1, 5, 4):
            sample = [r for r in rows if r["level"] == lv][:k]
            print(f"\n--- 判定 L{lv} の例 ---")
            for r in sample:
                right = r["q"]["choices"]["ABC".index(r["q"]["answer"])]
                print(f"{r['id']}-{r['no']} ({r['score']}) {r['items']} Q: {r['q']['question']} / 正解: {right}")
    if "--write" in args:
        for f, s in sets:
            pass
        files = collections.defaultdict(list)
        for f, s in sets:
            files[f].append(s)
        by_key = {(r["id"], r["no"]): r["level"] for r in rows}
        for f in {f for f, _ in sets}:
            data = json.loads(f.read_text(encoding="utf-8"))
            for s in data:
                if s["type"] != "toeic-part2":
                    continue
                for i, q in enumerate(s["questions"]):
                    # 設問の先頭に難易度を書く(キーの順を、question → difficulty → choices にそろえる)
                    new = {"question": q["question"], "difficulty": by_key[(s["id"], i + 1)]}
                    new.update({k: v for k, v in q.items() if k not in ("question", "difficulty")})
                    s["questions"][i] = new
            text = "[\n" + ",\n".join("  " + json.dumps(s, ensure_ascii=False) for s in data) + "\n]\n"
            f.write_text(text, encoding="utf-8", newline="\n")
        print("\n各設問に difficulty を書き込みました(セットの difficulty は変えていません)")


if __name__ == "__main__":
    main(sys.argv[1:])
