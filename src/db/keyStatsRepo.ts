import { db } from './db';
import { keyStatRecordSchema } from './schemas';
import { mergeKeyStat, type KeyStat } from '@/engine/keyStats';
import type { KeyStatRecord } from './types';

export async function getAllKeyStats(): Promise<KeyStatRecord[]> {
  const rows = await db.keyStats.toArray();
  return rows.flatMap((r) => {
    const parsed = keyStatRecordSchema.safeParse(r);
    return parsed.success ? [parsed.data] : [];
  });
}

export async function recordKeyStats(deltas: readonly KeyStat[]): Promise<void> {
  if (deltas.length === 0) return;
  const existingRows = await db.keyStats.bulkGet(deltas.map((d) => d.key));
  const merged: KeyStatRecord[] = deltas.map((delta, i) => {
    const raw = existingRows[i];
    const parsed = raw ? keyStatRecordSchema.safeParse(raw) : null;
    return mergeKeyStat(parsed?.success ? parsed.data : undefined, delta);
  });
  await db.keyStats.bulkPut(merged);
}
