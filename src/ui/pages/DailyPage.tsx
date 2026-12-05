import { useCallback, useEffect, useState } from 'react';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { RunSession } from '@/ui/components/RunSession';
import { allDailyRecords, getDailyRecord } from '@/db/dailyRepo';
import type { DailyRecord } from '@/db/types';
import { computeDailyStreak, dailyDayKey, getDailyText, recentDayKeys } from '@/game/daily';
import { ALL_OPTIONS_ON, applyOptions } from '@/texts/normalize';
import { ALL_LANGUAGES, isCodeLanguage, LANGUAGE_LABELS, type Language } from '@/texts/types';
import { useDateFormatter, useT } from '@/i18n';
import type { RunConfig } from '@/game/runFlow';

const matchesDaily = (config: RunConfig): boolean => config.mode === 'daily';

function previewText(raw: string, maxLen = 140): string {
  const flat = raw.replace(/\s+/g, ' ').trim();
  return flat.length > maxLen ? `${flat.slice(0, maxLen)}…` : flat;
}

function parseIsoDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function DailyPage() {
  const start = useRunStore((s) => s.start);
  const profile = useSettings((s) => s.profile);
  const t = useT();
  const shortDayFmt = useDateFormatter({ day: '2-digit', month: '2-digit' });
  const [today, setToday] = useState(() => dailyDayKey());
  const [language, setLanguage] = useState<Language>(profile.defaultLanguage);
  const [todayRecord, setTodayRecord] = useState<DailyRecord | null>(null);
  const [allRecords, setAllRecords] = useState<DailyRecord[]>([]);

  // Refresh `today` cleanly across midnight rollover or tab return
  useEffect(() => {
    const syncDay = () => setToday(dailyDayKey());
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timer = setTimeout(syncDay, delayMs);
    document.addEventListener('visibilitychange', syncDay);
    window.addEventListener('focus', syncDay);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncDay);
      window.removeEventListener('focus', syncDay);
    };
  }, [today]);

  const entry = getDailyText(language, today);

  useEffect(() => {
    setLanguage(profile.defaultLanguage);
  }, [profile.defaultLanguage]);

  const refresh = useCallback(() => {
    let active = true;
    void Promise.all([getDailyRecord(today, language), allDailyRecords()])
      .then(([rec, all]) => {
        if (!active) return;
        setTodayRecord(rec);
        setAllRecords(all);
      })
      .catch(() => { /* IndexedDB unavailable */ });
    return () => {
      active = false;
    };
  }, [today, language]);

  useEffect(() => {
    const cancel = refresh();
    return cancel;
  }, [refresh]);

  const begin = (targetLang: Language = language, day: string = today) => {
    const target = getDailyText(targetLang, day);
    const text = isCodeLanguage(targetLang) ? target.text : applyOptions(target.text, ALL_OPTIONS_ON);
    start(
      {
        mode: 'daily',
        language: targetLang,
        textId: `daily-${day}-${target.id}`,
        options: ALL_OPTIONS_ON,
        source: target.source,
        dailyDay: day,
      },
      text,
    );
  };

  // Scope the 7-day grid and streak to the selected language so today's cell matches `todayBest`
  const langDays = allRecords.filter((r) => r.language === language).map((r) => r.day);
  const dailyStreak = computeDailyStreak(langDays);
  const completedSet = new Set(langDays);
  const last7 = recentDayKeys(7);

  return (
    <RunSession
      matchesRun={matchesDaily}
      onReplay={(_res, prevConfig) => begin(prevConfig.language, prevConfig.dailyDay ?? today)}
      onComplete={() => { refresh(); }}
    >
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold">{t('daily.title')}</h1>
          <p className="mt-1 text-sm text-muted">{t('daily.subtitle', { day: today })}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {ALL_LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={language === l}
              onClick={() => setLanguage(l)}
              className={`rounded-xl border px-3.5 py-1.5 text-sm font-bold transition-colors ${
                language === l ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
              }`}
            >
              {LANGUAGE_LABELS[l]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-4 backdrop-blur">
            <p className="text-xs uppercase tracking-wide text-muted">{t('daily.todayBest')}</p>
            {todayRecord ? (
              <>
                <p className="font-type text-2xl font-extrabold text-accent">
                  {todayRecord.bestWpm.toFixed(1)} WPM
                </p>
                <p className="text-xs text-muted">
                  {(todayRecord.bestAccuracy * 100).toFixed(1)}{t('unit.percent')} · {t('daily.attempts', { count: todayRecord.attempts })}
                </p>
              </>
            ) : (
              <p className="mt-1 font-semibold text-muted">{t('daily.notDone')}</p>
            )}
          </div>
          <div className="rounded-xl border border-line bg-surface p-4 backdrop-blur">
            <p className="text-xs uppercase tracking-wide text-muted">{t('daily.streak')}</p>
            <p className="font-type text-2xl font-extrabold">
              {dailyStreak}{t('unit.day')}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5 backdrop-blur">
          <div className="mb-2 flex items-center justify-between text-xs text-muted">
            <span className="font-type uppercase">{LANGUAGE_LABELS[language]} · {entry.id}</span>
            <span>{entry.text.length}{t('unit.chars')}</span>
          </div>
          <p className="font-type text-sm leading-relaxed text-muted">{previewText(entry.text)}</p>
          <button
            type="button"
            onClick={() => begin(language, today)}
            className="mt-5 w-full rounded-xl bg-accent-strong px-6 py-3 text-base font-bold text-white transition-opacity hover:opacity-90"
          >
            {todayRecord ? t('daily.replay') : t('daily.start')}
          </button>
        </div>

        <section className="rounded-xl border border-line bg-surface p-4 backdrop-blur">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
            {t('daily.history')} · {LANGUAGE_LABELS[language]}
          </p>
          <div className="grid grid-cols-7 gap-1 text-center sm:gap-2">
            {last7.map((d) => {
              const done = completedSet.has(d);
              const isToday = d === today;
              return (
                <div
                  key={d}
                  style={
                    done
                      ? {
                          backgroundColor: 'var(--heat-ok-bg)',
                          color: 'var(--heat-ok-fg)',
                          borderColor: 'var(--heat-ok-border)',
                        }
                      : undefined
                  }
                  className={`rounded-lg border px-0.5 py-2 font-type text-[11px] sm:px-1 sm:text-xs ${
                    done
                      ? 'font-bold'
                      : isToday
                        ? 'border-accent/50 bg-accent/10 text-text'
                        : 'border-line bg-bg/50 text-muted'
                  }`}
                >
                  <div>{shortDayFmt.format(parseIsoDay(d))}</div>
                  <div className="mt-0.5 text-sm">{done ? '✓' : '·'}</div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </RunSession>
  );
}
