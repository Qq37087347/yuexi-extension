# 阅析 - AI网页智能阅读助手 开发计划

> 将本文件提供给 Claude Code，让它按计划逐步实现。
> Claude Code 在项目目录 `E:\Desktop\yuexi-extension` 中执行。

---

## 一、产品定位

一个 Chrome/Edge 浏览器插件。用户打开任意网页，点击插件图标，右侧滑出 AI 面板，自动总结当前页面内容。

**目标用户：** 每天阅读大量网页的技术人员、研究者、知识工作者。

---

## 二、技术栈

| 层 | 选型 | 原因 |
|----|------|------|
| 框架 | **Plasmo** (plasmo.com) | 专为浏览器插件设计，React+TypeScript，开发体验极佳 |
| 前端 | React 19 + TypeScript + Tailwind CSS | 标准搭配 |
| AI 模型 | **DeepSeek V3 API** (api.deepseek.com) | 国产，便宜（¥1/百万token），中文强，无需代理 |
| 存储 | chrome.storage.local | 存用户设置、API Key、每日用量 |
| 打包 | Plasmo 自带 build 命令 | `pnpm build` 直接出 dist，拖进 Chrome 就能用 |

---

## 三、项目初始化

在 `E:\Desktop\yuexi-extension` 目录下，用以下命令初始化：

```bash
# 1. 初始化 package.json
npm init -y

# 2. 安装 Plasmo
npm install plasmo

# 3. 安装 React 和类型定义
npm install react react-dom
npm install -D @types/react @types/react-dom typescript

# 4. 安装 Tailwind CSS v3（注意：必须指定 @3，当前最新 v4 配置方式与本方案不兼容）
npm install -D tailwindcss@3 postcss autoprefixer
npx tailwindcss init -p

# 5. 安装开发依赖
npm install -D @plasmohq/prettier-plugin
```

创建 `tsconfig.json`（Plasmo 会自动处理大部分配置，只需要最基础的）：

```json
{
  "extends": "plasmo/templates/tsconfig.base",
  "include": [".plasmo/index.d.ts", "./**/*.ts", "./**/*.tsx"],
  "exclude": ["node_modules"]
}
```

---

## 四、完整文件结构

```
E:\Desktop\yuexi-extension\
├── package.json
├── tsconfig.json
├── tailwind.config.js
├── postcss.config.js
├── assets/
│   ├── icon16.png          # 16x16 图标
│   ├── icon48.png          # 48x48 图标
│   └── icon128.png         # 128x128 图标
├── lib/
│   ├── ai.ts               # AI API 调用封装
│   ├── extract-content.ts  # 从网页提取正文的工具函数
│   ├── storage.ts          # chrome.storage 封装
│   └── usage.ts            # 每日用量管理
├── popup.tsx               # 点击图标弹出的 popup（当前入口）
├── options.tsx             # 设置页：API Key、偏好设置
├── background/
│   └── index.ts            # Service Worker：处理消息、调用 API
├── types/
│   └── index.ts            # 类型定义
├── .gitignore
└── PLAN.md                 # 本文件
```

---

## 五、开发步骤（按顺序执行）

### 步骤 1：创建图标

在 `assets/` 目录下创建 3 个占位图标文件。运行以下 Node.js 脚本生成简单的纯色图标：

