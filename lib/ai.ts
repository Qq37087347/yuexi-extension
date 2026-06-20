// API 配置
const DEEPSEEK_BASE = "https://api.deepseek.com"; // DeepSeek 官方 API
const MODEL = "deepseek-chat";                     // DeepSeek V3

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
// 支持两种模式：
//   1. apiKey 传值 → 直连 DeepSeek（BYOK 免费模式）
//   2. proxyUrl 传值 → 通过 Cloudflare Worker 代理（Pro 模式）
export async function summarize(
  text: string,
  apiKeyOrProxy: string,
  options?: {
    model?: string;
    style?: "brief" | "detailed";
    /** Pro 模式：通过 Worker 代理，此时 apiKeyOrProxy 参数为 proxyUrl */
    isProxy?: boolean;
    /** Pro 模式：激活码，用于 Worker 验证 */
    activationCode?: string;
    /** Pro 模式：设备 ID，用于设备绑定校验 */
    deviceId?: string;
  }
): Promise<string> {
  const systemPrompt = buildSystemPrompt(options?.style ?? "brief");

  // 构建请求体
  const body = JSON.stringify({
    model: options?.model ?? MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: text }
    ],
    temperature: 0.3,
    max_tokens: 600
  });

  let response: Response;

  if (options?.isProxy) {
    // ── Pro 模式：通过 Cloudflare Worker 代理 ──
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Activation-Code": options.activationCode || "",
      "X-Device-ID": options.deviceId || ""
    };
    response = await fetch(`${apiKeyOrProxy}/v1/chat/completions`, {
      method: "POST",
      headers,
      body
    });
  } else {
    // ── BYOK 模式：直连 DeepSeek ──
    response = await fetch(`${DEEPSEEK_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKeyOrProxy}`
      },
      body
    });
  }

  if (!response.ok) {
    const err = await response.text();
    // 尝试解析 Worker 返回的错误信息
    try {
      const errJson = JSON.parse(err);
      throw new Error(errJson.error || `API 调用失败: ${response.status}`);
    } catch {
      throw new Error(`API 调用失败: ${response.status} ${err}`);
    }
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// 调用 AI 摘要（流式版，体验更好）
export async function summarizeStream(
  text: string,
  apiKeyOrProxy: string,
  onChunk: (chunk: string) => void,
  options?: {
    model?: string;
    style?: "brief" | "detailed";
    isProxy?: boolean;
    activationCode?: string;
  }
): Promise<string> {
  const systemPrompt = buildSystemPrompt(options?.style ?? "brief");
  const isProxy = options?.isProxy ?? false;

  // 构建请求
  const requestBody = JSON.stringify({
    model: options?.model ?? MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: text }
    ],
    temperature: 0.3,
    max_tokens: 600,
    stream: true
  });

  let response: Response;

  if (isProxy) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Activation-Code": options?.activationCode || "",
      "X-Device-ID": options?.deviceId || ""
    };
    response = await fetch(`${apiKeyOrProxy}/v1/chat/completions`, {
      method: "POST",
      headers,
      body: requestBody
    });
  } else {
    response = await fetch(`${DEEPSEEK_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKeyOrProxy}`
      },
      body: requestBody
    });
  }

  if (!response.ok) {
    const err = await response.text();
    try {
      const errJson = JSON.parse(err);
      throw new Error(errJson.error || `API 调用失败: ${response.status}`);
    } catch {
      throw new Error(`API 调用失败: ${response.status} ${err}`);
    }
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
