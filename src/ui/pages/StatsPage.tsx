import { useEffect, useState } from 'react';
import { allRuns } from '@/db/runsRepo';
import type { RunRecord } from '@/db/types';
import { computeStreak } from '@/achievements/check';
import { Sparkline } from '@/ui/components/Sparkline';
import { localeFor, useT, useUiLanguage } from '@/i18n';
import { LANGUAGE_LABELS, type Language } from '@/texts/types';
import { dailyAverages } from './statsUtils';

type LangFilter = 'all' | Language;

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 backdrop-blur">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="font-type text-2xl font-extrabold">{value}</p>
    </div>
  );
}

export function StatsPage() {
  const t = useT();
  const lang = useUiLanguage();
  const [runs, setRuns] = useState<RunRecord[] | null>(null);
  const [filter, setFilter] = useState<LangFilter>('all');

  useEffect(() => {
    let active = true;
    // IndexedDB unavailable: empty array → "no data" states already handled
    void allRuns()
      .then((list) => {
        if (active) setRuns(list);
      })
      .catch(() => {
        if (active) setRuns([]);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!runs) return null;

  const filtered = filter === 'all' ? runs : runs.filter((r) => r.language === filter);
  const totalChars = filtered.reduce((s, r) => s + r.chars, 0);
  const mean = (f: (r: RunRecord) => number) =>
    filtered.length === 0 ? 0 : filtered.reduce((s, r) => s + f(r), 0) / filtered.length;
  const streak = computeStreak(filtered.map((r) => r.date), Date.now());
  const activeDays = dailyAverages(filtered, 30).filter((d) => d.runs > 0);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('stats.title')}</h1>
        <div className="flex flex-wrap gap-2">
          {(['all', 'fr', 'en', 'c', 'python'] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`rounded-xl border px-3 py-1 text-sm font-bold transition-colors ${
                filter === f ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
              }`}
            >
              {f === 'all' ? t('stats.allLanguages') : LANGUAGE_LABELS[f]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Card label={t('stats.runs')} value={String(filtered.length)} />
        <Card label={t('stats.chars')} value={totalChars.toLocaleString(localeFor(lang))} />
        <Card label={t('stats.avgWpm')} value={filtered.length > 0 ? mean((r) => r.wpm).toFixed(1) : '—'} />
        <Card
          label={t('stats.avgAccuracy')}
          value={filtered.length > 0 ? `${(mean((r) => r.accuracy) * 100).toFixed(1)}${t('unit.percent')}` : '—'}
        />
        <Card label={t('stats.streak')} value={`${streak}${t('unit.day')}`} />
      </div>

      {activeDays.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-6 text-center text-muted">
          {t('stats.empty')}
        </p>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
              {t('stats.avgWpm30')}
            </h2>
            <div className="rounded-xl border border-line bg-surface p-4 backdrop-blur">
              <Sparkline
                data={activeDays.map((d) => d.avgWpm)}
                pointLabels={activeDays.map((d) => d.day)}
                width={760}
                height={80}
                label={t('stats.wpmAria')}
                unit=" WPM"
                showRange
              />
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
              {t('stats.avgAccuracy30')}
            </h2>
            <div className="rounded-xl border border-line bg-surface p-4 backdrop-blur">
              <Sparkline
                data={activeDays.map((d) => d.avgAccuracy * 100)}
                pointLabels={activeDays.map((d) => d.day)}
                width={760}
                height={80}
                label={t('stats.accuracyAria')}
                min="auto"
                max={100}
                unit={t('unit.percent')}
                showRange
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
