import frData from './fr.json';
import enData from './en.json';
import cData from './c.json';
import pythonData from './python.json';
import tsData from './ts.json';
import rustData from './rust.json';
import bashData from './bash.json';
import { applyOptions } from './normalize';
import { isCodeLanguage, type Language, type TextEntry, type TextLength, type TextOptions } from './types';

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
  ...load('ts', tsData as unknown as { texts: RawEntry[] }),
  ...load('rust', rustData as unknown as { texts: RawEntry[] }),
  ...load('bash', bashData as unknown as { texts: RawEntry[] }),
];

export function getTexts(language: Language): TextEntry[] {
  return CORPUS.filter((t) => t.language === language && !t.official);
}

export function getOfficialTexts(language: Language): TextEntry[] {
  return CORPUS.filter((t) => t.language === language && t.official)
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function getAllTexts(language: Language): TextEntry[] {
  return CORPUS.filter((t) => t.language === language)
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

/** Builds a long shuffled prose stream for timed sprints (15s / 30s / 60s). */
export function buildTimedStream(language: Language, options: TextOptions, minChars = 1800): string {
  const pool = getTexts(language).slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const parts: string[] = [];
  let total = 0;
  let idx = 0;
  while (total < minChars && pool.length > 0) {
    const chunk = applyOptions(pool[idx % pool.length].text, options);
    if (chunk.length > 0) {
      parts.push(chunk);
      total += chunk.length + 1;
    }
    idx += 1;
    if (idx > pool.length * 4) break;
  }
  return parts.join(' ');
}

/** Picks among the top free corpus texts richest in the user's weak characters. */
export function pickWeakKeysText(
  language: Language,
  weakChars: string[],
  options: TextOptions,
  excludeId?: string,
): { entry: TextEntry; text: string } {
  const targets = new Set(weakChars.map((c) => c.toLowerCase()));
  const pool = getTexts(language);
  if (pool.length === 0) throw new Error(`Aucun texte pour ${language}`);
  const candidates = excludeId && pool.length > 1 ? pool.filter((t) => t.id !== excludeId) : pool;
  const code = isCodeLanguage(language);

  const scored = candidates
    .map((entry) => {
      const text = code ? entry.text : applyOptions(entry.text, options);
      if (text.length === 0) return null;
      let hits = 0;
      for (const ch of text.toLowerCase()) {
        if (targets.has(ch)) hits += 1;
      }
      return { entry, text, density: hits / text.length };
    })
    .filter((item): item is { entry: TextEntry; text: string; density: number } => item !== null)
    .sort((a, b) => b.density - a.density);

  if (scored.length === 0) {
    const fallback = candidates[0];
    return { entry: fallback, text: code ? fallback.text : applyOptions(fallback.text, options) };
  }

  // Pick randomly among the top 4 highest-density texts so Replay doesn't ping-pong between 2 texts
  const topPool = scored.slice(0, Math.min(4, scored.length));
  const picked = topPool[Math.floor(Math.random() * topPool.length)];
  return { entry: picked.entry, text: picked.text };
}

function stripInvisibleAndControls(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code === 0x0a) {
      out += '\n';
      continue;
    }
    // Strip C0/C1 control chars, soft hyphen, zero-width / bidi / BOM / variation selectors
    if (
      code < 0x20 ||
      (code >= 0x7f && code <= 0x9f) ||
      code === 0x00ad ||
      (code >= 0x200b && code <= 0x200f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2060 && code <= 0x206f) ||
      (code >= 0xfe00 && code <= 0xfe0f) ||
      code === 0xfeff
    ) {
      continue;
    }
    out += input[i];
  }
  return out;
}

/**
 * Sanitizes user-pasted custom text so every character is typeable on a standard
 * keyboard and safe for the engine (preserves relative code indentation).
 */
export function sanitizeCustomText(raw: string, maxChars = 5000): string {
  // Pre-slice bounded raw input so pasting multi-MB blobs never freezes the UI
  const cleaned = stripInvisibleAndControls(
    raw
      .slice(0, maxChars * 4)
      .normalize('NFC')
      .replace(/\r\n?|\u2028|\u2029/g, '\n')
      .replace(/\t/g, '  ')
      // Replace Unicode spaces (NBSP, narrow NBSP, thin space, etc.) with ASCII space
      .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
      // Replace typographic punctuation & ligatures with standard keyboard equivalents
      .replace(/[«»‹›“”„‟]/g, '"')
      .replace(/[’‘ʼ]/g, "'")
      .replace(/[—–]/g, '-')
      .replace(/…/g, '...')
      .replace(/œ/g, 'oe')
      .replace(/Œ/g, 'Oe')
      .replace(/æ/g, 'ae')
      .replace(/Æ/g, 'Ae')
      // Strip astral chars (emoji) and BMP symbol/emoji blocks
      .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
      .replace(/[\u2300-\u27BF\u2B00-\u2BFF]/g, ''),
  );

  const lines = cleaned
    .split('\n')
    .map((line) => line.trimEnd());

  // Strip only leading/trailing blank lines (keeps line-1 indentation on pasted code)
  while (lines.length > 0 && lines[0].trim() === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();

  // Dedent by common leading indentation across non-empty lines
  let minIndent = Infinity;
  for (const line of lines) {
    if (line.length === 0) continue;
    const match = /^ */.exec(line);
    if (match) minIndent = Math.min(minIndent, match[0].length);
  }
  const normalized =
    minIndent > 0 && Number.isFinite(minIndent)
      ? lines.map((line) => (line.length >= minIndent ? line.slice(minIndent) : line)).join('\n')
      : lines.join('\n');

  return normalized.slice(0, maxChars).trimEnd();
}
