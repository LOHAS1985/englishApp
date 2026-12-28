#!/usr/bin/env python3
"""
ディクテーション用に、リスニングの音声(GitHub Releases の <セットID>.mp3)を1文ずつに区切る時刻を作る。

なぜ: 音声は1セット1ファイルで置いてあり、文ごとの音声はない。文ごとに作り直すとファイルが数千に増えるので、
既存の mp3 の無音の位置から各文の開始・終了の時刻を求め、画面は同じ mp3 のその区間だけを再生する。

しくみ: 台本を文に分け(話者名は読まれないので除く)、音声の包絡から音節の山を数える(音節数が台本とほぼ一致する)。
読点や電話番号の息継ぎも無音になるので、無音の長さや文字数の比例では文の切れ目を取り違える(2026-12-28 に、
Part 4 の l0243 で最後の3文がずれていて気づいた)。そこで「台本の音節数に比例した数の山が各文に入る切れ目の組み合わせ」を
動的計画法で選ぶ。数字は読み上げの形(電話番号は1桁ずつ)で音節を数える。話者が替わる所は長い谷(generate_tts.py が長めの間を入れる)、
行の途中は短い谷を選びやすくする。文ごとの山の数が台本の音節数と大きく違うセット(台本と音声が合っていない)は、
区切りを信用できないので出力しない(ディクテーションに出さない)。

出力: backend/src/main/resources/questions/dictation/timings.json
  { "<セットID>": [ { "text": "文", "start": 秒, "end": 秒 }, ... ], ... }
台本を直したら、そのセットの音声を作り直して(pregenerate.py --ids)から、これも --ids で作り直す。
文の text が台本と合っているかは DictationBankTests が CI で確かめる。

使い方(リポジトリのルートで。ffmpeg が要る):
  python scripts/audio/dictation_timings.py              # 対象の全セット(既にあるセットは飛ばす)
  python scripts/audio/dictation_timings.py --ids l0001  # 指定したセットだけ作り直す
"""
import argparse
import array
import json
import math
import re
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
QUESTIONS = ROOT / "backend" / "src" / "main" / "resources" / "questions" / "listening"
OUT = ROOT / "backend" / "src" / "main" / "resources" / "questions" / "dictation" / "timings.json"
RELEASE_BASE = "https://github.com/LOHAS1985/englishApp/releases/download"

# 1文ずつ書き取る形式。Part 1・2 は短い選択肢の読み上げなので対象にしない
TYPES = {"toeic-part3", "toeic-part4", "eiken-part1", "eiken-part2", "eiken-part3"}
# 数字の読み上げの音節数(0 は zero、7 は seven)
DIGIT_SYLLABLES = {"0": 2, "1": 1, "2": 1, "3": 1, "4": 1, "5": 1, "6": 1, "7": 2, "8": 1, "9": 1}
PAD = 0.08
# 1つの区間の最短の長さと、そのために足す余白の上限(秒)
MIN_SPAN = 0.45
MAX_EXTRA = 0.12

# 文末に見えても文が終わらない略語
ABBREV = re.compile(r"(?:\b(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|Inc|Ltd|Co|vs|etc|No)|\b[A-Za-z](?:\.[A-Za-z])+|\b[ap]\.m)\.$")
LABEL = re.compile(r"^\s*(?:\[|\()?\s*([A-Za-z][A-Za-z0-9_\- ]{0,50})\s*(?:\]|\))?\s*[:\-—]\s*(.*)$")


def line_content(line):
    """generate_tts.py と同じく、行頭の話者名を除いた読み上げる本文"""
    m = LABEL.match(line)
    return (m.group(2) if m else line).strip()


def split_sentences(text):
    """本文を文に分ける。. ! ? の後に空白と大文字・数字・引用符が来たら切る(略語の後では切らない)"""
    parts, cur = [], ""
    for tok in re.split(r"(\s+)", text):
        cur += tok
        if tok.strip() and re.search(r"[.!?][\"')]*$", tok) and not ABBREV.search(tok):
            parts.append(cur.strip())
            cur = ""
    if cur.strip():
        parts.append(cur.strip())
    # 次が小文字で始まる場合は文の途中(例: "...said, "Wow!" and ...")なのでつなぐ
    merged = []
    for p in parts:
        if merged and not re.match(r"[\"'(]?[A-Z0-9]", p):
            merged[-1] += " " + p
        else:
            merged.append(p)
    return merged


def speaker_of(line):
    m = LABEL.match(line)
    return m.group(1).strip().lower() if m else None


