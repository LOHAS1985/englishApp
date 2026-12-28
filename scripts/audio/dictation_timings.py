#!/usr/bin/env python3
"""
ディクテーション用に、リスニングの音声(GitHub Releases の <セットID>.mp3)を1文ずつに区切る時刻を作る。

なぜ: 音声は1セット1ファイルで置いてあり、文ごとの音声はない。文ごとに作り直すとファイルが数千に増えるので、
既存の mp3 の無音の位置から各文の開始・終了の時刻を求め、画面は同じ mp3 のその区間だけを再生する。

しくみ: 台本を文に分け(話者名は読まれないので除く)、台本の語を音声に強制アライメント(pocketsphinx。モデルは
pip のパッケージに同梱)して、各文の最初の語と最後の語がどこで読まれているかを求め、その間の無音で区切る。
区切りは必ず無音の中に置く(声の途中では切らない)。音声は generate_tts.py が行ごとに作ってつなぐので、
話者が替わる所の無音は約0.5秒、それ以外の文の切れ目は約0.25秒になる。この長さに合わない区切りが1つでもあるセット
(台本と音声が合っていない・アライメントを取り違えた)は出力しない(ディクテーションに出さない)。
以前の方法(2026-12-28 の v1.42.10。音節の山を数える)は無音を使わず、536セット中406セットで声の途中を切っていた。

出力: backend/src/main/resources/questions/dictation/timings.json
  { "<セットID>": [ { "text": "文", "start": 秒, "end": 秒 }, ... ], ... }
台本を直したら、そのセットの音声を作り直して(pregenerate.py --ids)から、これも --ids で作り直す。
文の text が台本と合っているかは DictationBankTests が CI で確かめる。
区間を足したセットで、1行の英文と日本語訳の文の数が合わない行があると DictationBankTests が失敗するので、
questions/dictation/translation-groups.json に対応を書く(docs/question-authoring.md)。

使い方(リポジトリのルートで。ffmpeg と `pip install pocketsphinx` が要る):
  python scripts/audio/dictation_timings.py              # 対象の全セット(既にあるセットは飛ばす)
  python scripts/audio/dictation_timings.py --ids l0001  # 指定したセットだけ作り直す
  python scripts/audio/dictation_timings.py --all        # 全セットを作り直す(区切り方を変えたとき)
"""
import argparse
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
QUESTIONS = ROOT / "backend" / "src" / "main" / "resources" / "questions" / "listening"
OUT = ROOT / "backend" / "src" / "main" / "resources" / "questions" / "dictation" / "timings.json"
RELEASE_BASE = "https://github.com/LOHAS1985/englishApp/releases/download"

# 1文ずつ書き取る形式。Part 1・2 は短い選択肢の読み上げなので対象にしない
TYPES = {"toeic-part3", "toeic-part4", "eiken-part1", "eiken-part2", "eiken-part3"}
PAD = 0.08
# 無音とみなす音量と、最短の長さ(秒)
SILENCE_DB = -40
SILENCE_MIN = 0.06
# 区切りに使う無音の長さ(秒)。話者が替わる所と、それ以外(generate_tts.py の間の長さに合わせる)
CHANGE_GAP_MIN = 0.4
SENTENCE_GAP = (0.15, 0.45)
# アライメントで求めた語の端と、無音の位置のずれの許容(秒)
SNAP = 0.15
# 音声の前後に足す無音(秒)。端の語を取りこぼさないため
FA_PAD = 0.3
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


ONES = ("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen "
        "sixteen seventeen eighteen nineteen").split()
TENS = "x x twenty thirty forty fifty sixty seventy eighty ninety".split()
ORDINALS = {"one": "first", "two": "second", "three": "third", "five": "fifth", "eight": "eighth",
            "nine": "ninth", "twelve": "twelfth"}
# 辞書に無い母音の無い短い語(略語)の読み
LETTERS = dict(zip("abcdefghijklmnopqrstuvwxyz", (
    "EY,B IY,S IY,D IY,IY,EH F,JH IY,EY CH,AY,JH EY,K EY,EH L,EH M,EH N,OW,P IY,K Y UW,AA R,EH S,T IY,Y UW,V IY,"
    "D AH B AH L Y UW,EH K S,W AY,Z IY").split(",")))
