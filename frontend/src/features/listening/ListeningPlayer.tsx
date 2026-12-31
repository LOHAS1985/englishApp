import { useEffect, useRef, useState } from "react";
import { fetchListeningScript } from "../../api/client";
import { useQuizKeys, type QuizKeyActions } from "../../shared/quizKeys";
import { loadVoices, pickVoice } from "./browserVoice";
import { prepareAudio, takePreparedAudio, type Prepared } from "./audioPrepare";

/**
 * 話者ごとの読み上げの高さ・速さ。ブラウザの声が1種類しか無くても、話者の区別がつくようにする
 * (サーバーの音声では話者ごとに別の声を使う)。
 */
const SPEAKER_STYLE: Record<string, { pitch: number; rate: number }> = {
  Narrator: { pitch: 1, rate: 0.95 },
  Woman: { pitch: 1.3, rate: 1 },
  Man: { pitch: 0.75, rate: 0.95 },
  "Woman 2": { pitch: 1.5, rate: 1.05 },
  "Man 2": { pitch: 0.6, rate: 0.9 },
};

/**
 * リスニングの音声再生。あらかじめ作って置いてある音声(GitHub Releases)があればそれを再生し、無ければサーバーで台本を音声化して再生し、
 * それも失敗したときはブラウザの読み上げ機能(Web Speech API)で台本を読み上げる。
 * allowReplay=false のときは1回聞いたら聞き直せない(模試の本番と同じ条件)。
 * autoPlay のときは、問題が出たら自動で流す(ブラウザが自動再生を止めたら、何も出さずに再生ボタンで待つ)。
 * autoPlayDelayMs は、問題が出てから自動で流すまでの間。待つ間に再生ボタンか P を押したら、すぐ流して自動の分は取り消す。
 * playDelayMs は、再生ボタン(P)を押してから流すまでの間。待つ間にもう一度押すと取り消す。
 * hotkey のときは、P キーで再生・停止・もう一度(1画面に1つのプレーヤーだけに付ける)。
 */
/**
 * iPhone は、ボタンを押した処理の中で一度 play() した要素でないと、あとから流すのを止めることがある。
 * 間を置いて流すときは、押した時点で無音のまま再生してすぐ止め、その要素を使えるようにしておく
 */
function unlockAudio(audio: HTMLAudioElement) {
  audio.muted = true;
  void audio.play().catch(() => {});
  audio.pause();
  audio.muted = false;
}

