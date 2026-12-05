import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Pins the WCAG 2.1 contrast ratios for the theme's color pairs: the values are read
// directly from src/index.css — any contrast regression breaks this test.
const css = readFileSync('src/index.css', 'utf8');
const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
const light = /html\[data-theme="light"\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';

function token(block: string, name: string): string {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(block);
  if (!m) throw new Error(`token --${name} introuvable dans index.css`);
  return m[1];
}

function luminance(hex: string): number {
  const srgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = srgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('contraste du thème (WCAG AA, lu depuis index.css)', () => {
  it('thème sombre : accent sur fond et blanc sur accent-strong ≥ 4,5:1', () => {
    expect(ratio(token(root, 'accent'), token(root, 'bg'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#ffffff', token(root, 'accent-strong'))).toBeGreaterThanOrEqual(4.5);
  });

  it('thème clair : accent sur fond et blanc sur accent-strong ≥ 4,5:1', () => {
    expect(ratio(token(light, 'accent'), token(light, 'bg'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#ffffff', token(light, 'accent-strong'))).toBeGreaterThanOrEqual(4.5);
  });

  it('badges de tiers : texte sur fond ≥ 4,5:1 en sombre et en clair', () => {
    const tiers = ['bronze', 'argent', 'or', 'platine', 'diamant', 'challenger'] as const;
    for (const tier of tiers) {
      expect(
        ratio(token(root, `tier-${tier}-fg`), token(root, `tier-${tier}-bg`)),
        `dark tier ${tier}`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        ratio(token(light, `tier-${tier}-fg`), token(light, `tier-${tier}-bg`)),
        `light tier ${tier}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('coloration syntaxique : chaque token ≥ 4,5:1 en sombre et en clair', () => {
    const tokens = ['keyword', 'string', 'comment', 'number', 'type'] as const;
    for (const k of tokens) {
      expect(ratio(token(root, `syn-${k}`), '#141b24'), `dark syn-${k}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(token(light, `syn-${k}`), token(light, 'bg')), `light syn-${k}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('heatmap & bouton destructif : ≥ 4,5:1 en sombre et en clair', () => {
    expect(ratio('#ffffff', token(root, 'err-strong'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#ffffff', token(light, 'err-strong'))).toBeGreaterThanOrEqual(4.5);
    for (const level of ['ok', 'warn', 'err'] as const) {
      expect(ratio(token(root, `heat-${level}-fg`), token(root, `heat-${level}-bg`)), `dark heat-${level}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(token(light, `heat-${level}-fg`), token(light, `heat-${level}-bg`)), `light heat-${level}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
