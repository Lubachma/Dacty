import type { KeystrokeEvent } from './types';

export interface KeyStat {
  key: string;
  hits: number;
  misses: number;
  totalMs: number;
  timed: number;
}

export interface KeyWeakness {
  key: string;
  total: number;
  errorRate: number;
  avgMs: number;
  /** Composite weakness score (higher = weaker key). */
  score: number;
}

export const KEY_STAT_MIN_SAMPLES = 3;

const normalizeKey = (ch: string): string | null => {
  if (ch === '\n' || ch === '\r' || ch === '\t' || ch === ' ') return null;
  return ch.toLowerCase();
};

/** Aggregates hits, misses, and response latency per expected character from a run's events. */
export function extractKeyStats(events: readonly KeystrokeEvent[]): KeyStat[] {
  const map = new Map<string, KeyStat>();
  for (const e of events) {
    if (e.kind !== 'char' || !e.expected) continue;
    const key = normalizeKey(e.expected);
    if (!key) continue;
    let entry = map.get(key);
    if (!entry) {
      entry = { key, hits: 0, misses: 0, totalMs: 0, timed: 0 };
      map.set(key, entry);
    }
    if (e.correct) {
      entry.hits += 1;
      if (e.deltaMs !== undefined && Number.isFinite(e.deltaMs)) {
        entry.totalMs += e.deltaMs;
        entry.timed += 1;
      }
    } else {
      entry.misses += 1;
    }
  }
  return Array.from(map.values());
}

/** Merges incremental run stats into an existing key stat record. */
export function mergeKeyStat(existing: KeyStat | undefined, delta: KeyStat): KeyStat {
  if (!existing) return { ...delta };
  return {
    key: delta.key,
    hits: existing.hits + delta.hits,
    misses: existing.misses + delta.misses,
    totalMs: existing.totalMs + delta.totalMs,
    timed: existing.timed + delta.timed,
  };
}

/** Ranks weakest characters by error rate and slowness (requires >= minSamples). */
export function rankWeakKeys(
  stats: readonly KeyStat[],
  limit = 8,
  minSamples = KEY_STAT_MIN_SAMPLES,
): KeyWeakness[] {
  const ranked: KeyWeakness[] = [];
  for (const s of stats) {
    const total = s.hits + s.misses;
    if (total < minSamples) continue;
    const errorRate = s.misses / total;
    const avgMs = s.timed > 0 ? s.totalMs / s.timed : 0;
    // Combine error rate (weighted heavily) and relative slowness (above 150ms baseline)
    const slowPenalty = Math.max(0, (avgMs - 150) / 500);
    const score = errorRate * 2 + slowPenalty * 0.5;
    if (score <= 0) continue;
    ranked.push({ key: s.key, total, errorRate, avgMs, score });
  }
  return ranked
    .sort((a, b) => b.score - a.score || b.errorRate - a.errorRate || b.avgMs - a.avgMs)
    .slice(0, limit);
}
