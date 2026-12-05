import { describe, expect, it } from 'vitest';
import { formatShareSummary } from './shareCard';
import type { RunResult } from '@/game/runFlow';

const baseResult: RunResult = {
  run: {
    date: 1_700_000_000_000,
    mode: 'challenger',
    language: 'ts',
    textId: 'ts-101',
    options: { punctuation: true, specialChars: true, digits: true, accents: true },
    durationMs: 18_400,
    wpm: 94.2,
    accuracy: 0.985,
    points: 128,
    errors: 2,
    backspaces: 2,
    chars: 145,
    noBackspace: false,
  },
  timeline: [88, 95, 100],
  newAchievements: [],
  tierUp: null,
  progress: { language: 'ts', bestByText: { 'ts-101': 128 }, total: 800, tier: 'or', tierHistory: [] },
  newRecords: [],
};

describe('shareCard', () => {
  it('formate un résumé complet avec tier en Challenger', () => {
    const text = formatShareSummary({
      result: baseResult,
      pseudo: 'Ludo',
      uiLanguage: 'fr',
      modeLabel: 'Challenger',
    });
    expect(text).toContain('Dacty · Ludo');
    expect(text).toContain('94.2 WPM');
    expect(text).toContain('98.5 %');
    expect(text).toContain('TypeScript');
    expect(text).toContain('128 pts (Or)');
  });
});
