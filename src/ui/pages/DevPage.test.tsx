import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { db } from '@/db/db';
import { useRunStore } from '@/state/runStore';
import { setUiLanguage } from '@/test/i18n';
import { DevPage } from './DevPage';

beforeEach(async () => {
  localStorage.clear();
  await Promise.all(db.tables.map((t) => t.clear()));
  useRunStore.getState().reset();
  setUiLanguage('fr');
});

describe('DevPage', () => {
  it('affiche le setup avec C et Python puis démarre une run de code brut', async () => {
    render(<MemoryRouter><DevPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'C' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Python' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'TypeScript' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rust' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bash' })).toBeInTheDocument();
    expect(screen.getByText('Programme')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'TypeScript' }));
    await userEvent.click(screen.getByRole('button', { name: 'Démarrer' }));
    expect(await screen.findByTestId('typing-area')).toBeInTheDocument();
    const state = useRunStore.getState();
    expect(state.config?.mode).toBe('free');
    expect(state.config?.language).toBe('ts');
    expect(state.typing?.text).toContain('\n'); // raw code, multi-line preserved
  });

  it('mémorise le langage et la longueur choisis entre deux visites', async () => {
    const { unmount } = render(<MemoryRouter><DevPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: 'Rust' }));
    await userEvent.click(screen.getByRole('button', { name: 'Programme' }));
    unmount();

    render(<MemoryRouter><DevPage /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Rust' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Programme' })).toHaveAttribute('aria-pressed', 'true');
  });
});
