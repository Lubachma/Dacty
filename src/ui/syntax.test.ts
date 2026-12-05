import { describe, expect, it } from 'vitest';
import { tokenizeCode } from './syntax';

describe('syntax tokenizer', () => {
  it('colore mots-clés, types, chaînes, nombres et commentaires en TypeScript', () => {
    const code = 'const n: number = 42; // ok\nconst s = "hi";';
    const tokens = tokenizeCode(code, 'ts');
    expect(tokens).toHaveLength(code.length);
    expect(tokens.slice(0, 5)).toEqual(['keyword', 'keyword', 'keyword', 'keyword', 'keyword']);
    expect(tokens[code.indexOf('number')]).toBe('type');
    expect(tokens[code.indexOf('42')]).toBe('number');
    expect(tokens[code.indexOf('//')]).toBe('comment');
    expect(tokens[code.indexOf('"hi"')]).toBe('string');
  });

  it('gère les lifetimes Rust, les plages 0..cols et les suffixes numériques', () => {
    const code = "fn f(s: &'static str) { for i in 0..cols { let x = 0usize; let c = 'x'; } }";
    const tokens = tokenizeCode(code, 'rust');
    expect(tokens[code.indexOf('fn')]).toBe('keyword');
    expect(tokens[code.indexOf('str')]).toBe('type');
    expect(tokens[code.indexOf("'x'")]).toBe('string');
    // 0..cols: only '0' is number, '..' and 'cols' remain plain
    const rangeIdx = code.indexOf('0..cols');
    expect(tokens[rangeIdx]).toBe('number');
    expect(tokens[rangeIdx + 1]).toBe('plain');
    expect(tokens[rangeIdx + 3]).toBe('plain');
    // 0usize is highlighted as a full number literal
    const usizeIdx = code.indexOf('0usize');
    expect(tokens.slice(usizeIdx, usizeIdx + 6)).toEqual(Array(6).fill('number'));
  });

  it('gère Bash ($#, quotes imbriquées dans $()) et Python (f-strings, triple quotes) et C (#include <...>)', () => {
    const bash = 'if [ $# -lt 1 ]; then x="$(find "$dir")"; fi # ok';
    const bTokens = tokenizeCode(bash, 'bash');
    expect(bTokens[bash.indexOf('then')]).toBe('keyword');
    expect(bTokens[bash.lastIndexOf('fi')]).toBe('keyword');
    expect(bTokens[bash.indexOf('# ok')]).toBe('comment');

    const py = '"""doc\nline"""\nmsg = f"hi {x}"';
    const pTokens = tokenizeCode(py, 'python');
    expect(pTokens[py.indexOf('line')]).toBe('string');
    expect(pTokens[py.indexOf('f"hi')]).toBe('string');

    const c = '#include <stdio.h>\nint main(void) { return 0; }';
    const cTokens = tokenizeCode(c, 'c');
    expect(cTokens[c.indexOf('#include')]).toBe('keyword');
    expect(cTokens[c.indexOf('<stdio.h>')]).toBe('string');
  });

  it('retourne uniquement plain pour les langues de prose', () => {
    const tokens = tokenizeCode('Bonjour le monde', 'fr');
    expect(tokens.every((t) => t === 'plain')).toBe(true);
  });
});
