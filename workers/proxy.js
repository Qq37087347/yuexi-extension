/**
 * 阅析 Pro API 代理 — 腾讯云函数版（含设备绑定）
 * ============================================
 *
 * 部署步骤：
 * 1. 打开 https://console.cloud.tencent.com/scf
 * 2. 点「新建」→ 选「从头开始」
 *    - 函数名称：yuexi-proxy
 *    - 运行环境：Node.js 18.x
 *    - 地域：离你最近（广州/北京）
 *    - 创建方式：在线编辑器
 * 3. 「环境变量」中填入：
 *    - DEEPSEEK_API_KEY = sk-你的真实DeepSeekKey（必填）
 *    - ACTIVATION_SECRET = yuexi-pro-secret-2026（必填）
 *    - RATE_LIMIT = 6（可选）
 *    - DAILY_LIMIT = 100（可选）
 * 4. 「触发器配置」→ 选择「函数URL」
 *    - 请求方法：ANY，鉴权：免鉴权
 * 5. 点「完成」，部署后得到 访问路径 URL
 * 6. 把这个 URL 填入 lib/pro.ts 的 PROXY_URL
 *
 * 安全效果：
 * ✅ API Key 只存于腾讯云环境变量
 * ✅ 激活码 + 设备绑定，防分享
 * ✅ 速率限制 + 每日限额
 * ✅ 每个激活码只能绑一台设备
 */

const DEEPSEEK_BASE = "https://api.deepseek.com";
const DEFAULT_RATE_LIMIT = 6;
const DEFAULT_DAILY_LIMIT = 100;

// 存储文件路径（/tmp 在云函数实例重启后清空，但热启动持续有效）
const ACTIVATIONS_FILE = "/tmp/activations.json";
const RATE_FILE = "/tmp/rate_store.json";
const DAILY_FILE = "/tmp/daily_store.json";

// ── 持久化存储工具 ──

function readJsonFile(filePath, defaultVal = {}) {
  try {
    const fs = require("fs");
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf8"));
    }
  } catch (e) {
    // ignore
  }
  return defaultVal;
}

function writeJsonFile(filePath, data) {
  try {
    const fs = require("fs");
    fs.writeFileSync(filePath, JSON.stringify(data), "utf8");
  } catch (e) {
    // 写入失败不影响主流程
  }
}

// ── 路由入口 ──

exports.main_handler = async (event, context) => {
  const method = event.httpMethod || "GET";
  const path = event.path || "/";
  const headers = event.headers || {};
  const body = event.body || "";

  // CORS 预检
  if (method === "OPTIONS") {
    return apiResponse(null, 204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Activation-Code, X-Device-ID",
      "Access-Control-Max-Age": "86400"
    });
  }

  if (method !== "POST") {
    return apiResponse({ error: "仅支持 POST 请求" }, 405);
  }

  const secret = process.env.ACTIVATION_SECRET;
  if (!secret) {
    return apiResponse({ error: "服务器配置错误" }, 500);
  }

  // ── 路由分发 ──
  if (path === "/v1/activate") {
    return handleActivate(body, secret);
  }

  if (path === "/v1/chat/completions") {
    return handleChatCompletions(headers, body, secret);
  }

  return apiResponse({ error: "路径无效" }, 404);
};

// ── 激活码激活 ──

async function handleActivate(bodyRaw, secret) {
  let body;
  try {
    body = JSON.parse(bodyRaw);
  } catch {
    return apiResponse({ error: "请求格式错误" }, 400);
  }

  const { code, deviceId } = body;
  if (!code || !deviceId) {
    return apiResponse({ error: "缺少激活码或设备ID" }, 400);
  }

  // 验证激活码格式/有效期
  const validation = validateActivationCode(code, secret);
  if (!validation.valid) {
    return apiResponse({ error: validation.message }, 403);
  }

  // 读取已有绑定
  const activations = readJsonFile(ACTIVATIONS_FILE);
  const existing = activations[code];

  if (existing) {
    // 已绑定
    if (existing.deviceId === deviceId) {
      // 同一设备重复激活，直接返回成功
      return apiResponse({
        success: true,
        expiresAt: validation.expiresAt,
        message: `激活成功！有效期至 ${validation.expiresAt}`
      });
    } else {
      // 被其他设备绑定了
      return apiResponse({
        success: false,
        error: "此激活码已在其他设备上激活，无法重复使用"
      }, 403);
    }
  }

  // 新绑定
  activations[code] = {
    deviceId,
    activatedAt: new Date().toISOString().slice(0, 10),
    expiresAt: validation.expiresAt
  };
  writeJsonFile(ACTIVATIONS_FILE, activations);

  return apiResponse({
    success: true,
    expiresAt: validation.expiresAt,
    message: `激活成功！有效期至 ${validation.expiresAt}`
  });
}

