import Dexie, { type EntityTable } from 'dexie';
import type {
  AchievementUnlock,
  ChallengerProgress,
  DailyRecord,
  GhostRecord,
  KeyStatRecord,
  Profile,
  RunRecord,
} from './types';

export class DactyDB extends Dexie {
  profile!: EntityTable<Profile, 'id'>;
  runs!: EntityTable<RunRecord, 'id'>;
  achievements!: EntityTable<AchievementUnlock, 'id'>;
  challenger!: EntityTable<ChallengerProgress, 'language'>;
  ghosts!: EntityTable<GhostRecord, 'key'>;
  daily!: EntityTable<DailyRecord, 'key'>;
  keyStats!: EntityTable<KeyStatRecord, 'key'>;

  constructor() {
    super('dacty');
    this.version(1).stores({
      profile: 'id',
      runs: '++id, date, mode, language, textId, [mode+language+textId], wpm',
      achievements: 'id, unlockedAt',
      challenger: 'language',
    });
    // v2: read index for personalBests — additive, no data migration
    this.version(2).stores({
      runs: '++id, date, mode, language, textId, [mode+language+textId], wpm, accuracy, chars',
    });
    // v3: PB ghosts, daily challenge progress, and per-key heatmap stats — additive
    this.version(3).stores({
      ghosts: 'key',
      daily: 'key, day, language',
      keyStats: 'key',
    });
  }
}

export const db = new DactyDB();
