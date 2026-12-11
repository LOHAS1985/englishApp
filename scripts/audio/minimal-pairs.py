#!/usr/bin/env python3
"""
聞き分け(音が似た2語)の音声を作り、frontend/public/minimal-pairs/ に置く。

backend/src/main/resources/questions/minimalpairs/*.json の各ペアについて、2語を1語ずつ読み上げた
`<ID>-a.mp3`・`<ID>-b.mp3` を作る(edge-tts。米国英語。作ってあるファイルは飛ばす)。
リスニングの長い音声と違い、数KBで数が少ないので、GitHub Releases ではなくリポジトリに入れて Pages から配信する。
ペアごとに声を替える(奇数番は女性、偶数番は男性)ので、声の違いで答えを覚えないようにする。

使い方(リポジトリのルートで。edge-tts 7.3.1 以上が要る):
  python scripts/audio/minimal-pairs.py            # まだ無いものだけ作る
  python scripts/audio/minimal-pairs.py --force    # 全部作り直す
"""
import argparse
import asyncio
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PAIRS = ROOT / "backend" / "src" / "main" / "resources" / "questions" / "minimalpairs"
OUT = ROOT / "frontend" / "public" / "minimal-pairs"
VOICES = ["en-US-JennyNeural", "en-US-GuyNeural"]
# 1語だけだと速く聞こえるので、少し遅くする
RATE = "-15%"


async def synth(text: str, voice: str, path: Path):
    import edge_tts

    await edge_tts.Communicate(text, voice, rate=RATE).save(str(path))


async def main(force: bool):
    OUT.mkdir(parents=True, exist_ok=True)
    pairs = []
    for f in sorted(PAIRS.glob("*.json")):
        pairs += json.loads(f.read_text(encoding="utf-8"))
    for index, p in enumerate(pairs):
        voice = VOICES[index % 2]
        for side in ("a", "b"):
            path = OUT / f"{p['id']}-{side}.mp3"
            if path.exists() and path.stat().st_size > 0 and not force:
                continue
            await synth(p[side], voice, path)
            print("作成:", path.name, p[side], voice)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true")
    asyncio.run(main(parser.parse_args().force))
