#!/usr/bin/env python3
"""
ディクテーション用に、リスニングの音声(GitHub Releases の <セットID>.mp3)を1文ずつに区切る時刻を作る。

なぜ: 音声は1セット1ファイルで置いてあり、文ごとの音声はない。文ごとに作り直すとファイルが数千に増えるので、
既存の mp3 の無音の位置から各文の開始・終了の時刻を求め、画面は同じ mp3 のその区間だけを再生する。

しくみ: 台本を文に分け(話者名は読まれないので除く)、ffmpeg の silencedetect で無音の区間を取る。
無音は文の切れ目だけでなくカンマでも入るので、「文の長さ(文字数)に比例した長さになる切れ目の組み合わせ」を
動的計画法で選ぶ。行(話者)の切れ目は generate_tts.py が長めの無音を入れるので、長い無音に必ず合わせる。
文の長さと区間の長さが大きくずれたセットは、区切りを信用できないので出力しない(ディクテーションに出さない)。

出力: backend/src/main/resources/questions/dictation/timings.json
  { "<セットID>": [ { "text": "文", "start": 秒, "end": 秒 }, ... ], ... }
台本を直したら、そのセットの音声を作り直して(pregenerate.py --ids)から、これも --ids で作り直す。
文の text が台本と合っているかは DictationBankTests が CI で確かめる。

使い方(リポジトリのルートで。ffmpeg が要る):
  python scripts/audio/dictation_timings.py              # 対象の全セット(既にあるセットは飛ばす)
  python scripts/audio/dictation_timings.py --ids l0001  # 指定したセットだけ作り直す
"""
import argparse
import json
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
# 行(話者)の切れ目の無音はこれ以上ある(generate_tts.py の行間の無音 + 前後に残した無音)
LINE_GAP = 0.42
# 区間の長さが文字数からの見込みとこれ以上ずれたら、区切りを信用しない
MAX_DEVIATION = 0.6
PAD = 0.08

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


def silences(mp3):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(mp3), "-af", "silencedetect=noise=-40dB:d=0.12",
                        "-f", "null", "-"], capture_output=True, text=True)
    starts = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", r.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    dur = float(re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr).group(3)) + \
        60 * float(re.search(r"Duration: (\d+):(\d+)", r.stderr).group(2))
    sil = list(zip(starts, ends))
    if len(starts) > len(ends):  # 末尾の無音が最後まで続く
        sil.append((starts[-1], dur))
    return [(max(0.0, s), e) for s, e in sil], dur


def weight(s):
    # 読み上げの長さの見込み。文字数に、文末・カンマの間を少し足す
    return len(s) + 6 + 4 * s.count(",")


def align(sents, sil, dur):
    """文の切れ目に使う無音を選ぶ。返り値は [(start, end)] か、信用できなければ None"""
    n = len(sents)
    # 音声の頭と終わりの無音を除いた、話している範囲
    speech_start = sil[0][1] if sil and sil[0][0] <= 0.05 else 0.0
    speech_end = sil[-1][0] if sil and sil[-1][1] >= dur - 0.05 else dur
    inner = [x for x in sil if x[0] > speech_start + 0.05 and x[1] < speech_end - 0.05]
    if len(inner) < n - 1:
        return None
    total_w = sum(weight(s) for s, _ in sents)
    k = (speech_end - speech_start) / total_w
    # dp[i][j]: i 番目の文の終わりを inner[j] に合わせたときの最小コスト
    INF = float("inf")
    m = len(inner)
    bound = lambda j: inner[j][1] if j >= 0 else speech_start  # 次の文の開始
    def seg_cost(i, a, b_start):
        d = b_start - bound(a)
        exp = k * weight(sents[i][0])
        return ((d - exp) / exp) ** 2
    def cut_penalty(i, j):
        long_gap = inner[j][1] - inner[j][0] >= LINE_GAP
        kind = sents[i][1]
        if kind == "change" and not long_gap:
            return 50.0
        if kind == "none" and long_gap:
            return 50.0
        return 0.0
    dp = [[INF] * m for _ in range(n - 1)]
    back = [[-1] * m for _ in range(n - 1)]
    for j in range(m):
        dp[0][j] = seg_cost(0, -1, inner[j][0]) + cut_penalty(0, j)
    for i in range(1, n - 1):
        for j in range(i, m):
            best, arg = INF, -1
            for p in range(i - 1, j):
                if dp[i - 1][p] == INF:
                    continue
                c = dp[i - 1][p] + seg_cost(i, p, inner[j][0])
                if c < best:
                    best, arg = c, p
            if arg >= 0:
                dp[i][j] = best + cut_penalty(i, j)
                back[i][j] = arg
    if n == 1:
        cuts = []
    else:
        best, last = INF, -1
        for j in range(m):
            if dp[n - 2][j] == INF:
                continue
            c = dp[n - 2][j] + seg_cost(n - 1, j, speech_end)
            if c < best:
                best, last = c, j
        if last < 0:
            return None
        cuts = [last]
        for i in range(n - 2, 0, -1):
            cuts.append(back[i][cuts[-1]])
        cuts.reverse()
        # 行の切れ目に合わない選び方しかないなら信用しない
        if any(cut_penalty(i, j) > 0 for i, j in enumerate(cuts)):
            return None
    spans = []
    for i in range(n):
        st = speech_start if i == 0 else inner[cuts[i - 1]][1]
        en = speech_end if i == n - 1 else inner[cuts[i]][0]
        exp = k * weight(sents[i][0])
        if abs((en - st) - exp) / exp > MAX_DEVIATION:
            return None
        spans.append((round(max(0.0, st - PAD), 2), round(min(dur, en + PAD), 2)))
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
            sil, dur = silences(mp3)
            spans = align(sents, sil, dur)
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
