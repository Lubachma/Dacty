import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { loadPlayPrefs, savePlayPrefs } from '@/state/sessionPrefs';
import { RunSession } from '@/ui/components/RunSession';
import { Toggle } from '@/ui/components/Toggle';
import { getAllKeyStats } from '@/db/keyStatsRepo';
import { rankWeakKeys, type KeyWeakness } from '@/engine/keyStats';
import { useT } from '@/i18n';
import type { TranslationKey } from '@/i18n/fr';
import { buildTimedStream, pickText, pickWeakKeysText, sanitizeCustomText } from '@/texts/corpus';
import { ALL_OPTIONS_ON, applyOptions } from '@/texts/normalize';
import { isCodeLanguage, type Language, type ProseLanguage, type TextLength, type TextOptions } from '@/texts/types';
import type { RunConfig, RunResult } from '@/game/runFlow';

type PracticeTab = 'standard' | 'timed' | 'custom' | 'weak';

const TABS: { id: PracticeTab; key: TranslationKey }[] = [
  { id: 'standard', key: 'play.mode.standard' },
  { id: 'timed', key: 'play.mode.timed' },
  { id: 'custom', key: 'play.mode.custom' },
  { id: 'weak', key: 'play.mode.weak' },
];

const LENGTHS: { value: TextLength | 'quote'; key: TranslationKey }[] = [
  { value: 'short', key: 'play.length.short' },
  { value: 'medium', key: 'play.length.medium' },
  { value: 'long', key: 'play.length.long' },
  { value: 'quote', key: 'play.length.quote' },
];

const TIMED_DURATIONS = [15, 30, 60] as const;

const TOGGLES: { key: keyof TextOptions; labelKey: TranslationKey }[] = [
  { key: 'punctuation', labelKey: 'play.toggle.punctuation' },
  { key: 'specialChars', labelKey: 'play.toggle.specialChars' },
  { key: 'digits', labelKey: 'play.toggle.digits' },
  { key: 'accents', labelKey: 'play.toggle.accents' },
];

const proseLanguageFor = (lang: Language, fallback: ProseLanguage): ProseLanguage =>
  isCodeLanguage(lang) ? fallback : (lang as ProseLanguage);

const matchesFreeProse = (config: RunConfig): boolean =>
  config.mode === 'free' && (!isCodeLanguage(config.language) || config.unranked === true);