```javascript
// 在项目根目录创建 generate-icons.mjs，然后运行：node generate-icons.mjs
// 该脚本使用纯 Node.js（无外部依赖）生成占位图标

import fs from "fs";
import path from "path";

// 简易 16/48/128 纯色 PNG（用最简的硬编码数据块）
// 这里直接用最小可用的 PNG 结构，蓝色背景上写白色"阅"字太复杂，
// 改为生成纯色圆角方块 PNG，后续可替换为正式图标

function createMinimalPNG(size) {
  // 用纯蓝色方块作为占位（后续用正式图标替换）
  // 规格：RGB #6366f1 (indigo-500)，全不透明
  const width = size;
  const height = size;

  // PNG 签名
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR 块
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);   // 宽度
  ihdrData.writeUInt32BE(height, 4);  // 高度
  ihdrData[8] = 8;                     // 位深度
  ihdrData[9] = 2;                     // 颜色类型 (RGB)
  ihdrData[10] = 0;                    // 压缩
  ihdrData[11] = 0;                    // 滤镜
  ihdrData[12] = 0;                    // 交错
  const ihdr = createPNGChunk("IHDR", ihdrData);

  // IDAT 块（原始像素行，无压缩简化版——实际上 PNG 需要 deflate 压缩）
  // 为简化，我们用 pngjs 或手动 base64 编码的极小 PNG
  // 或者直接用现成的 base64 编码
  return null; // 占位
}

// 更简单的方式：直接写一个 base64 编码的极小 PNG
// 使用一个已知的 1x1 像素蓝色 PNG 缩放意思一下
// 但为了方便，我们在浏览器中可以用 canvas 生成

console.log("请手动生成图标或使用在线工具：");
console.log("1. 访问 https://icongr.am 或 https:// favicon.io");
console.log("2. 生成 16x16、48x48、128x128 的 PNG 图标");
console.log("3. 放到 assets/ 目录下");

// 或者输出 canvas base64 data URL 供浏览器粘贴
```

或者更简单地，打开浏览器 DevTools Console，执行以下代码生成并下载图标：

```javascript
// 在浏览器控制台运行此代码生成图标
function downloadIcon(size) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  
  // 背景：圆角矩形
  ctx.fillStyle = "#6366f1";
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, size * 0.2);
  ctx.fill();
  
  // 文字：白色 "阅"
  ctx.fillStyle = "white";
  ctx.font = `bold ${size * 0.6}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("阅", size / 2, size / 2);
  
  // 下载
  const link = document.createElement("a");
  link.download = `icon${size}.png`;
  link.href = canvas.toDataURL();
  link.click();
}

downloadIcon(16);
downloadIcon(48);
downloadIcon(128);
```

### 步骤 2：实现内容提取 `lib/extract-content.ts`

这是插件的核心——从任意网页中提取正文内容，过滤掉广告、导航、侧栏等噪音。

```typescript
// 从网页中提取有意义的文本内容
// 策略：
// 1. 优先使用 <article> 标签
// 2. 其次使用 Readability 算法思路（按文本密度判断）
// 3. 去掉 script、style、nav、footer、header 等噪音标签
// 4. 合并连续文本，限制最大长度（避免超出模型上下文）

export function extractContent(): string {
  // 克隆 body 以避免操作 DOM
  const body = document.body.cloneNode(true) as HTMLElement;

  // 移除噪音元素
  const noiseSelectors = [
    "script", "style", "noscript", "iframe",
    "nav", "footer", "header",
    '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]',
    ".sidebar", ".nav", ".footer", ".header", ".menu",
    ".advertisement", ".ad", ".ads",
    ".comment", ".comments", "#comments",
    '[aria-hidden="true"]'
  ];

  noiseSelectors.forEach(selector => {
    body.querySelectorAll(selector).forEach(el => el.remove());
  });

  // 优先取 <article> 或 <main>
  const article = body.querySelector("article") || body.querySelector("main") || body;

  // 提取文本，保留段落结构
  const text = article.textContent || "";
  
  // 清理：合并多余空白，限制长度
  const cleaned = text
    .replace(/\s+/g, " ")
    .trim();

  return cleaned.slice(0, 8000); // 最多8000字符，保护模型上下文
}
```

### 步骤 3：实现 AI API 调用 `lib/ai.ts`

封装 DeepSeek API 调用，支持流式输出。注意：system prompt 会根据用户设置的 `summaryStyle` 动态生成。

```typescript
// API 配置
const API_BASE = "https://api.deepseek.com"; // DeepSeek 官方 API
const MODEL = "deepseek-chat";                // DeepSeek V3

