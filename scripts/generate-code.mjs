/**
 * 阅析 Pro 激活码生成器
 * 
 * 用法：
 *   node scripts/generate-code.mjs <月数>
 * 
 * 示例：
 *   node scripts/generate-code.mjs 1     # 生成月付码
 *   node scripts/generate-code.mjs 12    # 生成年付码
 *   node scripts/generate-code.mjs 3     # 生成季付码
 */

// 复制 lib/pro.ts 中的逻辑（避免运行时依赖）
const ACTIVATION_SECRET = "yuexi-pro-secret-2026";

function simpleHash(input) {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash | 0;
  }
  return String(Math.abs(hash) % 10000).padStart(4, "0");
}

function generateCode(months) {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");

  const expiryMonth = now.getMonth() + months;
  const expiryDate = new Date(now.getFullYear(), expiryMonth, 1);
  const eyy = String(expiryDate.getFullYear()).slice(2);
  const emm = String(expiryDate.getMonth() + 1).padStart(2, "0");
  const expiryStr = `${eyy}${emm}`;

  const check = simpleHash(`${yy}${mm}-${expiryStr}-${ACTIVATION_SECRET}`);
  const code = `PRO-${yy}${mm}${expiryStr}-${check}`;

  // 计算过期日期
  const expDate = new Date(parseInt(eyy) + 2000, parseInt(emm), 0);
  const expStr = expDate.toISOString().slice(0, 10);

  return { code, expiresAt: expStr, months };
}

// 主逻辑
const args = process.argv.slice(2);
if (args.length === 0) {
  console.log("");
  console.log("📋 阅析 Pro 激活码生成器");
  console.log("");
  console.log("用法: node scripts/generate-code.mjs <月数>");
  console.log("");
  console.log("示例:");
  console.log("  node scripts/generate-code.mjs 1    → 月付码");
  console.log("  node scripts/generate-code.mjs 12   → 年付码");
  console.log("  node scripts/generate-code.mjs 3 5  → 同时生成3个月和5个月的码");
  console.log("");
  process.exit(0);
}

args.forEach(arg => {
  const months = parseInt(arg);
  if (isNaN(months) || months < 1) {
    console.error(`❌ 无效月数: ${arg}`);
    return;
  }
  const { code, expiresAt } = generateCode(months);
  console.log("");
  console.log(`📅 ${months}个月  |  有效期至 ${expiresAt}`);
  console.log(`🔑 ${code}`);
  console.log("");
});

// 根据价格建议
console.log("─── 建议售价 ───");
console.log("月付 (1个月):  ¥9.9  → 约 ¥0.33/天");
console.log("季付 (3个月):  ¥19.9 → 约 ¥0.22/天");
console.log("年付 (12个月): ¥69   → 约 ¥0.19/天");
console.log("终身 (一次):   ¥199  → 永久使用");
console.log("");
console.log("💡 生成后请及时把激活码发给用户");
