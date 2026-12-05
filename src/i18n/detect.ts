import type { UiLanguage } from './types';
import type { KeyboardLayout } from '@/db/types';

/**
 * Default interface language: French if the browser is French-speaking,
 * English otherwise (international audience). Kept for environments without a browser.
 */
export function detectUiLanguage(): UiLanguage {
  if (typeof navigator === 'undefined' || typeof navigator.language !== 'string') return 'en';
  return navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

/**
 * Default physical keyboard layout for the weak-keys heatmap:
 * - Swiss locales (*-CH) and German-speaking locales (de*) -> QWERTZ
 * - Canadian French (fr-CA) -> QWERTY
 * - Other French locales (fr, fr-FR, fr-BE, ...) -> AZERTY
 * - Everything else -> QWERTY
 */
export function detectKeyboardLayout(): KeyboardLayout {
  if (typeof navigator === 'undefined' || typeof navigator.language !== 'string') return 'qwerty';
  const parts = navigator.language.toLowerCase().split(/[-_]/);
  const primary = parts[0];
  const region = parts.slice(1).find((p) => p.length === 2);
  if (region === 'ch' || primary === 'de') {
    return 'qwertz';
  }
  if (primary === 'fr') {
    return region === 'ca' ? 'qwerty' : 'azerty';
  }
  return 'qwerty';
}
