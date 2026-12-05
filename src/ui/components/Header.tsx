import { NavLink } from 'react-router';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { useT } from '@/i18n';
import type { TranslationKey } from '@/i18n/fr';

const LINKS: { to: string; key: TranslationKey }[] = [
  { to: '/play', key: 'nav.training' },
  { to: '/dev', key: 'nav.dev' },
  { to: '/daily', key: 'nav.daily' },
  { to: '/challenger', key: 'nav.challenger' },
  { to: '/leaderboard', key: 'nav.leaderboard' },
  { to: '/achievements', key: 'nav.achievements' },
  { to: '/stats', key: 'nav.stats' },
];

export function Header() {
  const t = useT();
  const zenMode = useSettings((s) => s.profile.zenMode);
  const activeTyping = useRunStore((s) => s.status === 'running' && s.typing?.startedAt !== null);
  const dimmed = zenMode && activeTyping;

  return (
    <header
      className={`sticky top-0 z-10 border-b border-line bg-bg/80 backdrop-blur transition-opacity duration-300 ${
        dimmed ? 'opacity-10 hover:opacity-100 focus-within:opacity-100' : ''
      }`}
    >
      <nav
        aria-label={t('nav.aria')}
        className="mx-auto flex max-w-5xl flex-nowrap items-center gap-1 overflow-x-auto px-4 py-3"
      >
        <NavLink to="/" className="mr-3 shrink-0 text-lg font-extrabold tracking-tight text-accent">
          Dacty
        </NavLink>
        {LINKS.map(({ to, key }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm transition-colors ${
                isActive ? 'bg-surface text-text' : 'text-muted hover:text-text'
              }`
            }
          >
            {t(key)}
          </NavLink>
        ))}
        <NavLink
          to="/settings"
          aria-label={t('nav.settings')}
          title={t('nav.settings')}
          className={({ isActive }) =>
            `ml-auto shrink-0 rounded-lg p-2 transition-colors ${
              isActive ? 'bg-surface text-text' : 'text-muted hover:text-text'
            }`
          }
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </NavLink>
      </nav>
    </header>
  );
}
