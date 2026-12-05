import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db/db';
import { createRun, typeChar } from '@/engine/typingEngine';
import { completeRun, type RunConfig } from './runFlow';
import { ALL_OPTIONS_ON } from '@/texts/normalize';
import { allRuns } from '@/db/runsRepo';

const config: RunConfig = {
  mode: 'free', language: 'fr', textId: 'fr-001', options: ALL_OPTIONS_ON,
};

/** Types the whole text, 600ms per character, no errors. */
function finishClean(text: string) {
  let s = createRun(text);
  for (let i = 0; i < text.length; i++) s = typeChar(s, text[i], 1000 + i * 600);
  return s;
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('completeRun', () => {
  it('sauvegarde la run avec wpm, précision et points corrects', async () => {
    const text = 'abcdefghij'; // 10 chars in 5.4s -> 22.22 WPM
    const state = finishClean(text);
    const result = await completeRun(state, config, 9999);
    expect(result.run.wpm).toBeCloseTo(22.22, 1);
    expect(result.run.accuracy).toBe(1);
    expect(result.run.points).toBe(Math.round(22.22 * 1.4));
    expect(result.run.chars).toBe(10);
    expect(result.run.noBackspace).toBe(true);
    expect(Number.isInteger(result.run.durationMs)).toBe(true);
    expect(await allRuns()).toHaveLength(1);
    // 5.4s < 10s: accuracy record requires runs >= 10s (consistent with personalBests)
    expect(result.newRecords).toEqual(['wpm', 'longest']);
  });

  it('accorde aussi le record de précision sur une 1re run >= 10 s (>= 20 car.) et arrondit durationMs', async () => {
    const text = 'a'.repeat(20);
    let s = createRun(text);
    for (let i = 0; i < 19; i++) s = typeChar(s, 'a', 1000.25 + i * 500);
    s = typeChar(s, 'a', 11_000.85); // 10000.6ms
    const result = await completeRun(s, config, 9999);
    expect(result.run.durationMs).toBe(10_001);
    expect(result.newRecords).toEqual(['wpm', 'longest', 'accuracy']);
    expect(await allRuns()).toHaveLength(1);
  });

  it('n’enregistre pas un sprint contre-la-montre vide (0 caractère correct)', async () => {
    const { finishNow } = await import('@/engine/typingEngine');
    let s = createRun('abcdef');
    s = typeChar(s, 'x', 1000);
    s = finishNow(s, 16_000);
    const result = await completeRun(s, { ...config, timeLimitSec: 15, textId: 'timed-15s' }, 9999);
    expect(result.unranked).toBe(true);
    expect(result.newRecords).toEqual([]);
    expect(await allRuns()).toHaveLength(0);
  });

  it("exclut l'auto-indentation synthétique du calcul WPM final", async () => {
    let s = createRun('a\n    b');
    s = typeChar(s, 'a', 1000);
    s = typeChar(s, '\n', 2000);
    for (let i = 0; i < 4; i++) s = typeChar(s, ' ', 2000, true);
    s = typeChar(s, 'b', 7000); // 3 typed chars in 6s -> (3/5)/0.1 = 6 WPM (not 14 WPM)
    const result = await completeRun(s, config, 9999);
    expect(result.run.wpm).toBeCloseTo(6, 1);
  });

  it('ne persiste rien sur une run unranked (texte personnalisé)', async () => {
    const state = finishClean('hello world test');
    const result = await completeRun(state, { ...config, textId: 'custom', unranked: true }, 9999);
    expect(result.unranked).toBe(true);
    expect(await allRuns()).toHaveLength(0);
    expect(await db.ghosts.count()).toBe(0);
    expect(await db.keyStats.count()).toBe(0);
  });

  it('enregistre un fantôme PB, les stats de touches et le défi du jour', async () => {
    const dailyCfg: RunConfig = { ...config, mode: 'daily', dailyDay: '2026-12-05', textId: 'daily-2026-12-05-fr-001' };
    await completeRun(finishClean('abcdef'), dailyCfg, 9999);
    expect(await db.ghosts.count()).toBe(1);
    expect(await db.keyStats.count()).toBe(6);
    expect(await db.daily.count()).toBe(1);
  });

  it('pénalise la précision si des erreurs ont été corrigées', async () => {
    let s = createRun('ab');
    s = typeChar(s, 'x', 1000); // error
    const { pressBackspace } = await import('@/engine/typingEngine');
    s = pressBackspace(s, 1200);
    s = typeChar(s, 'a', 1800);
    s = typeChar(s, 'b', 2400);
    const result = await completeRun(s, config, 9999);
    expect(result.run.accuracy).toBeCloseTo(2 / 3, 2); // 3 keystrokes, 1 error
    expect(result.run.noBackspace).toBe(false);
    expect(result.timeline.length).toBeGreaterThan(0);
  });

  it('ne détecte pas de record si un meilleur wpm existe déjà', async () => {
    await completeRun(finishClean('abcdefghij'), config, 9999); // ~22 WPM
    const slow = createRun('ab');
    let s = typeChar(slow, 'a', 1000);
    s = typeChar(s, 'b', 11_000); // 2 chars in 10s -> 2.4 WPM
    const result = await completeRun(s, config, 99_999);
    expect(result.newRecords).not.toContain('wpm');
  });

  it('en mode challenger, met à jour la ligue et retourne tierUp', async () => {
    const c: RunConfig = { ...config, mode: 'challenger', textId: 'fr-101' };
    // very fast run: 200 chars in 11.94s -> (200/5)/0.199min = 201 WPM -> round(201×1.4) = 281 pts -> bronze right away
    const text = 'a'.repeat(200);
    let s = createRun(text);
    for (let i = 0; i < 200; i++) s = typeChar(s, 'a', 1000 + i * 60);
    const result = await completeRun(s, c, 9999);
    expect(result.progress?.total).toBe(281);
    expect(result.tierUp).toBe('bronze');
    expect(result.newAchievements.map((a) => a.id)).toContain('enter-league');
    expect(result.newAchievements.map((a) => a.id)).toContain('wpm-140');
  });

  it('est atomique : si la persistance échoue, rien n\'est enregistré', async () => {
    const c: RunConfig = { ...config, mode: 'challenger', textId: 'fr-101' };
    // unlockNew calls bulkAdd even with no new achievements: the failure is guaranteed
    vi.spyOn(db.achievements, 'bulkAdd').mockRejectedValueOnce(new Error('boom'));
    await expect(completeRun(finishClean('abcdefghij'), c, 9999)).rejects.toThrow('boom');
    expect(await allRuns()).toHaveLength(0); // the run is rolled back…
    expect(await db.challenger.get('fr')).toBeUndefined(); // …and so is the progress
  });
});
