/** 端末登録の API(登録済みの端末だけが使える)。client.ts から再エクスポートしているので、呼び出し側の import は変えなくてよい */

import { getJson, postJson, send } from "./http";

// 端末登録(この API を使えるのは登録済みの端末だけ。最大5台)
export interface DeviceView {
  id: number;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** この端末なら true */
  current: boolean;
}

/** 合言葉(サーバーの APP_ACCESS_KEY)で、この端末を登録する。発行された鍵は呼び出し側が saveDeviceToken で保存する */
export async function registerDevice(key: string, name: string) {
  return postJson<{ token: string; device: DeviceView }>(
    "/api/devices/register",
    { key, name },
    "端末の登録に失敗しました",
  );
}

export async function fetchDevices() {
  return getJson<DeviceView[]>("/api/devices", "端末の一覧の取得に失敗しました");
}

export async function deleteDevice(id: number) {
  await send(`/api/devices/${id}`, "端末の削除に失敗しました", { method: "DELETE" });
}
