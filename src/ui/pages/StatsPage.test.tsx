import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { db } from '@/db/db';
import { saveRun } from '@/db/runsRepo';
import { setUiLanguage } from '@/test/i18n';
import { StatsPage } from './StatsPage';

const opts = { punctuation: true, specialChars: true, digits: true, accents: true };

beforeEach(async () => {
  setUiLanguage('fr');
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('StatsPage', () => {
  it('affiche un état vide lisible sans runs', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>);
    expect(await screen.findByText(/Aucune run enregistrée/)).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
  });

  it('filtre les statistiques par langue', async () => {
    const now = Date.now();
    await saveRun({
      date: now, mode: 'free', language: 'fr', textId: 'fr-001', options: opts,
      durationMs: 20_000, wpm: 80, accuracy: 0.98, points: 107, errors: 2,
      backspaces: 2, chars: 200, noBackspace: false,
    });
    await saveRun({
      date: now, mode: 'free', language: 'python', textId: 'python-001', options: opts,
      durationMs: 20_000, wpm: 40, accuracy: 0.95, points: 51, errors: 5,
      backspaces: 5, chars: 150, noBackspace: false,
    });
    render(<MemoryRouter><StatsPage /></MemoryRouter>);
    expect(await screen.findByText('60.0')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Python' }));
    expect(await screen.findByText('40.0')).toBeInTheDocument();
  });

  it('affiche la carte des touches faibles et bascule AZERTY / QWERTY / QWERTZ', async () => {
    await db.keyStats.bulkPut([
      { key: 'a', hits: 8, misses: 4, totalMs: 1600, timed: 8 },
      { key: 'é', hits: 5, misses: 3, totalMs: 1200, timed: 5 },
      { key: 'e', hits: 20, misses: 0, totalMs: 2000, timed: 20 },
    ]);
    render(<MemoryRouter><StatsPage /></MemoryRouter>);
    expect(await screen.findByText(/Carte des touches faibles/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Travailler mes touches faibles' })).toHaveAttribute('href', '/play?mode=weak');
    await userEvent.click(screen.getByRole('button', { name: 'qwerty' }));
    expect(screen.getByRole('button', { name: 'qwerty' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'qwertz' }));
    expect(screen.getByRole('button', { name: 'qwertz' })).toHaveAttribute('aria-pressed', 'true');
    // Swiss QWERTZ exposes direct accent keys (é, è, à)
    expect(document.querySelector('[data-key="é"]')).not.toBeNull();
    expect(document.querySelector('[data-key="è"]')).not.toBeNull();
    expect(document.querySelector('[data-key="à"]')).not.toBeNull();
  });
});
