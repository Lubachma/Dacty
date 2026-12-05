import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from './db';

describe('schéma dexie', () => {
  it('est en version 3 avec les tables et index attendus', () => {
    expect(db.verno).toBe(3);
    const indexes = db.runs.schema.indexes.map((i) => i.name);
    expect(indexes).toEqual(expect.arrayContaining(['wpm', 'accuracy', 'chars']));
    expect(db.tables.map((t) => t.name)).toEqual(
      expect.arrayContaining(['profile', 'runs', 'achievements', 'challenger', 'ghosts', 'daily', 'keyStats']),
    );
  });
});
