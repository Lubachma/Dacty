import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { db } from '@/db/db';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { setUiLanguage } from '@/test/i18n';
import { ALL_OPTIONS_ON } from '@/texts/normalize';
import { PlayPage } from './PlayPage';

beforeEach(async () => {
  localStorage.clear();
  await Promise.all(db.tables.map((t) => t.clear()));
  useRunStore.getState().reset();
  useSettings.setState((s) => ({ profile: { ...s.profile, defaultLanguage: 'en' } }));
  setUiLanguage('fr');
});

describe('PlayPage', () => {
  it('affiche le setup puis démarre une run', async () => {
    render(<MemoryRouter><PlayPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Démarrer' })).toBeInTheDocument();
    expect(screen.getByText('Ponctuation')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Démarrer' }));
    expect(await screen.findByTestId('typing-area')).toBeInTheDocument();
    expect(useRunStore.getState().config?.mode).toBe('free');
  });

  it('annonce une run invalidée via un rôle alerte', () => {
    useRunStore.getState().start(
      { mode: 'free', language: 'fr', textId: 'fr-001', options: ALL_OPTIONS_ON },
      'ab',
    );
    useRunStore.getState().invalidate();
    render(<MemoryRouter><PlayPage /></MemoryRouter>);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('reprend une run en pause au clic dans la zone de texte', async () => {
    useRunStore.getState().start(
      { mode: 'free', language: 'fr', textId: 'fr-001', options: ALL_OPTIONS_ON },
      'ab',
    );
    useRunStore.getState().key('a');
    useRunStore.getState().pause();
    render(<MemoryRouter><PlayPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Reprendre' })).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('typing-area'));
    expect(useRunStore.getState().status).toBe('running');
  });

  it("n'affiche pas une run Challenger en cours sur la page d'entraînement libre", () => {
    useRunStore.getState().start(
      { mode: 'challenger', language: 'fr', textId: 'fr-101', options: ALL_OPTIONS_ON },
      'ab',
    );
    render(<MemoryRouter><PlayPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Démarrer' })).toBeInTheDocument();
  });

  it('bascule sur une langue de prose si defaultLanguage vaut un langage de code', async () => {
    useSettings.setState((s) => ({ profile: { ...s.profile, defaultLanguage: 'python' } }));
    render(<MemoryRouter><PlayPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: 'Citation' }));
    await userEvent.click(screen.getByRole('button', { name: 'Démarrer' }));
    expect(await screen.findByTestId('typing-area')).toBeInTheDocument();
    expect(['fr', 'en']).toContain(useRunStore.getState().config?.language);
  });

  it('permet de lancer un texte personnalisé non classé et un contre-la-montre', async () => {
    render(<MemoryRouter><PlayPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: 'Texte personnalisé' }));
    const startBtn = screen.getByRole('button', { name: 'Démarrer' });
    expect(startBtn).toBeDisabled();
    await userEvent.type(
      screen.getByLabelText(/Colle ou saisis ton texte/),
      'Ceci est un texte personnalisé de test assez long.',
    );
    expect(startBtn).toBeEnabled();
    await userEvent.click(startBtn);
    expect(useRunStore.getState().config?.unranked).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Arrêter' }));

    await userEvent.click(screen.getByRole('button', { name: 'Contre-la-montre' }));
    await userEvent.click(screen.getByRole('button', { name: '15 s' }));
    await userEvent.click(screen.getByRole('button', { name: 'Démarrer' }));
    expect(useRunStore.getState().config?.timeLimitSec).toBe(15);
  });

  it('mémorise les préférences de session entre deux visites', async () => {
    const { unmount } = render(<MemoryRouter><PlayPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: 'Contre-la-montre' }));
    await userEvent.click(screen.getByRole('button', { name: '60 s' }));
    unmount();

    render(<MemoryRouter><PlayPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Contre-la-montre' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '60 s' })).toHaveAttribute('aria-pressed', 'true');
  });
});