def sentences_of(script):
    """[(文, 文の後の切れ目)]。切れ目は "change"(話者が替わる行の終わり。長い無音)、
    "same"(同じ話者の次の行。無音の長さは決まらない)、"none"(行の途中。長い無音は入らない)"""
    lines = [l for l in script.splitlines() if l.strip()]
    out = []
    for n, line in enumerate(lines):
        ss = split_sentences(line_content(line))
        for i, s in enumerate(ss):
            if i < len(ss) - 1:
                kind = "none"
            elif n + 1 < len(lines) and speaker_of(lines[n + 1]) == speaker_of(line) and speaker_of(line):
                kind = "same"
            else:
                kind = "change"
            out.append((s, kind))
    return out


def syllables(text):
    """読み上げの音節数の見込み。数字は読み上げの形にして数える(電話番号は1桁ずつ、短い数は英語の数の読み方)"""
    n = 0
    for tok in re.findall(r"[A-Za-z0-9][A-Za-z0-9'’.,:\-$%]*", text):
        if re.search(r"\d", tok):
            digits = re.sub(r"\D", "", tok)
            if len(digits) >= 5 or ("-" in tok and len(digits) >= 4):
                n += sum(DIGIT_SYLLABLES[d] for d in digits)
            else:
                n += {1: 1.3, 2: 3, 3: 5, 4: 6}.get(len(digits), 7)
            if "$" in tok or "%" in tok:
                n += 2
        else:
            w = re.sub(r"[.,'’:\-]", "", tok).lower()
            if not w.isalpha():
                n += 1
            elif len(w) <= 3:
                n += 1
            else:
                w = re.sub(r"(?:[^laeiouy]es|ed|[^laeiouy]e)$", "", w)
                w = re.sub(r"^y", "", w)
                n += max(1, len(re.findall(r"[aeiouy]{1,2}", w)))
    return max(1, round(n))


