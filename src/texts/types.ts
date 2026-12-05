export type Language = 'fr' | 'en' | 'c' | 'python' | 'ts' | 'rust' | 'bash';
export type ProseLanguage = 'fr' | 'en';
export type TextLength = 'short' | 'medium' | 'long';

export const PROSE_LANGUAGES: readonly ProseLanguage[] = ['fr', 'en'];
export const CODE_LANGUAGES: readonly Language[] = ['c', 'python', 'ts', 'rust', 'bash'];
export const ALL_LANGUAGES: readonly Language[] = ['fr', 'en', 'c', 'python', 'ts', 'rust', 'bash'];

export function isCodeLanguage(language: Language): boolean {
  return CODE_LANGUAGES.includes(language);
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
