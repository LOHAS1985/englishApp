# 長文の一文ごとの文法解説の作り方

1. `python3 scripts/analysis/split.py 作業フォルダ r0004 …` で、文に分けた下書き `r0004.src` を作る(空所は正解が入る)
2. 下の形式で `r0004.txt` を書く
3. `python3 scripts/analysis/build.py 作業フォルダ r0004 …` で検査し、`frontend/src/content/readingAnalysis/r0004.json` を作る
4. `cd frontend && npx vitest run src/features/reading` で本文との一致を確かめる(本文を直したら、解説も作り直す)

## 解説の形式(1文ぶん)

```
@1
S | For more than a century, ... | (この区切りの前から順の訳) | (補足。任意)
> M | 親の区切りの中の英語をそのまま | 訳 | 何を修飾するか・どういう働きか
>> V | さらに内側 | 訳
型: 第2文型(SVC)
構造: 文全体の組み立て(主節と従属節、長い修飾がどこからどこまでか、読むときのつまずきどころ)
訳: 自然な日本語訳
点: 現在完了(継続) | この文での意味と使い方の説明 | tense
```

- 役割は `S V O O1 O2 C M 接 仮S 真S 仮O 真O 挿入 同格` のどれか
- **`>` の付かない行の英語を順につなげると、元の文と同じになる**(語の抜け・重複・書き換えは不可)。S・V・O・C・M に分け、長い節や句は `>` で中を分ける(3段まで)
- 節(that 節・関係詞節・when 節など)の中は、必ず `>` で S・V などに分ける。名詞を後ろから修飾する語句も `>` で示す
- `型` は主節の文型。重文は「SVO + SVC」のように書く
- `点` は1文に1〜3個。章ID は parts-of-speech, sentence, noun, article, pronoun, interrogative, adjective, adverb, comparison, verb, tense, modal, infinitive, participle, gerund, mood, voice, conjunction, relative, preposition, agreement, sequence-narration, inversion, transformation(合うものが無ければ省く)
- 1つの区切りの中に `|` を書かない