// 根据摘要风格生成系统提示词
function buildSystemPrompt(style: "brief" | "detailed" = "brief"): string {
  const base = `你是一个专业的阅读助手。你的任务是对用户提供的网页内容进行简洁准确的总结。

规则：
1. 用中文输出
2. 先给一个一句话总结（不超过50字）
3. 再列出3-5个要点`;

  const detail = style === "detailed"
    ? `\n4. 对每个要点做1-2句简要说明`
    : `\n4. 每个要点不超过30字`;

  return base + detail + `
5. 最后列出3-5个关键词
6. 格式清晰，不要废话

输出格式：
【一句话总结】
xxxxx

【要点】
- 要点1
- 要点2
- 要点3

【关键词】
关键词1、关键词2、关键词3`;
}

// 调用 AI 摘要（非流式）
export async function summarize(
  text: string,
  apiKey: string,
  options?: { model?: string; style?: "brief" | "detailed" }
): Promise<string> {
  const systemPrompt = buildSystemPrompt(options?.style ?? "brief");

  const response = await fetch(`${API_BASE}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: options?.model ?? MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: text }
      ],
      temperature: 0.3,
      max_tokens: 600
    })
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API 调用失败: ${response.status} ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// 调用 AI 摘要（流式版，体验更好）
export async function summarizeStream(
  text: string,
  apiKey: string,
  onChunk: (chunk: string) => void,
  options?: { model?: string; style?: "brief" | "detailed" }
): Promise<string> {
  const systemPrompt = buildSystemPrompt(options?.style ?? "brief");

  const response = await fetch(`${API_BASE}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: options?.model ?? MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: text }
      ],
      temperature: 0.3,
      max_tokens: 600,
      stream: true
    })
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API 调用失败: ${response.status} ${err}`);
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error("无法读取流");

  const decoder = new TextDecoder();
  let fullText = "";
  let buffer = ""; // 用于处理跨 chunk 的 SSE 行分割

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    // 最后一个元素可能不完整，留到下次处理
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data: ")) continue;

      const data = trimmed.slice(6);
      if (data === "[DONE]") continue;

      try {
        const parsed = JSON.parse(data);
        const content = parsed.choices?.[0]?.delta?.content || "";
        if (content) {
          fullText += content;
          onChunk(content);
        }
      } catch {
        // 忽略解析错误（可能是不完整的 JSON，留给 buffer 下次处理）
      }
    }
  }

  // 处理 buffer 中剩余的数据
  if (buffer.trim()) {
    const trimmed = buffer.trim();
    if (trimmed.startsWith("data: ")) {
      const data = trimmed.slice(6);
      if (data !== "[DONE]") {
        try {
          const parsed = JSON.parse(data);
          const content = parsed.choices?.[0]?.delta?.content || "";
          if (content) {
            fullText += content;
            onChunk(content);
          }
        } catch { /* 忽略 */ }
      }
    }
  }

  return fullText;
}
```

> **关于 stream 解析的说明：** 上述实现维护了一个 `buffer` 变量，解决 SSE 数据可能被 `reader.read()` 从行中间切开的问题。这是常见的 SSE 解析"边界陷阱"的正确处理方式。

### 步骤 4：实现存储模块 `lib/storage.ts`

```typescript
// 封装 chrome.storage.local 的读写操作
// 存储内容：apiKey、dailyUsage、settings 等

export interface StorageData {
  apiKey: string;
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
```

### 步骤 5：实现每日用量管理 `lib/usage.ts`

```typescript
import { getStorage, setStorage } from "./storage";

const DAILY_LIMIT = 15; // 免费用户每日 15 次

export async function checkAndIncrementUsage(): Promise<{ allowed: boolean; remaining: number }> {
  const storage = await getStorage();
  const today = new Date().toISOString().slice(0, 10);

  // 新的一天，重置计数
  if (storage.dailyUsage.date !== today) {
    await setStorage({
      dailyUsage: { date: today, count: 1 }
    });
    return { allowed: true, remaining: DAILY_LIMIT - 1 };
  }

  const newCount = storage.dailyUsage.count + 1;
  if (newCount > DAILY_LIMIT) {
    return { allowed: false, remaining: 0 };
  }

  await setStorage({
    dailyUsage: { date: today, count: newCount }
  });
  return { allowed: true, remaining: DAILY_LIMIT - newCount };
}

export async function getRemainingUsage(): Promise<number> {
  const storage = await getStorage();
  const today = new Date().toISOString().slice(0, 10);
  
  if (storage.dailyUsage.date !== today) return DAILY_LIMIT;
  
  return Math.max(0, DAILY_LIMIT - storage.dailyUsage.count);
}
```

