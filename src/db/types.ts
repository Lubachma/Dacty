import type { Language, TextOptions } from '@/texts/types';
import type { Tier } from '@/scoring/league';
import type { UiLanguage } from '@/i18n/types';

export type GameMode = 'free' | 'challenger' | 'daily';
export type FontSize = 'sm' | 'md' | 'lg';
export type CaretStyle = 'bar' | 'block' | 'underline';
export type SoundProfile = 'soft' | 'thock' | 'clicky';
export const KEYBOARD_LAYOUTS = ['azerty', 'qwerty', 'qwertz'] as const;
export type KeyboardLayout = (typeof KEYBOARD_LAYOUTS)[number];

export interface RunRecord {
  id?: number;
  date: number;
  mode: GameMode;
  language: Language;
  textId: string;
  options: TextOptions;
  durationMs: number;
  wpm: number;
  accuracy: number;
  points: number;
  errors: number;
  backspaces: number;
  /** number of characters in the typed text (or typed chars for timed sprints) */
  chars: number;
  noBackspace: boolean;
}

export interface Profile {
  id: 'default';
  pseudo: string;
  theme: 'dark' | 'light';
  sounds: boolean;
  soundProfile: SoundProfile;
  defaultLanguage: Language;
  /** interface language, independent of the texts' language */
  uiLanguage: UiLanguage;
  focusTimeoutSec: number;
  zenMode: boolean;
  fontSize: FontSize;
  caretStyle: CaretStyle;
  showGhost: boolean;
  keyboardLayout: KeyboardLayout;
  createdAt: number;
  lastActiveAt: number;
}

export interface AchievementUnlock {
  id: string;
  unlockedAt: number;
}

export interface TierChange {
  tier: Tier;
  at: number;
}

export interface ChallengerProgress {
  language: Language;
  bestByText: Record<string, number>;
  total: number;
  tier: Tier | null;
  tierHistory: TierChange[];
}

export interface GhostRecord {
  key: string;
  /** textId associated with this ghost (used to verify daily ghosts belong to today's text) */
  textId?: string;
  wpm: number;
  points?: number;
  durationMs: number;
  splits: number[];
  updatedAt: number;
}

export interface DailyRecord {
  key: string;
  day: string;
  language: Language;
  textId: string;
  bestWpm: number;
  bestAccuracy: number;
  attempts: number;
  completedAt: number;
}

export interface KeyStatRecord {
  key: string;
  hits: number;
  misses: number;
  totalMs: number;
  timed: number;
}
