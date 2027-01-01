#!/usr/bin/env python3
import sys
import os
import asyncio
import pathlib
import re
import argparse
import hashlib
import shutil
import subprocess

# edge-tts の出力(24kHz モノラル mp3)と揃えた無音。ffmpeg の concat でつなぐため形式を合わせる
# 同じ話者の続きの行は、間をほとんど空けない(実際の会話に近づけるため)
SAME_SPEAKER_GAP_SECONDS = 0.2
# 話者が替わるときは、少し間を空ける
SPEAKER_CHANGE_GAP_SECONDS = 0.45
# TOEIC Part 2 の「Number N.」の前に置く解答時間
ANSWER_GAP_SECONDS = 4.0
NUMBER_LINE = re.compile(r"^Number \d+\.$")
# Part 1・2 の応答の行「(A) ...」。文字と文を別に読み上げる。1行で読むと、後に続く語によって A が冠詞の「ア」になり、
# 文字と文の間も約0.2秒しか空かない(2027-01-01 に利用者が指摘)
LETTER_LINE = re.compile(r"^\(([A-D])\)\s+(.+)$")
LETTER_ONLY = re.compile(r"^[A-D]\.$")
# 文字の後に入れる無音。前後の読み上げに残る余白と合わせて、聞こえる間は約0.5秒になる
LETTER_GAP_SECONDS = 0.4
# 次の文字の前の無音。文字の後の間より長くしないと、文字が前の文に続いて聞こえる
CHOICE_GAP_SECONDS = 0.7
# TtsService は圧縮し直さずにつなぐので、mp3 の1ファイルごとの余白がそのまま残り、行の間が長くなる。
# そのぶん(実測で1か所あたり約0.11秒)、無音を短く作る
CONCAT_PADDING_SECONDS = 0.11


