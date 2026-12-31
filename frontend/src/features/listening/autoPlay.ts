import { PART2_AUTO_PLAY_DELAY_MS, PART2_TYPE } from "./part2Units";

/** 再生ボタン(か P キー)を押すまで音声を流さない形式(利用者の要望)。先に設問を読めるようにする */
const MANUAL_PLAY_TYPES = ["toeic-part3", "toeic-part4"];

/** 形式ごとの、ListeningPlayer の自動再生の指定。練習と模試で同じにする */
export const autoPlayProps = (type: string) => ({
  autoPlay: !MANUAL_PLAY_TYPES.includes(type),
  autoPlayDelayMs: type === PART2_TYPE ? PART2_AUTO_PLAY_DELAY_MS : 0,
});
