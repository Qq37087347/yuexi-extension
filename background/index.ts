import { summarize } from "../lib/ai";
import { getStorage, setStorage, isProActive } from "../lib/storage";
import { activateWithServer, getDeviceId, getProxyUrl, signActivation } from "../lib/pro";

// 消息路由
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.action) {
    case "summarize":
      handleSummarize(message, sender, sendResponse);
      return true; // 保持消息通道开放（异步响应）
    case "activatePro":
      handleActivatePro(message, sendResponse);
      return true;
    case "checkStatus":
      handleCheckStatus(sendResponse);
      return true;
  }
});

/** 处理 AI 摘要请求 */
async function handleSummarize(message: any, sender: any, sendResponse: any) {
  try {
    const storage = await getStorage();
    const isPro = await isProActive(storage);

    // Pro 模式：通过 Cloudflare Worker 代理（API Key 在 Worker 上，安全）
    // BYOK 模式：用户自己的 API Key
    let apiKeyOrProxy: string;
    let isProxy = false;
    let activationCode = "";
    let deviceId = "";

    if (isPro) {
      const proxyUrl = getProxyUrl();
      // 如果 Worker 已配置 → 走代理；否则回退到用户的 BYOK Key
      if (proxyUrl && !proxyUrl.includes("your-subdomain")) {
        apiKeyOrProxy = proxyUrl;
        isProxy = true;
        activationCode = storage.proActivation.code;
        deviceId = await getDeviceId();
      } else if (storage.apiKey) {
        // Worker 未配置，但有用户的 Key → 直接调 DeepSeek
        apiKeyOrProxy = storage.apiKey;
      } else {
        sendResponse({
          success: false,
          error: "请先在设置中填入 DeepSeek API Key"
        });
        return;
      }
    } else {
      // BYOK 模式
      if (!storage.apiKey) {
        sendResponse({
          success: false,
          error: '请先在设置中配置 DeepSeek API Key，或升级 Pro 版无需自己配置',
          needsUpgrade: true
        });
        return;
      }
      apiKeyOrProxy = storage.apiKey;
      // BYOK 模式不限次数（用户自己出 API 费）
    }

    // 从当前标签页提取内容
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs[0]?.id) {
      sendResponse({ success: false, error: "无法获取当前标签页" });
      return;
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: () => {
        const body = document.body.cloneNode(true) as HTMLElement;
        ["script", "style", "nav", "footer", "header", "iframe", "noscript"].forEach(tag => {
          body.querySelectorAll(tag).forEach(el => el.remove());
        });
        const article = body.querySelector("article") || body.querySelector("main") || body;
        return (article.textContent || "").replace(/\s+/g, " ").trim().slice(0, 8000);
      },
      world: "MAIN"
    });

    const pageContent = results[0]?.result || "";
    if (!pageContent || pageContent.length < 50) {
      sendResponse({ success: false, error: "当前页面内容太少，无法摘要" });
      return;
    }

    // 调用 AI
    const content = await summarize(
      `网页标题：${message.title}\n\n网页内容：${pageContent}`,
      apiKeyOrProxy,
      {
        model: storage.settings.model,
        style: storage.settings.summaryStyle,
        isProxy,
        activationCode,
        deviceId
      }
    );

    sendResponse({
      success: true,
      content,
      isPro,
      remaining: 999 // 不限次数
    });

  } catch (err: any) {
    sendResponse({ success: false, error: err.message || "未知错误" });
  }
}

/** 处理 Pro 激活（含设备绑定 + HMAC 签名） */
async function handleActivatePro(message: any, sendResponse: any) {
  const { code } = message;
  // 通过服务器激活（含设备绑定）
  const result = await activateWithServer(code);

  if (result.valid) {
    const activatedAt = new Date().toISOString().slice(0, 10);
    const signature = await signActivation({
      code: code.trim().toUpperCase(),
      activatedAt,
      expiresAt: result.expiresAt
    });
    await setStorage({
      proActivation: {
        code: code.trim().toUpperCase(),
        activatedAt,
        expiresAt: result.expiresAt,
        signature
      }
    });
  }

  sendResponse(result);
}

/** 检查当前状态 */
async function handleCheckStatus(sendResponse: any) {
  const storage = await getStorage();
  const isPro = await isProActive(storage);

  sendResponse({
    isPro,
    isByok: !!storage.apiKey,
    hasApiKey: !!storage.apiKey,
    expiresAt: isPro ? storage.proActivation.expiresAt : null
  });
}
