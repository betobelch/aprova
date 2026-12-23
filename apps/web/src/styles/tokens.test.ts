import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = fs.readFileSync(path.join(import.meta.dirname, 'tokens.css'), 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))![1]!;
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(token(a)), lum(token(b))].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('contraste WCAG AA', () => {
  it.each([
    ['tinta', 'papel'], ['tinta', 'folha'], ['tinta', 'papel-2'], ['tinta', 'mesa'], ['tinta-2', 'papel'], ['tinta-2', 'folha'], ['tinta-2', 'papel-2'], ['tinta-sobre-mesa', 'mesa'],
    ['sobre-tinta', 'tinta'], ['revisao-texto', 'papel'], ['revisao-texto', 'folha'], ['revisao-texto', 'papel-2'], ['revisao-texto', 'revisao-fundo'], ['sobre-revisao', 'revisao'],
    ['folha', 'resolvido'], ['aprovado', 'papel'], ['aprovado', 'folha'], ['aprovado', 'aprovado-fundo'], ['sobre-aprovado', 'aprovado'],
  ])('texto %s sobre %s: 4,5:1', (a, b) => expect(contrast(a, b)).toBeGreaterThanOrEqual(4.5));
  it.each([['borda-campo', 'papel'], ['borda-campo', 'folha'], ['revisao', 'mesa'], ['resolvido', 'mesa']])('elemento %s sobre %s: 3:1', (a, b) => expect(contrast(a, b)).toBeGreaterThanOrEqual(3));
});
