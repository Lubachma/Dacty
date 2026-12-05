import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { RunSession } from '@/ui/components/RunSession';
import { TierBadge } from '@/ui/components/TierBadge';
import { tierLabel, useDateFormatter, useT, useUiLanguage } from '@/i18n';
import type { UiLanguage } from '@/i18n/types';
import { getOfficialTexts } from '@/texts/corpus';
import { ALL_OPTIONS_ON, applyOptions } from '@/texts/normalize';
import { getProgress } from '@/db/challengerRepo';
import type { ChallengerProgress } from '@/db/types';
import { nextTier, TIER_THRESHOLDS } from '@/scoring/league';
import { ALL_LANGUAGES, isCodeLanguage, LANGUAGE_LABELS, type Language } from '@/texts/types';
import type { RunConfig } from '@/game/runFlow';

const matchesChallenger = (config: RunConfig): boolean => config.mode === 'challenger';

function previewText(raw: string, maxLen = 80): string {
  const flat = raw.replace(/\s+/g, ' ').trim();
  return flat.length > maxLen ? `${flat.slice(0, maxLen)}…` : flat;
}

function LeagueCard({ progress, lang }: { progress: ChallengerProgress; lang: UiLanguage }) {
  const t = useT();
  const dateFmt = useDateFormatter({ dateStyle: 'medium' });
  const next = nextTier(progress.tier);
  const base = progress.tier ? TIER_THRESHOLDS[progress.tier] : 0;
  const pct = next ? Math.min(100, Math.round(((progress.total - base) / (next.threshold - base)) * 100)) : 100;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-6 backdrop-blur">
      <div className="flex items-center justify-between">
        {progress.tier ? <TierBadge tier={progress.tier} /> : (
          <span className="rounded-full border border-line px-3 py-0.5 text-xs font-bold uppercase text-muted">
            {t('common.unranked')}
          </span>
        )}
        <p className="font-type text-3xl font-extrabold">{progress.total} <span className="text-sm text-muted">pts</span></p>
      </div>
      {next && (
        <div>
          <div
            role="progressbar"
            aria-label={t('challenger.nextTier', { total: progress.total, threshold: next.threshold, tier: tierLabel(next.tier, lang) })}
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 overflow-hidden rounded-full bg-line"
          >
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.max(0, pct)}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted">
            {t('challenger.nextTier', { total: progress.total, threshold: next.threshold, tier: tierLabel(next.tier, lang) })}
          </p>
        </div>
      )}
      {progress.tierHistory.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-line pt-2 text-xs text-muted">
          {progress.tierHistory.map((h) => (
            <li key={h.tier}>
              {t('challenger.tierAt', { tier: tierLabel(h.tier, lang), date: dateFmt.format(h.at) })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ChallengerPage() {
  const start = useRunStore((s) => s.start);
  const profile = useSettings((s) => s.profile);
  const t = useT();
  const lang = useUiLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramLang = searchParams.get('lang') as Language | null;
  const initialLang: Language =
    paramLang && ALL_LANGUAGES.includes(paramLang) ? paramLang : profile.defaultLanguage;
  const [language, setLanguage] = useState<Language>(initialLang);
  const [progress, setProgress] = useState<ChallengerProgress | null>(null);

  useEffect(() => {
    if (paramLang && ALL_LANGUAGES.includes(paramLang)) {
      setLanguage(paramLang);
    } else {
      setLanguage(profile.defaultLanguage);
    }
  }, [profile.defaultLanguage, paramLang]);

  const selectLanguage = (l: Language) => {
    setLanguage(l);
    if (searchParams.has('lang')) {
      const next = new URLSearchParams(searchParams);
      next.set('lang', l);
      setSearchParams(next, { replace: true });
    }
  };

  const refresh = useCallback(() => {
    let active = true;
    void getProgress(language)
      .then((p) => {
        if (active) setProgress(p);
      })
      .catch(() => { /* IndexedDB unavailable: progress hidden */ });
    return () => {
      active = false;
    };
  }, [language]);

  useEffect(() => {
    const cancel = refresh();
    return cancel;
  }, [refresh]);

  const play = (textId: string, targetLang: Language = language) => {
    const official = getOfficialTexts(targetLang);
    const entry = official.find((item) => item.id === textId);
    if (!entry) return;
    // code is always raw (applyOptions would destroy line breaks)
    const text = isCodeLanguage(targetLang) ? entry.text : applyOptions(entry.text, ALL_OPTIONS_ON);
    start(
      {
        mode: 'challenger',
        language: targetLang,
        textId,
        options: ALL_OPTIONS_ON,
        source: entry.source,
        officialIds: official.map((item) => item.id),
      },
      text,
    );
  };

  const texts = getOfficialTexts(language);

  return (
    <RunSession
      matchesRun={matchesChallenger}
      allowRestart={false}
      ranked
      onReplay={(res) => play(res.run.textId, res.run.language)}
      onComplete={() => { refresh(); }}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{t('challenger.title')}</h1>
          <div className="flex flex-wrap gap-2">
            {ALL_LANGUAGES.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={language === l}
                onClick={() => selectLanguage(l)}
                className={`rounded-xl border px-4 py-1.5 font-bold transition-colors ${
                  language === l ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
                }`}
              >
                {LANGUAGE_LABELS[l]}
              </button>
            ))}
          </div>
        </div>

        {progress && <LeagueCard progress={progress} lang={lang} />}

        <ul className="flex flex-col gap-2">
          {texts.map((entry, i) => (
            <li
              key={entry.id}
              className="flex items-center gap-4 rounded-xl border border-line bg-surface px-4 py-3 backdrop-blur"
            >
              <span className="w-6 text-center font-type font-bold text-muted">{i + 1}</span>
              <p className="flex-1 truncate text-sm text-muted">{previewText(entry.text, 80)}</p>
              <span className="w-20 text-right font-type font-bold">
                {progress?.bestByText[entry.id] ?? 0} <span className="text-xs text-muted">pts</span>
              </span>
              <button
                type="button"
                onClick={() => play(entry.id)}
                className="rounded-lg bg-accent-strong px-4 py-1.5 text-sm font-bold text-white transition-opacity hover:opacity-90"
              >
                {t('challenger.play')}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </RunSession>
  );
}