export function PlayPage() {
  const start = useRunStore((s) => s.start);
  const reset = useRunStore((s) => s.reset);
  const lastTextId = useRunStore((s) => s.config?.textId);
  const profile = useSettings((s) => s.profile);
  const t = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramMode = searchParams.get('mode') as PracticeTab | null;

  const savedPrefs = useMemo(() => loadPlayPrefs(), []);
  const validParamMode = paramMode && TABS.some((item) => item.id === paramMode) ? paramMode : null;

  const [selectedTab, setSelectedTab] = useState<PracticeTab>(savedPrefs?.tab ?? 'standard');
  const [selectedLang, setSelectedLang] = useState<ProseLanguage | null>(savedPrefs?.language ?? null);
  const tab: PracticeTab = validParamMode ?? selectedTab;
  const language: ProseLanguage =
    selectedLang ?? proseLanguageFor(profile.defaultLanguage, profile.uiLanguage);
  const [length, setLength] = useState<TextLength | 'quote'>(savedPrefs?.length ?? 'short');
  const [durationSec, setDurationSec] = useState<(typeof TIMED_DURATIONS)[number]>(savedPrefs?.durationSec ?? 30);
  const [options, setOptions] = useState<TextOptions>(savedPrefs?.options ?? ALL_OPTIONS_ON);
  const [suddenDeath, setSuddenDeath] = useState(savedPrefs?.suddenDeath ?? false);
  const [customRaw, setCustomRaw] = useState('');
  const [weakKeys, setWeakKeys] = useState<KeyWeakness[]>([]);

  // Persist practice setup preferences across reloads (never persist transient custom tab)
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    savePlayPrefs({
      tab: tab === 'custom' ? (savedPrefs?.tab ?? 'standard') : tab,
      language: selectedLang ?? undefined,
      length,
      durationSec,
      suddenDeath,
      options,
    });
  }, [tab, selectedLang, length, durationSec, suddenDeath, options, savedPrefs?.tab]);

  // If navigated directly with ?mode=weak (e.g. from Stats heatmap), clear stale finished run
  useEffect(() => {
    if (validParamMode) {
      const currentStatus = useRunStore.getState().status;
      if (currentStatus === 'finished' || currentStatus === 'invalidated') {
        reset();
      }
    }
  }, [validParamMode, reset]);

  const loadWeakKeys = useCallback(() => {
    let active = true;
    void getAllKeyStats()
      .then((stats) => {
        if (active) setWeakKeys(rankWeakKeys(stats, 8));
      })
      .catch(() => {
        if (active) setWeakKeys([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (tab !== 'weak') return;
    return loadWeakKeys();
  }, [tab, loadWeakKeys]);

  const sanitizedCustom = useMemo(() => sanitizeCustomText(customRaw), [customRaw]);
  const customReady = sanitizedCustom.length >= 20;

  const selectTab = (next: PracticeTab) => {
    setSelectedTab(next);
    if (searchParams.has('mode')) {
      const updated = new URLSearchParams(searchParams);
      updated.set('mode', next);
      setSearchParams(updated, { replace: true });
    }
  };

  const begin = async (excludeId?: string) => {
    if (tab === 'custom') {
      if (!customReady) return;
      start(
        {
          mode: 'free',
          language,
          textId: 'custom',
          options: ALL_OPTIONS_ON,
          unranked: true,
          suddenDeath,
          practiceKind: 'custom',
        },
        sanitizedCustom,
      );
      return;
    }
    if (tab === 'timed') {
      const stream = buildTimedStream(language, options);
      if (stream.length === 0) return;
      start(
        {
          mode: 'free',
          language,
          textId: `timed-${durationSec}s`,
          options,
          timeLimitSec: durationSec,
          suddenDeath,
          practiceKind: 'timed',
        },
        stream,
      );
      return;
    }
    if (tab === 'weak') {
      let targets = weakKeys.map((w) => w.key);
      if (targets.length === 0) {
        try {
          const fresh = rankWeakKeys(await getAllKeyStats(), 8);
          setWeakKeys(fresh);
          targets = fresh.map((w) => w.key);
        } catch {
          // fallback to standard text
        }
      }
      if (targets.length > 0) {
        const { entry, text } = pickWeakKeysText(language, targets, options, excludeId);
        start(
          {
            mode: 'free',
            language,
            textId: entry.id,
            options,
            source: entry.source,
            suddenDeath,
            practiceKind: 'weak',
          },
          text,
        );
        return;
      }
    }
    const entry = pickText(language, length, excludeId);
    const text = applyOptions(entry.text, options);
    start(
      {
        mode: 'free',
        language,
        textId: entry.id,
        options,
        source: entry.source,
        suddenDeath,
        practiceKind: 'standard',
      },
      text,
    );
  };

  // Replay restarts the exact same text (lets the player immediately race their new PB ghost);
  // timed sprints generate a fresh stream since each sprint is a random word stream.
  const handleReplay = (_res: RunResult, prevConfig: RunConfig, prevText: string) => {
    if (prevConfig.timeLimitSec) {
      const stream = buildTimedStream(prevConfig.language, prevConfig.options);
      if (stream.length > 0) start(prevConfig, stream);
      return;
    }
    if (prevText.length > 0) {
      start(prevConfig, prevText);
      return;
    }
    void begin(prevConfig.textId);
  };

  // Next text picks a different corpus text while keeping the completed run's settings
  const handleNext = (_res: RunResult, prevConfig: RunConfig) => {
    if (prevConfig.practiceKind === 'weak') {
      void getAllKeyStats()
        .then((stats) => {
          const fresh = rankWeakKeys(stats, 8);
          setWeakKeys(fresh);
          const targets = fresh.map((w) => w.key);
          if (targets.length > 0) {
            const { entry, text } = pickWeakKeysText(
              prevConfig.language,
              targets,
              prevConfig.options,
              prevConfig.textId,
            );
            start({ ...prevConfig, textId: entry.id, source: entry.source }, text);
          } else {
            const entry = pickText(prevConfig.language, length, prevConfig.textId);
            start(
              { ...prevConfig, textId: entry.id, source: entry.source },
              applyOptions(entry.text, prevConfig.options),
            );
          }
        })
        .catch(() => {
          void begin(prevConfig.textId);
        });
      return;
    }
    const entry = pickText(prevConfig.language, length, prevConfig.textId);
    const text = applyOptions(entry.text, prevConfig.options);
    start({ ...prevConfig, textId: entry.id, source: entry.source }, text);
  };

  return (
    <RunSession
      matchesRun={matchesFreeProse}
      onReplay={handleReplay}
      onNext={handleNext}
      onComplete={() => {
        if (tab === 'weak') loadWeakKeys();
      }}
    >
      <div className="mx-auto flex max-w-xl flex-col gap-7">
        <h1 className="text-2xl font-bold">{t('play.title')}</h1>

        <div role="group" aria-label={t('play.title')} className="flex flex-wrap gap-2">
          {TABS.map(({ id, key }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => selectTab(id)}
              className={`rounded-xl border px-3.5 py-1.5 text-sm font-bold transition-colors ${
                tab === id ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
              }`}
            >
              {t(key)}
            </button>
          ))}
        </div>

        {tab !== 'custom' && (
          <section>
            <p className="mb-2 text-sm font-semibold text-muted">{t('play.language')}</p>
            <div className="flex gap-2">
              {(['fr', 'en'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={language === l}
                  onClick={() => setSelectedLang(l)}
                  className={`rounded-xl border px-4 py-2 font-bold transition-colors ${
                    language === l ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
                  }`}
                >
                  {l === 'fr' ? 'Français' : 'English'}
                </button>
              ))}
            </div>
          </section>
        )}

        {tab === 'standard' && (
          <section>
            <p className="mb-2 text-sm font-semibold text-muted">{t('play.length')}</p>
            <div className="flex flex-wrap gap-2">
              {LENGTHS.map(({ value, key }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={length === value}
                  onClick={() => setLength(value)}
                  className={`rounded-xl border px-4 py-2 transition-colors ${
                    length === value ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
                  }`}
                >
                  {t(key)}
                </button>
              ))}
            </div>
          </section>
        )}

        {tab === 'timed' && (
          <section>
            <p className="mb-2 text-sm font-semibold text-muted">{t('play.duration')}</p>
            <div className="flex gap-2">
              {TIMED_DURATIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  aria-pressed={durationSec === sec}
                  onClick={() => setDurationSec(sec)}
                  className={`rounded-xl border px-4 py-2 font-type font-bold transition-colors ${
                    durationSec === sec ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
                  }`}
                >
                  {sec} s
                </button>
              ))}
            </div>
          </section>
        )}

        {tab === 'weak' && (
          <section className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">
            {weakKeys.length > 0 ? (
              <p>
                {t('play.weakHint', {
                  keys: weakKeys.map((w) => w.key.toUpperCase()).join(', '),
                })}
              </p>
            ) : (
              <p>{t('play.weakEmpty')}</p>
            )}
          </section>
        )}

        {tab === 'custom' && (
          <section className="flex flex-col gap-2">
            <label htmlFor="custom-text-input" className="text-sm font-semibold text-muted">
              {t('play.customLabel')}
            </label>
            <textarea
              id="custom-text-input"
              rows={6}
              maxLength={20_000}
              value={customRaw}
              onChange={(e) => setCustomRaw(e.target.value)}
              placeholder={t('play.customPlaceholder')}
              className="rounded-xl border border-line bg-surface p-3 font-type text-sm leading-relaxed"
            />
            <div className="flex items-center justify-between text-xs text-muted">
              <span>{t('play.customNotice')}</span>
              <span className="font-type">{sanitizedCustom.length} / 5000</span>
            </div>
            {customRaw.length > 0 && !customReady && (
              <p className="text-xs text-err">{t('play.customTooShort')}</p>
            )}
          </section>
        )}

        {tab !== 'custom' && (
          <section>
            <p className="mb-2 text-sm font-semibold text-muted">{t('play.difficulty')}</p>
            <div className="flex flex-col gap-3">
              {TOGGLES.map(({ key: k, labelKey }) => (
                <div key={k} className="flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-2">
                  <span>{t(labelKey)}</span>
                  <Toggle
                    checked={options[k]}
                    onChange={(v) => setOptions((o) => ({ ...o, [k]: v }))}
                    label={t(labelKey)}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-2">
          <span className="text-sm">{t('play.suddenDeath')}</span>
          <Toggle checked={suddenDeath} onChange={setSuddenDeath} label={t('play.suddenDeath')} />
        </div>

        <button
          type="button"
          disabled={tab === 'custom' && !customReady}
          onClick={() => void begin(lastTextId)}
          className="rounded-xl bg-accent-strong px-8 py-3 text-lg font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t('play.start')}
        </button>
      </div>
    </RunSession>
  );
}
