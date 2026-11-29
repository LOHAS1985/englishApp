import { useEffect, useState } from "react";
import { remainingOf } from "../timedPractice";

interface Props {
  /** 制限時間(秒)。目安であり、過ぎても解答はできる */
  limitSeconds: number;
  /** 数え始めた時刻(ms)。セットを表示した時刻を渡し、解答時間の計測と同じ基準にする */
  startedAt: number;
}

/**
 * 時間制限モードの残り時間。超えても止めない。色と文言で知らせるだけにして、解答の流れを邪魔しない。
 */
export default function SetTimer({ limitSeconds, startedAt }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { text, over } = remainingOf(limitSeconds, Math.floor((now - startedAt) / 1000));
  return (
    <p role="timer" className={`font-mono text-sm ${over ? "font-semibold text-[#c0392b]" : "text-slate-500"}`}>
      制限時間(目安) {text}
    </p>
  );
}
