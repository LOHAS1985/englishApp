import type { OtterMood } from "./components/Otter";

/** メッセージから表情を決める。通信・サーバー・失敗のときは眠そうに、それ以外(終わり・完了)は笑顔にする */
export function otterMoodFor(message: string): OtterMood {
  return /通信|サーバー|失敗|できません/.test(message) ? "sleepy" : "happy";
}
