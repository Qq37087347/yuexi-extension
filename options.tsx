import { useState, useEffect } from "react";
import { getStorage, setStorage, isProActive, type StorageData } from "./lib/storage";
import { PAYMENT_URL } from "./lib/pro";

import "~style.css";

function IndexOptions() {
  const [apiKey, setApiKey] = useState("");
  const [saved, setSaved] = useState(false);
  const [settings, setSettings] = useState<StorageData["settings"]>({
    language: "zh",
    summaryStyle: "brief",
    model: "deepseek-chat"
  });

  // Pro 相关
  const [proCode, setProCode] = useState("");
  const [proStatus, setProStatus] = useState<{
    isPro: boolean;
    expiresAt: string | null;
    message: string;
    msgType: "success" | "error" | "info";
  }>({ isPro: false, expiresAt: null, message: "", msgType: "info" });
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const data = await getStorage();
    setApiKey(data.apiKey);
    setSettings(data.settings);
    setProCode(data.proActivation?.code || "");

    const active = await isProActive(data);
    if (active) {
      setProStatus({
        isPro: true,
        expiresAt: data.proActivation.expiresAt,
        message: `✅ Pro 已激活，有效期至 ${data.proActivation.expiresAt}`,
        msgType: "success"
      });
    } else if (data.proActivation?.code) {
      setProStatus({
        isPro: false,
        expiresAt: null,
        message: "⏳ 激活码已过期，请续费",
        msgType: "error"
      });
    }
  };

  const handleSave = async () => {
    await setStorage({ apiKey, settings });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleActivatePro = async () => {
    if (!proCode.trim()) return;
    setActivating(true);

    try {
      const response: any = await chrome.runtime.sendMessage({
        action: "activatePro",
        code: proCode.trim()
      });

      setProStatus({
        isPro: response.valid,
        expiresAt: response.valid ? response.expiresAt : null,
        message: response.message,
        msgType: response.valid ? "success" : "error"
      });

      if (response.valid) {
        // 重新加载数据
        setTimeout(loadData, 500);
      }
    } catch (err: any) {
      setProStatus({
        isPro: false,
        expiresAt: null,
        message: `激活失败: ${err.message}`,
        msgType: "error"
      });
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto p-6 bg-white min-h-screen font-sans text-gray-900">
      <h1 className="text-2xl font-bold text-indigo-600 mb-2">阅析 设置</h1>
      <p className="text-sm text-gray-400 mb-6">两种使用模式任选其一</p>

      {/* ===== Pro 模式 ===== */}
      <div className={`mb-6 p-4 rounded-lg border-2 ${proStatus.isPro ? "border-yellow-400 bg-yellow-50" : "border-gray-200 bg-gray-50"}`}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-yellow-700">
            ⚡ Pro 模式
            {proStatus.isPro && <span className="ml-2 text-xs bg-yellow-400 text-yellow-900 px-2 py-0.5 rounded-full">已激活</span>}
          </h2>
          {!proStatus.isPro && (
            <a
              href={PAYMENT_URL}
              target="_blank"
              className="text-xs text-yellow-600 underline hover:text-yellow-800"
              title="通过爱发电购买激活码"
            >
              购买激活码 →
            </a>
          )}
        </div>
        <p className="text-sm text-gray-600 mb-3">
          {proStatus.isPro
            ? `无需自己配置 API Key，每日不限次数。有效期至 ${proStatus.expiresAt}`
            : "无需自己配置 API Key，即买即用，每日不限次数"}
        </p>

        {/* 激活码输入 */}
        <div className="flex gap-2">
          <input
            type="text"
            value={proCode}
            onChange={e => setProCode(e.target.value.toUpperCase())}
            placeholder="输入激活码，如 PRO-2605-1234"
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono
                       focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
          />
          <button
            onClick={handleActivatePro}
            disabled={activating || !proCode.trim()}
            className="px-4 py-2 bg-yellow-500 text-white rounded-lg text-sm font-medium
                       hover:bg-yellow-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {activating ? "验证中..." : proStatus.isPro ? "重新激活" : "激活"}
          </button>
          {proStatus.isPro && (
            <button
              onClick={async () => {
                await chrome.storage.local.set({ yuexiData: { proActivation: { code: "", activatedAt: "", expiresAt: "", signature: "" } } });
                setProStatus({ isPro: false, expiresAt: null, message: "已清除激活状态，请重新输入激活码", msgType: "info" });
                setProCode("");
                loadData();
              }}
              className="px-3 py-2 bg-red-100 text-red-600 rounded-lg text-xs font-medium
                         hover:bg-red-200 transition-colors"
              title="清除激活状态，换绑设备"
            >
              清除
            </button>
          )}
        </div>

        {/* 状态提示 */}
        {proStatus.message && (
          <p className={`mt-2 text-xs ${
            proStatus.msgType === "success" ? "text-green-600" :
            proStatus.msgType === "error" ? "text-red-600" : "text-gray-500"
          }`}>
            {proStatus.message}
          </p>
        )}

        {/* 定价提示（未激活时显示） */}
        {!proStatus.isPro && (
          <div className="mt-3 pt-3 border-t border-gray-200">
            <p className="text-xs text-gray-500 mb-1">💎 Pro 定价</p>
            <div className="flex gap-3 text-xs">
              <span className="text-gray-600">月付 ¥9.9</span>
              <span className="text-gray-400">|</span>
              <span className="text-gray-600">季付 ¥19.9</span>
              <span className="text-gray-400">|</span>
              <span className="text-gray-600">年付 ¥69</span>
              <span className="text-gray-400">|</span>
              <span className="text-gray-600">终身 ¥199</span>
            </div>
          </div>
        )}
      </div>

      {/* ===== BYOK 免费模式（可折叠分隔） ===== */}
      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200"></div>
        </div>
        <div className="relative flex justify-center">
          <span className="bg-white px-3 text-xs text-gray-400">或者使用免费 BYOK 模式</span>
        </div>
      </div>

      {/* API Key（BYOK） */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          DeepSeek API Key <span className="text-xs text-gray-400">（免费模式）</span>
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
          在 <a href="https://platform.deepseek.com" target="_blank" className="text-indigo-500 underline">platform.deepseek.com</a> 注册获取，不限次数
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
                   hover:bg-indigo-700 transition-colors mb-6"
      >
        {saved ? "已保存 ✓" : "保存 BYOK 设置"}
      </button>

      {/* 使用说明 */}
      <div className="p-4 bg-gray-50 rounded-lg text-sm text-gray-600">
        <h3 className="font-medium text-gray-800 mb-2">📖 使用说明</h3>
        <div className="space-y-2">
          <div>
            <span className="font-medium text-yellow-700">⚡ Pro 模式：</span>
            <span>购买激活码 → 输入激活码 → 即开即用，无需任何配置</span>
          </div>
          <div>
            <span className="font-medium text-indigo-600">🆓 BYOK 模式：</span>
            <span>在 DeepSeek 平台获取 API Key → 填入上方输入框 → 保存</span>
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-400">
          两种模式都不限次数。API 费用由对应账户承担。
        </p>
      </div>
    </div>
  );
}

export default IndexOptions;
