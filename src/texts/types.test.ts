import { describe, expect, it } from 'vitest';
import { ALL_LANGUAGES, CODE_LANGUAGES, isCodeLanguage, LANGUAGE_LABELS } from './types';
import { languageSchema } from '@/db/schemas';

describe('types', () => {
  it('identifie les langages de code', () => {
    expect(CODE_LANGUAGES).toEqual(['c', 'python', 'ts', 'rust', 'bash']);
    for (const lang of CODE_LANGUAGES) expect(isCodeLanguage(lang)).toBe(true);
    expect(isCodeLanguage('fr')).toBe(false);
    expect(isCodeLanguage('en')).toBe(false);
  });

  it('a un label par langage', () => {
    expect(LANGUAGE_LABELS).toEqual({
      fr: 'Français',
      en: 'English',
      c: 'C',
      python: 'Python',
      ts: 'TypeScript',
      rust: 'Rust',
      bash: 'Bash',
    });
  });

  it('le schéma zod accepte les 7 langages', () => {
    for (const lang of ALL_LANGUAGES) {
      expect(languageSchema.safeParse(lang).success).toBe(true);
    }
    expect(languageSchema.safeParse('cobol').success).toBe(false);
  });
});
