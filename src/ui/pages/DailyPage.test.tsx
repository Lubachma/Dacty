import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { db } from '@/db/db';
import { useRunStore } from '@/state/runStore';
import { setUiLanguage } from '@/test/i18n';
import { DailyPage } from './DailyPage';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  useRunStore.getState().reset();
  setUiLanguage('fr');
});

describe('DailyPage', () => {
  it('affiche le défi du jour et démarre une run en mode daily', async () => {
    render(<MemoryRouter><DailyPage /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Défi du jour' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Lancer le défi' }));
    expect(await screen.findByTestId('typing-area')).toBeInTheDocument();
    const config = useRunStore.getState().config;
    expect(config?.mode).toBe('daily');
    expect(config?.dailyDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
