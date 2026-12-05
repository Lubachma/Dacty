import { useEffect, useState, type ReactNode } from 'react';
import { useRunStore } from '@/state/runStore';
import { useSettings } from '@/state/settingsStore';
import { useToasts } from '@/state/toastStore';
import { useFocusGuard } from '@/ui/hooks/useFocusGuard';
import { usePauseRunOnUnmount } from '@/ui/hooks/usePauseRunOnUnmount';
import { getGhost } from '@/db/ghostRepo';
import type { GhostRecord } from '@/db/types';
import { ghostCursorAt, ghostKey } from '@/engine/ghost';
import { elapsedMs } from '@/engine/typingEngine';
import { nowMs } from '@/engine/clock';
import { isCodeLanguage } from '@/texts/types';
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
  /** Whether Restart + Esc shortcut are available (true for Free/Dev/Daily, false for Challenger). */
  allowRestart?: boolean;
  /** Ranked Challenger copy for invalidation and stop action. */
  ranked?: boolean;
  /** Invoked when clicking Replay on ResultsScreen (receives completed config and text). */
  onReplay: (result: RunResult, config: RunConfig, text: string) => void;
  /** Optional "Next text" action for Free / Dev fixed-text runs (omitted on unranked/timed/Challenger/Daily). */
  onNext?: (result: RunResult, config: RunConfig, text: string) => void;
  /** Optional side-effect when a run completes (e.g. refreshing Challenger/Daily progress). */
  onComplete?: (result: RunResult) => void;
  /** Setup view rendered when no matching run is active. */
  children: ReactNode;
}

