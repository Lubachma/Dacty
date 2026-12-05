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
  { to: '/settings', key: 'nav.settings' },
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
        className="mx-auto flex max-w-5xl flex-nowrap items-center gap-1 overflow-x-auto px-4 py-3 sm:flex-wrap"
      >
        <NavLink to="/" className="mr-4 shrink-0 text-lg font-extrabold tracking-tight text-accent">
          Dacty
        </NavLink>
        {LINKS.map(({ to, key }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-colors ${
                isActive ? 'bg-surface text-text' : 'text-muted hover:text-text'
              }`
            }
          >
            {t(key)}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
