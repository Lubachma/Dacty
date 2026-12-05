import { describe, expect, it } from 'vitest';
import { extractKeyStats, mergeKeyStat, rankWeakKeys } from './keyStats';
import type { KeystrokeEvent } from './types';

describe('keyStats', () => {
  it('agrège réussites, erreurs et latences par caractère (insensible à la casse, hors espaces)', () => {
    const events: KeystrokeEvent[] = [
      { at: 100, kind: 'char', correct: true, expected: 'A' },
      { at: 220, kind: 'char', correct: false, expected: 'a', deltaMs: 120 },
      { at: 350, kind: 'char', correct: true, expected: 'a', deltaMs: 130 },
      { at: 450, kind: 'char', correct: true, expected: ' ', deltaMs: 100 },
      { at: 550, kind: 'backspace', correct: true },
    ];
    const stats = extractKeyStats(events);
    expect(stats).toEqual([
      { key: 'a', hits: 2, misses: 1, totalMs: 130, timed: 1 },
    ]);
  });

  it('fusionne les statistiques cumulées et classe les touches faibles', () => {
    const merged = mergeKeyStat(
      { key: 'z', hits: 2, misses: 2, totalMs: 400, timed: 2 },
      { key: 'z', hits: 1, misses: 1, totalMs: 300, timed: 1 },
    );
    expect(merged).toEqual({ key: 'z', hits: 3, misses: 3, totalMs: 700, timed: 3 });

    const ranked = rankWeakKeys([
      { key: 'e', hits: 20, misses: 0, totalMs: 1800, timed: 20 },
      merged,
      { key: 'q', hits: 1, misses: 1, totalMs: 100, timed: 1 }, // below minSamples
    ]);
    expect(ranked[0].key).toBe('z');
    expect(ranked.map((r) => r.key)).not.toContain('q');
    // flawless & fast keys (score === 0) are not flagged as weak
    expect(ranked.map((r) => r.key)).not.toContain('e');
  });
});
