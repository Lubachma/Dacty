import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunResult } from '@/game/runFlow';
import { setUiLanguage } from '@/test/i18n';
import { ResultsScreen } from './ResultsScreen';

const sampleResult: RunResult = {
  run: {
    date: Date.now(),
    mode: 'free',
    language: 'fr',
    textId: 'fr-001',
    options: { punctuation: true, specialChars: true, digits: true, accents: true },
    durationMs: 12_000,
    wpm: 72.5,
    accuracy: 0.985,
    points: 98,
    errors: 2,
    backspaces: 1,
    chars: 145,
    noBackspace: false,
  },
  timeline: [60, 70, 80],
  newAchievements: [],
  tierUp: null,
  progress: null,
  newRecords: [],
};

describe('ResultsScreen', () => {
  beforeEach(() => setUiLanguage('fr'));

  it('gère les raccourcis clavier Entrée (rejouer), N (texte suivant) et Échap (retour)', () => {
    const onReplay = vi.fn();
    const onNext = vi.fn();
    const onExit = vi.fn();
    render(
      <ResultsScreen
        result={sampleResult}
        onReplay={onReplay}
        onNext={onNext}
        onExit={onExit}
      />,
    );

    expect(screen.getByRole('button', { name: 'Texte suivant' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onReplay).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'n' });
    expect(onNext).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("n'intercepte pas Entrée quand un autre bouton a le focus", () => {
    const onReplay = vi.fn();
    render(
      <ResultsScreen
        result={sampleResult}
        onReplay={onReplay}
        onExit={() => {}}
      />,
    );
    const backBtn = screen.getByRole('button', { name: 'Retour' });
    backBtn.focus();
    fireEvent.keyDown(backBtn, { key: 'Enter' });
    expect(onReplay).not.toHaveBeenCalled();
  });
});
