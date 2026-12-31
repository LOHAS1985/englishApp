import { PART2_AUTO_PLAY_DELAY_MS, PART2_TYPE } from "./part2Units";

/** 再生ボタン(か P キー)を押すまで音声を流さない形式(利用者の要望)。先に設問を読めるようにする */
const MANUAL_PLAY_TYPES = ["toeic-part3", "toeic-part4"];

/** 上の形式で、再生ボタンを押してから音声が流れるまでの間(利用者の要望) */
const MANUAL_PLAY_DELAY_MS = 1000;

/** 形式ごとの、ListeningPlayer の再生の始め方。練習と模試で同じにする */
export const autoPlayProps = (type: string) => {
  const manual = MANUAL_PLAY_TYPES.includes(type);
  return {
    autoPlay: !manual,
    autoPlayDelayMs: type === PART2_TYPE ? PART2_AUTO_PLAY_DELAY_MS : 0,
    playDelayMs: manual ? MANUAL_PLAY_DELAY_MS : 0,
  };
};