# 辞書に無い語(固有名詞など)の読みの見当。先に長いつづりを当てる
G2P = [("tion", "SH AH N"), ("sion", "ZH AH N"), ("ch", "CH"), ("sh", "SH"), ("th", "TH"), ("ph", "F"), ("ck", "K"),
       ("ng", "NG"), ("qu", "K W"), ("ee", "IY"), ("ea", "IY"), ("oo", "UW"), ("ou", "AW"), ("ow", "OW"),
       ("ai", "EY"), ("ay", "EY"), ("oa", "OW"), ("oi", "OY"), ("oy", "OY"), ("au", "AO"), ("aw", "AO"),
       ("er", "ER"), ("ir", "ER"), ("ur", "ER"), ("ar", "AA R"), ("or", "AO R"), ("a", "AE"), ("b", "B"),
       ("c", "K"), ("d", "D"), ("e", "EH"), ("f", "F"), ("g", "G"), ("h", "HH"), ("i", "IH"), ("j", "JH"),
       ("k", "K"), ("l", "L"), ("m", "M"), ("n", "N"), ("o", "AA"), ("p", "P"), ("q", "K"), ("r", "R"),
       ("s", "S"), ("t", "T"), ("u", "AH"), ("v", "V"), ("w", "W"), ("x", "K S"), ("y", "IY"), ("z", "Z")]


