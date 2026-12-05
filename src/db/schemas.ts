import { z } from 'zod';
import { detectKeyboardLayout, detectUiLanguage } from '@/i18n/detect';
import { KEYBOARD_LAYOUTS } from './types';

// Maximum safe JS Date range (±8.64e15 ms): guarantees Intl.DateTimeFormat never throws RangeError
const MAX_DATE_MS = 8_640_000_000_000_000;
export const timestampSchema = z.number().int().min(1).max(MAX_DATE_MS);

export const languageSchema = z.enum(['fr', 'en', 'c', 'python', 'ts', 'rust', 'bash']);
const tierSchema = z.enum(['bronze', 'argent', 'or', 'platine', 'diamant', 'challenger']);

export const profileSchema = z.object({
  id: z.literal('default'),
  pseudo: z.string().min(1).max(30),
  theme: z.enum(['dark', 'light']),
  sounds: z.boolean(),
  soundProfile: z.enum(['soft', 'thock', 'clicky']).default('soft'),
  defaultLanguage: languageSchema,
  // legacy profiles without the field: language detected from the browser (dynamic zod v3 default)
  uiLanguage: z.enum(['fr', 'en']).default(() => detectUiLanguage()),
  focusTimeoutSec: z.number().min(1).max(60),
  zenMode: z.boolean().default(false),
  fontSize: z.enum(['sm', 'md', 'lg']).default('md'),
  caretStyle: z.enum(['bar', 'block', 'underline']).default('bar'),
  showGhost: z.boolean().default(true),
  keyboardLayout: z.enum(KEYBOARD_LAYOUTS).default(() => detectKeyboardLayout()),
  createdAt: z.number().int().min(0).max(MAX_DATE_MS),
  lastActiveAt: z.number().int().min(0).max(MAX_DATE_MS),
});

export const challengerProgressSchema = z.object({
  language: languageSchema,
  bestByText: z.record(z.string().min(1).max(64), z.number().finite().min(0)),
  total: z.number().finite().min(0),
  tier: tierSchema.nullable(),
  tierHistory: z.array(z.object({ tier: tierSchema, at: timestampSchema })).max(20),
});

export const textOptionsSchema = z.object({
  punctuation: z.boolean(),
  specialChars: z.boolean(),
  digits: z.boolean(),
  accents: z.boolean(),
});

// exact mirror of RunRecord: any row that doesn't satisfy this schema is
// considered corrupted and dropped on read (see runsRepo.parseRuns)
export const runRecordSchema = z.object({
  id: z.number().int().min(1).optional(),
  date: timestampSchema,
  mode: z.enum(['free', 'challenger', 'daily']),
  language: languageSchema,
  textId: z.string().min(1).max(100),
  options: textOptionsSchema,
  durationMs: z.number().finite().min(0),
  wpm: z.number().finite().min(0),
  accuracy: z.number().finite().min(0).max(1), // fraction, not a percentage
  points: z.number().finite().min(0),
  errors: z.number().int().min(0),
  backspaces: z.number().int().min(0),
  chars: z.number().int().min(0),
  noBackspace: z.boolean(),
});

function isMonotonic(arr: number[]): boolean {
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] < arr[i - 1]) return false;
  }
  return true;
}

export const ghostRecordSchema = z.object({
  key: z.string().min(1).max(160),
  textId: z.string().min(1).max(100).optional(),
  wpm: z.number().finite().min(0),
  points: z.number().finite().min(0).optional(),
  durationMs: z.number().finite().min(0),
  splits: z.array(z.number().finite().min(0)).max(10_000).refine(isMonotonic, 'splits must be monotonic'),
  updatedAt: timestampSchema,
});

function isValidIsoDay(day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

export const dailyRecordSchema = z
  .object({
    key: z.string().min(1).max(64),
    day: z.string().refine(isValidIsoDay, 'invalid calendar day'),
    language: languageSchema,
    textId: z.string().min(1).max(100),
    bestWpm: z.number().finite().min(0),
    bestAccuracy: z.number().finite().min(0).max(1),
    attempts: z.number().int().min(1),
    completedAt: timestampSchema,
  })
  .refine((r) => r.key === `${r.day}:${r.language}`, 'daily key must match day:language');

export const keyStatRecordSchema = z.object({
  key: z.string().min(1).max(4),
  hits: z.number().int().min(0),
  misses: z.number().int().min(0),
  totalMs: z.number().finite().min(0),
  timed: z.number().int().min(0),
});