def make_silence(seconds: float, out_path: str) -> bool:
    if not shutil.which('ffmpeg'):
        return False
    rc = subprocess.run(['ffmpeg', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono',
                         '-t', str(round(max(0.02, seconds - CONCAT_PADDING_SECONDS), 3)),
                         '-c:a', 'libmp3lame', '-b:a', '48k', out_path],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode
    return rc == 0

# 読み上げの速さ。edge-tts の標準だと、間の無音を含めて1分に約180〜210語になり、本番の試験より速いので、少し遅くする。
# 環境変数 TTS_RATE で変えられる(例: -15%)。変えたら TtsService の VOICE_PROFILE も変える(音声のキャッシュが古いまま使われないように)
TTS_RATE = os.environ.get('TTS_RATE', '-10%')


def tts_concurrency() -> int:
    """1本の台本の中で、同時に読み上げる行の数。既定は1(Render の小さいサーバーでは ffmpeg を並べない)。
    音声の一括作成(run-pregenerate.ps1)は、環境変数 TTS_CONCURRENCY で増やす"""
    try:
        return max(1, min(12, int(os.environ.get('TTS_CONCURRENCY', '1'))))
    except ValueError:
        return 1


def make_silences(silences) -> None:
    """(秒数, 出力先) の無音を作る。同じ長さは1回だけ ffmpeg で作り、残りは写す(Part 2 は1セットに20個以上ある)"""
    made = {}
    for seconds, out_path in silences:
        if seconds in made:
            shutil.copyfile(made[seconds], out_path)
        elif make_silence(seconds, out_path):
            made[seconds] = out_path
        else:
            print(f'[TTS TASK] skip silence (ffmpeg unavailable) -> {out_path}')


# 1行の読み上げに失敗したときに、もう一度頼むまでの待ち時間(秒)。同時に頼む数が多いと、一時的に断られることがある。
# セット全体を作り直すより速い
RETRY_WAITS = (1.0, 4.0)


def line_cache_path(text: str, voice: str):
    """どのセットにもある「Number N.」と「A.」などの音声を使い回すための置き場所。使い回さない行と、
    環境変数 TTS_LINE_CACHE(置き場所のフォルダ。run-pregenerate.ps1 が実行ごとに作る)が無いときは None。
    本文の行は使い回さない(欠けた音声を作り直すときに、同じものが返らないように)"""
    folder = os.environ.get('TTS_LINE_CACHE')
    if not folder or not (NUMBER_LINE.match(text) or LETTER_ONLY.match(text)):
        return None
    key = hashlib.sha1(f'{voice}|{TTS_RATE}|{text}'.encode('utf-8')).hexdigest()
    return pathlib.Path(folder) / f'{key}.mp3'


async def synth(text: str, voice: str, out_path: str) -> bool:
    """1行を読み上げる。前後の無音をまだ切っていないときは True を返す(使い回した音声は切り落とし済み)"""
    cached = line_cache_path(text, voice)
    if cached and cached.exists():
        shutil.copyfile(cached, out_path)
        return False
    try:
        import edge_tts
    except Exception:
        raise RuntimeError('edge-tts not installed. Run: pip install edge-tts')
    for wait in (*RETRY_WAITS, None):
        try:
            await edge_tts.Communicate(text, voice, rate=TTS_RATE).save(out_path)
            break
        except Exception as e:
            if wait is None:
                raise
            print(f'[TTS TASK] retry in {wait}s: {e}')
            await asyncio.sleep(wait)
    return True


def store_line_cache(text: str, voice: str, out_path: str) -> None:
    cached = line_cache_path(text, voice)
    if not cached:
        return
    # 同時に動くほかの処理が、書きかけを読まないように、書き終えてから名前を変える
    cached.parent.mkdir(parents=True, exist_ok=True)
    partial = cached.with_name(f'{cached.stem}.{os.getpid()}.tmp')
    shutil.copyfile(out_path, partial)
    try:
        os.replace(partial, cached)
    except OSError:
        partial.unlink(missing_ok=True)


# edge-tts は各行の前に約0.2秒、後に約0.9秒の無音を入れる。残すと行間が設定値より約1秒長くなり、
# 同じ話者の続き(0.2秒)と話者の交代(0.45秒)の差も聞き取れなくなるので、前後を切り落とす。
# 子音の立ち上がりと語尾を欠かないよう、前後に少しだけ無音を残す
EDGE_KEEP_SECONDS = 0.05
SILENCE_THRESHOLD = '-50dB'


# ffmpeg 1回で切り落とす行の数。行ごとに ffmpeg を起動するより速い。増やしすぎると、Windows の
# コマンドの長さの上限(約3万文字)を超える
TRIM_BATCH = 10


def trim_filter() -> str:
    trim = (f'silenceremove=start_periods=1:start_threshold={SILENCE_THRESHOLD}'
            f':start_silence={EDGE_KEEP_SECONDS}')
    # edge-tts は1行の中の文と文の間にも約1秒の無音を入れる。同じ話者の続きなので、行をまたぐ
    # 同じ話者の間とほぼ同じ長さ(実測で約0.25秒。文末の弱い音も無音に数えるため、残すのは少しだけ)まで縮める。
    # 読点などの短い間はそのまま残る
    cap = (f'silenceremove=stop_periods=-1:stop_threshold={SILENCE_THRESHOLD}'
           f':stop_duration={SAME_SPEAKER_GAP_SECONDS}:stop_silence={EDGE_KEEP_SECONDS}')
    # 末尾は逆再生して先頭として切る
    return f'{trim},areverse,{trim},areverse,{cap}'


def trim_edge_silences(paths) -> None:
    """複数の行の前後の無音を、ffmpeg 1回でまとめて切り落とす(結果は1行ずつ切ったときと同じ)"""
    if not paths or not shutil.which('ffmpeg'):
        return
    af = trim_filter()
    command = ['ffmpeg', '-y']
    for path in paths:
        command += ['-i', path]
    command += ['-filter_complex', ';'.join(f'[{i}:a]{af}[out{i}]' for i in range(len(paths)))]
    for i, path in enumerate(paths):
        command += ['-map', f'[out{i}]', '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k',
                    path + '.trim.mp3']
    rc = subprocess.run(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode
    done = [os.path.exists(p + '.trim.mp3') and os.path.getsize(p + '.trim.mp3') > 0 for p in paths]
    if rc == 0 and all(done):
        for path in paths:
            os.replace(path + '.trim.mp3', path)
        return
    for path in paths:
        if os.path.exists(path + '.trim.mp3'):
            os.remove(path + '.trim.mp3')
    # まとめて切るのに失敗したら、1行ずつ切る(1行の不具合で、ほかの行まで切れないままにしない)
    if len(paths) > 1:
        for path in paths:
            trim_edge_silences([path])
    # 1行でも切れなければ、元の音声はそのまま使う


def sanitize_filename(name: str) -> str:
    return ''.join(c for c in name if c.isalnum() or c in ('-', '_')).rstrip()


def main():
    parser = argparse.ArgumentParser(description='Generate TTS audio per-speaker')
    parser.add_argument('input_file')
    parser.add_argument('base_name')
    parser.add_argument('--out-dir', dest='out_dir', help='Optional output directory to write files into')
    parser.add_argument('--dry-run', action='store_true', help='Do not call TTS, only print mapping and content')
    args = parser.parse_args()

    input_file = args.input_file
    base_name = sanitize_filename(args.base_name)
    dry_run = args.dry_run

    with open(input_file, 'r', encoding='utf-8') as f:
        text = f.read()

    # split lines, keep non-empty
    lines = [l.strip() for l in text.splitlines() if l.strip()]

    # output dir: by default repo/src/main/resources/static/audio/generated
    if args.out_dir:
        out_dir = pathlib.Path(args.out_dir).resolve()
    else:
        repo_root = pathlib.Path(__file__).resolve().parents[1]
        out_dir = repo_root / 'src' / 'main' / 'resources' / 'static' / 'audio' / 'generated'
    out_dir.mkdir(parents=True, exist_ok=True)

    tasks = []
    idx = 1
    alt = 0
    # map canonical speaker -> voice to keep voice consistent across lines
    speaker_voice = {}
    last_speaker = None
    # 直前に読んだ行の話者(行の間の長さを、話者が替わったかどうかで決めるため)
    prev_speaker = None

    def choose_voice_for_speaker(s: str) -> str:
        if not s:
            return None
        key = s.lower().strip()
        # explicit mapping for canonical Man/Woman labels to fixed en-US voices
        if key == 'woman':
            v = 'en-US-JennyNeural'
            speaker_voice[key] = v
            if 'used_voices' not in choose_voice_for_speaker.__dict__:
                choose_voice_for_speaker.used_voices = set()
            choose_voice_for_speaker.used_voices.add(v)
            try:
                print(f"[TTS] speaker -> voice: '{s}' -> '{v}'")
            except Exception:
                pass
            return v
        if key == 'narrator':
            # 説明役は男女の声と区別できる声にする(Part 2 は説明役と問いかけ・応答の3人)
            v = 'en-US-ChristopherNeural'
            speaker_voice[key] = v
            if 'used_voices' not in choose_voice_for_speaker.__dict__:
                choose_voice_for_speaker.used_voices = set()
            choose_voice_for_speaker.used_voices.add(v)
            return v
        if key == 'man':
            v = 'en-US-GuyNeural'
            speaker_voice[key] = v
            if 'used_voices' not in choose_voice_for_speaker.__dict__:
                choose_voice_for_speaker.used_voices = set()
            choose_voice_for_speaker.used_voices.add(v)
            try:
                print(f"[TTS] speaker -> voice: '{s}' -> '{v}'")
            except Exception:
                pass
            return v
        if key in speaker_voice:
            return speaker_voice[key]
        # voice pools: prefer en-US voices to keep accent consistent
        FEMALE_VOICES = ['en-US-JennyNeural', 'en-US-AriaNeural']
        # en-US-AntonioNeural は en-US の声に無く、使うと音声生成が全体ごと失敗する(edge-tts の一覧で確認済み)
        MALE_VOICES = ['en-US-GuyNeural', 'en-US-EricNeural']
        ALL_VOICES = FEMALE_VOICES + MALE_VOICES

        # track used voices to ensure uniqueness per speaker when possible
        if 'used_voices' not in choose_voice_for_speaker.__dict__:
            choose_voice_for_speaker.used_voices = set()

        used = choose_voice_for_speaker.used_voices

        # helper to pick first unused from a list
        def pick_unused(candidates):
            for vv in candidates:
                if vv not in used:
                    return vv
            return None

        # Prefer deterministic, readable mappings for very common labels
        # 'woman' は 'man' を含むので、男性の判定より先に女性として扱う('Woman 2' が男性の声になるのを防ぐ)
        if any(k in key for k in ['^female$', 'female', 'woman', 'she', 'lady', 'girl']):
            # prefer a female en-US voice
            v = pick_unused(FEMALE_VOICES) or pick_unused(ALL_VOICES)
        elif any(k in key for k in ['^male$', 'man', 'male', 'he', 'guy', 'gent']):
            # prefer a male en-US voice
            v = pick_unused(MALE_VOICES) or pick_unused(ALL_VOICES)
        elif any(k in key for k in ['agent', 'staff', 'operator', 'desk']):
            v = pick_unused(ALL_VOICES)
        else:
            # for arbitrary names (Tom, Sarah...), try to give each a unique voice
            v = pick_unused(ALL_VOICES)

        # if all voices are used, fall back to deterministic mapping to keep consistency
        if not v:
            v = ALL_VOICES[abs(hash(key)) % len(ALL_VOICES)]

        speaker_voice[key] = v
        used.add(v)

        # log mapping so it's easy to debug which voice is used for which speaker
        try:
            print(f"[TTS] speaker -> voice: '{s}' -> '{v}'")
        except Exception:
            pass

        return v

    for line in lines:
        # match leading speaker labels like: Woman: text OR [Woman]: text OR Woman - text
        m = re.match(r"^\s*(?:\[|\()?\s*([A-Za-z][A-Za-z0-9_\- ]{0,50})\s*(?:\]|\))?\s*[:\-—]\s*(.*)$", line)
        if m:
            speaker_raw = m.group(1).strip()
            speaker = speaker_raw
            content = m.group(2).strip()
            last_speaker = speaker
        else:
            # no explicit speaker label; attribute to last speaker if present
            speaker = last_speaker
            content = line

        # final cleanup: remove any residual leading speaker label patterns
        # remove common label prefixes (Man:/Woman:) at start-of-line or anywhere obvious
        content = re.sub(r"(?i)^\s*(?:\[|\()??\s*(?:man|woman|speaker)\s*(?:\]|\))?\s*[:\-—]\s*", "", content)
        # also strip any stray 'Man:' or 'Woman:' tokens appearing in the content
        content = re.sub(r"(?i)\b(?:man|woman)\s*[:\-—]\s*", "", content)
        content = content.strip()
        if not content:
            continue

        voice = None
        if speaker:
            voice = choose_voice_for_speaker(speaker)
        if not voice:
            # fall back to alternating for unlabeled initial lines
            voice = 'en-US-JennyNeural' if (alt % 2 == 0) else 'en-US-GuyNeural'
            alt += 1

        # 行の間に無音を入れる。Part 2 では「Number N.」の前に解答時間を取る。
        # それ以外は、同じ話者の続きなら短く、話者が替わるなら少し長く空ける
        if tasks:
            if NUMBER_LINE.match(content):
                gap = ANSWER_GAP_SECONDS
            elif LETTER_LINE.match(content):
                gap = CHOICE_GAP_SECONDS
            elif speaker is not None and speaker == prev_speaker:
                gap = SAME_SPEAKER_GAP_SECONDS
            else:
                gap = SPEAKER_CHANGE_GAP_SECONDS
            tasks.append((None, gap, str(out_dir / f"{base_name}_{idx:03d}.mp3")))
            idx += 1
        prev_speaker = speaker

        letter = LETTER_LINE.match(content)
        pieces = [(f"{letter[1]}.", voice), (None, LETTER_GAP_SECONDS), (letter[2], voice)] if letter else [(content, voice)]
        for piece, value in pieces:
            # TtsService がファイル名順に結合するので、桁をそろえる(_10 が _2 より前に来ないように)
            tasks.append((piece, value, str(out_dir / f"{base_name}_{idx:03d}.mp3")))
            idx += 1

    async def run_all():
        if not dry_run:
            make_silences([(voice, out_path) for content, voice, out_path in tasks if content is None])

        limit = asyncio.Semaphore(tts_concurrency())

        untrimmed = []

        async def run_line(content, voice, out_path):
            async with limit:
                print(f'[TTS TASK] -> {out_path} ({voice})')
                print(f'[TTS TASK] content preview: "{content[:140]}"')
                if dry_run:
                    # in dry-run mode, do not call TTS; just create a tiny marker file so the flow can be inspected
                    try:
                        with open(out_path + '.txt', 'w', encoding='utf-8') as f:
                            f.write(f'VOICE: {voice}\n')
                            f.write(content)
                    except Exception:
                        pass
                else:
                    if await synth(content, voice, out_path):
                        untrimmed.append((content, voice, out_path))

        # 1行でも失敗したら例外にする(残りの行は asyncio.run が取り消す)
        await asyncio.gather(*(run_line(*task) for task in tasks if task[0] is not None))

        async def run_trim(batch):
            async with limit:
                await asyncio.to_thread(trim_edge_silences, [out_path for _, _, out_path in batch])
            for content, voice, out_path in batch:
                store_line_cache(content, voice, out_path)

        await asyncio.gather(*(run_trim(untrimmed[i:i + TRIM_BATCH]) for i in range(0, len(untrimmed), TRIM_BATCH)))

    asyncio.run(run_all())


if __name__ == '__main__':
    main()
