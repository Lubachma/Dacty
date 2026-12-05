import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'framer-motion';
import { recentRuns } from '@/db/runsRepo';
import { getProgress } from '@/db/challengerRepo';
import { allDailyRecords } from '@/db/dailyRepo';
import type { ChallengerProgress, DailyRecord, RunRecord } from '@/db/types';
import { computeDailyStreak, dailyDayKey } from '@/game/dailyDates';
import { TierBadge } from '@/ui/components/TierBadge';
import { useSettings } from '@/state/settingsStore';
import { useDateFormatter, useT } from '@/i18n';
import type { TranslationKey } from '@/i18n/fr';
import { ALL_LANGUAGES, LANGUAGE_LABELS, type Language } from '@/texts/types';

const LEAGUE_KEYS: Record<Language, TranslationKey> = {
  fr: 'home.league.fr',
  en: 'home.league.en',
  c: 'home.league.c',
  python: 'home.league.python',
  ts: 'home.league.ts',
  rust: 'home.league.rust',
  bash: 'home.league.bash',
};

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
  const [progress, setProgress] = useState<Partial<Record<Language, ChallengerProgress>>>({});
  const [recent, setRecent] = useState<RunRecord[]>([]);
  const [dailyRecords, setDailyRecords] = useState<DailyRecord[]>([]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      Promise.all(ALL_LANGUAGES.map((lang) => getProgress(lang).catch(() => null))),
      recentRuns(5).catch(() => [] as RunRecord[]),
      allDailyRecords().catch(() => [] as DailyRecord[]),
    ]).then(([progressList, list, dailies]) => {
      if (!active) return;
      const next: Partial<Record<Language, ChallengerProgress>> = {};
      ALL_LANGUAGES.forEach((lang, i) => {
        if (progressList[i]) next[lang] = progressList[i]!;
      });
      setProgress(next);
      setRecent(list);
      setDailyRecords(dailies);
    });
    return () => {
      active = false;
    };
  }, []);

  const today = dailyDayKey();
  const todayBestWpm = dailyRecords
    .filter((d) => d.day === today)
    .reduce((max, d) => Math.max(max, d.bestWpm), 0);
  const dailyStreak = computeDailyStreak(dailyRecords.map((d) => d.day));

  const modeLabel = (mode: RunRecord['mode']) =>
    mode === 'challenger'
      ? t('home.mode.challenger')
      : mode === 'daily'
        ? t('home.mode.daily')
        : t('home.mode.free');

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
            to="/daily"
            className="rounded-xl border border-line px-6 py-3 font-bold transition-colors hover:border-accent hover:bg-surface"
          >
            {t('home.dailyMode')}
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
        {ALL_LANGUAGES.map((lang) => (
          <LeagueMini key={lang} lang={lang} label={t(LEAGUE_KEYS[lang])} progress={progress[lang] ?? null} />
        ))}
        <Link
          to="/daily"
          className="grid grid-cols-[1fr_auto_auto] items-center gap-3 rounded-xl border border-accent/40 bg-surface px-4 py-3 backdrop-blur transition-colors hover:border-accent"
        >
          <span className="font-semibold text-accent">{t('home.dailyMode')}</span>
          <span className="text-sm text-muted">
            {todayBestWpm > 0
              ? t('home.dailyDone', { wpm: todayBestWpm.toFixed(1) })
              : t('home.dailyTodo')}
          </span>
          <span className="min-w-16 text-right font-type font-bold">
            {dailyStreak}{t('unit.day')}
          </span>
        </Link>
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
                  {modeLabel(r.mode)} · {LANGUAGE_LABELS[r.language]}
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
