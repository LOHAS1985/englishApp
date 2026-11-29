/**
 * 録音(ブラウザの MediaRecorder の出力。Chrome は webm、Safari は mp4)を、Gemini に渡せる WAV に変える。
 * 16kHz・モノラル・16bit にそろえる。発音の採点に十分な音質で、送るデータも小さく抑えられる(2分でおよそ3.8MB)。
 */

export const WAV_SAMPLE_RATE = 16000;

const writeAscii = (view: DataView, offset: number, text: string) => {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
};

/** -1〜1 の音声(モノラル)を、16bit PCM の WAV のバイト列にする */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const dataBytes = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + dataBytes));
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // fmt チャンクの長さ
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // モノラル
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // 1秒あたりのバイト数(1サンプル2バイト)
  view.setUint16(32, 2, true); // 1サンプルのバイト数
  view.setUint16(34, 16, true); // ビット数
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(view.buffer);
}

export function bytesToBase64(bytes: Uint8Array): string {
  // 一度に大きく文字に変えると、引数が多すぎてエラーになるため、小分けにする
  const CHUNK = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/**
 * 録音を、16kHz・モノラルの WAV を base64 にしたものに変える。
 * 録音の形式を読めないブラウザでは例外になるので、呼び出し側は文字起こしだけでの採点に切り替える。
 */
export async function recordingToWavBase64(recording: Blob): Promise<string> {
  const decodeContext = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeContext.decodeAudioData(await recording.arrayBuffer());
  } finally {
    void decodeContext.close();
  }
  const frames = Math.ceil(decoded.duration * WAV_SAMPLE_RATE);
  if (frames < 1) {
    throw new Error("録音が空でした");
  }
  // OfflineAudioContext で、16kHz・モノラルに変換しながら描画する(ステレオはモノラルにまとめられる)
  const offline = new OfflineAudioContext(1, frames, WAV_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return bytesToBase64(encodeWav(rendered.getChannelData(0), WAV_SAMPLE_RATE));
}
