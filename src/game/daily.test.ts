import { describe, expect, it } from 'vitest';
import { computeDailyStreak, dailyDayKey, getDailyText, recentDayKeys } from './daily';

describe('daily challenge', () => {
  it('sélectionne le même texte de manière déterministe pour un jour et une langue donnés', () => {
    const a = getDailyText('fr', '2026-12-05');
    const b = getDailyText('fr', '2026-12-05');
    expect(a.id).toBe(b.id);
    expect(a.language).toBe('fr');
  });

  it('calcule la série quotidienne (finissant aujourd’hui ou hier)', () => {
    const now = new Date(2026, 11, 5, 12, 0).getTime(); // 2026-12-05
    expect(dailyDayKey(now)).toBe('2026-12-05');
    expect(computeDailyStreak(['2026-12-05', '2026-12-04', '2026-12-03', '2026-12-01'], now)).toBe(3);
    expect(computeDailyStreak(['2026-12-04', '2026-12-03'], now)).toBe(2);
    expect(computeDailyStreak(['2026-12-01'], now)).toBe(0);
  });

  it('génère les 7 derniers jours dans l’ordre chronologique', () => {
    const now = new Date(2026, 11, 5, 12, 0).getTime();
    const days = recentDayKeys(7, now);
    expect(days).toHaveLength(7);
    expect(days[0]).toBe('2026-11-29');
    expect(days[6]).toBe('2026-12-05');
  });
});
