export const PROSE_LANGUAGES = ['fr', 'en'] as const;
export const CODE_LANGUAGES = ['c', 'python', 'ts', 'rust', 'bash'] as const;
export const ALL_LANGUAGES = ['fr', 'en', 'c', 'python', 'ts', 'rust', 'bash'] as const;

export type ProseLanguage = (typeof PROSE_LANGUAGES)[number];
export type CodeLanguage = (typeof CODE_LANGUAGES)[number];
export type Language = (typeof ALL_LANGUAGES)[number];
export type TextLength = 'short' | 'medium' | 'long';

export function isCodeLanguage(language: Language): language is CodeLanguage {
  return (CODE_LANGUAGES as readonly string[]).includes(language);
}

export const LANGUAGE_LABELS: Record<Language, string> = {
  fr: 'Français',
  en: 'English',
  c: 'C',
  python: 'Python',
  ts: 'TypeScript',
  rust: 'Rust',
  bash: 'Bash',
};

export interface TextEntry {
  id: string;
  language: Language;
  length: TextLength;
  official: boolean;
  quote?: boolean;
  source?: string;
  text: string;
}

export interface TextOptions {
  punctuation: boolean;
  specialChars: boolean;
  digits: boolean;
  accents: boolean;
}
