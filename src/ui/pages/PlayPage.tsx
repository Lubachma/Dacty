import { useEffect, useState } from 'react';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { RunSession } from '@/ui/components/RunSession';
import { Toggle } from '@/ui/components/Toggle';
import { useT } from '@/i18n';
import type { TranslationKey } from '@/i18n/fr';
import { pickText } from '@/texts/corpus';
import { ALL_OPTIONS_ON, applyOptions } from '@/texts/normalize';
import { isCodeLanguage, type Language, type TextLength, type TextOptions } from '@/texts/types';
import type { RunConfig } from '@/game/runFlow';

type ProseLanguage = 'fr' | 'en';

const LENGTHS: { value: TextLength | 'quote'; key: TranslationKey }[] = [
  { value: 'short', key: 'play.length.short' },
  { value: 'medium', key: 'play.length.medium' },
  { value: 'long', key: 'play.length.long' },
  { value: 'quote', key: 'play.length.quote' },
];

const TOGGLES: { key: keyof TextOptions; labelKey: TranslationKey }[] = [
  { key: 'punctuation', labelKey: 'play.toggle.punctuation' },
  { key: 'specialChars', labelKey: 'play.toggle.specialChars' },
  { key: 'digits', labelKey: 'play.toggle.digits' },
  { key: 'accents', labelKey: 'play.toggle.accents' },
];

const proseLanguageFor = (lang: Language, fallback: ProseLanguage): ProseLanguage =>
  isCodeLanguage(lang) ? fallback : (lang as ProseLanguage);

const matchesFreeProse = (config: RunConfig): boolean =>
  config.mode === 'free' && !isCodeLanguage(config.language);

export function PlayPage() {
  const start = useRunStore((s) => s.start);
  const lastTextId = useRunStore((s) => s.config?.textId);
  const profile = useSettings((s) => s.profile);
  const t = useT();
  const [language, setLanguage] = useState<ProseLanguage>(() =>
    proseLanguageFor(profile.defaultLanguage, profile.uiLanguage),
  );
  const [length, setLength] = useState<TextLength | 'quote'>('short');
  const [options, setOptions] = useState<TextOptions>(ALL_OPTIONS_ON);

  useEffect(() => {
    setLanguage(proseLanguageFor(profile.defaultLanguage, profile.uiLanguage));
  }, [profile.defaultLanguage, profile.uiLanguage]);

  const begin = (excludeId?: string) => {
    const entry = pickText(language, length, excludeId);
    const text = applyOptions(entry.text, options);
    start({ mode: 'free', language, textId: entry.id, options, source: entry.source }, text);
  };

  return (
    <RunSession
      matchesRun={matchesFreeProse}
      onReplay={(res) => begin(res.run.textId)}
    >
      <div className="mx-auto flex max-w-xl flex-col gap-8">
        <h1 className="text-2xl font-bold">{t('play.title')}</h1>

        <section>
          <p className="mb-2 text-sm font-semibold text-muted">{t('play.language')}</p>
          <div className="flex gap-2">
            {(['fr', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={language === l}
                onClick={() => setLanguage(l)}
                className={`rounded-xl border px-4 py-2 font-bold transition-colors ${
                  language === l ? 'border-accent bg-accent/15 text-text' : 'border-line text-muted hover:text-text'
                }`}
              >
                {l === 'fr' ? 'Français' : 'English'}
              </button>
            ))}
          </div>
        </section>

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

        <button
          type="button"
          onClick={() => begin(lastTextId)}
          className="rounded-xl bg-accent-strong px-8 py-3 text-lg font-bold text-white transition-opacity hover:opacity-90"
        >
          {t('play.start')}
        </button>
      </div>
    </RunSession>
  );
}
