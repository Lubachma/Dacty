import { useEffect, useMemo, useRef, useState } from 'react';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { loadDevPrefs, saveDevPrefs } from '@/state/sessionPrefs';
import { RunSession } from '@/ui/components/RunSession';
import { Toggle } from '@/ui/components/Toggle';
import { useT } from '@/i18n';
import type { TranslationKey } from '@/i18n/fr';
import { pickText } from '@/texts/corpus';
import { ALL_OPTIONS_ON } from '@/texts/normalize';
import { CODE_LANGUAGES, isCodeLanguage, LANGUAGE_LABELS } from '@/texts/types';
import type { CodeLanguage, Language, TextLength } from '@/texts/types';
import type { RunConfig } from '@/game/runFlow';

const LENGTHS: { value: TextLength; key: TranslationKey }[] = [
  { value: 'short', key: 'dev.length.short' },
  { value: 'medium', key: 'dev.length.medium' },
  { value: 'long', key: 'dev.length.long' },
];

const matchesFreeCode = (config: RunConfig): boolean =>
  config.mode === 'free' && isCodeLanguage(config.language) && !config.unranked;

export function DevPage() {
  const start = useRunStore((s) => s.start);
  const lastTextId = useRunStore((s) => s.config?.textId);
  const defaultLanguage = useSettings((s) => s.profile.defaultLanguage);
  const t = useT();
  const savedPrefs = useMemo(() => loadDevPrefs(), []);
  const [selectedLang, setSelectedLang] = useState<CodeLanguage | null>(savedPrefs?.language ?? null);
  const language: CodeLanguage =
    selectedLang ?? (isCodeLanguage(defaultLanguage) ? defaultLanguage : 'python');
  const [length, setLength] = useState<TextLength>(savedPrefs?.length ?? 'short');
  const [suddenDeath, setSuddenDeath] = useState(savedPrefs?.suddenDeath ?? false);

  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    saveDevPrefs({
      language: selectedLang ?? undefined,
      length,
      suddenDeath,
    });
  }, [selectedLang, length, suddenDeath]);

  const begin = (excludeId?: string, lang: Language = language, sd: boolean = suddenDeath) => {
    const entry = pickText(lang, length, excludeId);
    // raw code: never applyOptions (would destroy line breaks)
    start(
      { mode: 'free', language: lang, textId: entry.id, options: ALL_OPTIONS_ON, suddenDeath: sd },
      entry.text,
    );
  };

  return (
    <RunSession
      matchesRun={matchesFreeCode}
      onReplay={(_res, prevConfig, prevText) =>
        prevText.length > 0
          ? start(prevConfig, prevText)
          : begin(prevConfig.textId, prevConfig.language, Boolean(prevConfig.suddenDeath))
      }
      onNext={(_res, prevConfig) =>
        begin(prevConfig.textId, prevConfig.language, Boolean(prevConfig.suddenDeath))
      }
    >
      <div className="mx-auto flex max-w-xl flex-col gap-8">
        <div>
          <h1 className="text-2xl font-bold">{t('dev.title')}</h1>
          <p className="mt-1 text-sm text-muted">
            {t('dev.subtitle')}
          </p>
        </div>

        <section>
          <p className="mb-2 text-sm font-semibold text-muted">{t('dev.language')}</p>
          <div className="flex flex-wrap gap-2">
            {CODE_LANGUAGES.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={language === l}
                onClick={() => setSelectedLang(l)}
                className={`rounded-xl border px-4 py-2 font-bold transition-colors ${
                  language === l ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
                }`}
              >
                {LANGUAGE_LABELS[l]}
              </button>
            ))}
          </div>
        </section>

        <section>
          <p className="mb-2 text-sm font-semibold text-muted">{t('dev.length')}</p>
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

        <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-2">
          <span className="text-sm">{t('play.suddenDeath')}</span>
          <Toggle checked={suddenDeath} onChange={setSuddenDeath} label={t('play.suddenDeath')} />
        </div>

        <button
          type="button"
          onClick={() => begin(lastTextId)}
          className="rounded-xl bg-accent-strong px-8 py-3 text-lg font-bold text-white transition-opacity hover:opacity-90"
        >
          {t('dev.start')}
        </button>
      </div>
    </RunSession>
  );
}
