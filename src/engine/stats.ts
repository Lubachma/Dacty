import type { KeystrokeEvent, PauseInterval, TypingState } from './types';
import { elapsedMs } from './typingEngine';

export function computeWpm(correctChars: number, ms: number): number {
  if (ms <= 0) return 0;
  return correctChars / 5 / (ms / 60_000);
}

export function computeAccuracy(keystrokes: number, errors: number): number {
  if (keystrokes === 0) return 1;
  return Math.max(0, (keystrokes - errors) / keystrokes);
}

export function correctCharCount(state: TypingState): number {
  let count = 0;
  for (let i = 0; i < state.statuses.length; i++) {
    if (state.statuses[i] === 'correct' && !state.synthetic[i]) count += 1;
  }
  return count;
}

export function liveWpm(state: TypingState, now: number): number {
  return computeWpm(correctCharCount(state), elapsedMs(state, now));
}

function pausedBefore(at: number, startedAt: number, pauses: PauseInterval[]): number {
  let total = 0;
  for (const p of pauses) {
    const s = Math.max(startedAt, p.start);
    const e = Math.min(at, p.end);
    if (e > s) total += e - s;
  }
  return total;
}

export function wpmTimeline(
  events: KeystrokeEvent[],
  startedAt: number,
  endedAt: number,
  bucketMs = 1000,
  pauses: PauseInterval[] = [],
): number[] {
  const activeDuration = endedAt - startedAt - pausedBefore(endedAt, startedAt, pauses);
  if (activeDuration <= 0) return [];
  const buckets = Math.ceil(activeDuration / bucketMs);
  const correctPerBucket = Array<number>(buckets).fill(0);
  for (const e of events) {
    if (e.kind !== 'char' || !e.correct) continue;
    const activeAt = e.at - startedAt - pausedBefore(e.at, startedAt, pauses);
    const idx = Math.min(buckets - 1, Math.floor(activeAt / bucketMs));
    if (idx >= 0) correctPerBucket[idx] += 1;
  }
  return correctPerBucket.map((n) => n / 5 / (bucketMs / 60_000));
}
