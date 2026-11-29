/**
 * アプリのマスコット(カワウソ)。写真(public/mascot/otter.jpg)の顔を丸く切り抜いて出す。
 * 写真は CC0(著作権の放棄。出典の表示は不要)。アイコンも同じ写真を使う。
 */
export default function Otter({ size = 96, className = "" }: { size?: number; className?: string }) {
  return (
    <div
      role="img"
      aria-label="カワウソの写真"
      className={`rounded-full border-2 border-[#1e3a8a] bg-slate-200 shadow-sm ${className}`}
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${import.meta.env.BASE_URL}mascot/otter.jpg)`,
        backgroundSize: "230%",
        backgroundPosition: "42% 30%",
      }}
    />
  );
}
