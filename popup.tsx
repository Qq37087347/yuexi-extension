import { useState, useEffect } from "react";
import { PAYMENT_URL } from "./lib/pro";

import "~style.css";

function IndexPopup() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [currentUrl, setCurrentUrl] = useState("");

  // 打开弹窗时，加载上次保存的分析结果
  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true }).then(tabs => {
      const url = tabs[0]?.url || "";
      setCurrentUrl(url);
      // 从 storage 读取该页面的历史记录
      chrome.storage.local.get("yuexiHistory").then(({ yuexiHistory }) => {
        if (yuexiHistory?.[url]) {
          setResult(yuexiHistory[url]);
        }
      });
    });
  }, []);

  const saveResult = (url: string, content: string) => {
    chrome.storage.local.get("yuexiHistory").then(({ yuexiHistory }) => {
      chrome.storage.local.set({
        yuexiHistory: { ...(yuexiHistory || {}), [url]: content }
      });
    });
  };

  const handleSummarize = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const currentTab = tabs[0];

      const response: any = await chrome.runtime.sendMessage({
        action: "summarize",
        url: currentTab.url,
        title: currentTab.title || "未知标题"
      });

      if (response.success) {
        setResult(response.content);
        saveResult(currentTab.url || "", response.content);
      } else {
        setError(response.error);
      }
    } catch (err: any) {
      setError(err.message || "发生未知错误");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
      const textarea = document.createElement("textarea");
      textarea.value = result;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleOpenSettings = () => {
    chrome.runtime.openOptionsPage();
  };

  const handleUpgrade = () => {
    chrome.tabs.create({ url: PAYMENT_URL });
  };

  return (
    <div className="w-[380px] min-h-[200px] p-4 bg-white text-gray-900 font-sans">
      {/* 头部 */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold text-indigo-600">阅析</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleUpgrade}
            className="text-xs text-yellow-600 hover:text-yellow-800 font-medium"
            title="升级 Pro"
          >
            ⚡ Pro
          </button>
          <span className="text-gray-300">|</span>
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
        {loading ? "AI 正在分析..." : result ? "重新总结此页" : "一键总结当前页面"}
      </button>

      {/* 错误提示 */}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 mb-3">
          <p>{error}</p>
          {error.includes("API Key") && (
            <button
              onClick={handleOpenSettings}
              className="mt-1 underline text-red-800 text-xs"
            >
              去设置
            </button>
          )}
        </div>
      )}

      {/* 结果展示 */}
      {result && (
        <div className="mb-3">
          <div className="p-3 bg-gray-50 rounded-lg text-sm leading-relaxed whitespace-pre-wrap max-h-[360px] overflow-y-auto">
            {result}
          </div>
          {/* 复制按钮 */}
          <button
            onClick={handleCopy}
            className="mt-2 w-full py-1.5 border border-gray-300 text-gray-500 rounded-lg text-xs
                       hover:bg-gray-100 hover:text-gray-700 transition-colors"
          >
            {copied ? "✅ 已复制" : "📋 复制结果"}
          </button>
        </div>
      )}

      {/* 空状态 */}
      {!loading && !result && !error && (
        <div className="text-center py-6 text-gray-400 text-sm">
          <p>点击上方按钮，AI 将自动分析当前网页内容</p>
          <p className="mt-2 text-xs">
            <button onClick={handleUpgrade} className="text-yellow-600 underline hover:text-yellow-800">
              ⚡ 升级 Pro
            </button>
            <span className="text-gray-300 mx-2">|</span>
            免配置，不限次
          </p>
        </div>
      )}
    </div>
  );
}

export default IndexPopup;
