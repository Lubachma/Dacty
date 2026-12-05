import { z } from 'zod';
import { db } from './db';
import { challengerProgressSchema, profileSchema, runRecordSchema } from './schemas';
import { allRuns } from './runsRepo';
import { getProfile } from './profileRepo';

const achievementUnlockSchema = z.object({
  id: z.string().min(1),
  unlockedAt: z.number().int().positive(),
});

export const backupSchema = z.object({
  version: z.literal(1),
  exportedAt: z.number().int().positive(),
  profile: profileSchema,
  runs: z.array(runRecordSchema),
  achievements: z.array(achievementUnlockSchema),
  challenger: z.array(challengerProgressSchema),
});

export type BackupPayload = z.infer<typeof backupSchema>;

export async function exportBackup(): Promise<BackupPayload> {
  const [profile, runs, achievements, challengerRaw] = await Promise.all([
    getProfile(),
    allRuns(),
    db.achievements.toArray(),
    db.challenger.toArray(),
  ]);
  const challenger = challengerRaw.flatMap((row) => {
    const parsed = challengerProgressSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
  return {
    version: 1,
    exportedAt: Date.now(),
    profile,
    runs,
    achievements: achievements.filter((a) => achievementUnlockSchema.safeParse(a).success),
    challenger,
  };
}

export async function importBackup(raw: unknown): Promise<BackupPayload> {
  const parsed = backupSchema.parse(raw);
  await db.transaction('rw', [db.profile, db.runs, db.achievements, db.challenger], async () => {
    await Promise.all([
      db.profile.clear(),
      db.runs.clear(),
      db.achievements.clear(),
      db.challenger.clear(),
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
  });
  return parsed;
}
