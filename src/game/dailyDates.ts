/** Local YYYY-MM-DD key for the given timestamp. */
export function dailyDayKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Computes consecutive completed daily challenge days ending today or yesterday (calendar-exact). */
export function computeDailyStreak(completedDays: readonly string[], now = Date.now()): number {
  const set = new Set(completedDays);
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0);
  if (!set.has(dailyDayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (set.has(dailyDayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Returns the last `count` local YYYY-MM-DD keys in chronological order (calendar-exact). */
export function recentDayKeys(count = 7, now = Date.now()): string[] {
  const base = new Date(now);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    out.push(dailyDayKey(d.getTime()));
  }
  return out;
}
