/** 単語帳の同梱語の意味(vite.config.ts の wordbookMeanings が問題集から作る) */
declare module "virtual:wordbook-meanings" {
  const meanings: Record<string, { meaningJa: string; senses?: { pos: string; meaningJa: string }[] }>;
  export default meanings;
}
