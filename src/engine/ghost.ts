import type { TypingState } from './types';
import type { GameMode } from '@/db/types';
import type { Language, TextOptions } from '@/texts/types';

function optionsBitmask(options?: TextOptions): string {
  if (!options) return '1111';
  return [
    options.punctuation ? '1' : '0',
    options.specialChars ? '1' : '0',
    options.digits ? '1' : '0',
    options.accents ? '1' : '0',
  ].join('');
}

/**
 * Unique PB ghost storage key:
 * - Daily: single rolling slot per language (`daily:${language}`), preventing unbounded growth
 * - Challenger: per official text (`challenger:${language}:${textId}`)
 * - Free: includes normalized TextOptions bitmask so easier toggles don't overwrite full-option PBs
 */
export function ghostKey(
  mode: GameMode,
  language: Language,
  textId: string,
  options?: TextOptions,
): string {
  if (mode === 'daily') return `daily:${language}`;
  if (mode === 'challenger') return `challenger:${language}:${textId}`;
  return `free:${language}:${textId}:${optionsBitmask(options)}`;
}

/**
 * Extracts monotonic active elapsed timestamps (in ms) for every character index
 * of a fully completed run. Returns null if the run is incomplete.
 */
export function buildGhostSplits(state: TypingState): number[] | null {
  if (
    state.finishedAt === null ||
    state.startedAt === null ||
    state.cursor !== state.text.length ||
    !state.statuses.every((s) => s === 'correct')
  ) {
    return null;
  }
  const splits: number[] = new Array(state.text.length);
  let last = 0;
  for (let i = 0; i < state.text.length; i++) {
    const raw = state.charTimes[i];
    const t = raw !== null ? Math.max(last, Math.round(raw)) : last;
    splits[i] = t;
    last = t;
  }
  return splits;
}

/**
 * Returns the cursor index (0..splits.length) the PB ghost had reached at `activeElapsedMs`.
 * Uses binary search so calling it on every HUD tick is O(log n).
 */
export function ghostCursorAt(splits: readonly number[], activeElapsedMs: number): number {
  if (splits.length === 0 || activeElapsedMs <= 0) return 0;
  let lo = 0;
  let hi = splits.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (splits[mid] <= activeElapsedMs) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * LiveSplit-style pace delta in ms: negative = ahead of PB, positive = behind PB.
 * Uses the user's actual completion time at the last correct character unless live elapsed
 * time has already passed the PB's timestamp for the next character (prevents false red flashes
 * between keystrokes while still ahead of PB).
 */
export function ghostDeltaMs(
  splits: readonly number[],
  completedCorrectChars: number,
  activeElapsedMs: number,
  lastCharTimeMs?: number | null,
): number | null {
  if (completedCorrectChars <= 0 || splits.length === 0) return null;
  const idx = Math.min(completedCorrectChars - 1, splits.length - 1);
  if (lastCharTimeMs !== undefined && lastCharTimeMs !== null) {
    const nextIdx = Math.min(completedCorrectChars, splits.length - 1);
    if (activeElapsedMs > splits[nextIdx]) {
      return Math.round(activeElapsedMs - splits[nextIdx]);
    }
    return Math.round(lastCharTimeMs - splits[idx]);
  }
  return Math.round(activeElapsedMs - splits[idx]);
}
