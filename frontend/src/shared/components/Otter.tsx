/**
 * アプリのマスコット(カワウソ)。アイコン(public/favicon.svg)と同じ絵を、画面に置けるように描いたもの。
 * mood: normal は普通の顔、happy は目を細めて笑う(今日のメニューを終えたとき)
 */
export default function Otter({ size = 96, mood = "normal", className = "" }: { size?: number; mood?: "normal" | "happy"; className?: string }) {
  return (
    <svg
      role="img"
      aria-label="カワウソのマスコット"
      width={size}
      height={size}
      viewBox="0 0 200 200"
      className={className}
    >
      <circle cx="62" cy="68" r="12" fill="#7a4e2d" />
      <circle cx="138" cy="68" r="12" fill="#7a4e2d" />
      <ellipse cx="100" cy="106" rx="64" ry="56" fill="#8b5e3c" />
      <ellipse cx="100" cy="130" rx="40" ry="26" fill="#f1dcc0" />
      {mood === "happy" ? (
        <>
          <path d="M68 97 Q78 85 88 97" stroke="#1f1a17" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M112 97 Q122 85 132 97" stroke="#1f1a17" strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="78" cy="96" r="8" fill="#1f1a17" />
          <circle cx="122" cy="96" r="8" fill="#1f1a17" />
          <circle cx="80" cy="93" r="3" fill="#fff" />
          <circle cx="124" cy="93" r="3" fill="#fff" />
        </>
      )}
      <ellipse cx="100" cy="120" rx="9" ry="6" fill="#1f1a17" />
      <path d="M88 134 Q100 144 112 134" stroke="#1f1a17" strokeWidth="4" fill="none" strokeLinecap="round" />
      <g stroke="#1f1a17" strokeWidth="2" strokeLinecap="round">
        <path d="M60 122 L36 116" />
        <path d="M60 130 L34 132" />
        <path d="M140 122 L164 116" />
        <path d="M140 130 L166 132" />
      </g>
      <circle cx="62" cy="116" r="6" fill="#e8956b" opacity=".5" />
      <circle cx="138" cy="116" r="6" fill="#e8956b" opacity=".5" />
      <path d="M52 158 Q100 180 148 158 L144 172 Q100 194 56 172 Z" fill="#f4c542" />
    </svg>
  );
}
