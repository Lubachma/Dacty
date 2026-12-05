import { getAllTexts } from '@/texts/corpus';
import { dailyRecordKey } from '@/db/dailyRepo';
import { computeDailyStreak, dailyDayKey, recentDayKeys } from './dailyDates';
import type { Language, TextEntry } from '@/texts/types';

export { computeDailyStreak, dailyDayKey, dailyRecordKey, recentDayKeys };

/** Deterministic FNV-1a 32-bit hash (pure, zero dependencies). */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Picks the deterministic Daily Challenge text for a given day and language. */
export function getDailyText(language: Language, day = dailyDayKey()): TextEntry {
  const pool = getAllTexts(language);
  if (pool.length === 0) throw new Error(`Aucun texte pour ${language}`);
  const idx = hashString(`${day}:${language}`) % pool.length;
  return pool[idx];
}