def cardinal(n):
    """整数の読み(英単語の並び)"""
    if n < 20:
        return [ONES[n]]
    if n < 100:
        return [TENS[n // 10]] + ([ONES[n % 10]] if n % 10 else [])
    if n < 1000:
        return [ONES[n // 100], "hundred"] + (cardinal(n % 100) if n % 100 else [])
    for value, name in ((10 ** 9, "billion"), (10 ** 6, "million"), (1000, "thousand")):
        if n >= value:
            return cardinal(n // value) + [name] + (cardinal(n % value) if n % value else [])


def number_words(tok):
    """数字を含む語の読み。金額・割合・時刻・電話番号・序数・西暦を読み上げの形にする"""
    money = tok.startswith("$")
    t = tok.lstrip("$")
    percent = t.endswith("%")
    t = t.rstrip("%")
    m = re.fullmatch(r"([\d,]+)(st|nd|rd|th)", t)
    if m:
        w = cardinal(int(m[1].replace(",", "")))
        last = w[-1]
        w[-1] = ORDINALS.get(last) or (last[:-1] + "ieth" if last.endswith("y") else last + "th")
        return w
    t = t.rstrip("s")
    out = []
    if ":" in t:
        hour, minute = t.split(":")[:2]
        out = cardinal(int(hour))
        if int(minute):
            out += (["oh"] if int(minute) < 10 else []) + cardinal(int(minute))
    elif "-" in t and len(re.sub(r"\D", "", t)) >= 6:
        out = [ONES[int(d)] for d in re.sub(r"\D", "", t)]
    elif "-" in t:
        for i, part in enumerate(p for p in t.split("-") if re.search(r"\d", p)):
            out += (["to"] if i else []) + cardinal(int(re.sub(r"\D", "", part)))
    elif "." in t:
        whole, frac = t.split(".", 1)
        out = cardinal(int(whole.replace(",", "")))
        if money:
            out += ["dollars"] + cardinal(int(frac))
            money = False
        else:
            out += ["point"] + [ONES[int(d)] for d in frac]
    else:
        n = int(re.sub(r"\D", "", t))
        if 1900 <= n <= 2099 and "," not in t and not money and not 2000 <= n < 2010:
            high, low = divmod(n, 100)
            out = cardinal(high) + (["hundred"] if low == 0 else (["oh"] if low < 10 else []) + cardinal(low))
        else:
            out = cardinal(n)
    if money:
        out.append("dollars")
    if percent:
        out.append("percent")
    return out


def words_of(sentence):
    """1文を、アライメントに渡す語の並びにする"""
    s = "".join(c for c in unicodedata.normalize("NFKD", sentence) if not unicodedata.combining(c))
    s = s.replace("’", "'").replace("—", " ").replace("–", " ")
    s = re.sub(r"\b([ap])\.m\.", r"\1 m", s, flags=re.I)
    out = []
    for tok in re.findall(r"\$?\d[\d,.:\-]*(?:st|nd|rd|th|s|%)?|[A-Za-z][A-Za-z'.]*|&|%", s):
        if re.search(r"\d", tok):
            out += number_words(tok.rstrip(".,:-"))
        elif tok == "&":
            out.append("and")
        elif tok == "%":
            out.append("percent")
        else:
            w = tok.lower().strip("'.")
            out += [c for c in w.split(".") if c]
    return out


def guess_phones(word):
    """辞書に無い語の読み(音素)の見当。区切りの位置は前後の語と無音で決まるので、おおよそでよい"""
    if len(word) <= 4 and not re.search("[aeiouy]", word):
        return " ".join(LETTERS[c] for c in word if c in LETTERS)
    w = re.sub(r"(.)\1", r"\1", word.replace("'", ""))
    if len(w) > 3 and w.endswith("e") and w[-2] not in "aeiou":
        w = w[:-1]
    out, i = [], 0
    while i < len(w):
        for spelling, phones in G2P:
            if w.startswith(spelling, i):
                out.append(phones)
                i += len(spelling)
                break
        else:
            i += 1
    return " ".join(out) or "AH"


def pcm_of(mp3):
    """16kHz モノラル 16bit の生の音声"""
    return subprocess.run(["ffmpeg", "-v", "error", "-i", str(mp3), "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
                          capture_output=True, check=True).stdout


def silences_of(mp3):
    """無音の区間 [(開始, 終了)](秒)"""
    log = subprocess.run(["ffmpeg", "-v", "info", "-i", str(mp3), "-af",
                          f"silencedetect=noise={SILENCE_DB}dB:d={SILENCE_MIN}", "-f", "null", "-"],
                         capture_output=True, text=True, errors="replace", check=True).stderr
    starts = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", log)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
    ends += [float("inf")] * (len(starts) - len(ends))
    return list(zip(starts, ends))


class Aligner:
    def __init__(self):
        try:
            from pocketsphinx import Decoder
        except ImportError:
            sys.exit("pocketsphinx が無い。`python -m pip install pocketsphinx` を実行する")
        self.decoder = Decoder(lm=None, loglevel="FATAL", beam=1e-100, pbeam=1e-100, wbeam=1e-80)

    def align(self, sentences, pcm):
        """文ごとの (最初の語の開始, 最後の語の終了)(秒)。失敗は None"""
        words = [words_of(s) for s in sentences]
        flat = [w for ws in words for w in ws]
        if not all(words):
            return None
        for w in flat:
            if self.decoder.lookup_word(w) is None:
                self.decoder.add_word(w, guess_phones(w), True)
        pad = bytes(int(16000 * FA_PAD) * 2)
        self.decoder.set_align_text(" ".join(flat))
        self.decoder.start_utt()
        self.decoder.process_raw(pad + pcm + pad, full_utt=True)
        self.decoder.end_utt()
        found = self.decoder.seg()
        if found is None:  # 台本と音声が合わず、アライメントが1語も求まらないと None になる
            return None
        segs = [(max(0.0, g.start_frame / 100 - FA_PAD), max(0.0, (g.end_frame + 1) / 100 - FA_PAD))
                for g in found if g.word[0] not in "<["]
        # 音声の最後の語だけ結果から落ちることがある。文の区切りには影響しない(最後の文の終わりは無音から決める)
        if len(segs) == len(flat) - 1 and len(words[-1]) > 1:
            segs.append(segs[-1])
        if len(segs) != len(flat):
            return None
        out, i = [], 0
        for ws in words:
            out.append((segs[i][0], segs[i + len(ws) - 1][1]))
            i += len(ws)
        return out


def align(sents, mp3, aligner):
    """文の区間を決める。返り値は [(start, end)] か、信用できなければ None"""
    pcm = pcm_of(mp3)
    dur = len(pcm) / 32000
    spoken = aligner.align([s for s, _ in sents], pcm)
    if spoken is None:
        return None
    silences = silences_of(mp3)
    cuts = []
    for i in range(len(sents) - 1):
        last_end, next_start = spoken[i][1], spoken[i + 1][0]
        near = [(s, e) for s, e in silences if e > last_end - SNAP and s < next_start + SNAP]
        if not near:
            return None
        s, e = max(near, key=lambda g: g[1] - g[0])
        width = e - s
        if sents[i][1] == "change":
            if width < CHANGE_GAP_MIN:
                return None
        elif not SENTENCE_GAP[0] <= width < SENTENCE_GAP[1]:
            return None
        cuts.append((s, e))
    # 全体の前後の無音を除いた、声のある範囲
    start = silences[0][1] if silences and silences[0][0] <= 0.01 else 0.0
    end = silences[-1][0] if silences and silences[-1][1] >= dur - 0.03 else dur
    spans = []
    for i in range(len(sents)):
        if i == 0:
            a = start - PAD
        else:
            s, e = cuts[i - 1]
            a = e - min(PAD, (e - s) / 2)
        if i == len(sents) - 1:
            b = end + PAD
        else:
            s, e = cuts[i]
            b = s + min(PAD, (e - s) / 2)
        a, b = max(0.0, a), min(dur, b)
        # 「Yes.」のような1語の文は区間が短すぎて聞き取りにくいので、前後の間の分だけ余白を足す(隣の文の頭に少し重なってもよい)
        if b - a < MIN_SPAN:
            pad = min(MAX_EXTRA, (MIN_SPAN - (b - a)) / 2)
            a, b = max(0.0, a - pad), min(dur, b + pad)
        spans.append((round(a, 2), round(b, 2)))
    return spans


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ids", nargs="*")
    ap.add_argument("--all", action="store_true", help="区間があるセットも作り直す")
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
    elif not args.all:
        sets = [s for s in sets if s["id"] not in data]
    if args.limit:
        sets = sets[: args.limit]

    skipped = []
    aligner = Aligner()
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
            try:
                spans = align(sents, mp3, aligner)
            except (subprocess.CalledProcessError, RuntimeError) as e:  # 音声が壊れている・アライメントできない
                print(f"  {sid}: {e}", flush=True)
                spans = None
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
