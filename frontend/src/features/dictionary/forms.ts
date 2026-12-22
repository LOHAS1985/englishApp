/** 本文の語(過去形・複数形など)から、辞書を引く原形の候補を作る */

/** よく出る不規則変化。「原形 変化形…」 */
const IRREGULAR = [
  "be am is are was were been being", "have has had", "do does did done", "go goes went gone",
  "get got gotten", "make made", "take took taken", "give gave given", "come came", "see saw seen",
  "know knew known", "think thought", "find found", "tell told", "become became", "leave left",
  "feel felt", "bring brought", "begin began begun", "keep kept", "hold held", "write wrote written",
  "stand stood", "hear heard", "mean meant", "meet met", "run ran", "pay paid", "say said",
  "sit sat", "speak spoke spoken", "lead led", "grow grew grown", "lose lost", "fall fell fallen",
  "send sent", "build built", "understand understood", "draw drew drawn", "break broke broken",
  "spend spent", "rise rose risen", "drive drove driven", "buy bought", "wear wore worn",
  "choose chose chosen", "forget forgot forgotten", "hide hid hidden", "eat ate eaten",
  "fly flew flown", "throw threw thrown", "shake shook shaken", "steal stole stolen",
  "sell sold", "seek sought", "catch caught", "teach taught", "fight fought", "set set",
  "lay laid", "lie lay lain", "win won", "feed fed", "bear bore borne", "bind bound",
  "swing swung", "stick stuck", "strike struck", "sweep swept", "sleep slept", "deal dealt",
  "light lit", "shoot shot", "sing sang sung", "drink drank drunk", "swim swam swum",
  "ring rang rung", "wake woke woken", "freeze froze frozen", "blow blew blown",
  "show shown", "child children", "person people", "man men", "woman women", "foot feet",
  "tooth teeth", "mouse mice", "life lives", "leaf leaves", "half halves", "shelf shelves",
  "analysis analyses", "crisis crises", "criterion criteria", "phenomenon phenomena",
  "datum data", "good better best", "bad worse worst", "far further furthest",
];

const LEMMAS = new Map<string, string[]>();
for (const row of IRREGULAR) {
  const [lemma, ...forms] = row.split(" ") as [string, ...string[]];
  for (const form of forms) {
    if (form !== lemma) LEMMAS.set(form, [...(LEMMAS.get(form) ?? []), lemma]);
  }
}

/** 前後の記号を外して小文字にし、空白とアポストロフィをそろえる */
export function normalizeTerm(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^a-z]+|[^a-z]+$/g, "")
    .replace(/\s+/g, " ");
}

/** 不規則変化の原形(took over → take over のように、語句は先頭の語を戻す) */
export function irregularBases(term: string): string[] {
  const [head = "", ...rest] = term.split(" ");
  return (LEMMAS.get(head) ?? []).map((lemma) => [lemma, ...rest].join(" "));
}

/** 語尾の規則変化を外した候補。実在しない綴りも混じるので、辞書に載っているものだけを使う */
export function regularBases(term: string): string[] {
  const [head = "", ...rest] = term.split(" ");
  const bases: string[] = [];
  // thing → th のような短すぎる語幹は原形とみなさない
  const add = (stem: string, ...endings: string[]) => {
    if (stem.length >= 3) bases.push(...endings.map((ending) => stem + ending));
  };
  const drop = (n: number) => head.slice(0, -n);
  if (head.endsWith("'s")) bases.push(drop(2));
  else if (head.endsWith("ies")) add(drop(3), "y", "ie");
  else if (head.endsWith("es")) bases.push(...[drop(1), drop(2)].filter((b) => b.length >= 3));
  else if (head.endsWith("s") && !head.endsWith("ss")) add(drop(1), "");
  if (head.endsWith("ied")) add(drop(3), "y");
  if (head.endsWith("ed")) add(drop(2), "", "e");
  if (head.endsWith("ing")) add(drop(3), "", "e");
  if (head.endsWith("ying")) bases.push(`${drop(4)}ie`);
  if (head.endsWith("er")) add(drop(2), "", "e");
  if (head.endsWith("est")) add(drop(3), "", "e");
  if (head.endsWith("ly")) add(drop(2), "");
  // stopped → stop、bigger → big(重ねた子音字を1つにする)
  const doubled = /^(.+([^aeiou]))\2(?:ed|ing|er|est)$/.exec(head);
  if (doubled?.[1]) add(doubled[1], "");
  return bases.map((base) => [base, ...rest].join(" "));
}
