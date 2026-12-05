import { describe, expect, it } from 'vitest';
import {
  challengerProgressSchema,
  dailyRecordSchema,
  ghostRecordSchema,
  runRecordSchema,
} from './schemas';
import type { RunRecord } from './types';

const valid: RunRecord = {
  id: 7,
  date: 1000,
  mode: 'free',
  language: 'fr',
  textId: 'fr-001',
  options: { punctuation: true, specialChars: true, digits: true, accents: true },
  durationMs: 30_000,
  wpm: 50.5,
  accuracy: 0.97,
  points: 66,
  errors: 3,
  backspaces: 2,
  chars: 250,
  noBackspace: false,
};

describe('runRecordSchema', () => {
  it('accepte une run complète et la retourne à l\'identique', () => {
    // toEqual: fails if the schema drops a RunRecord field (zod strip)
    expect(runRecordSchema.parse(valid)).toEqual(valid);
  });

  it('accepte l\'absence d\'id (avant auto-incrément)', () => {
    const { id: _id, ...sansId } = valid;
    expect(runRecordSchema.safeParse(sansId).success).toBe(true);
  });

  it("accepte une durée flottante (compatibilité runs déjà stockées via performance.now)", () => {
    expect(runRecordSchema.safeParse({ ...valid, durationMs: 14523.4 }).success).toBe(true);
  });

  it.each([
    ['wpm non numérique', { wpm: 'rapide' }],
    ['wpm Infinity', { wpm: Infinity }],
    ['durationMs NaN', { durationMs: NaN }],
    ['durationMs négatif', { durationMs: -1 }],
    ['accuracy > 1', { accuracy: 1.5 }],
    ['accuracy NaN', { accuracy: NaN }],
    ['errors négatif', { errors: -1 }],
    ['options null', { options: null }],
    ['mode inconnu', { mode: 'ranked' }],
    ['date nulle', { date: 0 }],
    ['date hors borne JS Date', { date: 9_007_199_254_740_991 }],
  ])('rejette une run avec %s', (_label, patch) => {
    expect(runRecordSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });

  it('rejette timestamps hors borne, splits non monotones, jours impossibles et totaux négatifs', () => {
    expect(
      ghostRecordSchema.safeParse({
        key: 'free:fr:fr-001:1111',
        wpm: 80,
        durationMs: 1000,
        splits: [100, 50], // non-monotonic
        updatedAt: 1000,
      }).success,
    ).toBe(false);
    expect(
      dailyRecordSchema.safeParse({
        key: '9999-99-99:fr',
        day: '9999-99-99',
        language: 'fr',
        textId: 'fr-001',
        bestWpm: 60,
        bestAccuracy: 1,
        attempts: 1,
        completedAt: 1000,
      }).success,
    ).toBe(false);
    expect(
      challengerProgressSchema.safeParse({
        language: 'fr',
        bestByText: { 'fr-101': -5 },
        total: -5,
        tier: null,
        tierHistory: [{ tier: 'bronze', at: 1e20 }],
      }).success,
    ).toBe(false);
  });
});
