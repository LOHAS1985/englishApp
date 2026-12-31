#!/usr/bin/env python3
"""
TOEIC Part 2 の音声(1セット5問で1つの mp3)の、問題ごとの開始・終了の時刻を作る。

なぜ: 画面は Part 2 を1問ずつ出す。問題ごとに音声を作り直さず、置いてある mp3 の該当する区間だけを再生する。

しくみ: サーバーが作る音声は「Number N.」の前に約4秒の無音が入るので、3秒以上の無音で5問に分ける。
「Number N.」の読み上げは飛ばす(1問ずつ出すと番号が合わないため)。5問に分けられないセットは出力しない
(画面は、そのセットの問題をブラウザの読み上げで流す)。

出力: frontend/src/features/listening/part2Timings.json  { "<セットID>": [[開始秒, 終了秒], ...(設問の順)] }

使い方(リポジトリのルートで。ffmpeg が要る。音声を pregenerate.py で置いた後に実行する):
  python scripts/audio/part2_timings.py              # まだ区間が無いセットだけ
  python scripts/audio/part2_timings.py --ids l1462  # 指定したセットだけ作り直す(台本を直して音声を作り直した後)
"""
import argparse
import json
import re
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
QUESTIONS = ROOT / "backend" / "src" / "main" / "resources" / "questions" / "listening"
OUT = ROOT / "frontend" / "src" / "features" / "listening" / "part2Timings.json"
RELEASE_BASE = "https://github.com/LOHAS1985/englishApp/releases/download"

SILENCE_DB = -40
SILENCE_MIN = 0.15
# 問題と問題の間の無音(これより長い無音で区切る)
BETWEEN_QUESTIONS = 3.0
# 「Number N.」の後の無音の最短の長さと、それを探す範囲(区切りの先頭からの秒)
AFTER_NUMBER = 0.35
NUMBER_WITHIN = 1.8


def part2_sets():
    for f in sorted(QUESTIONS.glob("*.json")):
        for s in json.loads(f.read_text(encoding="utf-8")):
            if s.get("type") == "toeic-part2":
                yield s["id"], len(s["questions"])


def silences(path):
    out = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(path),
         "-af", f"silencedetect=noise={SILENCE_DB}dB:d={SILENCE_MIN}", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    ).stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", out)]
    ends = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", out)]
    length = re.search(r"Duration: (\d+):(\d+):([0-9.]+)", out)
    total = int(length[1]) * 3600 + int(length[2]) * 60 + float(length[3])
    return list(zip(starts, ends)), total


def split(gaps, total, count):
    """無音の一覧から、設問ごとの [開始, 終了] を作る。分けられなければ None"""
    between = [(s, e) for s, e in gaps if e - s >= BETWEEN_QUESTIONS and e < total - 0.5]
    if len(between) != count - 1:
        return None
    block_starts = [0.0] + [e for _, e in between]
    block_ends = [s for s, _ in between] + [total]
    segments = []
    for begin, end in zip(block_starts, block_ends):
        number = next((e for s, e in gaps
                       if begin < s <= begin + NUMBER_WITHIN and e - s >= AFTER_NUMBER), None)
        if number is None or number >= end:
            return None
        segments.append([round(number - 0.15, 2), round(min(end + 0.25, total), 2)])
    return segments


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ids", default="", help="作り直すセット ID(カンマ区切り)")
    args = ap.parse_args()
    wanted = {i for i in args.ids.split(",") if i}
    result = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    failed = []
    with tempfile.TemporaryDirectory() as tmp:
        for set_id, count in part2_sets():
            if (wanted and set_id not in wanted) or (not wanted and set_id in result):
                continue
            bucket = int(re.sub(r"\D", "", set_id)) // 1000 + 1
            path = Path(tmp) / f"{set_id}.mp3"
            try:
                urllib.request.urlretrieve(f"{RELEASE_BASE}/audio-{bucket}/{set_id}.mp3", path)
                gaps, total = silences(path)
                segments = split(gaps, total, count)
            except Exception as e:  # noqa: BLE001 - 1件の失敗で止めない
                failed.append(f"{set_id}: {e}")
                continue
            if segments is None:
                failed.append(f"{set_id}: {count}問に分けられない")
                result.pop(set_id, None)
                continue
            result[set_id] = segments
    body = ",\n".join(f'"{k}": {json.dumps(result[k])}' for k in sorted(result))
    OUT.write_text("{\n" + body + "\n}\n", encoding="utf-8")
    print(f"区間があるセット: {len(result)} / 失敗: {len(failed)}")
    for line in failed:
        print("  " + line)


if __name__ == "__main__":
    main()
