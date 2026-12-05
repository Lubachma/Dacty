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
});
