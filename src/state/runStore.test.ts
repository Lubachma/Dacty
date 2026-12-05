import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/db';
import { allRuns } from '@/db/runsRepo';
import { useRunStore } from './runStore';
import { ALL_OPTIONS_ON } from '@/texts/normalize';

const config = { mode: 'free' as const, language: 'fr' as const, textId: 'fr-001', options: ALL_OPTIONS_ON };

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  useRunStore.getState().reset();
});

describe('runStore', () => {
  it('démarre une run et avance à chaque frappe', () => {
    useRunStore.getState().start(config, 'ab');
    expect(useRunStore.getState().status).toBe('running');
    useRunStore.getState().key('a');
    expect(useRunStore.getState().typing?.cursor).toBe(1);
    useRunStore.getState().backspace();
    expect(useRunStore.getState().typing?.cursor).toBe(0);
  });

  it('termine la run, remplit le résultat et reste lisible via allRuns', async () => {
    useRunStore.getState().start(config, 'ab');
    useRunStore.getState().key('a');
    useRunStore.getState().key('b');
    expect(useRunStore.getState().status).toBe('finished');
    await vi.waitFor(() => expect(useRunStore.getState().result).not.toBeNull());
    expect(useRunStore.getState().result?.run.chars).toBe(2);
    expect(useRunStore.getState().result?.run.mode).toBe('free');
    expect(await allRuns()).toHaveLength(1);
  });

  it("ne met pas en pause avant la première frappe et gère backspaceWord", () => {
    useRunStore.getState().start(config, 'hello world');
    useRunStore.getState().pause();
    expect(useRunStore.getState().status).toBe('running');
    for (const ch of 'hello wo') useRunStore.getState().key(ch);
    useRunStore.getState().backspaceWord();
    expect(useRunStore.getState().typing?.cursor).toBe(6);
  });

  it('mode mort subite : une erreur remet immédiatement le curseur à 0 et incrémente attempts', () => {
    useRunStore.getState().start({ ...config, suddenDeath: true }, 'abc');
    useRunStore.getState().key('a');
    expect(useRunStore.getState().typing?.cursor).toBe(1);
    useRunStore.getState().key('z'); // wrong
    expect(useRunStore.getState().status).toBe('running');
    expect(useRunStore.getState().typing?.cursor).toBe(0);
    expect(useRunStore.getState().attempts).toBe(2);
    expect(useRunStore.getState().suddenDeathFlash).toBe(1);
  });

  it('finishTimed termine un sprint contre-la-montre avant la fin du texte', async () => {
    useRunStore.getState().start({ ...config, timeLimitSec: 15, textId: 'timed-15s' }, 'abcdef');
    useRunStore.getState().key('a');
    useRunStore.getState().key('b');
    useRunStore.getState().finishTimed();
    expect(useRunStore.getState().status).toBe('finished');
    await vi.waitFor(() => expect(useRunStore.getState().result).not.toBeNull());
    expect(useRunStore.getState().result?.run.chars).toBe(2);
  });

  it('ignore les frappes quand la run est en pause ou invalidée', () => {
    useRunStore.getState().start(config, 'ab');
    useRunStore.getState().key('a');
    useRunStore.getState().pause();
    useRunStore.getState().key('b');
    expect(useRunStore.getState().typing?.cursor).toBe(1);
    useRunStore.getState().resume();
    useRunStore.getState().invalidate();
    useRunStore.getState().key('b');
    expect(useRunStore.getState().status).toBe('invalidated');
  });

  it('auto-indente les espaces après un saut de ligne correct', () => {
    useRunStore.getState().start(config, 'a\n    b');
    useRunStore.getState().key('a');
    useRunStore.getState().key('\n');
    // the cursor auto-skipped the 4 indentation spaces
    expect(useRunStore.getState().typing?.cursor).toBe(6);
    expect(useRunStore.getState().typing?.statuses.slice(0, 6)).toEqual(
      ['correct', 'correct', 'correct', 'correct', 'correct', 'correct'],
    );
  });

  it("n'auto-indente pas après un saut de ligne incorrect", () => {
    useRunStore.getState().start(config, 'ab\n  c');
    useRunStore.getState().key('\n'); // expected: 'a' -> error, no indentation
    const typing = useRunStore.getState().typing;
    expect(typing?.statuses[0]).toBe('incorrect');
    expect(typing?.cursor).toBe(1);
    expect(typing?.statuses[1]).toBe('pending');
  });

  it("l'auto-indentation ne gonfle ni les frappes ni les événements", () => {
    useRunStore.getState().start(config, 'a\n    b');
    useRunStore.getState().key('a');
    useRunStore.getState().key('\n');
    const typing = useRunStore.getState().typing;
    // only real keystrokes ('a' and '\n') count toward accuracy and the timeline
    expect(typing?.keystrokes).toBe(2);
    expect(typing?.events).toHaveLength(2);
  });
});
