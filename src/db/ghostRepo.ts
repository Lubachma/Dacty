import { db } from './db';
import { ghostRecordSchema } from './schemas';
import type { GameMode, GhostRecord } from './types';

export async function getGhost(key: string): Promise<GhostRecord | null> {
  const raw = await db.ghosts.get(key);
  if (!raw) return null;
  const parsed = ghostRecordSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Saves the candidate PB ghost if valid and strictly better than the existing one:
 * - Rejects zero-duration / zero-WPM anomalies
 * - Challenger: compares official points (tie-break: shorter durationMs)
 * - Daily: replaces whenever the daily textId changes (new day), else higher WPM / shorter time
 * - Free: compares higher WPM (tie-break: shorter durationMs)
 */
export async function saveGhostIfBetter(candidate: GhostRecord, mode: GameMode = 'free'): Promise<boolean> {
  if (candidate.durationMs <= 0 || candidate.wpm <= 0 || candidate.splits.length === 0) {
    return false;
  }
  const existing = await getGhost(candidate.key);
  let better = !existing;
  if (existing) {
    if (mode === 'daily' && candidate.textId && existing.textId !== candidate.textId) {
      better = true;
    } else if (candidate.splits.length !== existing.splits.length) {
      // Only replace on length mismatch if same logical text was edited in corpus
      better = candidate.textId === existing.textId;
    } else if (mode === 'challenger') {
      const nextPts = candidate.points ?? 0;
      const prevPts = existing.points ?? 0;
      better = nextPts > prevPts || (nextPts === prevPts && candidate.durationMs < existing.durationMs);
    } else {
      better =
        candidate.wpm > existing.wpm ||
        (candidate.wpm === existing.wpm && candidate.durationMs < existing.durationMs);
    }
  }
  if (!better) return false;
  await db.ghosts.put(candidate);
  return true;
}
