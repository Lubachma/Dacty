import { describe, expect, it } from 'vitest';
import { createRun, finishNow, pauseRun, resumeRun, typeChar } from './typingEngine';
import { buildGhostSplits, ghostCursorAt, ghostDeltaMs, ghostKey } from './ghost';
import { ALL_OPTIONS_ON } from '@/texts/normalize';

describe('ghost', () => {
  it('construit des splits monotones hors temps de pause', () => {
    let s = createRun('abc');
    s = typeChar(s, 'a', 1000);
    s = pauseRun(s, 1200);
    s = resumeRun(s, 6200); // 5000ms paused
    s = typeChar(s, 'b', 6500); // active 500ms
    s = typeChar(s, 'c', 7000); // active 1000ms
    expect(buildGhostSplits(s)).toEqual([0, 500, 1000]);
  });

  it('retourne null si la run n’est pas terminée ou tronquée par finishNow', () => {
    const s = typeChar(createRun('ab'), 'a', 1000);
    expect(buildGhostSplits(s)).toBeNull();
    expect(buildGhostSplits(finishNow(s, 2000))).toBeNull();
  });

  it('distingue les options en mode libre et utilise un slot par langue en mode daily', () => {
    expect(ghostKey('free', 'fr', 'fr-001', ALL_OPTIONS_ON)).not.toBe(
      ghostKey('free', 'fr', 'fr-001', { ...ALL_OPTIONS_ON, accents: false }),
    );
    expect(ghostKey('daily', 'fr', 'daily-2026-12-05-fr-001')).toBe('daily:fr');
  });

  it('calcule la position du fantôme par recherche binaire', () => {
    const splits = [0, 300, 700, 1200];
    expect(ghostCursorAt(splits, 0)).toBe(0);
    expect(ghostCursorAt(splits, 299)).toBe(1);
    expect(ghostCursorAt(splits, 300)).toBe(2);
    expect(ghostCursorAt(splits, 1200)).toBe(4);
    expect(ghostCursorAt(splits, 5000)).toBe(4);
  });

  it('calcule un écart négatif en avance et positif en retard', () => {
    const splits = [0, 500, 1000];
    expect(ghostDeltaMs(splits, 0, 100)).toBeNull();
    expect(ghostDeltaMs(splits, 2, 400)).toBe(-100); // ahead by 100ms
    expect(ghostDeltaMs(splits, 2, 750)).toBe(250); // behind by 250ms
  });
});
