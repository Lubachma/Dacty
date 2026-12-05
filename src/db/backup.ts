import { z } from 'zod';
import { db } from './db';
import {
  challengerProgressSchema,
  dailyRecordSchema,
  ghostRecordSchema,
  keyStatRecordSchema,
  profileSchema,
  runRecordSchema,
  timestampSchema,
} from './schemas';
import { allRuns } from './runsRepo';
import { getProfile } from './profileRepo';
import { allDailyRecords } from './dailyRepo';
import { getAllKeyStats } from './keyStatsRepo';

const achievementUnlockSchema = z.object({
  id: z.string().min(1).max(64),
  unlockedAt: timestampSchema,
});

export const backupSchema = z.object({
  version: z.literal(1),
  exportedAt: timestampSchema,
  profile: profileSchema,
  runs: z.array(runRecordSchema).max(50_000),
  achievements: z.array(achievementUnlockSchema).max(500),
  challenger: z.array(challengerProgressSchema).max(50),
  ghosts: z.array(ghostRecordSchema).max(2_000).default([]),
  daily: z.array(dailyRecordSchema).max(10_000).default([]),
  keyStats: z.array(keyStatRecordSchema).max(1_000).default([]),
});

export type BackupPayload = z.infer<typeof backupSchema>;

export async function exportBackup(): Promise<BackupPayload> {
  return db.transaction(
    'r',
    [db.profile, db.runs, db.achievements, db.challenger, db.ghosts, db.daily, db.keyStats],
    async () => {
      const [profile, runs, achievements, challengerRaw, ghostsRaw, daily, keyStats] = await Promise.all([
        getProfile(),
        allRuns(),
        db.achievements.toArray(),
        db.challenger.toArray(),
        db.ghosts.toArray(),
        allDailyRecords(),
        getAllKeyStats(),
      ]);
      const challenger = challengerRaw.flatMap((row) => {
        const parsed = challengerProgressSchema.safeParse(row);
        return parsed.success ? [parsed.data] : [];
      });
      const ghosts = ghostsRaw.flatMap((row) => {
        const parsed = ghostRecordSchema.safeParse(row);
        return parsed.success ? [parsed.data] : [];
      });
      return {
        version: 1,
        exportedAt: Date.now(),
        profile,
        runs,
        achievements: achievements.filter((a) => achievementUnlockSchema.safeParse(a).success),
        challenger,
        ghosts,
        daily,
        keyStats,
      };
    },
  );
}

export async function importBackup(raw: unknown): Promise<BackupPayload> {
  const parsed = backupSchema.parse(raw);
  await db.transaction(
    'rw',
    [db.profile, db.runs, db.achievements, db.challenger, db.ghosts, db.daily, db.keyStats],
    async () => {
      await Promise.all([
        db.profile.clear(),
        db.runs.clear(),
        db.achievements.clear(),
        db.challenger.clear(),
        db.ghosts.clear(),
        db.daily.clear(),
        db.keyStats.clear(),
      ]);
      await db.profile.put(parsed.profile);
      if (parsed.runs.length > 0) {
        await db.runs.bulkAdd(parsed.runs.map(({ id: _id, ...rest }) => rest));
      }
      if (parsed.achievements.length > 0) {
        await db.achievements.bulkPut(parsed.achievements);
      }
      if (parsed.challenger.length > 0) {
        await db.challenger.bulkPut(parsed.challenger);
      }
      if (parsed.ghosts.length > 0) {
        await db.ghosts.bulkPut(parsed.ghosts);
      }
      if (parsed.daily.length > 0) {
        await db.daily.bulkPut(parsed.daily);
      }
      if (parsed.keyStats.length > 0) {
        await db.keyStats.bulkPut(parsed.keyStats);
      }
    },
  );
  return parsed;
}