def envelope(mp3):
    """音声の包絡(100Hz。250〜3500Hz の帯域の 10ms ごとの RMS)"""
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(mp3), "-af", "highpass=f=250,lowpass=f=3500",
                        "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True)
    a = array.array("h")
    a.frombytes(r.stdout[: len(r.stdout) // 2 * 2])
    n = 160
    env = [math.sqrt(sum(x * x for x in a[i:i + n]) / n) for i in range(0, len(a) - n, n)]
    return env


def smooth(x, w):
    h = w // 2
    return [sum(x[max(0, i - h):i + h + 1]) / len(x[max(0, i - h):i + h + 1]) for i in range(len(x))]


def syllable_peaks(e):
    """音節の山(包絡の局所最大)の位置(10ms 単位)。谷が浅い隣の山は1つにまとめる"""
    top = sorted(e)[int(len(e) * 0.98)]
    floor = top * 0.12
    pk = [i for i in range(2, len(e) - 2)
          if e[i] >= e[i - 1] and e[i] > e[i + 1] and e[i] > floor and e[i] == max(e[max(0, i - 6):i + 7])]
    out = []
    for i in pk:
        if out:
            j = out[-1]
            if min(e[j:i + 1]) > min(e[i], e[j]) * 0.82:
                if e[i] > e[j]:
                    out[-1] = i
                continue
        out.append(i)
    return out, floor


def align(sents, mp3):
    """文の切れ目を選ぶ。返り値は [(start, end)] か、信用できなければ None。
    台本の音節数に比例した数の音節の山が各文に入るように、山と山の間の谷から切れ目を動的計画法で選ぶ
    (読点・電話番号の息継ぎも谷になるので、文字数や無音の長さだけでは文の切れ目を取り違える)。
    話者が替わる所は長い谷、行の途中は短い谷を選びやすくする"""
    e = smooth(envelope(mp3), 5)
    pk, floor = syllable_peaks(e)
    n, N = len(sents), len(pk)
    if N < n * 2:
        return None
    syl = [syllables(s) for s, _ in sents]
    total_ratio = N / sum(syl)
    if not 0.7 <= total_ratio <= 1.3:  # 台本と音声が合っていない(台本を直して音声を作り直していない)
        return None
    # 山 g と山 g+1 の間の谷: (谷が低い範囲の始まり, 終わり, 最小点)(10ms 単位)
    gaps = []
    for a, b in zip(pk, pk[1:]):
        seg = e[a:b + 1]
        m = min(seg)
        mi = a + seg.index(m)
        thr = m + 0.12 * (min(e[a], e[b]) - m)
        lo = mi
        while lo > a and e[lo] <= thr:
            lo -= 1
        hi = mi
        while hi < b and e[hi] <= thr:
            hi += 1
        gaps.append((lo, hi, mi))
    width = lambda g: (gaps[g][1] - gaps[g][0]) * 0.01
    INF = float("inf")
    m = len(gaps)
    if m < n - 1:
        return None

    def cost(i, a, b):  # 文 i が山 a+1..b を持つ(a=-1 なら先頭から)
        exp = syl[i] * total_ratio
        return ((b - a) - exp) ** 2 / max(exp, 2.0)

    def bonus(g, i):
        w = width(g)
        c = -2.0 * min(w, 0.4)
        if sents[i][1] == "change" and w < 0.35:
            c += 4.0
        if sents[i][1] == "none" and w >= 0.45:
            c += 3.0
        return c

    dp = [[INF] * m for _ in range(n - 1)]
    back = [[-1] * m for _ in range(n - 1)]
    for g in range(m):
        dp[0][g] = cost(0, -1, g) + bonus(g, 0)
    for i in range(1, n - 1):
        for g in range(i, m):
            best, arg = INF, -1
            for p in range(i - 1, g):
                if dp[i - 1][p] < INF and dp[i - 1][p] + cost(i, p, g) < best:
                    best, arg = dp[i - 1][p] + cost(i, p, g), p
            if arg >= 0:
                dp[i][g] = best + bonus(g, i)
                back[i][g] = arg
    if n == 1:
        cuts = []
    else:
        best, last = INF, -1
        for g in range(m):
            if dp[n - 2][g] < INF and dp[n - 2][g] + cost(n - 1, g, N - 1) < best:
                best, last = dp[n - 2][g] + cost(n - 1, g, N - 1), g
        if last < 0:
            return None
        cuts = [last]
        for i in range(n - 2, 0, -1):
            cuts.append(back[i][cuts[-1]])
        cuts.reverse()
    # 山の数が台本の音節数と大きく違う文があるなら、区切りを信用しない
    bounds = [-1] + cuts + [N - 1]
    for i in range(n):
        cnt = bounds[i + 1] - bounds[i]
        exp = syl[i] * total_ratio
        if abs(cnt - exp) > max(4.0, 0.6 * exp):
            return None
    dur = len(e) * 0.01
    voiced = [i for i, x in enumerate(e) if x > floor]
    start, end = voiced[0] * 0.01, voiced[-1] * 0.01
    spans = []
    for i in range(n):
        if i == 0:
            a = start
        else:
            lo, hi, _ = gaps[cuts[i - 1]]
            a = hi * 0.01 - min(PAD, (hi - lo) * 0.005)
        if i == n - 1:
            b = end
        else:
            lo, hi, _ = gaps[cuts[i]]
            b = lo * 0.01 + min(PAD, (hi - lo) * 0.005)
        a, b = max(0.0, a - (PAD if i == 0 else 0.0)), min(dur, b + (PAD if i == n - 1 else 0.0))
        # 「Yes.」のような1語の文は区間が短すぎて聞き取りにくいので、前後の間の分だけ余白を足す(隣の文の頭に少し重なってもよい)
        if b - a < MIN_SPAN:
            pad = min(MAX_EXTRA, (MIN_SPAN - (b - a)) / 2)
            a, b = max(0.0, a - pad), min(dur, b + pad)
        spans.append((round(a, 2), round(b, 2)))
    return spans


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ids", nargs="*")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--audio-dir", help="mp3 を置いたフォルダ(無ければ Releases から取る)")
    args = ap.parse_args()

    sets = []
    for f in sorted(QUESTIONS.glob("*.json")):
        for s in json.loads(f.read_text(encoding="utf-8")):
            if s["type"] in TYPES and s.get("script"):
                sets.append(s)
    data = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    if args.ids:
        sets = [s for s in sets if s["id"] in args.ids]
    else:
        sets = [s for s in sets if s["id"] not in data]
    if args.limit:
        sets = sets[: args.limit]

    skipped = []
    with tempfile.TemporaryDirectory() as tmp:
        for idx, s in enumerate(sets, 1):
            sid = s["id"]
            if args.audio_dir and (Path(args.audio_dir) / f"{sid}.mp3").exists():
                mp3 = Path(args.audio_dir) / f"{sid}.mp3"
            else:
                n = int(sid[1:])
                mp3 = Path(tmp) / f"{sid}.mp3"
                try:
                    urllib.request.urlretrieve(f"{RELEASE_BASE}/audio-{n // 1000 + 1}/{sid}.mp3", mp3)
                except Exception as e:  # 置いていない音声は飛ばす
                    skipped.append((sid, f"download: {e}"))
                    continue
            sents = sentences_of(s["script"])
            spans = align(sents, mp3)
            if mp3.parent == Path(tmp):
                mp3.unlink()
            if spans is None:
                skipped.append((sid, "align"))
                data.pop(sid, None)
            else:
                data[sid] = [{"text": t, "start": a, "end": b} for (t, _), (a, b) in zip(sents, spans)]
            if idx % 20 == 0:
                print(f"{idx}/{len(sets)} done, skipped {len(skipped)}", flush=True)
                OUT.parent.mkdir(parents=True, exist_ok=True)
                OUT.write_text(json.dumps(dict(sorted(data.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dict(sorted(data.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"written {len(data)} sets to {OUT.relative_to(ROOT)}; skipped {len(skipped)}")
    for sid, why in skipped:
        print("  skip", sid, why)


if __name__ == "__main__":
    sys.exit(main())
