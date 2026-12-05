import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { exportBackup, importBackup } from './backup';
import { updateProfile } from './profileRepo';
import { allRuns, saveRun } from './runsRepo';
import { recordChallengerResult } from './challengerRepo';

const opts = { punctuation: true, specialChars: true, digits: true, accents: true };

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('backup', () => {
  it('exporte et réimporte profil, runs, succès et progression Challenger', async () => {
    await updateProfile({ pseudo: 'Ludo', theme: 'light', uiLanguage: 'fr' });
    await saveRun({
      date: 1_700_000_000_000, mode: 'free', language: 'fr', textId: 'fr-001', options: opts,
      durationMs: 25_000, wpm: 72.5, accuracy: 0.99, points: 99, errors: 1,
      backspaces: 1, chars: 300, noBackspace: false,
    });
    await db.achievements.add({ id: 'wpm-60', unlockedAt: 1_700_000_000_000 });
    await recordChallengerResult('fr', 'fr-101', 120, 1_700_000_000_000, ['fr-101']);

    const exported = await exportBackup();
    expect(exported.version).toBe(1);
    expect(exported.runs).toHaveLength(1);

    await Promise.all(db.tables.map((t) => t.clear()));
    expect(await allRuns()).toHaveLength(0);

    await importBackup(JSON.parse(JSON.stringify(exported)));
    expect((await db.profile.get('default'))?.pseudo).toBe('Ludo');
    expect(await allRuns()).toHaveLength(1);
    expect(await db.achievements.count()).toBe(1);
    expect((await db.challenger.get('fr'))?.total).toBe(120);
  });

  it('rejette un payload invalide sans altérer les données existantes', async () => {
    await saveRun({
      date: 1_700_000_000_000, mode: 'free', language: 'en', textId: 'en-001', options: opts,
      durationMs: 20_000, wpm: 60, accuracy: 1, points: 84, errors: 0,
      backspaces: 0, chars: 200, noBackspace: true,
    });
    await expect(importBackup({ version: 2, nope: true })).rejects.toThrow();
    expect(await allRuns()).toHaveLength(1);
  });
});
