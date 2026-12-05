import { useEffect } from 'react';
import { motion } from 'framer-motion';
import type { RecordKind, RunConfig, RunResult } from '@/game/runFlow';
import { pick, useT, useUiLanguage } from '@/i18n';
import type { TranslationKey } from '@/i18n/fr';
import { useSettings } from '@/state/settingsStore';
import { useToasts } from '@/state/toastStore';
import { isCodeLanguage } from '@/texts/types';
import { downloadShareCard, formatShareSummary } from '@/ui/shareCard';
import { Sparkline } from './Sparkline';
import { TierBadge } from './TierBadge';
import type { AchievementDef } from '@/achievements/definitions';

const RECORD_KEYS: Record<RecordKind, TranslationKey> = {
  wpm: 'results.record.wpm',
  accuracy: 'results.record.accuracy',
  longest: 'results.record.longest',
};

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

interface ResultsScreenProps {
  result: RunResult;
  config?: RunConfig;
  source?: string;
  onReplay: () => void;
  onNext?: () => void;
  onExit: () => void;
}

export function ResultsScreen({ result, config, source, onReplay, onNext, onExit }: ResultsScreenProps) {
  const lang = useUiLanguage();
  const t = useT();
  const pseudo = useSettings((s) => s.profile.pseudo);
  const push = useToasts((s) => s.push);
  const { run } = result;

  // Speedrun keyboard shortcuts: Enter = Replay, N = Next text, Esc = Back
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onExit();
        return;
      }
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select')) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        onReplay();
      } else if ((e.key === 'n' || e.key === 'N') && onNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onReplay, onNext, onExit]);

  const modeLabel =
    result.unranked
      ? t('play.mode.custom')
      : run.mode === 'challenger'
        ? t('home.mode.challenger')
        : run.mode === 'daily'
          ? t('home.mode.daily')
          : config?.timeLimitSec
            ? `${t('play.mode.timed')} (${config.timeLimitSec} s)`
            : isCodeLanguage(run.language)
              ? t('home.devMode')
              : t('home.mode.free');

  const handleCopy = async () => {
    const summary = formatShareSummary({ result, pseudo, uiLanguage: lang, modeLabel });
    const ok = await copyText(summary);
    push({ title: ok ? t('results.copied') : t('results.copyError'), kind: 'info' });
  };

  const handleDownloadCard = async () => {
    const ok = await downloadShareCard({ result, pseudo, uiLanguage: lang, modeLabel });
    push({ title: ok ? t('results.cardDownloaded') : t('results.cardError'), kind: 'info' });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-6 rounded-2xl border border-line bg-surface p-5 backdrop-blur sm:p-8"
    >
      {result.unranked && (
        <p className="w-fit rounded-full border border-line bg-bg px-3 py-0.5 text-xs font-semibold text-muted">
          {t('results.unrankedBadge')}
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">WPM</p>
          <p className="whitespace-nowrap font-type text-2xl font-extrabold text-accent sm:text-3xl md:text-4xl">
            {run.wpm.toFixed(1)}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">{t('results.accuracy')}</p>
          <p className="whitespace-nowrap font-type text-2xl font-extrabold sm:text-3xl md:text-4xl">
            {(run.accuracy * 100).toFixed(1)}{t('unit.percent')}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">{t('results.time')}</p>
          <p className="whitespace-nowrap font-type text-2xl font-extrabold sm:text-3xl md:text-4xl">
            {(run.durationMs / 1000).toFixed(1)} s
          </p>
        </div>
        {run.mode === 'challenger' ? (
          <div>
            <p className="text-xs uppercase tracking-wide text-muted">{t('results.points')}</p>
            <p className="whitespace-nowrap font-type text-2xl font-extrabold sm:text-3xl md:text-4xl">
              {run.points}
            </p>
          </div>
        ) : (
          <div>
            <p className="text-xs uppercase tracking-wide text-muted">{t('results.errors')}</p>
            <p className="whitespace-nowrap font-type text-2xl font-extrabold sm:text-3xl md:text-4xl">
              {run.errors}
            </p>
            <p className="text-xs text-muted">{t('results.backspaces', { count: run.backspaces })}</p>
          </div>
        )}
      </div>

      {run.mode === 'challenger' && (
        <div className="flex flex-wrap gap-3 text-xs text-muted">
          <span>{t('results.errorsInline', { count: run.errors })}</span>
          <span>·</span>
          <span>{t('results.backspaces', { count: run.backspaces })}</span>
          <span>·</span>
          <span>{run.chars}{t('unit.chars')}</span>
        </div>
      )}

      {source && (
        <p className="text-sm italic text-muted">— {source}</p>
      )}

      {result.timeline.length > 0 && (
        <div>
          <p className="mb-1 text-xs uppercase tracking-wide text-muted">{t('results.wpmPerSecond')}</p>
          <Sparkline
            data={result.timeline}
            width={560}
            height={64}
            label={t('results.sparklineAria')}
            unit=" WPM"
            showRange
          />
        </div>
      )}

      {result.newRecords.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {result.newRecords.map((r) => (
            <li key={r} className="rounded-full border border-ok/40 bg-ok/10 px-3 py-1 text-sm text-ok">
              {t(RECORD_KEYS[r])}
            </li>
          ))}
        </ul>
      )}

      {result.tierUp && (
        <motion.div
          initial={{ scale: 0.8 }}
          animate={{ scale: 1 }}
          className="flex items-center gap-3 rounded-xl border border-accent/40 bg-accent/10 p-4"
        >
          <span className="font-bold">{t('results.tierUp')}</span>
          <TierBadge tier={result.tierUp} />
        </motion.div>
      )}

      {result.newAchievements.length > 0 && (
        <div>
          <p className="mb-2 text-xs uppercase tracking-wide text-muted">{t('results.achievements')}</p>
          <ul className="flex flex-wrap gap-2">
            {result.newAchievements.map((a: AchievementDef) => (
              <li key={a.id} className="rounded-full border border-line bg-bg px-3 py-1 text-sm">
                {pick(a.title, lang)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onReplay}
          className="rounded-xl bg-accent-strong px-6 py-2 font-bold text-white transition-opacity hover:opacity-90"
        >
          {t('results.replay')}
        </button>
        {onNext && (
          <button
            type="button"
            onClick={onNext}
            className="rounded-xl border border-accent/60 bg-accent/10 px-5 py-2 font-bold text-text transition-colors hover:bg-accent/20"
          >
            {t('results.nextText')}
          </button>
        )}
        <button
          type="button"
          onClick={onExit}
          className="rounded-xl border border-line px-6 py-2 text-muted transition-colors hover:text-text"
        >
          {t('results.back')}
        </button>
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-muted transition-colors hover:border-accent hover:text-text"
          >
            {t('results.shareCopy')}
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadCard()}
            className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-muted transition-colors hover:border-accent hover:text-text"
          >
            {t('results.sharePng')}
          </button>
        </div>
      </div>

      <p className="text-xs text-muted">
        {t(onNext ? 'results.shortcutsWithNext' : 'results.shortcuts')}
      </p>
    </motion.div>
  );
}
