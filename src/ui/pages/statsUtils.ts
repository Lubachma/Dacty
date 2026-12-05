import type { RunRecord } from '@/db/types';

export interface DayStat {
  day: string;
  avgWpm: number;
  avgAccuracy: number;
  runs: number;
}

const isoDayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const displayDay = (d: Date): string =>
  `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

export function dailyAverages(runs: RunRecord[], days = 30, now = Date.now()): DayStat[] {
  const buckets = new Map<string, { label: string; list: RunRecord[] }>();
  const order: string[] = [];
  const cursor = new Date(now);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - i);
    const key = isoDayKey(d);
    buckets.set(key, { label: displayDay(d), list: [] });
    order.push(key);
  }
  const oldest = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - (days - 1));
  const newest = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
  for (const r of runs) {
    const d = new Date(r.date);
    if (d < oldest || d >= newest) continue;
    const key = isoDayKey(d);
    buckets.get(key)?.list.push(r);
  }
  return order.map((key) => {
    const { label, list } = buckets.get(key)!;
    const mean = (f: (r: RunRecord) => number) =>
      list.length === 0 ? 0 : list.reduce((s, r) => s + f(r), 0) / list.length;
    return { day: label, avgWpm: mean((r) => r.wpm), avgAccuracy: mean((r) => r.accuracy), runs: list.length };
  });
}
