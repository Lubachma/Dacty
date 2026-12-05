import type { TypingState } from '@/engine/types';
import { elapsedMs } from '@/engine/typingEngine';
import { computeAccuracy, computeWpm, correctCharCount, wpmTimeline } from '@/engine/stats';
import { buildGhostSplits, ghostKey } from '@/engine/ghost';
import { extractKeyStats } from '@/engine/keyStats';
import { challengerPoints } from '@/scoring/points';
import type { Tier } from '@/scoring/league';
import type { ChallengerProgress, GameMode, RunRecord } from '@/db/types';
import { db } from '@/db/db';
import { personalBests, saveRun } from '@/db/runsRepo';
import { recordChallengerResult } from '@/db/challengerRepo';
import { saveGhostIfBetter } from '@/db/ghostRepo';
import { recordDailyResult } from '@/db/dailyRepo';
import { recordKeyStats } from '@/db/keyStatsRepo';
import { buildContext, unlockNew } from '@/achievements/check';
import type { AchievementDef } from '@/achievements/definitions';
import type { Language, TextOptions } from '@/texts/types';

export interface RunConfig {
  mode: GameMode;
  language: Language;
  textId: string;
  options: TextOptions;
  source?: string;
  /** Unranked custom text: results are shown without persisting stats, records, or achievements. */
  unranked?: boolean;
  /** Sudden death: any error immediately restarts the run from cursor 0. */
  suddenDeath?: boolean;
  /** Timed sprint duration in seconds (15 / 30 / 60). */
  timeLimitSec?: number;
  /** YYYY-MM-DD key when mode === 'daily'. */
  dailyDay?: string;
  /** Official text IDs passed by ChallengerPage so runFlow avoids statically bundling corpus.ts. */
  officialIds?: string[];
  /** Optional practice sub-mode metadata for accurate Replay & sharing. */
  practiceKind?: 'standard' | 'timed' | 'custom' | 'weak';
}

export type RecordKind = 'wpm' | 'accuracy' | 'longest';

export interface RunResult {
  run: RunRecord;
  timeline: number[];
  newAchievements: AchievementDef[];
  tierUp: Tier | null;
  progress: ChallengerProgress | null;
  newRecords: RecordKind[];
  unranked?: boolean;
}

export function buildRunRecord(state: TypingState, config: RunConfig, now: number): RunRecord {
  const rawDurationMs = elapsedMs(state, now);
  const durationMs = Math.round(rawDurationMs);
  const typedCorrect = correctCharCount(state);
  const wpm = computeWpm(typedCorrect, rawDurationMs);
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
    chars: config.timeLimitSec ? typedCorrect : state.text.length,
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
  const timeline = wpmTimeline(
    state.events,
    state.startedAt ?? now,
    state.finishedAt ?? now,
    1000,
    state.pauses,
  );

  // Custom unranked texts (or empty 0-char timed sprints) skip DB persistence, records, and achievements
  if (config.unranked || (config.timeLimitSec && run.chars === 0)) {
    return {
      run,
      timeline,
      newAchievements: [],
      tierUp: null,
      progress: null,
      newRecords: [],
      unranked: true,
    };
  }

  const { durationMs, wpm, accuracy, points } = run;
  const splits = config.timeLimitSec ? null : buildGhostSplits(state);
  const keyDeltas = extractKeyStats(state.events);

  // Resolve official IDs outside the Dexie transaction (lazy import keeps corpus out of the entry chunk)
  let officialIds = config.officialIds;
  if (config.mode === 'challenger' && !officialIds) {
    const { getOfficialTexts } = await import('@/texts/corpus');
    officialIds = getOfficialTexts(config.language).map((t) => t.id);
  }

  // a single rw transaction across all affected tables: persisted together or not at all
  return db.transaction(
    'rw',
    [db.runs, db.challenger, db.achievements, db.ghosts, db.daily, db.keyStats],
    async () => {
      const bests = await personalBests();
      const newRecords: RecordKind[] = [];
      if (bests.bestWpm === null) {
        if (wpm > 0) newRecords.push('wpm');
        if (run.chars > 0) newRecords.push('longest');
        if (durationMs >= 10_000 && run.chars >= 20) newRecords.push('accuracy');
      } else {
        if (wpm > bests.bestWpm.wpm) newRecords.push('wpm');
        if (durationMs >= 10_000 && run.chars >= 20 && accuracy > (bests.bestAccuracy?.accuracy ?? 0)) {
          newRecords.push('accuracy');
        }
        if (run.chars > (bests.longestRun?.chars ?? 0)) newRecords.push('longest');
      }

      const id = await saveRun(run);
      run.id = id;

      let tierUp: Tier | null = null;
      let progress: ChallengerProgress | null = null;
      if (config.mode === 'challenger' && officialIds) {
        const r = await recordChallengerResult(config.language, config.textId, points, now, officialIds);
        tierUp = r.tierUp;
        progress = r.progress;
      }

      if (config.mode === 'daily' && config.dailyDay) {
        await recordDailyResult(config.dailyDay, config.language, config.textId, wpm, accuracy, now);
      }

      if (splits && splits.length === state.text.length) {
        await saveGhostIfBetter(
          {
            key: ghostKey(config.mode, config.language, config.textId, config.options),
            textId: config.textId,
            wpm,
            points,
            durationMs,
            splits,
            updatedAt: now,
          },
          config.mode,
        );
      }

      await recordKeyStats(keyDeltas);

      const ctx = await buildContext(run, now, { suddenDeath: config.suddenDeath });
      const newAchievements = await unlockNew(ctx);

      return { run, timeline, newAchievements, tierUp, progress, newRecords };
    },
  );
}
