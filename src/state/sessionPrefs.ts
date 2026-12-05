import { z } from 'zod';
import { CODE_LANGUAGES, PROSE_LANGUAGES } from '@/texts/types';

const PLAY_PREFS_KEY = 'dacty:playPrefs';
const DEV_PREFS_KEY = 'dacty:devPrefs';

const playPrefsSchema = z.object({
  tab: z.enum(['standard', 'timed', 'weak']).optional(),
  language: z.enum(PROSE_LANGUAGES).optional(),
  length: z.enum(['short', 'medium', 'long', 'quote']).optional(),
  durationSec: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional(),
  suddenDeath: z.boolean().optional(),
  options: z
    .object({
      punctuation: z.boolean(),
      specialChars: z.boolean(),
      digits: z.boolean(),
      accents: z.boolean(),
    })
    .optional(),
});

const devPrefsSchema = z.object({
  language: z.enum(CODE_LANGUAGES).optional(),
  length: z.enum(['short', 'medium', 'long']).optional(),
  suddenDeath: z.boolean().optional(),
});

export type PlayPrefs = z.infer<typeof playPrefsSchema>;
export type DevPrefs = z.infer<typeof devPrefsSchema>;

function readJson<T>(key: string, schema: z.ZodType<T>): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private browsing / quota exceeded
  }
}

export const loadPlayPrefs = (): PlayPrefs | null => readJson(PLAY_PREFS_KEY, playPrefsSchema);
export const savePlayPrefs = (prefs: PlayPrefs): void => writeJson(PLAY_PREFS_KEY, prefs);
export const loadDevPrefs = (): DevPrefs | null => readJson(DEV_PREFS_KEY, devPrefsSchema);
export const saveDevPrefs = (prefs: DevPrefs): void => writeJson(DEV_PREFS_KEY, prefs);
