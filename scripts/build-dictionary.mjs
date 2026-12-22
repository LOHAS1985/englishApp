#!/usr/bin/env node
// 画面に同梱する英和辞書(frontend/src/generated/dictionary/{a..z}.json)を作る。
// 元データはパブリックドメインの EJDict(https://github.com/kujirahand/EJDict)。
// 使い方: node scripts/build-dictionary.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const SOURCE = "https://raw.githubusercontent.com/kujirahand/EJDict/master/src";
const OUT = new URL("../frontend/src/generated/dictionary/", import.meta.url);

mkdirSync(OUT, { recursive: true });
for (const letter of "abcdefghijklmnopqrstuvwxyz") {
  const res = await fetch(`${SOURCE}/${letter}.txt`);
  if (!res.ok) throw new Error(`${letter}.txt を取得できません(${res.status})`);
  // 見出し語(小文字)→ 意味。大文字で始まる語(May など)は、小文字の語の後ろに表記を添えてつなぐ
  const lower = new Map();
  const cased = new Map();
  for (const line of (await res.text()).split("\n")) {
    const tab = line.indexOf("\t");
    if (tab < 0) continue;
    const meaning = line.slice(tab + 1).trim();
    for (const headword of line.slice(0, tab).split(",")) {
      const word = headword.trim();
      const key = word.toLowerCase();
      if (!key.startsWith(letter) || !meaning) continue;
      const map = word === key ? lower : cased;
      const text = word === key ? meaning : `【${word}】${meaning}`;
      map.set(key, map.has(key) ? `${map.get(key)} / ${text}` : text);
    }
  }
  const entries = {};
  for (const key of [...new Set([...lower.keys(), ...cased.keys()])].sort()) {
    entries[key] = [lower.get(key), cased.get(key)].filter(Boolean).join(" / ");
  }
  writeFileSync(new URL(`${letter}.json`, OUT), `${JSON.stringify(entries)}\n`);
  console.log(letter, Object.keys(entries).length);
}
