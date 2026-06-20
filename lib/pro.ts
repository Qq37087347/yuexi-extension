/**
 * Pro 激活码管理 + API 代理配置
 *
 * ═══════════════════════════════════════════════
 * 🔐 安全架构
 * ═══════════════════════════════════════════════
 *
 * 你的 DeepSeek API Key → 腾讯云函数环境变量
 *                           ↓ 永远不会进入客户端代码
 * 用户插件 → 腾讯云函数（验证激活码+设备绑定）→ DeepSeek API
 *
 * ═══════════════════════════════════════════════
 * ✅ API Key 藏在腾讯云，用户看不到
 * ✅ 激活码服务端验证 + 设备绑定，无法分享
 * ✅ 可远程封禁、用量统计
 * ═══════════════════════════════════════════════
 *
 * 激活码格式：PRO-XXXXXXXX-XXXX
 *   XXXXXXXX = 起始月YYMM + 过期月YYMM
 *   XXXX     = 校验码
 */

// ====== 【开发者必填】你的腾讯云函数地址 ======
// 部署 workers/proxy.js 后获得的 URL
const PROXY_URL = "https://1438581413-gyp0qfy0qf.ap-guangzhou.tencentscf.com";

// ====== 【开发者必填】购买页链接 ======
// 在爱发电创建商品后，把链接贴在这里
export const PAYMENT_URL = "https://afdian.com/item/b0d4f88a5b7111f1830952540025c377";

// ====== 激活码/签名密钥（必须与 workers/proxy.js 中的 ACTIVATION_SECRET 一致） ======
const ACTIVATION_SECRET = "yuexi-pro-secret-2026";

/**
 * 生成激活码（给开发者用）
 * @param months 有效月数（1 = 月付，12 = 年付）
 * @returns 激活码字符串
 */
export function generateCode(months: number): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `${yy}${mm}`;

  // 计算过期月份
  const expiryMonth = now.getMonth() + months;
  const expiryDate = new Date(now.getFullYear(), expiryMonth, 1);
  const eyy = String(expiryDate.getFullYear()).slice(2);
  const emm = String(expiryDate.getMonth() + 1).padStart(2, "0");
  const expiryStr = `${eyy}${emm}`;

  // 基于前缀 + 过期时间 + 密钥 生成校验码
  const check = simpleHash(`${prefix}-${expiryStr}-${ACTIVATION_SECRET}`);
  const code = `PRO-${prefix}${expiryStr}-${check}`;

  return code;
}

/**
 * 验证激活码
 * @param code 用户输入的激活码
 * @returns 验证结果
 */
export function validateCode(code: string): {
  valid: boolean;
  expiresAt: string;
  message: string;
} {
  const trimmed = code.trim().toUpperCase();
  const match = trimmed.match(/^PRO-(\d{8})-(\d{4})$/);

  if (!match) {
    return {
      valid: false,
      expiresAt: "",
      message: "激活码格式错误，正确格式：PRO-XXXXXX-XXXX"
    };
  }

  const datePart = match[1]; // YYMMYYMM (起始月+过期月)
  const inputCheck = match[2];
  const expiryStr = datePart.slice(4, 8); // 过期 YYMM

  // 校验
  const expectedCheck = simpleHash(`${datePart.slice(0, 4)}-${expiryStr}-${ACTIVATION_SECRET}`);
  if (inputCheck !== expectedCheck) {
    return {
      valid: false,
      expiresAt: "",
      message: "激活码无效，请检查是否输入正确"
    };
  }

  // 计算过期日期（过期月份的最后一天）
  const eyy = parseInt(expiryStr.slice(0, 2)) + 2000;
  const emm = parseInt(expiryStr.slice(2, 4));
  const expiresDate = new Date(eyy, emm, 0);
  const expiresAt = expiresDate.toISOString().slice(0, 10);

  // 检查是否已过期
  const today = new Date().toISOString().slice(0, 10);
  if (expiresAt < today) {
    return {
      valid: false,
      expiresAt,
      message: `此激活码已于 ${expiresAt} 过期，请购买新的激活码`
    };
  }

  return {
    valid: true,
    expiresAt,
    message: `激活成功！有效期至 ${expiresAt}`
  };
}

