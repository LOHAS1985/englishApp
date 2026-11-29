import { describe, expect, it } from "vitest";
import { bytesToBase64, encodeWav } from "./audioWav";

const readAscii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

describe("WAV への変換", () => {
  it("16kHz・モノラル・16bit の WAV のヘッダーを書く", () => {
    const wav = encodeWav(new Float32Array(8), 16000);
    const view = new DataView(wav.buffer);

    expect(readAscii(wav, 0, 4)).toBe("RIFF");
    expect(readAscii(wav, 8, 4)).toBe("WAVE");
    expect(readAscii(wav, 36, 4)).toBe("data");
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // モノラル
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint32(28, true)).toBe(32000); // 1秒あたり 16000 × 2 バイト
    expect(view.getUint16(34, true)).toBe(16);
    // 全体の長さ = ヘッダー44バイト + 音声 8 サンプル × 2 バイト
    expect(wav.length).toBe(44 + 16);
    expect(view.getUint32(40, true)).toBe(16);
  });

  it("音声を 16bit に丸め、範囲の外は -1〜1 に収める", () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 2, -2]), 16000);
    const view = new DataView(wav.buffer);
    const sample = (i: number) => view.getInt16(44 + i * 2, true);

    expect(sample(0)).toBe(0);
    expect(sample(1)).toBe(32767);
    expect(sample(2)).toBe(-32768);
    expect(sample(3)).toBe(32767); // 2 は 1 に収める
    expect(sample(4)).toBe(-32768);
  });

  it("base64 にすると、もとのバイト列に戻る(小分けにしても崩れない)", () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 251);
    const decoded = Uint8Array.from(atob(bytesToBase64(bytes)), (c) => c.charCodeAt(0));

    expect(decoded).toEqual(bytes);
  });
});
