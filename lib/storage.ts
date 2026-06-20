// 封装 chrome.storage.local 的读写操作
// 存储内容：apiKey、proActivation、dailyUsage、settings 等

import { verifyActivation, type ActivationData } from "./pro";

export interface StorageData {
  // BYOK 模式：用户自己的 API Key
  apiKey: string;
  // Pro 模式：激活码（含 HMAC 签名防篡改）
  proActivation: ActivationData;
  dailyUsage: {
    date: string;      // YYYY-MM-DD
    count: number;     // 当日使用次数
  };
  settings: {
    language: "zh" | "en";
    summaryStyle: "brief" | "detailed";
    model: string;
  };
}

const defaults: StorageData = {
  apiKey: "",
  proActivation: { code: "", activatedAt: "", expiresAt: "", signature: "" },
  dailyUsage: { date: "", count: 0 },
  settings: {
    language: "zh",
    summaryStyle: "brief",
    model: "deepseek-chat"
  }
};

export async function getStorage(): Promise<StorageData> {
  const result = await chrome.storage.local.get("yuexiData");
  return result.yuexiData ? { ...defaults, ...result.yuexiData } : defaults;
}

export async function setStorage(data: Partial<StorageData>): Promise<void> {
  const current = await getStorage();
  const updated = { ...current, ...data };
  await chrome.storage.local.set({ yuexiData: updated });
}

/**
 * 判断当前是否为 Pro 模式（含 HMAC 签名验证）
 *
 * ⚠️ 为什么是 async？
 * 因为要用 Web Crypto API 验证 HMAC 签名，
 * 防止用户在 DevTools 里直接改 chrome.storage 来激活 Pro。
 */
export async function isProActive(data: StorageData): Promise<boolean> {
  if (!data.proActivation?.code) return false;
  if (!data.proActivation?.expiresAt) return false;
  if (!data.proActivation?.signature) return false;

  // 1. 验证 HMAC 签名（防人为篡改）
  const isValid = await verifyActivation(data.proActivation);
  if (!isValid) return false;

  // 2. 检查有效期
  const today = new Date().toISOString().slice(0, 10);
  return data.proActivation.expiresAt >= today;
}
