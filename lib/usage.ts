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