// ── AI 聊天代理 ──

async function handleChatCompletions(headers, bodyRaw, secret) {
  const activationCode = headers["X-Activation-Code"] || headers["x-activation-code"];
  const deviceId = headers["X-Device-ID"] || headers["x-device-id"];

  if (!activationCode) {
    return apiResponse({ error: "缺少激活码" }, 401);
  }
  if (!deviceId) {
    return apiResponse({ error: "缺少设备ID" }, 401);
  }

  // 1. 验证激活码
  const validation = validateActivationCode(activationCode, secret);
  if (!validation.valid) {
    return apiResponse({ error: validation.message }, 403);
  }

  // 2. 验证设备绑定
  const activations = readJsonFile(ACTIVATIONS_FILE);
  const binding = activations[activationCode];
  if (!binding) {
    return apiResponse({ error: "请先在设置中激活此激活码" }, 403);
  }
  if (binding.deviceId !== deviceId) {
    return apiResponse({ error: "此激活码已绑定到其他设备" }, 403);
  }

  // 3. 速率限制
  const rateLimit = parseInt(process.env.RATE_LIMIT) || DEFAULT_RATE_LIMIT;
  const now = Date.now();
  const windowMs = 60000;
  const rateStore = readJsonFile(RATE_FILE);

  let rl = rateStore[activationCode];
  if (!rl || now - rl.windowStart > windowMs) {
    rl = { count: 0, windowStart: now };
    rateStore[activationCode] = rl;
  }
  rl.count++;

  if (rl.count > rateLimit) {
    return apiResponse({
      error: `请求过于频繁，每分钟最多 ${rateLimit} 次，请稍后再试`
    }, 429);
  }
  writeJsonFile(RATE_FILE, rateStore);

  // 4. 每日限额
  const dailyLimit = parseInt(process.env.DAILY_LIMIT) || DEFAULT_DAILY_LIMIT;
  const today = new Date().toISOString().slice(0, 10);
  const dailyStore = readJsonFile(DAILY_FILE);

  let dl = dailyStore[activationCode];
  if (!dl || dl.date !== today) {
    dl = { count: 0, date: today };
    dailyStore[activationCode] = dl;
  }
  dl.count++;

  if (dl.count > dailyLimit) {
    return apiResponse({
      error: `今日额度已用完（${dailyLimit}次/天），明天自动重置`
    }, 429);
  }
  writeJsonFile(DAILY_FILE, dailyStore);

  // 5. 代理到 DeepSeek
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return apiResponse({ error: "服务器配置错误" }, 500);
  }

  const response = await fetch(`${DEEPSEEK_BASE}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": headers["Content-Type"] || "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: bodyRaw
  });

  const responseData = await response.text();
  const contentType = response.headers.get("Content-Type") || "application/json";

  return {
    isBase64Encoded: false,
    statusCode: response.status,
    headers: {
      "Content-Type": contentType,
      "Access-Control-Allow-Origin": "*",
      "X-Daily-Remaining": String(dailyLimit - dl.count),
      "X-Rate-Remaining": String(rateLimit - rl.count)
    },
    body: responseData
  };
}

// ── 统一 JSON 响应 ──

function apiResponse(data, statusCode = 200, extraHeaders = {}) {
  return {
    isBase64Encoded: false,
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      ...extraHeaders
    },
    body: data ? JSON.stringify(data) : ""
  };
}

// ═══════════════════════════════════════════
// 激活码验证（与 lib/pro.ts 逻辑一致）
// ═══════════════════════════════════════════

function validateActivationCode(code, secret) {
  const trimmed = (code || "").trim().toUpperCase();
  const match = trimmed.match(/^PRO-(\d{8})-(\d{4})$/);

  if (!match) {
    return { valid: false, message: "激活码格式错误" };
  }

  const datePart = match[1];
  const inputCheck = match[2];
  const expiryStr = datePart.slice(4, 8);

  const expectedCheck = simpleHash(`${datePart.slice(0, 4)}-${expiryStr}-${secret}`);
  if (inputCheck !== expectedCheck) {
    return { valid: false, message: "激活码无效" };
  }

  const eyy = parseInt(expiryStr.slice(0, 2)) + 2000;
  const emm = parseInt(expiryStr.slice(2, 4));
  const expiresDate = new Date(eyy, emm, 0);
  const expiresAt = expiresDate.toISOString().slice(0, 10);

  const today = new Date().toISOString().slice(0, 10);
  if (expiresAt < today) {
    return { valid: false, message: `激活码已于 ${expiresAt} 过期` };
  }

  return { valid: true, expiresAt };
}

function simpleHash(input) {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash | 0;
  }
  return String(Math.abs(hash) % 10000).padStart(4, "0");
}
