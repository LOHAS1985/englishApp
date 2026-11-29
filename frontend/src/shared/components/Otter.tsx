import { useId } from "react";

/**
 * アプリのマスコット(カワウソ)。リアルに近いイラストを全身で描く(横向きに座った姿)。
 * mood: normal は普通の顔、happy は目を細めて笑う(終わったとき・ほめるとき)。
 * アイコン(public/icons)は写真を使うので、ここの絵とは別物。
 */
export type OtterMood = "normal" | "happy" | "sleepy";

export default function Otter({
  size = 96,
  mood = "normal",
  className = "",
}: {
  size?: number;
  mood?: OtterMood;
  className?: string;
}) {
  // 同じ画面に複数置いても、グラデーションの ID が重ならないように
  const id = useId().replace(/:/g, "");
  const body = `otter-body-${id}`;
  const head = `otter-head-${id}`;
  return (
    <svg
      role="img"
      aria-label="カワウソのマスコット"
      width={size}
      height={size * (220 / 300)}
      viewBox="0 0 300 220"
      className={className}
    >
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a5f40" />
          <stop offset="1" stopColor="#4a3124" />
        </linearGradient>
        <radialGradient id={head} cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#9a6c4a" />
          <stop offset="1" stopColor="#5a3d2b" />
        </radialGradient>
      </defs>

      {/* 足元の影 */}
      <ellipse cx="150" cy="200" rx="100" ry="9" fill="#0f172a" opacity="0.18" />

      {/* しっぽ */}
      <path d="M92 142 C62 150 36 170 22 206 C52 196 80 186 102 170 Z" fill="#4b3224" />

      {/* 後ろ足 */}
      <ellipse cx="112" cy="178" rx="22" ry="13" fill="#4b3224" />
      <ellipse cx="96" cy="190" rx="14" ry="6" fill="#3a271b" />

      {/* 胴体 */}
      <path
        d="M95 150 C92 110 120 92 160 94 C200 96 225 118 226 150 C227 178 205 190 160 190 C120 190 97 178 95 150 Z"
        fill={`url(#${body})`}
      />
      {/* お腹の明るい部分 */}
      <path d="M120 176 C130 160 190 158 214 172 C200 186 150 190 120 176 Z" fill="#d9c3a0" opacity="0.85" />

      {/* 前足(腕) */}
      <path d="M190 130 C200 150 204 168 200 182 C196 186 186 184 184 178 C186 162 182 146 176 132 Z" fill="#6b4a33" />
      <ellipse cx="194" cy="186" rx="12" ry="7" fill="#3a271b" />

      {/* 首(胴体と頭をつなぐ) */}
      <path d="M184 110 C198 98 214 96 226 104 C232 110 230 122 222 128 C210 130 196 130 184 128 Z" fill={`url(#${body})`} />
      {/* 頭 */}
      <ellipse cx="232" cy="88" rx="37" ry="32" fill={`url(#${head})`} />
      {/* 耳 */}
      <circle cx="222" cy="63" r="6.5" fill="#5a3d2b" />
      <circle cx="222" cy="63" r="3.5" fill="#7a5238" />
      {/* 鼻先の明るい部分 */}
      <ellipse cx="258" cy="102" rx="22" ry="16" fill="#d9c3a0" />
      <ellipse cx="270" cy="94" rx="5.5" ry="4.5" fill="#1f1a17" />
      <path d="M262 110 Q270 116 278 108" stroke="#1f1a17" strokeWidth="2.5" fill="none" strokeLinecap="round" />

      {/* 目 */}
      {mood === "happy" ? (
        <path d="M239 84 Q246 76 253 84" stroke="#1f1a17" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : mood === "sleepy" ? (
        <path d="M239 84 Q246 89 253 84" stroke="#1f1a17" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : (
        <>
          <ellipse cx="246" cy="82" rx="4.5" ry="5.2" fill="#111" />
          <circle cx="247.8" cy="80.3" r="1.6" fill="#fff" />
        </>
      )}

      {/* ひげ */}
      <g stroke="#e5e7eb" strokeWidth="1.4" strokeLinecap="round" opacity="0.85">
        <path d="M272 104 L300 98" />
        <path d="M272 110 L298 115" />
        <path d="M270 100 L296 88" />
      </g>
    </svg>
  );
}
