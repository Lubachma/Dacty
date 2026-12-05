import { db } from './db';
import { dailyRecordSchema } from './schemas';
import type { DailyRecord } from './types';
import type { Language } from '@/texts/types';

export function dailyRecordKey(day: string, language: Language): string {
  return `${day}:${language}`;
}

export async function getDailyRecord(day: string, language: Language): Promise<DailyRecord | null> {
  const raw = await db.daily.get(dailyRecordKey(day, language));
  if (!raw) return null;
  const parsed = dailyRecordSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function allDailyRecords(): Promise<DailyRecord[]> {
  const rows = await db.daily.toArray();
  return rows.flatMap((r) => {
    const parsed = dailyRecordSchema.safeParse(r);
    return parsed.success ? [parsed.data] : [];
  });
}

export async function recordDailyResult(
  day: string,
  language: Language,
  textId: string,
  wpm: number,
  accuracy: number,
  now: number,
): Promise<DailyRecord> {
  const key = dailyRecordKey(day, language);
  const existing = await getDailyRecord(day, language);
  const isNewBest = !existing || wpm > existing.bestWpm || (wpm === existing.bestWpm && accuracy > existing.bestAccuracy);
  const next: DailyRecord = existing
    ? {
        ...existing,
        // Keep bestAccuracy paired with the bestWpm run so displayed metrics come from a single real run
        bestWpm: isNewBest ? wpm : existing.bestWpm,
        bestAccuracy: isNewBest ? accuracy : existing.bestAccuracy,
        attempts: existing.attempts + 1,
        completedAt: now,
      }
    : {
        key,
        day,
        language,
        textId,
        bestWpm: wpm,
        bestAccuracy: accuracy,
        attempts: 1,
        completedAt: now,
      };
  await db.daily.put(next);
  return next;
}