### 步骤 6：实现类型定义 `types/index.ts`

```typescript
export interface SummaryResult {
  oneLiner: string;
  points: string[];
  keywords: string[];
  rawText: string;
}

export interface SummaryRequest {
  action: "summarize";
  url: string;
  title: string;
}

export interface SummaryResponse {
  success: boolean;
  content?: string;
  error?: string;
  remaining?: number;
}
```

### 步骤 7：实现 Background Service Worker `background/index.ts`

处理来自 popup 的消息，协调内容提取和 AI API。注意这里**复用 `lib/ai.ts` 的 `summarize()`** 而非内联 fetch 调用，避免重复代码。

```typescript
import { summarize } from "../lib/ai";
import { getStorage } from "../lib/storage";
import { checkAndIncrementUsage } from "../lib/usage";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "summarize") {
    handleSummarize(message, sender, sendResponse);
    return true; // 保持消息通道开放（异步响应）
  }
});

async function handleSummarize(message: any, sender: any, sendResponse: any) {
  try {
    // 1. 获取存储的设置
    const storage = await getStorage();
    if (!storage.apiKey) {
      sendResponse({ success: false, error: "请先在设置中配置 DeepSeek API Key" });
      return;
    }

    // 2. 检查用量
    const usage = await checkAndIncrementUsage();
    if (!usage.allowed) {
      sendResponse({ success: false, error: "今日免费额度已用完（15次/天），明天自动重置" });
      return;
    }

    // 3. 从当前标签页提取内容
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs[0]?.id) {
      sendResponse({ success: false, error: "无法获取当前标签页" });
      return;
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: () => {
        // 内联内容提取函数（避免再开一个 content script 文件）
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

    // 4. 调用 AI（复用 lib/ai.ts 的 summarize，传入用户设置）
    const content = await summarize(
      `网页标题：${message.title}\n\n网页内容：${pageContent}`,
      storage.apiKey,
      {
        model: storage.settings.model,
        style: storage.settings.summaryStyle // 用户设置的摘要风格生效了！
      }
    );

    sendResponse({ success: true, content, remaining: usage.remaining });

  } catch (err: any) {
    sendResponse({ success: false, error: err.message || "未知错误" });
  }
}
```

### 步骤 8：实现 Popup 界面 `popup.tsx`

这是点击插件图标时弹出的轻量界面（核心入口）。

```tsx
import { useState, useEffect } from "react";
import { getRemainingUsage } from "./lib/usage";

import "~style.css";

function IndexPopup() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number>(15);

  useEffect(() => {
    getRemainingUsage().then(setRemaining);
  }, []);

  const handleSummarize = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      // 获取当前标签页信息
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const currentTab = tabs[0];

      // 发送消息给 background
      const response: any = await chrome.runtime.sendMessage({
        action: "summarize",
        url: currentTab.url,
        title: currentTab.title || "未知标题"
      });

      if (response.success) {
        setResult(response.content);
        setRemaining(response.remaining);
      } else {
        setError(response.error);
      }
    } catch (err: any) {
      setError(err.message || "发生未知错误");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenSettings = () => {
    chrome.runtime.openOptionsPage();
  };

  return (
    <div className="w-[380px] min-h-[200px] p-4 bg-white text-gray-900 font-sans">
      {/* 头部 */}
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-lg font-bold text-indigo-600">阅析</h1>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400">剩余 {remaining} 次</span>
          <button 
            onClick={handleOpenSettings}
            className="text-xs text-gray-400 hover:text-gray-600"
            title="设置"
          >
            ⚙️
          </button>
        </div>
      </div>

      {/* 操作按钮 */}
      <button
        onClick={handleSummarize}
        disabled={loading}
        className="w-full py-2.5 bg-indigo-600 text-white rounded-lg font-medium
                   hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed
                   transition-colors mb-3"
      >
        {loading ? "AI 正在分析..." : "一键总结当前页面"}
      </button>

      {/* 错误提示 */}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 mb-3">
          {error}
          {error.includes("API Key") && (
            <button 
              onClick={handleOpenSettings}
              className="ml-2 underline text-red-800"
            >
              去设置
            </button>
          )}
        </div>
      )}

      {/* 结果展示 */}
      {result && (
        <div className="p-3 bg-gray-50 rounded-lg text-sm leading-relaxed whitespace-pre-wrap max-h-[400px] overflow-y-auto">
          {result}
        </div>
      )}

      {/* 空状态 */}
      {!loading && !result && !error && (
        <div className="text-center py-6 text-gray-400 text-sm">
          <p>点击上方按钮，AI 将自动分析当前网页内容</p>
        </div>
      )}
    </div>
  );
}

export default IndexPopup;
```

