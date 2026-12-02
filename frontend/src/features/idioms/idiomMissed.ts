/** 穴埋めで間違えたイディオムの ID(次に開いたときに優先して出す)。この端末のブラウザにだけ保存する */
const KEY = "englishApp.idiomFill.missed";

export function loadMissed(): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

/** 正解したら外し、間違えたら足す */
export function recordMissed(id: string, correct: boolean) {
  const missed = loadMissed();
  if (correct) missed.delete(id);
  else missed.add(id);
  try {
    localStorage.setItem(KEY, JSON.stringify([...missed]));
  } catch {
    // 保存できなくても出題は続けられる
  }
}
