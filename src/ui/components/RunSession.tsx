import { useEffect, type ReactNode } from 'react';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { useToasts } from '@/state/toastStore';
import { useFocusGuard } from '@/ui/hooks/useFocusGuard';
import { usePauseRunOnUnmount } from '@/ui/hooks/usePauseRunOnUnmount';
import { TypingArea } from './TypingArea';
import { RunControls } from './RunControls';
import { RunHud } from './RunHud';
import { ResultsScreen } from './ResultsScreen';
import { playError, playKey, playSuccess } from '@/ui/sounds';
import { pick, tierLabel, useT } from '@/i18n';
import type { RunConfig, RunResult } from '@/game/runFlow';

// Tracks which runId has already triggered end-of-run toasts/sounds,
// so remounting the page or changing uiLanguage never duplicates notifications.
let lastNotifiedRunId = 0;

interface RunSessionProps {
  /** Identifies runs belonging to this page (prevents leaking runs across modes). */
  matchesRun: (config: RunConfig) => boolean;
  /** Whether Restart + Esc shortcut are available (true for Free/Dev, false for Challenger). */
  allowRestart?: boolean;
  /** Ranked Challenger copy for invalidation and stop action. */
  ranked?: boolean;
  /** Invoked when clicking Replay on ResultsScreen. */
  onReplay: (result: RunResult) => void;
  /** Optional side-effect when a run completes (e.g. refreshing Challenger progress). */
  onComplete?: (result: RunResult) => void;
  /** Setup view rendered when no matching run is active. */
  children: ReactNode;
}

export function RunSession({
  matchesRun,
  allowRestart = true,
  ranked = false,
  onReplay,
  onComplete,
  children,
}: RunSessionProps) {
  const { runId, status, config, typing, result, start, key, backspace, backspaceWord, resume, reset } =
    useRunStore();
  const profile = useSettings((s) => s.profile);
  const push = useToasts((s) => s.push);
  const t = useT();

  const isOwned = config !== null && matchesRun(config);
  useFocusGuard(isOwned);
  usePauseRunOnUnmount(isOwned);

  useEffect(() => {
    if (!result || !isOwned || runId === lastNotifiedRunId) return;
    lastNotifiedRunId = runId;
    onComplete?.(result);
    result.newAchievements.forEach((a) =>
      push({
        title: pick(a.title, profile.uiLanguage),
        description: pick(a.description, profile.uiLanguage),
        kind: 'achievement',
      }),
    );
    if (result.tierUp) {
      push({
        title: t('challenger.tierUpToast', { tier: tierLabel(result.tierUp, profile.uiLanguage) }),
        kind: 'info',
      });
    }
    if (result.newRecords.length > 0 || result.tierUp) {
      playSuccess();
    }
  }, [result, isOwned, runId, onComplete, push, profile.uiLanguage, t]);

  if (!isOwned || status === 'idle') {
    return <>{children}</>;
  }

  const handleChar = (c: string) => {
    const current = useRunStore.getState().typing;
    if (current && current.cursor < current.text.length && profile.sounds) {
      if (current.text[current.cursor] === c) playKey();
      else playError();
    }
    key(c);
  };

  if (status === 'finished' && result) {
    return (
      <ResultsScreen
        result={result}
        source={config.source}
        onReplay={() => onReplay(result)}
        onExit={reset}
      />
    );
  }

  if (status === 'finished') {
    return (
      <div className="flex flex-col gap-6">
        {typing && <RunHud typing={typing} live={false} />}
        {typing && (
          <TypingArea
            state={typing}
            disabled
            source={config.source}
            onChar={() => {}}
            onBackspace={() => {}}
          />
        )}
        <p className="text-center text-sm text-muted">{t('common.loading')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {typing && <RunHud typing={typing} live={status === 'running'} />}
      {status === 'invalidated' ? (
        <div role="alert" className="rounded-xl border border-err/40 bg-err/10 p-6 text-center">
          <p className="mb-4 font-bold text-err">
            {t(ranked ? 'run.invalidatedRanked' : 'run.invalidated')}
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-accent-strong px-6 py-2 font-bold text-white transition-opacity hover:opacity-90"
          >
            {t(ranked ? 'run.backToLeague' : 'run.newRun')}
          </button>
        </div>
      ) : (
        typing && (
          <>
            {status === 'paused' && (
              <div className="flex items-center justify-center gap-3 text-sm text-muted">
                <span>{t('run.paused')}</span>
                <button
                  type="button"
                  onClick={resume}
                  className="rounded-lg bg-accent-strong px-3 py-1 text-xs font-bold text-white transition-opacity hover:opacity-90"
                >
                  {t('run.resume')}
                </button>
              </div>
            )}
            <TypingArea
              state={typing}
              disabled={status !== 'running'}
              runId={runId}
              source={config.source}
              onChar={handleChar}
              onBackspace={backspace}
              onBackspaceWord={backspaceWord}
              onResume={resume}
              onRestartShortcut={allowRestart ? () => start(config, typing.text) : undefined}
            />
            <RunControls
              allowRestart={allowRestart}
              stopLabel={ranked ? t('run.backToLeague') : undefined}
            />
          </>
        )
      )}
    </div>
  );
}
