import frData from './fr.json';
import enData from './en.json';
import cData from './c.json';
import pythonData from './python.json';
import type { Language, TextEntry, TextLength } from './types';

interface RawEntry {
  id: string;
  length: TextLength;
  official: boolean;
  quote?: boolean;
  source?: string;
  text: string;
}

function load(language: Language, raw: { texts: RawEntry[] }): TextEntry[] {
  return raw.texts.map((t) => ({ ...t, language }));
}

export const CORPUS: TextEntry[] = [
  // JSON imports are typed `string` everywhere: we cast after validation at build time
  ...load('fr', frData as unknown as { texts: RawEntry[] }),
  ...load('en', enData as unknown as { texts: RawEntry[] }),
  ...load('c', cData as unknown as { texts: RawEntry[] }),
  ...load('python', pythonData as unknown as { texts: RawEntry[] }),
];

export function getTexts(language: Language): TextEntry[] {
  return CORPUS.filter((t) => t.language === language && !t.official);
}

export function getOfficialTexts(language: Language): TextEntry[] {
  return CORPUS.filter((t) => t.language === language && t.official)
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function getTextById(id: string): TextEntry {
  const entry = CORPUS.find((t) => t.id === id);
  if (!entry) throw new Error(`Texte inconnu : ${id}`);
  return entry;
}

export function pickText(language: Language, choice: TextLength | 'quote', excludeId?: string): TextEntry {
  const pool = getTexts(language).filter((t) =>
    choice === 'quote' ? t.quote === true : t.length === choice,
  );
  if (pool.length === 0) throw new Error(`Aucun texte ${language}/${choice}`);
  const candidates = excludeId && pool.length > 1 ? pool.filter((t) => t.id !== excludeId) : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}
