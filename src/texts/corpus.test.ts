import { describe, expect, it } from 'vitest';
import {
  buildTimedStream,
  CORPUS,
  getOfficialTexts,
  getTextById,
  getTexts,
  pickText,
  pickWeakKeysText,
  sanitizeCustomText,
} from './corpus';
import { ALL_OPTIONS_ON } from './normalize';
import { ALL_LANGUAGES, CODE_LANGUAGES } from './types';

describe('corpus', () => {
  it('contient 205 textes avec le champ language injecté', () => {
    expect(CORPUS).toHaveLength(205);
    expect(CORPUS.every((t) => ALL_LANGUAGES.includes(t.language))).toBe(true);
  });

  it('getTexts retourne les 30 textes libres de la langue', () => {
    expect(getTexts('fr')).toHaveLength(30);
    expect(getTexts('fr').every((t) => !t.official && t.language === 'fr')).toBe(true);
  });

  it('getTexts retourne 15 textes par langage de code', () => {
    for (const lang of CODE_LANGUAGES) {
      expect(getTexts(lang), lang).toHaveLength(15);
      expect(getTexts(lang).every((t) => !t.official && t.language === lang)).toBe(true);
    }
  });

  it('getOfficialTexts retourne les 10 officiels triés par id', () => {
    const official = getOfficialTexts('en');
    expect(official).toHaveLength(10);
    expect(official[0].id).toBe('en-101');
    expect(official[9].id).toBe('en-110');
  });

  it('getOfficialTexts retourne les 10 officiels par langage de code', () => {
    for (const lang of CODE_LANGUAGES) {
      const official = getOfficialTexts(lang);
      expect(official, lang).toHaveLength(10);
      expect(official[0].id).toBe(`${lang}-101`);
      expect(official[9].id).toBe(`${lang}-110`);
    }
  });

  it('getTextById trouve un texte et throw sinon', () => {
    expect(getTextById('fr-001').language).toBe('fr');
    expect(() => getTextById('xx-999')).toThrow('xx-999');
  });

  it('pickText respecte la catégorie demandée', () => {
    expect(pickText('fr', 'short').length).toBe('short');
    expect(pickText('en', 'long').length).toBe('long');
    expect(pickText('fr', 'quote').quote).toBe(true);
  });

  it('pickText fonctionne pour les langages de code', () => {
    for (const lang of CODE_LANGUAGES) {
      expect(pickText(lang, 'short').language).toBe(lang);
      expect(pickText(lang, 'long').length).toBe('long');
    }
  });

  it('pickText évite de retirer le même texte quand excludeId est fourni', () => {
    const first = pickText('fr', 'quote');
    for (let i = 0; i < 20; i++) {
      expect(pickText('fr', 'quote', first.id).id).not.toBe(first.id);
    }
  });

  it('buildTimedStream produit un flux suffisamment long pour un sprint', () => {
    const stream = buildTimedStream('en', ALL_OPTIONS_ON, 1200);
    expect(stream.length).toBeGreaterThanOrEqual(1200);
  });

  it('pickWeakKeysText privilégie un texte contenant les touches ciblées', () => {
    const { text } = pickWeakKeysText('fr', ['é', 'ç'], ALL_OPTIONS_ON);
    expect(text.toLowerCase()).toMatch(/[éç]/);
  });

  it('sanitizeCustomText nettoie guillemets courbes, NBSP, ZWSP, emojis et préserve l’indentation relative', () => {
    expect(sanitizeCustomText('« Cœur — été… » 🚀\r\n\tline  \x07')).toBe('" Coeur - été... "\n  line');
    expect(sanitizeCustomText('“Hello”\u00A0:\u200B ⌨️ world')).toBe('"Hello" :  world');
    expect(sanitizeCustomText('\n    if (ok) {\n      go();\n    }\n')).toBe('if (ok) {\n  go();\n}');
  });
});
