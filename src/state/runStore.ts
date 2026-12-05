import { create } from 'zustand';
import {
  createRun, elapsedMs, finishNow, isFinished, pauseRun, pressBackspace, pressBackspaceWord, resumeRun, typeChar,
} from '@/engine/typingEngine';
import { nowMs } from '@/engine/clock';
import { wpmTimeline } from '@/engine/stats';
import type { TypingState } from '@/engine/types';
import { buildRunRecord, completeRun, type RunConfig, type RunResult } from '@/game/runFlow';
import { translate } from '@/i18n/translate';
import { useSettings } from './settingsStore';
import { useToasts } from './toastStore';

// incremented on every start/reset/invalidate: invalidates any completeRun still in flight
let runGeneration = 0;

export type RunStatus = 'idle' | 'running' | 'paused' | 'finished' | 'invalidated';

interface RunStore {
  runId: number;
  attempts: number;
  suddenDeathFlash: number;
  status: RunStatus;
  config: RunConfig | null;
  typing: TypingState | null;
  result: RunResult | null;
  start(config: RunConfig, text: string): void;
  /** Processes a typed character; returns true if Sudden Death reset the attempt. */
  key(char: string): boolean;
  backspace(): void;
  backspaceWord(): void;
  finishTimed(): void;
  pause(): void;
  resume(): void;
  invalidate(): void;
  reset(): void;
}

function finalizeRun(
  next: TypingState,
  config: RunConfig,
  set: (partial: Partial<RunStore>) => void,
): void {
  set({ typing: next, status: 'finished' });
  // a start/reset during completeRun makes this result stale: ignore it
  const generation = runGeneration;
  void completeRun(next, config, Date.now())
    .then((result) => {
      if (runGeneration !== generation) return;
      set({ result });
    })
    .catch(() => {
      if (runGeneration !== generation) return;
      // IndexedDB unavailable (private browsing): results are shown, nothing is persisted
      const now = Date.now();
      set({
        result: {
          run: buildRunRecord(next, config, now),
          timeline: wpmTimeline(
            next.events,
            next.startedAt ?? now,
            next.finishedAt ?? now,
            1000,
            next.pauses,
          ),
          newAchievements: [],
          tierUp: null,
          progress: null,
          newRecords: [],
          unranked: config.unranked,
        },
      });
      if (!config.unranked) {
        const uiLanguage = useSettings.getState().profile.uiLanguage;
        useToasts.getState().push({
          title: translate(uiLanguage, 'run.saveError.title'),
          description: translate(uiLanguage, 'run.saveError.description'),
          kind: 'info',
        });
      }
    });
}

export const useRunStore = create<RunStore>((set, get) => ({
  runId: 0,
  attempts: 1,
  suddenDeathFlash: 0,
  status: 'idle',
  config: null,
  typing: null,
  result: null,

  start(config, text) {
    runGeneration += 1;
    set({
      runId: runGeneration,
      attempts: 1,
      suddenDeathFlash: 0,
      config,
      typing: createRun(text),
      result: null,
      status: 'running',
    });
  },

  key(char) {
    const { typing, config, status, attempts, suddenDeathFlash } = get();
    if (!typing || !config || status !== 'running') return false;

    const now = nowMs();

    // Prevent overtime keystrokes on timed sprints if the deadline has already passed
    if (
      config.timeLimitSec &&
      typing.startedAt !== null &&
      elapsedMs(typing, now) >= config.timeLimitSec * 1000
    ) {
      get().finishTimed();
      return true;
    }

    // Sudden death: any wrong character immediately resets the run on the same text
    if (
      config.suddenDeath &&
      typing.cursor < typing.text.length &&
      char.length === 1 &&
      typing.text[typing.cursor] !== char
    ) {
      set({
        typing: createRun(typing.text),
        attempts: attempts + 1,
        suddenDeathFlash: suddenDeathFlash + 1,
      });
      return true;
    }

    let next = typeChar(typing, char, now);
    if (next === typing) return false;
    // auto-indentation: after a correct newline, types the expected spaces
    // (synthetic keystrokes: count toward neither keystrokes, WPM, nor the timeline)
    if (char === '\n' && next.statuses[next.cursor - 1] === 'correct') {
      while (next.text[next.cursor] === ' ' && !isFinished(next)) {
        next = typeChar(next, ' ', now, true);
      }
    }
    if (isFinished(next)) {
      finalizeRun(next, config, set);
    } else {
      set({ typing: next });
    }
    return false;
  },

  finishTimed() {
    const { typing, config, status } = get();
    if (!typing || !config || !config.timeLimitSec || status !== 'running') return;
    if (typing.startedAt === null) return;
    // Clamp to the exact monotonic deadline so 15s sprints finish at 15.0s without a trailing 0-WPM bucket
    const deadline = typing.startedAt + typing.pausedMs + config.timeLimitSec * 1000;
    const endTs = Math.min(nowMs(), deadline);
    const next = finishNow(typing, endTs);
    finalizeRun(next, config, set);
  },

  backspace() {
    const { typing, status } = get();
    if (!typing || status !== 'running') return;
    const next = pressBackspace(typing, nowMs());
    if (next !== typing) set({ typing: next });
  },

  backspaceWord() {
    const { typing, status } = get();
    if (!typing || status !== 'running') return;
    const next = pressBackspaceWord(typing, nowMs());
    if (next !== typing) set({ typing: next });
  },

  pause() {
    const { typing, status } = get();
    // don't pause a run whose clock hasn't started yet
    if (!typing || status !== 'running' || typing.startedAt === null) return;
    set({ typing: pauseRun(typing, nowMs()), status: 'paused' });
  },

  resume() {
    const { typing, status } = get();
    if (!typing || status !== 'paused') return;
    set({ typing: resumeRun(typing, nowMs()), status: 'running' });
  },

  invalidate() {
    runGeneration += 1;
    set({ status: 'invalidated', typing: null, result: null });
  },

  reset() {
    runGeneration += 1;
    set({
      status: 'idle',
      config: null,
      typing: null,
      result: null,
      attempts: 1,
      suddenDeathFlash: 0,
    });
  },
}));
