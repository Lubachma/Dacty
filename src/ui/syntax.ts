import type { Language } from '@/texts/types';

export type SyntaxToken = 'plain' | 'keyword' | 'string' | 'comment' | 'number' | 'type';

const KEYWORDS: Partial<Record<Language, Set<string>>> = {
  c: new Set([
    'auto', 'break', 'case', 'const', 'continue', 'default', 'do', 'else', 'enum',
    'extern', 'for', 'goto', 'if', 'inline', 'register', 'return', 'sizeof', 'static',
    'struct', 'switch', 'typedef', 'union', 'volatile', 'while',
    '#include', '#define', '#ifdef', '#ifndef', '#endif', '#pragma',
  ]),
  python: new Set([
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def',
    'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global',
    'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass',
    'raise', 'return', 'True', 'try', 'while', 'with', 'yield',
  ]),
  ts: new Set([
    'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
    'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally',
    'for', 'from', 'function', 'if', 'implements', 'import', 'in', 'instanceof',
    'interface', 'let', 'new', 'null', 'of', 'private', 'protected', 'public',
    'readonly', 'return', 'static', 'super', 'switch', 'this', 'throw', 'true',
    'try', 'type', 'typeof', 'undefined', 'var', 'void', 'while', 'yield',
  ]),
  rust: new Set([
    'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else',
    'enum', 'extern', 'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop',
    'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self', 'Self', 'static',
    'struct', 'super', 'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while',
  ]),
  bash: new Set([
    'case', 'do', 'done', 'elif', 'else', 'esac', 'fi', 'for', 'function', 'if',
    'in', 'local', 'return', 'select', 'then', 'until', 'while', 'export', 'set',
    'shift', 'trap', 'echo', 'printf', 'read', 'exit', 'true', 'false',
  ]),
};

