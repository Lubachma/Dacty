import type { CharStatus, TypingState } from './types';

const MAX_KEYSTROKE_DELTA_MS = 5000;

export function createRun(text: string): TypingState {
  if (text.length === 0) throw new Error('createRun: texte vide');
  return {
    text,
    statuses: Array<CharStatus>(text.length).fill('pending'),
    synthetic: Array<boolean>(text.length).fill(false),
    charTimes: Array<number | null>(text.length).fill(null),
    cursor: 0,
    errors: 0,
    backspaces: 0,
    keystrokes: 0,
    events: [],
    startedAt: null,
    finishedAt: null,
    pausedMs: 0,
    pauseStartedAt: null,
    pauses: [],
  };
}

function active(state: TypingState): boolean {
  return state.finishedAt === null && state.pauseStartedAt === null;
}

function pausedBetween(state: TypingState, from: number, to: number): number {
  let total = 0;
  for (const p of state.pauses) {
    const s = Math.max(from, p.start);
    const e = Math.min(to, p.end);
    if (e > s) total += e - s;
  }
  return total;
}

export function typeChar(state: TypingState, char: string, now: number, synthetic = false): TypingState {
  if (!active(state) || state.cursor >= state.text.length || char.length !== 1) return state;
  const expected = state.text[state.cursor];
  const correct = expected === char;
  const statuses = state.statuses.slice();
  statuses[state.cursor] = correct ? 'correct' : 'incorrect';
  const syntheticMask = state.synthetic.slice();
  syntheticMask[state.cursor] = synthetic;

  const startedAt = state.startedAt ?? now;
  const activeElapsed = Math.max(0, now - startedAt - state.pausedMs);
  const charTimes = state.charTimes.slice();
  charTimes[state.cursor] = correct ? activeElapsed : null;

  let nextEvents = state.events;
  if (!synthetic) {
    const prev = state.events[state.events.length - 1];
    const rawDelta = prev ? Math.max(0, now - prev.at - pausedBetween(state, prev.at, now)) : undefined;
    const deltaMs = rawDelta !== undefined ? Math.min(MAX_KEYSTROKE_DELTA_MS, rawDelta) : undefined;
    nextEvents = [
      ...state.events,
      deltaMs !== undefined
        ? { at: now, kind: 'char', correct, expected, deltaMs }
        : { at: now, kind: 'char', correct, expected },
    ];
  }

  // synthetic (auto-indentation): neither a keystroke nor an event, so it doesn't inflate
  // accuracy, WPM, or the timeline — the character is always the expected one
  const next: TypingState = {
    ...state,
    statuses,
    synthetic: syntheticMask,
    charTimes,
    cursor: state.cursor + 1,
    errors: correct || synthetic ? state.errors : state.errors + 1,
    keystrokes: synthetic ? state.keystrokes : state.keystrokes + 1,
    startedAt,
    events: nextEvents,
  };
  if (next.cursor === next.text.length && next.statuses.every((s) => s === 'correct')) {
    next.finishedAt = now;
  }
  return next;
}

export function pressBackspace(state: TypingState, now: number): TypingState {
  if (!active(state) || state.cursor === 0) return state;
  const statuses = state.statuses.slice();
  statuses[state.cursor - 1] = 'pending';
  const syntheticMask = state.synthetic.slice();
  syntheticMask[state.cursor - 1] = false;
  const charTimes = state.charTimes.slice();
  charTimes[state.cursor - 1] = null;
  return {
    ...state,
    statuses,
    synthetic: syntheticMask,
    charTimes,
    cursor: state.cursor - 1,
    backspaces: state.backspaces + 1,
    events: [...state.events, { at: now, kind: 'backspace', correct: true }],
  };
}

export function pressBackspaceWord(state: TypingState, now: number): TypingState {
  if (!active(state) || state.cursor === 0) return state;
  let pos = state.cursor;
  if (state.text[pos - 1] === '\n') {
    pos -= 1;
  } else {
    while (pos > 0 && state.text[pos - 1] === ' ') pos -= 1;
    while (pos > 0 && state.text[pos - 1] !== ' ' && state.text[pos - 1] !== '\n') pos -= 1;
  }
  const statuses = state.statuses.slice();
  const syntheticMask = state.synthetic.slice();
  const charTimes = state.charTimes.slice();
  for (let i = pos; i < state.cursor; i++) {
    statuses[i] = 'pending';
    syntheticMask[i] = false;
    charTimes[i] = null;
  }
  return {
    ...state,
    statuses,
    synthetic: syntheticMask,
    charTimes,
    cursor: pos,
    backspaces: state.backspaces + 1,
    events: [...state.events, { at: now, kind: 'backspace', correct: true }],
  };
}

export function pauseRun(state: TypingState, now: number): TypingState {
  if (state.finishedAt !== null || state.pauseStartedAt !== null || state.startedAt === null) {
    return state;
  }
  return { ...state, pauseStartedAt: now };
}

export function resumeRun(state: TypingState, now: number): TypingState {
  if (state.pauseStartedAt === null) return state;
  const end = Math.max(state.pauseStartedAt, now);
  return {
    ...state,
    pausedMs: state.pausedMs + (end - state.pauseStartedAt),
    pauses: [...state.pauses, { start: state.pauseStartedAt, end }],
    pauseStartedAt: null,
  };
}

/** Ends a timed sprint immediately at `now` (even if text isn't completely typed). */
export function finishNow(state: TypingState, now: number): TypingState {
  if (state.finishedAt !== null) return state;
  const resumed = state.pauseStartedAt !== null ? resumeRun(state, now) : state;
  return {
    ...resumed,
    startedAt: resumed.startedAt ?? now,
    finishedAt: now,
  };
}

export function isFinished(state: TypingState): boolean {
  return state.finishedAt !== null;
}

export function elapsedMs(state: TypingState, now: number): number {
  if (state.startedAt === null) return 0;
  const end = state.finishedAt ?? state.pauseStartedAt ?? now;
  return Math.max(0, end - state.startedAt - state.pausedMs);
}
