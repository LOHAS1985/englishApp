#!/usr/bin/env python3
"""書いた解説(テキスト)を検査して、画面が読む JSON にする。形式は scripts/analysis/README.md。
使い方: python3 scripts/analysis/build.py 下書きと解説のフォルダ 問題ID..."""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend/src/content/readingAnalysis"
ROLES = {"S", "V", "O", "O1", "O2", "C", "M", "接", "仮S", "真S", "仮O", "真O", "挿入", "同格"}
CHAPTERS = set(re.findall(r'\{ id: "([a-z-]+)", no:', (ROOT / "frontend/src/content/grammarBook/chapters.ts").read_text()))


def letters(text):
    return re.sub(r"[^a-z0-9]", "", text.lower())


def build(folder, pid):
    paragraphs, sentence, stack, errors = [], None, [], []
    for line in (folder / f"{pid}.src").read_text().splitlines():
        if line.startswith("# "):
            paragraphs.append([])
        else:
            number, en = line[1:].split(" ", 1)
            paragraphs[-1].append({"en": en, "pattern": "", "chunks": [], "structure": "", "ja": "", "points": []})
    by_number = [s for p in paragraphs for s in p]

    for no, line in enumerate((folder / f"{pid}.txt").read_text().splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        def error(message):
            errors.append(f"{pid}.txt:{no}: {message}")
        if m := re.fullmatch(r"@(\d+)", line):
            index = int(m[1]) - 1
            if not 0 <= index < len(by_number):
                error("文の番号がありません")
                break
            sentence, stack = by_number[index], []
        elif sentence is None:
            error("@番号 より前に行があります")
        elif m := re.match(r"(型|構造|訳)\s*[::]\s*(.+)", line):
            sentence[{"型": "pattern", "構造": "structure", "訳": "ja"}[m[1]]] = m[2]
        elif m := re.match(r"点\s*[::]\s*(.+)", line):
            parts = [p.strip() for p in m[1].split("|")]
            if len(parts) not in (2, 3):
                error("点: は「項目 | 説明 | 章ID」")
                continue
            point = {"label": parts[0], "text": parts[1]}
            if len(parts) == 3 and parts[2] not in ("", "-"):
                if parts[2] not in CHAPTERS:
                    error(f"章ID {parts[2]} がありません")
                point["chapter"] = parts[2]
            sentence["points"].append(point)
        else:
            depth = len(line) - len(line.lstrip(">"))
            parts = [p.strip() for p in line.lstrip(">").split("|")]
            if len(parts) not in (3, 4):
                error("区切りの行は「役割 | 英語 | 訳 | 補足(任意)」")
                continue
            role, en, ja = parts[:3]
            if role not in ROLES:
                error(f"役割 {role} は使えません")
            chunk = {"role": role, "en": en, "ja": ja}
            if len(parts) == 4 and parts[3]:
                chunk["note"] = parts[3]
            if depth > len(stack) or depth > 3:
                error("入れ子の > が深すぎます")
                continue
            del stack[depth:]
            if depth:
                if en not in stack[-1]["en"]:
                    error(f"入れ子の英語が親に含まれません: {en}")
                stack[-1].setdefault("children", []).append(chunk)
            else:
                sentence["chunks"].append(chunk)
            stack.append(chunk)

    for i, s in enumerate(by_number, 1):
        missing = [name for name, key in (("型", "pattern"), ("構造", "structure"), ("訳", "ja"), ("区切り", "chunks")) if not s[key]]
        if missing:
            errors.append(f"{pid} @{i}: {'・'.join(missing)} がありません")
        elif letters("".join(c["en"] for c in s["chunks"])) != letters(s["en"]):
            errors.append(f"{pid} @{i}: 区切りをつなげても本文と一致しません")
    if errors:
        return errors
    (OUT / f"{pid}.json").write_text(json.dumps({"id": pid, "paragraphs": paragraphs}, ensure_ascii=False, indent=1) + "\n")
    return []


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    failed = []
    for pid in sys.argv[2:]:
        if not (folder / f"{pid}.txt").exists():
            failed.append(f"{pid}: 解説がありません")
            continue
        failed += build(folder, pid)
    print("\n".join(failed) if failed else f"OK {len(sys.argv) - 2}件")
    sys.exit(1 if failed else 0)
