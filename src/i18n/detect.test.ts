import { afterEach, describe, expect, it } from 'vitest';
import { detectKeyboardLayout, detectUiLanguage } from './detect';

const original = navigator.language;

function stub(lang: string): void {
  Object.defineProperty(navigator, 'language', { value: lang, configurable: true });
}

afterEach(() => stub(original));

describe('detectUiLanguage', () => {
  it('détecte le français', () => {
    stub('fr-FR');
    expect(detectUiLanguage()).toBe('fr');
  });

  it('détecte toute variante francophone', () => {
    stub('fr-CA');
    expect(detectUiLanguage()).toBe('fr');
  });

  it("retourne l'anglais pour l'anglais", () => {
    stub('en-US');
    expect(detectUiLanguage()).toBe('en');
  });

  it("retourne l'anglais pour toute autre langue", () => {
    stub('de-DE');
    expect(detectUiLanguage()).toBe('en');
  });
});

describe('detectKeyboardLayout', () => {
  it('détecte QWERTZ pour les locales suisses (fr-CH, de-CH, it-CH) et germanophones', () => {
    for (const locale of ['fr-CH', 'de-CH', 'it-CH', 'de-DE', 'de-AT']) {
      stub(locale);
      expect(detectKeyboardLayout()).toBe('qwertz');
    }
  });

  it('détecte AZERTY pour la France et la Belgique', () => {
    for (const locale of ['fr', 'fr-FR', 'fr-BE']) {
      stub(locale);
      expect(detectKeyboardLayout()).toBe('azerty');
    }
  });

  it('détecte QWERTY pour fr-CA et les autres locales', () => {
    for (const locale of ['fr-CA', 'en-US', 'en-GB']) {
      stub(locale);
      expect(detectKeyboardLayout()).toBe('qwerty');
    }
  });
});
