/** 単語帳の同梱語の意味と例文(vite.config.ts の wordbookMeanings が問題集から作る) */
declare module "virtual:wordbook-meanings" {
  const meanings: Record<
    string,
    {
      meaningJa: string;
      senses?: { pos: string; meaningJa: string }[];
      example?: { en: string; ja: string; answer: string };
    }
  >;
  export default meanings;
}

/** 単語帳の同梱語の発音記号(無い語は空文字。vite.config.ts の wordbookMeanings が辞書のデータから作る) */
declare module "virtual:wordbook-pronunciations" {
  const pronunciations: Record<string, string>;
  export default pronunciations;
}