const TYPES: Partial<Record<Language, Set<string>>> = {
  c: new Set(['void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned', 'size_t', 'bool', 'FILE']),
  python: new Set(['int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'bytes', 'object', 'range', 'len', 'print']),
  ts: new Set(['string', 'number', 'boolean', 'unknown', 'never', 'any', 'Record', 'Array', 'Map', 'Set', 'Promise', 'Readonly', 'Error']),
  rust: new Set([
    'i8', 'i16', 'i32', 'i64', 'isize', 'u8', 'u16', 'u32', 'u64', 'usize', 'f32', 'f64',
    'bool', 'char', 'str', 'String', 'Vec', 'Option', 'Result', 'Box', 'HashMap', 'VecDeque', 'Some', 'None', 'Ok', 'Err',
  ]),
  bash: new Set(['git', 'npm', 'node', 'find', 'grep', 'awk', 'sed', 'sort', 'uniq', 'tar', 'curl', 'rsync', 'mkdir', 'rm', 'cp', 'mv']),
};

const RUST_NUM_SUFFIX = /^(?:u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize|f32|f64)\b/;
const isIdentStart = (ch: string): boolean => /[A-Za-z_#]/.test(ch);
const isIdentPart = (ch: string): boolean => /[A-Za-z0-9_]/.test(ch);
const isDigit = (ch: string): boolean => ch >= '0' && ch <= '9';
const isBashCommentStart = (text: string, i: number): boolean =>
  i === 0 || /[\s;|&()]/.test(text[i - 1]);

function fillRange(out: SyntaxToken[], start: number, end: number, kind: SyntaxToken): void {
  for (let i = start; i < end; i++) out[i] = kind;
}

/** Lightweight per-character syntax tokenizer for pending code characters. */
export function tokenizeCode(text: string, language: Language): SyntaxToken[] {
  const out = new Array<SyntaxToken>(text.length).fill('plain');
  const keywords = KEYWORDS[language];
  const types = TYPES[language];
  if (!keywords) return out;

  const slashComments = language === 'c' || language === 'ts' || language === 'rust';
  const backtickStrings = language === 'ts';

  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];

    // Line comments
    if (slashComments && ch === '/' && text[i + 1] === '/') {
      const start = i;
      while (i < n && text[i] !== '\n') i += 1;
      fillRange(out, start, i, 'comment');
      continue;
    }
    if (language === 'python' && ch === '#') {
      const start = i;
      while (i < n && text[i] !== '\n') i += 1;
      fillRange(out, start, i, 'comment');
      continue;
    }
    // Bash: '#' only starts a comment at start-of-line or after whitespace/command separators
    // (never inside $#, ^#, ${#arr[@]}, etc.)
    if (language === 'bash' && ch === '#' && isBashCommentStart(text, i)) {
      const start = i;
      while (i < n && text[i] !== '\n') i += 1;
      fillRange(out, start, i, 'comment');
      continue;
    }

    // Block comments /* ... */
    if (slashComments && ch === '/' && text[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < n && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
      if (i < n) i += 2;
      fillRange(out, start, i, 'comment');
      continue;
    }

    // Python triple-quoted strings and f/r/b/u string prefixes
    if (language === 'python') {
      let prefixLen = 0;
      if (
        (ch === 'f' || ch === 'r' || ch === 'b' || ch === 'u' || ch === 'F' || ch === 'R' || ch === 'B') &&
        (i === 0 || !isIdentPart(text[i - 1]))
      ) {
        if (text[i + 1] === '"' || text[i + 1] === "'") prefixLen = 1;
        else if (
          (text[i + 1] === 'r' || text[i + 1] === 'f' || text[i + 1] === 'b') &&
          (text[i + 2] === '"' || text[i + 2] === "'")
        ) {
          prefixLen = 2;
        }
      }
      const qIdx = i + prefixLen;
      const q = text[qIdx];
      if ((q === '"' || q === "'") && text[qIdx + 1] === q && text[qIdx + 2] === q) {
        const start = i;
        i = qIdx + 3;
        while (i < n && !(text[i] === q && text[i + 1] === q && text[i + 2] === q)) {
          if (text[i] === '\\' && i + 1 < n) i += 2;
          else i += 1;
        }
        if (i < n) i += 3;
        fillRange(out, start, i, 'string');
        continue;
      }
      if (prefixLen > 0) {
        const start = i;
        i = qIdx + 1;
        while (i < n && text[i] !== q && text[i] !== '\n') {
          if (text[i] === '\\' && i + 1 < n) i += 2;
          else i += 1;
        }
        if (i < n && text[i] === q) i += 1;
        fillRange(out, start, i, 'string');
        continue;
      }
    }

    // Rust lifetimes ('static, 'a) vs char literals ('x', '\n')
    if (language === 'rust' && ch === "'") {
      if (i + 2 < n && text[i + 1] !== '\\' && text[i + 2] === "'") {
        fillRange(out, i, i + 3, 'string');
        i += 3;
        continue;
      }
      if (i + 3 < n && text[i + 1] === '\\' && text[i + 3] === "'") {
        fillRange(out, i, i + 4, 'string');
        i += 4;
        continue;
      }
      i += 1;
      continue;
    }

    // Bash single-quoted strings have no backslash escapes
    if (language === 'bash' && ch === "'") {
      const start = i;
      i += 1;
      while (i < n && text[i] !== "'") i += 1;
      if (i < n) i += 1;
      fillRange(out, start, i, 'string');
      continue;
    }

    // Bash double-quoted strings with nested $(...) command substitutions
    if (language === 'bash' && ch === '"') {
      const start = i;
      i += 1;
      let subDepth = 0;
      while (i < n) {
        if (text[i] === '\\' && i + 1 < n) {
          i += 2;
          continue;
        }
        if (text[i] === '$' && text[i + 1] === '(') {
          subDepth += 1;
          i += 2;
          continue;
        }
        if (subDepth > 0 && text[i] === ')') {
          subDepth -= 1;
          i += 1;
          continue;
        }
        if (subDepth === 0 && text[i] === '"') {
          i += 1;
          break;
        }
        if (text[i] === '\n') break;
        i += 1;
      }
      fillRange(out, start, i, 'string');
      continue;
    }

    // General string literals
    if (ch === '"' || ch === "'" || (backtickStrings && ch === '`')) {
      const quote = ch;
      const start = i;
      i += 1;
      while (i < n && text[i] !== quote) {
        if (text[i] === '\\' && i + 1 < n) i += 2;
        else if (text[i] === '\n' && quote !== '`') break;
        else i += 1;
      }
      if (i < n && text[i] === quote) i += 1;
      fillRange(out, start, i, 'string');
      continue;
    }

    // Numbers (avoid swallowing Rust range operator `..` or trailing identifiers)
    if (isDigit(ch) && (i === 0 || !isIdentPart(text[i - 1]))) {
      const start = i;
      if (ch === '0' && (text[i + 1] === 'x' || text[i + 1] === 'X')) {
        i += 2;
        while (i < n && /[0-9a-fA-F_]/.test(text[i])) i += 1;
      } else if (ch === '0' && (text[i + 1] === 'b' || text[i + 1] === 'B')) {
        i += 2;
        while (i < n && /[01_]/.test(text[i])) i += 1;
      } else {
        i += 1;
        while (i < n) {
          if (/[0-9_]/.test(text[i])) {
            i += 1;
          } else if (text[i] === '.' && text[i + 1] !== '.' && isDigit(text[i + 1] ?? '')) {
            i += 1;
          } else {
            break;
          }
        }
      }
      if (language === 'rust') {
        const suffix = RUST_NUM_SUFFIX.exec(text.slice(i));
        if (suffix) i += suffix[0].length;
      }
      fillRange(out, start, i, 'number');
      continue;
    }

    // Identifiers, keywords, types, and C #include <header.h>
    if (isIdentStart(ch)) {
      const start = i;
      i += 1;
      while (i < n && isIdentPart(text[i])) i += 1;
      const word = text.slice(start, i);
      if (keywords.has(word)) {
        fillRange(out, start, i, 'keyword');
        if (language === 'c' && word === '#include') {
          let j = i;
          while (j < n && text[j] === ' ') j += 1;
          if (text[j] === '<') {
            const hStart = j;
            while (j < n && text[j] !== '>' && text[j] !== '\n') j += 1;
            if (text[j] === '>') {
              j += 1;
              fillRange(out, hStart, j, 'string');
              i = j;
            }
          }
        }
      } else if (types?.has(word)) {
        fillRange(out, start, i, 'type');
      }
      continue;
    }

    i += 1;
  }

  return out;
}