export default function ListeningPlayer({
  setId,
  allowReplay = true,
  autoPlay = false,
  autoPlayDelayMs = 0,
  playDelayMs = 0,
  hotkey = false,
}: {
  setId: string;
  allowReplay?: boolean;
  autoPlay?: boolean;
  autoPlayDelayMs?: number;
  playDelayMs?: number;
  hotkey?: boolean;
}) {
  const [status, setStatus] = useState<"idle" | "waiting" | "loading" | "playing" | "browser" | "error">("idle");
  const [played, setPlayed] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** 再生の世代。停止・別の問題・再生し直しで進め、古い再生の続きを動かさない */
  const generationRef = useRef(0);
  /** 問題を出した時点で始めた、音声の準備(先読み) */
  const preparedRef = useRef<Promise<Prepared> | null>(null);
  /** 読み込みが終わった音声の要素(押した処理の中ですぐ使う) */
  const readyAudioRef = useRef<HTMLAudioElement | null>(null);
  /** 自動で流すのを待つタイマー */
  const autoTimerRef = useRef<number | undefined>(undefined);

  /** 区間の指定(TOEIC Part 2 の1問)があれば、その間だけ鳴らす。終わりは requestAnimationFrame で見る */
  const playOne = (audio: HTMLAudioElement, segment: [number, number] | undefined, generation: number) =>
    new Promise<"ok" | "blocked" | "failed">((resolve) => {
      audio.currentTime = segment ? segment[0] : 0;
      audioRef.current = audio;
      audio.onended = () => resolve("ok");
      audio.onerror = () => resolve("failed");
      const watch = () => {
        if (generation !== generationRef.current) return resolve("ok");
        if (!segment || audio.currentTime >= segment[1]) {
          audio.pause();
          return resolve("ok");
        }
        requestAnimationFrame(watch);
      };
      audio.play().then(
        () => {
          if (segment) requestAnimationFrame(watch);
        },
        (e: unknown) => resolve(e instanceof DOMException && e.name === "NotAllowedError" ? "blocked" : "failed"),
      );
    });

  /** 1つも再生できなかったときは false(再生済みの扱いにしないため)。途中で止まったときは true */
  const playUrls = async (
    list: string[],
    first: HTMLAudioElement | null,
    segment: [number, number] | undefined,
    auto: boolean,
    generation: number,
  ): Promise<boolean> => {
    setStatus("playing");
    let started = false;
    for (const [i, src] of list.entries()) {
      if (generation !== generationRef.current) return true;
      // 先頭は読み込み済みの要素を使う(聞き直すときは頭から)
      const audio = i === 0 && first ? first : new Audio(src);
      const outcome = await playOne(audio, segment, generation);
      if (generation !== generationRef.current) return true;
      if (outcome !== "ok") {
        // 自動で流そうとして止められただけなら、エラーは出さない(再生ボタンか P で聞ける)
        setStatus(auto && outcome === "blocked" ? "idle" : "error");
        return started;
      }
      started = true;
    }
    setStatus("idle");
    return true;
  };

  /** ブラウザの読み上げ。台本を取れない・読み上げが無いときは例外にする(呼び出し側がエラー表示にする) */
  const playWithBrowser = async (generation: number) => {
    if (!("speechSynthesis" in window)) throw new Error("speechSynthesis is not available");
    const script = await fetchListeningScript(setId);
    // 声の一覧は最初は空のことがあるので、読み込まれるのを待つ
    const voices = await loadVoices();
    if (generation !== generationRef.current) return;
    setStatus("browser");
    window.speechSynthesis.cancel();
    for (const [i, line] of script.split("\n").entries()) {
      if (generation !== generationRef.current) return;
      const m = line.match(/^(\w+(?: \d)?):\s*(.*)$/);
      const speaker = m ? m[1] : "Narrator";
      // TOEIC Part 2 は「Number N.」の前に解答時間を取る(サーバーの音声と同じ)
      if (i > 0 && m && /^Number \d+\.$/.test(m[2])) {
        await new Promise((resolve) => setTimeout(resolve, 4000));
      }
      const utterance = new SpeechSynthesisUtterance(m ? m[2] : line);
      utterance.lang = "en-US";
      const style = SPEAKER_STYLE[speaker] ?? SPEAKER_STYLE.Narrator;
      utterance.pitch = style.pitch;
      utterance.rate = style.rate;
      // 話者の性別に合う声を選ぶ(順番だけで選ぶと、Man も Woman も同じ男性の声になることがある)
      utterance.voice = pickVoice(speaker, voices);
      await new Promise<void>((resolve) => {
        utterance.onend = () => resolve();
        utterance.onerror = () => resolve();
        window.speechSynthesis.speak(utterance);
      });
    }
    if (generation === generationRef.current) setStatus("idle");
  };

  const handlePlay = async (auto = false) => {
    // 待っている間に押して流したときに、あとから自動の再生が重ならないようにする
    window.clearTimeout(autoTimerRef.current);
    const generation = ++generationRef.current;
    if (!auto && playDelayMs > 0) {
      if (readyAudioRef.current) unlockAudio(readyAudioRef.current);
      setStatus("waiting");
      await new Promise((resolve) => window.setTimeout(resolve, playDelayMs));
      // 待つ間に停止した・別の問題に切り替わったら再生しない(まだ聞いていないので、再生済みにもしない)
      if (generation !== generationRef.current) return;
    }
    setPlayed(true);
    setStatus("loading");
    try {
      // 準備は問題を出した時点で始めているので、終わっていればすぐ再生できる
      const prepared = await (preparedRef.current ??= prepareAudio(setId));
      // 待っている間に停止した・別の問題に切り替わったら再生しない
      if (generation !== generationRef.current) return;
      if (prepared.kind === "audio") {
        // 1つも再生できなかったときは、模試でも聞き直せるよう「再生済み」に戻す
        if (!(await playUrls(prepared.urls, prepared.first, prepared.segment, auto, generation))) setPlayed(false);
      } else {
        await playWithBrowser(generation);
      }
    } catch {
      // 台本を取れない(オフライン・サーバー障害)など。「準備中」のまま固まらず、もう一度押せるようにする
      if (generation !== generationRef.current) return;
      setStatus("error");
      setPlayed(false);
    }
  };

  // 問題が出たら音声の準備を始め(autoPlay なら流し)、別の問題に切り替わったら再生を止める
  useEffect(() => {
    preparedRef.current = takePreparedAudio(setId);
    readyAudioRef.current = null;
    let current = true;
    void preparedRef.current.then((prepared) => {
      if (current && prepared.kind === "audio") readyAudioRef.current = prepared.first;
    });
    // 表示の更新が終わってから流す(エフェクトの中で直接 state を変えない)
    autoTimerRef.current = autoPlay ? window.setTimeout(() => void handlePlay(true), autoPlayDelayMs) : undefined;
    return () => {
      current = false;
      window.clearTimeout(autoTimerRef.current);
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generationRef.current++;
      audioRef.current?.pause();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
    // 問題が変わったときだけ動かす(handlePlay は描画のたびに作り直される)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setId]);

  const handleStop = () => {
    generationRef.current++;
    audioRef.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setStatus("idle");
  };

  const busy = status === "waiting" || status === "loading" || status === "playing" || status === "browser";
  const replayBlocked = played && !allowReplay;

  const keyActions = useRef<QuizKeyActions>({});
  useEffect(() => {
    keyActions.current = {
      onPlay: () => {
        if (busy) handleStop();
        else if (!replayBlocked) void handlePlay();
      },
    };
  });
  useQuizKeys(hotkey, keyActions);

  return (
    <div className="flex flex-wrap items-center gap-3 border border-slate-200 rounded-md p-4 bg-slate-50">
      <button
        onClick={busy ? handleStop : () => void handlePlay()}
        disabled={status === "loading" || (replayBlocked && !busy)}
        className="text-sm font-semibold text-white bg-[#2463a8] rounded px-5 py-2.5 disabled:bg-slate-400"
      >
        {status === "loading"
          ? "音声を準備中…"
          : busy
            ? "停止"
            : replayBlocked
              ? "再生済み"
              : "▶ 再生"}
      </button>
      {hotkey && <span className="hidden sm:inline text-xs text-slate-400">P キー</span>}
      {status === "error" && (
        <span className="text-xs text-[#c0392b]">音声を再生できませんでした</span>
      )}
    </div>
  );
}