/** 获取代理 URL */
export function getProxyUrl(): string {
  return PROXY_URL;
}

/**
 * 获取本机设备 ID（持久化，存储在 chrome.storage）
 * 每个浏览器生成一个唯一 ID，用于激活码设备绑定
 */
export async function getDeviceId(): Promise<string> {
  const result = await chrome.storage.local.get("yuexiDeviceId");
  if (result.yuexiDeviceId) {
    return result.yuexiDeviceId;
  }
  // 生成新的设备 ID（格式：DEV-时间戳-随机数）
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  const deviceId = `DEV-${ts}-${rand}`;
  await chrome.storage.local.set({ yuexiDeviceId: deviceId });
  return deviceId;
}

/**
 * 通过服务器激活激活码（含设备绑定）
 * @param code 用户输入的激活码
 * @returns 验证结果
 */
export async function activateWithServer(code: string): Promise<{
  valid: boolean;
  expiresAt: string;
  message: string;
}> {
  try {
    const deviceId = await getDeviceId();
    const response = await fetch(`${PROXY_URL}/v1/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code.trim().toUpperCase(), deviceId })
    });
    const data = await response.json();
    if (data.success) {
      return { valid: true, expiresAt: data.expiresAt, message: data.message };
    } else {
      return { valid: false, expiresAt: "", message: data.error || "激活失败" };
    }
  } catch (err: any) {
    return { valid: false, expiresAt: "", message: "网络错误，请检查网络连接后重试" };
  }
}

// ──────────────────────────────────────────────
// 存储签名保护（防 chrome.storage 直接篡改）
// ──────────────────────────────────────────────

export interface ActivationData {
  code: string;
  activatedAt: string;
  expiresAt: string;
  /** HMAC 签名，用于防篡改校验 */
  signature: string;
}

/**
 * 给激活数据加 HMAC 签名
 * 这样即使用户在 DevTools 里直接改 chrome.storage，
 * 签名不匹配 → isProActive 会返回 false
 */
export async function signActivation(data: {
  code: string;
  activatedAt: string;
  expiresAt: string;
}): Promise<string> {
  const payload = `${data.code}|${data.activatedAt}|${data.expiresAt}`;
  return computeHMAC(payload);
}

/**
 * 验证激活数据的签名
 */
export async function verifyActivation(data: ActivationData): Promise<boolean> {
  if (!data.signature) return false;
  const payload = `${data.code}|${data.activatedAt}|${data.expiresAt}`;
  const expected = await computeHMAC(payload);
  // 恒定时间比较，防时序攻击
  return constantTimeCompare(data.signature, expected);
}

/**
 * 使用 Web Crypto API 计算 HMAC-SHA256
 * Chrome 扩展环境支持此 API
 */
async function computeHMAC(payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(ACTIVATION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return bytesToHex(new Uint8Array(signature));
}

/** 恒定时间字符串比较，防止时序攻击 */
function constantTimeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) {
    // 仍然保持恒定时间，填充到相同长度
    let result = a.length ^ b.length;
    const maxLen = Math.max(a.length, b.length);
    const aPadded = a.padEnd(maxLen, "\0");
    const bPadded = b.padEnd(maxLen, "\0");
    for (let i = 0; i < maxLen; i++) {
      result |= aPadded.charCodeAt(i) ^ bPadded.charCodeAt(i);
    }
    return result === 0;
  }
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/** 字节数组转十六进制字符串 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

/** 简单哈希（不可逆，用于激活码本身的校验） */
function simpleHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash | 0;
  }
  const abs = Math.abs(hash);
  return String(abs % 10000).padStart(4, "0");
}
