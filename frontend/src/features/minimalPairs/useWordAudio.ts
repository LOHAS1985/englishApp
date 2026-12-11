import { useCallback, useEffect, useRef } from "react";
import { pronounce } from "../wordbook/pronounce";

/**
 * 聞き分けの音声(1語。public/minimal-pairs/ の mp3)を再生する。
 * 読み込めない・ブラウザが自動再生を止めたときは、ブラウザの読み上げ(fallbackText)に切り替える
 * (声は違うが、問題が止まらないようにするため)。再生中に次を再生すると、前の音は止める。
 */
export function useWordAudio() {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audioRef.current = null;
    }
  }, []);

  const play = useCallback(
    (url: string, fallbackText: string) => {
      stop();
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.play().catch(() => {
        if (audioRef.current === audio) void pronounce(fallbackText);
      });
    },
    [stop],
  );

  // 画面を離れるときに止める
  useEffect(() => stop, [stop]);

  return { play, stop };
}
