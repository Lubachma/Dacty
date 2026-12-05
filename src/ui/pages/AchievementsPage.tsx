import { useEffect, useState } from 'react';
import {
  ACHIEVEMENTS, type AchievementCategory, type AchievementContext, type AchievementDef,
} from '@/achievements/definitions';
import { computeStreak } from '@/achievements/check';
import { db } from '@/db/db';
import { allRuns } from '@/db/runsRepo';
import { getProgress } from '@/db/challengerRepo';
import { allDailyRecords } from '@/db/dailyRepo';
import { computeDailyStreak } from '@/game/dailyDates';
import { localeFor, pick, useDateFormatter, useT, useUiLanguage } from '@/i18n';
import type { TranslationKey } from '@/i18n/fr';
import type { UiLanguage } from '@/i18n/types';
import type { ChallengerProgress, RunRecord } from '@/db/types';
import { ALL_LANGUAGES, type Language } from '@/texts/types';

const CATEGORIES: { id: AchievementCategory; key: TranslationKey }[] = [
  { id: 'vitesse', key: 'achievements.category.vitesse' },
  { id: 'precision', key: 'achievements.category.precision' },
  { id: 'volume', key: 'achievements.category.volume' },
  { id: 'challenger', key: 'achievements.category.challenger' },
  { id: 'dev', key: 'achievements.category.dev' },
  { id: 'fun', key: 'achievements.category.fun' },
];

const SYNTHETIC_RUN: RunRecord = {
  date: 0, mode: 'free', language: 'fr', textId: '',
  options: { punctuation: true, specialChars: true, digits: true, accents: true },
  durationMs: 0, wpm: 0, accuracy: 1, points: 0, errors: 0, backspaces: 0, chars: 0, noBackspace: false,
};

const emptyProgress = (language: Language): ChallengerProgress => ({
  language, bestByText: {}, total: 0, tier: null, tierHistory: [],
});

const EMPTY_PROGRESS = Object.fromEntries(
  ALL_LANGUAGES.map((l) => [l, emptyProgress(l)]),
) as Record<Language, ChallengerProgress>;

const EMPTY_CTX: AchievementContext = {
  newRun: SYNTHETIC_RUN,
  runs: [],
  totalChars: 0,
  streakDays: 0,
  dailyStreak: 0,
  progress: EMPTY_PROGRESS,
  now: 0,
};

function AchievementCard({ def, unlockedAt, ctx, lang }: {
  def: AchievementDef;
  unlockedAt: number | null;
  ctx: AchievementContext;
  lang: UiLanguage;
}) {
  const t = useT();
  const dateFmt = useDateFormatter({ dateStyle: 'medium' });
  const locale = localeFor(lang);
  const progress = !unlockedAt && def.target && def.progress ? def.progress(ctx) : null;
  const pct = progress !== null && def.target ? Math.min(100, Math.round((progress / def.target) * 100)) : null;
  const title = pick(def.title, lang);
  return (
    <li
      className={`rounded-xl border p-4 backdrop-blur ${
        unlockedAt ? 'border-accent/50 bg-accent/10' : 'border-line bg-surface'
      }`}
    >
      <p className="font-bold">{title}</p>
      <p className="text-sm text-muted">{pick(def.description, lang)}</p>
      {unlockedAt ? (
        <p className="mt-2 text-xs font-semibold text-text">
          {t('achievements.unlockedAt', { date: dateFmt.format(unlockedAt) })}
        </p>
      ) : (
        progress !== null && def.target && pct !== null && (
          <div className="mt-2">
            <div
              role="progressbar"
              aria-label={title}
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 overflow-hidden rounded-full bg-line"
            >
              <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted">
              {progress.toLocaleString(locale)} / {def.target.toLocaleString(locale)}
            </p>
          </div>
        )
      )}
    </li>
  );
}

export function AchievementsPage() {
  const t = useT();
  const lang = useUiLanguage();
  const [ctx, setCtx] = useState<AchievementContext | null>(null);
  const [unlocked, setUnlocked] = useState<Map<string, number>>(new Map());

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [runs, unlocks, dailies, ...progressList] = await Promise.all([
          allRuns(),
          db.achievements.toArray(),
          allDailyRecords(),
          ...ALL_LANGUAGES.map((l) => getProgress(l)),
        ]);
        if (!active) return;
        const progress = Object.fromEntries(
          ALL_LANGUAGES.map((l, i) => [l, progressList[i]]),
        ) as Record<Language, ChallengerProgress>;
        setUnlocked(new Map(unlocks.map((u) => [u.id, u.unlockedAt])));
        const sorted = runs.slice().sort((a, b) => a.date - b.date);
        const now = Date.now();
        setCtx({
          newRun: sorted[sorted.length - 1] ?? SYNTHETIC_RUN,
          runs,
          totalChars: runs.reduce((s, r) => s + r.chars, 0),
          streakDays: computeStreak(runs.map((r) => r.date), now),
          dailyStreak: computeDailyStreak(dailies.map((d) => d.day), now),
          progress,
          now,
        });
      } catch {
        // IndexedDB unavailable: show all achievements as locked (0 / N)
        if (active) setCtx(EMPTY_CTX);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!ctx) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold">{t('achievements.title')}</h1>
        <p className="py-12 text-center text-muted">{t('common.loading')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-baseline gap-4">
        <h1 className="text-2xl font-bold">{t('achievements.title')}</h1>
        <p className="font-type text-lg text-muted">{unlocked.size} / {ACHIEVEMENTS.length}</p>
      </div>
      {CATEGORIES.map(({ id, key }) => (
        <section key={id}>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{t(key)}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ACHIEVEMENTS.filter((a) => a.category === id).map((a) => (
              <AchievementCard
                key={a.id}
                def={a}
                unlockedAt={unlocked.get(a.id) ?? null}
                ctx={ctx}
                lang={lang}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
