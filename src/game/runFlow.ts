import type { TypingState } from '@/engine/types';
import { elapsedMs } from '@/engine/typingEngine';
import { computeAccuracy, computeWpm, correctCharCount, wpmTimeline } from '@/engine/stats';
import { challengerPoints } from '@/scoring/points';
import type { Tier } from '@/scoring/league';
import type { ChallengerProgress, GameMode, RunRecord } from '@/db/types';
import { db } from '@/db/db';
import { personalBests, saveRun } from '@/db/runsRepo';
import { recordChallengerResult } from '@/db/challengerRepo';
import { getOfficialTexts } from '@/texts/corpus';
import { buildContext, unlockNew } from '@/achievements/check';
import type { AchievementDef } from '@/achievements/definitions';
import type { Language, TextOptions } from '@/texts/types';

export interface RunConfig {
  mode: GameMode;
  language: Language;
  textId: string;
  options: TextOptions;
  source?: string;
}

export type RecordKind = 'wpm' | 'accuracy' | 'longest';

export interface RunResult {
  run: RunRecord;
  timeline: number[];
  newAchievements: AchievementDef[];
  tierUp: Tier | null;
  progress: ChallengerProgress | null;
  newRecords: RecordKind[];
}

export function buildRunRecord(state: TypingState, config: RunConfig, now: number): RunRecord {
  const rawDurationMs = elapsedMs(state, now);
  const durationMs = Math.round(rawDurationMs);
  const wpm = computeWpm(correctCharCount(state), rawDurationMs);
  const accuracy = computeAccuracy(state.keystrokes, state.errors);
  return {
    date: now,
    mode: config.mode,
    language: config.language,
    textId: config.textId,
    options: config.options,
    durationMs,
    wpm,
    accuracy,
    points: challengerPoints(wpm, accuracy, config.options),
    errors: state.errors,
    backspaces: state.backspaces,
    chars: state.text.length,
    noBackspace: state.backspaces === 0,
  };
}

/**
 * `now` is the WALL-CLOCK time (Date.now): it timestamps the record (streaks, daily stats).
 * Duration comes from engine timestamps (monotonic clock, see @/engine/clock) via
 * `finishedAt` — always set on a finished run: the `?? now` fallback in `elapsedMs`
 * and in `wpmTimeline` is never actually needed on this path.
 */
export async function completeRun(state: TypingState, config: RunConfig, now: number): Promise<RunResult> {
  const run = buildRunRecord(state, config, now);
  const { durationMs, wpm, accuracy, points } = run;

  // a single rw transaction across the 3 tables: run, challenger progress, and achievements
  // are persisted together or not at all — never a partial state if a step fails
  return db.transaction('rw', [db.runs, db.challenger, db.achievements], async () => {
    const bests = await personalBests();
    const newRecords: RecordKind[] = [];
    if (bests.bestWpm === null) {
      newRecords.push('wpm', 'longest');
      if (durationMs >= 10_000) newRecords.push('accuracy');
    } else {
      if (wpm > bests.bestWpm.wpm) newRecords.push('wpm');
      if (durationMs >= 10_000 && accuracy > (bests.bestAccuracy?.accuracy ?? 0)) {
        newRecords.push('accuracy');
      }
      if (state.text.length > (bests.longestRun?.chars ?? 0)) newRecords.push('longest');
    }

    const id = await saveRun(run);
    run.id = id;

    let tierUp: Tier | null = null;
    let progress: ChallengerProgress | null = null;
    if (config.mode === 'challenger') {
      const officialIds = getOfficialTexts(config.language).map((t) => t.id);
      const r = await recordChallengerResult(config.language, config.textId, points, now, officialIds);
      tierUp = r.tierUp;
      progress = r.progress;
    }

    const ctx = await buildContext(run, now);
    const newAchievements = await unlockNew(ctx);

    const timeline = wpmTimeline(
      state.events,
      state.startedAt ?? now,
      state.finishedAt ?? now,
      1000,
      state.pauses,
    );

    return { run, timeline, newAchievements, tierUp, progress, newRecords };
  });
}
