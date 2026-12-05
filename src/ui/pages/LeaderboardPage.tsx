import { useEffect, useState } from 'react';
import { personalBests, topRuns } from '@/db/runsRepo';
import type { GameMode, RunRecord } from '@/db/types';
import { useSettings } from '@/state/settingsStore';
import { useDateFormatter, useT } from '@/i18n';
import { getOfficialTexts, getTexts } from '@/texts/corpus';
import { ALL_LANGUAGES, isCodeLanguage, LANGUAGE_LABELS, type Language } from '@/texts/types';

function previewOption(raw: string, maxLen = 40): string {
  const flat = raw.replace(/\s+/g, ' ').trim();
  return flat.length > maxLen ? `${flat.slice(0, maxLen)}…` : flat;
}

function BestCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 backdrop-blur">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="font-type text-2xl font-extrabold">{value}</p>
      <p className="text-xs text-muted">{sub}</p>
    </div>
  );
}

const TIMED_IDS = ['timed-15s', 'timed-30s', 'timed-60s'] as const;

export function LeaderboardPage() {
  const t = useT();
  const defaultLanguage = useSettings((s) => s.profile.defaultLanguage);
  const dateFmt = useDateFormatter({ dateStyle: 'short', timeStyle: 'short' });
  const [mode, setMode] = useState<GameMode>('free');
  const [language, setLanguage] = useState<Language>(defaultLanguage);
  const [textId, setTextId] = useState('');
  const [rows, setRows] = useState<RunRecord[]>([]);
  const [bests, setBests] = useState<Awaited<ReturnType<typeof personalBests>> | null>(null);

  useEffect(() => {
    setLanguage(defaultLanguage);
    setTextId('');
  }, [defaultLanguage]);

  useEffect(() => {
    let active = true;
    void personalBests()
      .then((b) => {
        if (active) setBests(b);
      })
      .catch(() => { /* IndexedDB unavailable */ });
    return () => {
      active = false;
    };
  }, []);

  const textChoices =
    mode === 'challenger'
      ? getOfficialTexts(language)
      : mode === 'free'
        ? getTexts(language)
        : [];

  useEffect(() => {
    let active = true;
    void topRuns({ mode, language, textId: textId || undefined })
      .then((list) => {
        if (active) setRows(list);
      })
      .catch(() => { /* IndexedDB unavailable: empty list already handled */ });
    return () => {
      active = false;
    };
  }, [mode, language, textId]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t('leaderboard.title')}</h1>

      {bests && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <BestCard
            label={t('leaderboard.bestWpm')}
            value={bests.bestWpm ? `${bests.bestWpm.wpm.toFixed(1)} WPM` : '—'}
            sub={bests.bestWpm ? dateFmt.format(bests.bestWpm.date) : t('leaderboard.noRun')}
          />
          <BestCard
            label={t('leaderboard.bestAccuracy')}
            value={bests.bestAccuracy ? `${(bests.bestAccuracy.accuracy * 100).toFixed(1)}${t('unit.percent')}` : '—'}
            sub={bests.bestAccuracy ? dateFmt.format(bests.bestAccuracy.date) : t('leaderboard.minDuration')}
          />
          <BestCard
            label={t('leaderboard.longestRun')}
            value={bests.longestRun ? `${bests.longestRun.chars}${t('unit.chars')}` : '—'}
            sub={bests.longestRun ? dateFmt.format(bests.longestRun.date) : t('leaderboard.noRun')}
          />
        </div>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Mode" className="flex flex-wrap gap-2">
            {(['free', 'challenger', 'daily'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => { setMode(m); setTextId(''); }}
                className={`rounded-xl border px-4 py-1.5 font-bold transition-colors ${
                  mode === m ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
                }`}
              >
                {m === 'free'
                  ? t('leaderboard.mode.free')
                  : m === 'challenger'
                    ? t('leaderboard.mode.challenger')
                    : t('leaderboard.mode.daily')}
              </button>
            ))}
          </div>
          {mode !== 'daily' && (
            <select
              aria-label={t('leaderboard.textAria')}
              value={textId}
              onChange={(e) => setTextId(e.target.value)}
              className="rounded-xl border border-line bg-bg px-3 py-1.5 text-sm"
            >
              <option value="">{t('leaderboard.allTexts')}</option>
              {mode === 'free' && !isCodeLanguage(language) && TIMED_IDS.map((id) => (
                <option key={id} value={id}>
                  {t('play.mode.timed')} ({id.replace('timed-', '')})
                </option>
              ))}
              {textChoices.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.id} — {previewOption(entry.text, 40)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div role="group" aria-label={t('play.language')} className="flex flex-wrap gap-2">
          {ALL_LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={language === l}
              onClick={() => { setLanguage(l); setTextId(''); }}
              className={`rounded-xl border px-3.5 py-1 text-sm font-bold transition-colors ${
                language === l ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
              }`}
            >
              {LANGUAGE_LABELS[l]}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-6 text-center text-muted">
          {t('leaderboard.empty')}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-4 py-2">{t('leaderboard.col.rank')}</th>
                <th
                  scope="col"
                  aria-sort={mode !== 'challenger' ? 'descending' : undefined}
                  className={`px-4 py-2 ${mode !== 'challenger' ? 'text-accent' : ''}`}
                >
                  WPM{mode !== 'challenger' ? ' ↓' : ''}
                </th>
                <th scope="col" className="px-4 py-2">{t('leaderboard.col.accuracy')}</th>
                <th
                  scope="col"
                  aria-sort={mode === 'challenger' ? 'descending' : undefined}
                  className={`px-4 py-2 ${mode === 'challenger' ? 'text-accent' : ''}`}
                >
                  {t('leaderboard.col.points')}{mode === 'challenger' ? ' ↓' : ''}
                </th>
                <th scope="col" className="px-4 py-2">{t('leaderboard.col.time')}</th>
                <th scope="col" className="px-4 py-2">{t('leaderboard.col.text')}</th>
                <th scope="col" className="px-4 py-2">{t('leaderboard.col.date')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="px-4 py-2 font-type font-bold">{i + 1}</td>
                  <td className={`px-4 py-2 font-type ${mode !== 'challenger' ? 'font-bold text-text' : ''}`}>
                    {r.wpm.toFixed(1)}
                  </td>
                  <td className="px-4 py-2">{Math.round(r.accuracy * 100)}{t('unit.percent')}</td>
                  <td className={`px-4 py-2 font-type ${mode === 'challenger' ? 'font-bold text-text' : ''}`}>
                    {r.points}
                  </td>
                  <td className="px-4 py-2">{(r.durationMs / 1000).toFixed(1)} s</td>
                  <td className="px-4 py-2 text-muted">{r.textId}</td>
                  <td className="px-4 py-2 text-muted">{dateFmt.format(r.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
