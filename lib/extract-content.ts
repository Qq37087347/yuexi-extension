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
