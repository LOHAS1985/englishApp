"""単語帳の同梱語で、穴埋めの答えが2つになりうる組を洗い出す。

穴埋めは「頭文字と文字数」(2語以上の語は語ごとの頭文字と文字数)のヒントと例文の訳を出す。品詞が同じほかの語の変化形に、頭文字と文字数が同じで
訳(meaningJa・senses)が重なるものがあると、その語を入れても文が通ってしまうことがある。
機械的に候補を出すだけなので、人(または Claude)が例文と訳を見て判断する。
- 時制・数・前置詞・訳で区別できる → wordbook_hints_reviewed.txt に書く(次からは出さない)
- 区別できない → 例文を変えるか、例文の "accept" に別解(その形)を足す(BundledWordsTests が形を検査する)
新しく足した語の分だけ確かめればよい。

usage: python -I scripts/questions/wordbook_hints.py   (リポジトリの直下で実行。候補が無ければ終了コード 0)
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORDS = os.path.join(ROOT, "backend", "src", "main", "resources", "questions", "wordbook", "*.json")
REVIEWED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "wordbook_hints_reviewed.txt")


def shape(text: str) -> tuple:
    """穴埋めのヒントの形。語ごとの頭文字と文字数(1語なら a________ (9文字)、2語以上なら d__ t_ (2語))"""
    return tuple((t[0], len(t)) for t in text.lower().split())


def forms(word: str, pos: str) -> set[str]:
    """品詞ごとの規則変化の形(動詞は3単現・過去・-ing、名詞は複数形、形容詞は原形だけ)。
    2語以上の語(due to など)は、アプリ(WordForms)と同じく先頭の語だけを変化させる"""
    w = word.lower()
    if " " in w:
        head, rest = w.split(" ", 1)
        return {f + " " + rest for f in forms(head, pos)}
    if pos == "adj":
        return {w}
    if w.endswith(("s", "x", "z", "ch", "sh")):
        plural = w + "es"
    elif re.search(r"[^aeiou]y$", w):
        plural = w[:-1] + "ies"
    else:
        plural = w + "s"
    if pos == "n":
        return {w, plural}
    if w.endswith("e"):
        past, ing = w + "d", w[:-1] + "ing"
    elif re.search(r"[^aeiou]y$", w):
        past, ing = w[:-1] + "ied", w + "ing"
    else:
        past, ing = w + "ed", w + "ing"
    out = {w, plural, past, ing}
    # 子音を重ねる形(stop → stopped)も拾う(重ねない語でも、候補が増えるだけで害はない)
    if re.search(r"[^aeiou][aeiou][bdgklmnprt]$", w):
        out |= {w + w[-1] + "ed", w + w[-1] + "ing"}
    return out


def meaning_tokens(w: dict) -> set[str]:
    text = w["meaningJa"] + " " + " ".join(s["meaningJa"] for s in w.get("senses", []))
    return set(re.findall(r"[一-鿿]{2,}", text))


def main() -> int:
    words = []
    for path in sorted(glob.glob(WORDS)):
        with open(path, encoding="utf-8") as f:
            words += json.load(f)
    reviewed = set()
    if os.path.exists(REVIEWED):
        with open(REVIEWED, encoding="utf-8") as f:
            for line in f:
                line = line.split("#")[0].strip()
                if line:
                    reviewed.add(tuple(line.split()[:2]))

    found = 0
    for target in words:
        answer = target["example"]["answer"].lower()
        accepted = {x.lower() for x in target["example"].get("accept", [])}
        mine = meaning_tokens(target)
        for other in words:
            # 品詞が違う語は、文の形で入らない
            if other is target or other["pos"] != target["pos"] or (target["id"], other["id"]) in reviewed:
                continue
            # 別解(example.accept)に入れた形は正解になるので、候補にしない
            rivals = [f for f in forms(other["word"], other["pos"])
                      if shape(f) == shape(answer) and f not in accepted]
            common = mine & meaning_tokens(other)
            if rivals and common:
                found += 1
                blank = target["example"]["en"].replace(target["example"]["answer"], "_" * len(answer))
                print(f"{target['id']} {other['id']}  {answer} ⇔ {'/'.join(sorted(rivals))}  (訳の重なり: {','.join(sorted(common))})")
                print(f"    {blank}")
                print(f"    {target['example']['ja']}")
    print(f"候補 {found} 件(確かめて問題なければ {os.path.basename(REVIEWED)} に「対象のID 相手のID」を足す)")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