### 步骤 9：实现设置页面 `options.tsx`

用户可以在这里输入 DeepSeek API Key 和调整偏好。

```tsx
import { useState, useEffect } from "react";
import { getStorage, setStorage, type StorageData } from "./lib/storage";

import "~style.css";

function IndexOptions() {
  const [apiKey, setApiKey] = useState("");
  const [saved, setSaved] = useState(false);
  const [settings, setSettings] = useState<StorageData["settings"]>({
    language: "zh",
    summaryStyle: "brief",
    model: "deepseek-chat"
  });

  useEffect(() => {
    getStorage().then(data => {
      setApiKey(data.apiKey);
      setSettings(data.settings);
    });
  }, []);

  const handleSave = async () => {
    await setStorage({ apiKey, settings });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-xl mx-auto p-6 bg-white min-h-screen font-sans text-gray-900">
      <h1 className="text-2xl font-bold text-indigo-600 mb-6">阅析 设置</h1>

      {/* API Key */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          DeepSeek API Key
        </label>
        <input
          type="password"
          value={apiKey}
          onChange={e => setApiKey(e.target.value)}
          placeholder="sk-xxxxxxxxxxxxxxxx"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
                     focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
        />
        <p className="mt-1 text-xs text-gray-400">
          在 <a href="https://platform.deepseek.com" target="_blank" className="text-indigo-500 underline">platform.deepseek.com</a> 注册获取
        </p>
      </div>

      {/* 模型选择 */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          模型选择
        </label>
        <select
          value={settings.model}
          onChange={e => setSettings({ ...settings, model: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
                     focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="deepseek-chat">DeepSeek V3（推荐，¥1/百万token）</option>
          <option value="deepseek-reasoner">DeepSeek R1（深度推理，¥4/百万token）</option>
        </select>
      </div>

      {/* 摘要风格 */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          摘要风格
        </label>
        <div className="flex gap-3">
          <button
            onClick={() => setSettings({ ...settings, summaryStyle: "brief" })}
            className={`px-4 py-2 rounded-lg text-sm border transition-colors
              ${settings.summaryStyle === "brief" 
                ? "bg-indigo-600 text-white border-indigo-600" 
                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
          >
            简洁
          </button>
          <button
            onClick={() => setSettings({ ...settings, summaryStyle: "detailed" })}
            className={`px-4 py-2 rounded-lg text-sm border transition-colors
              ${settings.summaryStyle === "detailed" 
                ? "bg-indigo-600 text-white border-indigo-600" 
                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
          >
            详细
          </button>
        </div>
      </div>

      {/* 保存按钮 */}
      <button
        onClick={handleSave}
        className="w-full py-2.5 bg-indigo-600 text-white rounded-lg font-medium
                   hover:bg-indigo-700 transition-colors"
      >
        {saved ? "已保存 ✓" : "保存设置"}
      </button>

      {/* 使用说明 */}
      <div className="mt-8 p-4 bg-gray-50 rounded-lg text-sm text-gray-600">
        <h3 className="font-medium text-gray-800 mb-2">使用说明</h3>
        <ol className="list-decimal list-inside space-y-1">
          <li>在 DeepSeek 平台注册并获取 API Key</li>
          <li>将 API Key 粘贴到上方输入框并保存</li>
          <li>打开任意网页，点击浏览器工具栏的阅析图标</li>
          <li>点击「一键总结」即可获得 AI 摘要</li>
        </ol>
        <p className="mt-2 text-xs text-gray-400">
          免费用户每天 15 次摘要。API 费用由你的 DeepSeek 账户承担（约 ¥0.005/次）。
        </p>
      </div>
    </div>
  );
}

export default IndexOptions;
```

### 步骤 10：配置 Tailwind CSS `tailwind.config.js`

```javascript
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./popup.tsx",
    "./options.tsx",
    "./lib/**/*.ts",     // 扫描工具库中的 className
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};
```

### 步骤 11：配置 PostCSS `postcss.config.js`

```javascript
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
```

### 步骤 12：创建全局样式文件 `style.css`

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

/* 基础样式重置 */
body {
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

/* 滚动条美化 */
::-webkit-scrollbar {
  width: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: #d1d5db;
  border-radius: 3px;
}
::-webkit-scrollbar-thumb:hover {
  background: #9ca3af;
}
```

### 步骤 13：配置 `package.json` 关键字段

```json
{
  "name": "yuexi",
  "displayName": "阅析 - AI网页智能阅读助手",
  "version": "0.1.0",
  "description": "一键AI总结网页内容，智能阅读助手",
  "author": "阅析",
  "manifest": {
    "permissions": [
      "activeTab",
      "storage",
      "scripting"
    ],
    "host_permissions": [
      "https://api.deepseek.com/*"
    ],
    "action": {
      "default_title": "阅析 - 总结当前页面"
    },
    "options_ui": {
      "page": "./options.html",
      "open_in_tab": true
    }
  }
}
```

### 步骤 14：创建 `.gitignore`

```
node_modules/
dist/
.plasmo/
build/
.env
.env.local
```

---

## 六、构建和安装

```bash
# 开发模式（自动热重载）
npm run dev
# 或
pnpm dev

# 生产构建
npm run build
# 或
pnpm build
```

构建后：
1. 打开 Chrome 浏览器
2. 地址栏输入 `chrome://extensions/`
3. 打开右上角「开发者模式」
4. 点击「加载已解压的扩展程序」
5. 选择项目中的 `build/chrome-mv3-dev` 目录（开发模式）或 `build/chrome-mv3-prod`（生产模式）

---

## 七、Claude Code 执行指令

请 Claude Code 按以下顺序执行：

1. 读取本文件完整内容
2. 在项目目录初始化 npm 项目并安装所有依赖
3. 按照第五部分「开发步骤」的每个步骤，依次创建所有文件
4. 每次创建一个文件后，确认文件存在且内容完整
5. 全部创建完成后，运行 `npm run build` 检查是否能成功构建
6. 如果有构建错误，修复它们
7. 最终确保 `npm run build` 成功，输出构建产物

**重要提示：**
- 所有 TypeScript 文件必须严格按上述代码编写，不要自作主张偏离
- DeepSeek API 的 base URL 是 `https://api.deepseek.com`
- 模型名称是 `deepseek-chat`（对应 V3）和 `deepseek-reasoner`（对应 R1）
- Popup 的宽度设置为 380px，适合 Chrome 扩展弹窗
- 内容提取时需要过滤 script/style/nav/footer/header 等噪音标签
- **`contents/extract-content.ts` 已改为 `lib/extract-content.ts`**，注意路径变更
- **`tailwindcss` 必须装 v3**（命令中已指定 `tailwindcss@3`），不要装 v4
- **`background/index.ts` 从 `lib/ai.ts` 导入 `summarize`**，不要内联写 fetch

---

## 八、后续迭代方向（V1 之后）

- [ ] 侧边栏模式（Side Panel API，更宽敞的阅读空间）
- [ ] 流式输出（打字机效果）
- [ ] Markdown 渲染结果
- [ ] 一键复制摘要
- [ ] 保存摘要历史
- [ ] 导出到 Notion/飞书
- [ ] 视频摘要（YouTube/B站字幕）
- [ ] 多页面对比
- [ ] 付费墙（Pro 功能 + 付费解锁）
- [ ] 国际化（英文界面 + 英文摘要）
