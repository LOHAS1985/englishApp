import { useCallback, useEffect, useRef } from "react";
import { pronounce } from "../wordbook/pronounce";

/**
 * 1セットの音声(mp3)の一部の区間だけを再生する。同じ src なら要素を使い回すので、2回目以降は読み込み直さない。
 * 要素はボタンを押した処理の中で作って再生する(iPhone の Safari は、操作の外で始めた再生を止めるため)。
 * 終わりは timeupdate(間隔が約0.25秒と粗く、次の文の頭が聞こえてしまう)ではなく、requestAnimationFrame で見て止める。
 * 音声を読めない・ブラウザが再生を止めたときは、ブラウザの読み上げ(fallbackText)に切り替える(問題が止まらないように)。
 */
export function useSegmentAudio() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const frameRef = useRef(0);
  // 読み込みに失敗した(音声がまだ作られていない・通信できない)音声。要素は失敗したまま「error」を2度は出さないので、
  // 2回目以降のボタンが何も起こさないことがあった。失敗した音声は読み込み直さず、すぐ読み上げに切り替える。
  const failedRef = useRef<Set<string>>(new Set());

  const stop = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    audioRef.current?.pause();
  }, []);

  const play = useCallback(
    (src: string | null, start: number, end: number, rate: number, fallbackText: string) => {
      stop();
      if (!src || failedRef.current.has(src)) {
        void pronounce(fallbackText);
        return;
      }
      let audio = audioRef.current;
      if (!audio || audio.dataset.src !== src) {
        audio = new Audio();
        audio.preload = "auto";
        audio.dataset.src = src;
        audio.src = src;
        audioRef.current = audio;
      }
      const watch = () => {
        if (audio.currentTime >= end || audio.ended) {
          audio.pause();
          return;
        }
        frameRef.current = requestAnimationFrame(watch);
      };
      const begin = () => {
        audio.currentTime = start;
        audio.playbackRate = rate;
        audio
          .play()
          .then(() => {
            frameRef.current = requestAnimationFrame(watch);
          })
          .catch((e: unknown) => {
            // 次のボタンで stop() が先の再生を止めたときの AbortError は、失敗ではない(読み上げが重なって鳴る)
            if (e instanceof DOMException && e.name === "AbortError") return;
            void pronounce(fallbackText);
          });
      };
      // 長さが分かる前に位置を変えると、iPhone の Safari では頭から再生されるので、読み込みを待つ
      if (audio.error) {
        failedRef.current.add(src);
        void pronounce(fallbackText);
      } else if (audio.readyState >= 1) begin();
      else {
        audio.addEventListener("loadedmetadata", begin, { once: true });
        audio.addEventListener(
          "error",
          () => {
            failedRef.current.add(src);
            void pronounce(fallbackText);
          },
          { once: true },
        );
      }
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  return { play, stop };
}
