import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'framer-motion';
import { recentRuns } from '@/db/runsRepo';
import { getProgress } from '@/db/challengerRepo';
import type { ChallengerProgress, RunRecord } from '@/db/types';
import { TierBadge } from '@/ui/components/TierBadge';
import { useSettings } from '@/state/settingsStore';
import { useDateFormatter, useT } from '@/i18n';
import type { Language } from '@/texts/types';

function LeagueMini({ lang, label, progress }: { lang: Language; label: string; progress: ChallengerProgress | null }) {
  const t = useT();
  return (
    <Link
      to={`/challenger?lang=${lang}`}
      className="grid grid-cols-[1fr_auto_auto] items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 backdrop-blur transition-colors hover:border-accent"
    >
      <span className="font-semibold">{label}</span>
      {progress?.tier ? <TierBadge tier={progress.tier} /> : (
        <span className="text-sm text-muted">{t('common.unranked')}</span>
      )}
      <span className="min-w-16 text-right font-type font-bold">{progress?.total ?? 0} pts</span>
    </Link>
  );
}

export function HomePage() {
  const pseudo = useSettings((s) => s.profile.pseudo);
  const t = useT();
  const dateFmt = useDateFormatter({ dateStyle: 'short', timeStyle: 'short' });
  const [progress, setProgress] = useState<Record<Language, ChallengerProgress | null>>({
    fr: null, en: null, c: null, python: null,
  });
  const [recent, setRecent] = useState<RunRecord[]>([]);

  useEffect(() => {
    let active = true;
    for (const lang of ['fr', 'en', 'c', 'python'] as const) {
      void getProgress(lang)
        .then((p) => {
          if (active) setProgress((s) => ({ ...s, [lang]: p }));
        })
        .catch(() => { /* IndexedDB unavailable: progress hidden */ });
    }
    void recentRuns(5)
      .then((list) => {
        if (active) setRecent(list);
      })
      .catch(() => { /* IndexedDB unavailable: empty list already handled */ });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex flex-col gap-10">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col items-center gap-6 py-10 text-center"
      >
        <h1 className="text-5xl font-extrabold tracking-tight">
          <span className="text-accent">Dacty</span>
        </h1>
        <p className="max-w-md text-lg text-muted">
          {t('home.tagline')}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/play"
            className="rounded-xl bg-accent-strong px-6 py-3 font-bold text-white transition-opacity hover:opacity-90"
          >
            {t('home.freePractice')}
          </Link>
          <Link
            to="/dev"
            className="rounded-xl border border-line px-6 py-3 font-bold transition-colors hover:border-accent hover:bg-surface"
          >
            {t('home.devMode')}
          </Link>
          <Link
            to="/challenger"
            className="rounded-xl border border-line px-6 py-3 font-bold transition-colors hover:border-accent hover:bg-surface"
          >
            {t('home.challengerMode')}
          </Link>
        </div>
        <p className="text-sm text-muted">{t('home.welcome', { pseudo })}</p>
      </motion.section>

      <section className="grid gap-3 sm:grid-cols-2">
        <LeagueMini lang="fr" label={t('home.league.fr')} progress={progress.fr} />
        <LeagueMini lang="en" label={t('home.league.en')} progress={progress.en} />
        <LeagueMini lang="c" label={t('home.league.c')} progress={progress.c} />
        <LeagueMini lang="python" label={t('home.league.python')} progress={progress.python} />
      </section>

      {recent.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{t('home.recentRuns')}</h2>
          <ul className="flex flex-col gap-2">
            {recent.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface px-4 py-2 text-sm backdrop-blur"
              >
                <span className="font-type font-bold">{r.wpm.toFixed(1)} WPM</span>
                <span className="text-muted">{Math.round(r.accuracy * 100)}{t('unit.percent')}</span>
                <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">
                  {r.mode === 'free' ? t('home.mode.free') : t('home.mode.challenger')} · {r.language.toUpperCase()}
                </span>
                <span className="ml-auto text-xs text-muted">{dateFmt.format(r.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