export function RunSession({
  matchesRun,
  allowRestart = true,
  ranked = false,
  onReplay,
  onNext,
  onComplete,
  children,
}: RunSessionProps) {
  const {
    runId,
    attempts,
    suddenDeathFlash,
    status,
    config,
    typing,
    result,
    start,
    key,
    backspace,
    backspaceWord,
    finishTimed,
    resume,
    reset,
  } = useRunStore();
  const profile = useSettings((s) => s.profile);
  const push = useToasts((s) => s.push);
  const t = useT();
  const [ghostEntry, setGhostEntry] = useState<{ runId: number; record: GhostRecord } | null>(null);
  const [ghostCursorEntry, setGhostCursorEntry] = useState<{ runId: number; cursor: number } | null>(null);

  const isOwned = config !== null && matchesRun(config);
  useFocusGuard(isOwned);
  usePauseRunOnUnmount(isOwned);

  const textLen = typing?.text.length ?? 0;
  const startedAt = typing?.startedAt ?? null;
  const ghostEligible =
    isOwned && config !== null && textLen > 0 && !config.unranked && !config.timeLimitSec && profile.showGhost;
  // Derived synchronously by runId so stale ghosts from previous runs never flash for a frame
  const ghost = ghostEligible && ghostEntry?.runId === runId ? ghostEntry.record : null;
  const ghostCursor =
    ghost && startedAt !== null && ghostCursorEntry?.runId === runId ? ghostCursorEntry.cursor : null;

  // Load PB ghost for fixed-text ranked/free/daily runs
  useEffect(() => {
    if (!ghostEligible || !config) return;
    let active = true;
    const expectedTextId = config.textId;
    const targetRunId = runId;
    void getGhost(ghostKey(config.mode, config.language, config.textId, config.options))
      .then((record) => {
        if (!active) return;
        const textMatches = !record?.textId || record.textId === expectedTextId;
        if (record && textMatches && record.splits.length === textLen) {
          setGhostEntry({ runId: targetRunId, record });
        }
      })
      .catch(() => { /* IndexedDB unavailable */ });
    return () => {
      active = false;
    };
  }, [ghostEligible, runId, config, textLen]);

  // Advance PB ghost cursor & check timed sprint expiration on a crisp 100ms clock
  useEffect(() => {
    if (!isOwned || status !== 'running' || startedAt === null) {
      return undefined;
    }
    const targetRunId = runId;
    const tick = () => {
      const state = useRunStore.getState();
      if (!state.typing || state.status !== 'running') return;
      const elapsed = elapsedMs(state.typing, nowMs());
      if (state.config?.timeLimitSec && elapsed >= state.config.timeLimitSec * 1000) {
        finishTimed();
        return;
      }
      if (ghost) {
        const nextCursor = ghostCursorAt(ghost.splits, elapsed);
        setGhostCursorEntry((prev) =>
          prev?.runId === targetRunId && prev.cursor === nextCursor
            ? prev
            : { runId: targetRunId, cursor: nextCursor },
        );
      }
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [isOwned, status, startedAt, runId, ghost, finishTimed]);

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

  const handleChar = (c: string): boolean => {
    if (c.length !== 1) return false;
    const current = useRunStore.getState().typing;
    if (current && current.cursor < current.text.length && profile.sounds) {
      if (current.text[current.cursor] === c) playKey();
      else playError();
    }
    return key(c);
  };

  if (status === 'finished' && result) {
    const canNext = Boolean(onNext) && !config.unranked && !config.timeLimitSec;
    return (
      <ResultsScreen
        result={result}
        config={config}
        source={config.source}
        onReplay={() => onReplay(result, config, typing?.text ?? '')}
        onNext={canNext && onNext ? () => onNext(result, config, typing?.text ?? '') : undefined}
        onExit={reset}
      />
    );
  }

  const codeLanguage = isCodeLanguage(config.language) ? config.language : undefined;
  const zenActive = profile.zenMode && status === 'running' && typing?.startedAt !== null;

  if (status === 'finished') {
    return (
      <div className="flex flex-col gap-6">
        {typing && <RunHud typing={typing} live={false} timeLimitSec={config.timeLimitSec} />}
        {typing && (
          <TypingArea
            state={typing}
            disabled
            source={config.source}
            codeLanguage={codeLanguage}
            fontSize={profile.fontSize}
            caretStyle={profile.caretStyle}
            onChar={() => false}
            onBackspace={() => {}}
          />
        )}
        <p className="text-center text-sm text-muted">{t('common.loading')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {typing && (
        <RunHud
          typing={typing}
          live={status === 'running'}
          timeLimitSec={config.timeLimitSec}
          ghostSplits={ghost?.splits ?? null}
          dimmed={zenActive}
        />
      )}

      {(config.suddenDeath || ghost) && status !== 'invalidated' && (
        <div
          className={`flex flex-wrap items-center justify-center gap-2 text-xs transition-opacity duration-300 ${
            zenActive ? 'opacity-20 hover:opacity-100 focus-within:opacity-100' : ''
          }`}
        >
          {config.suddenDeath && (
            <span className="rounded-full border border-err/40 bg-err/10 px-3 py-0.5 font-semibold text-err">
              {t('run.suddenDeathBadge', { count: attempts })}
            </span>
          )}
          {ghost && (
            <span className="rounded-full border border-line bg-surface px-3 py-0.5 font-type text-muted">
              {t('run.ghostActive', { wpm: ghost.wpm.toFixed(1) })}
            </span>
          )}
        </div>
      )}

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
              codeLanguage={codeLanguage}
              fontSize={profile.fontSize}
              caretStyle={profile.caretStyle}
              ghostCursor={ghostCursor}
              flashCount={suddenDeathFlash}
              onChar={handleChar}
              onBackspace={backspace}
              onBackspaceWord={backspaceWord}
              onResume={resume}
              onRestartShortcut={allowRestart ? () => start(config, typing.text) : undefined}
            />
            <div
              className={`transition-opacity duration-300 ${
                zenActive ? 'opacity-20 hover:opacity-100 focus-within:opacity-100' : ''
              }`}
            >
              <RunControls
                allowRestart={allowRestart}
                stopLabel={ranked ? t('run.backToLeague') : undefined}
              />
            </div>
          </>
        )
      )}
    </div>
  );
}
