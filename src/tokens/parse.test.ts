import { expect, test } from 'bun:test';
import { parseTokens } from './parse';

const css = await Bun.file('test/fixtures/kopitiam/tokens.css').text();

test('groups by prefix', () => {
  const t = parseTokens(css);
  expect([t.color.length, t.font.length, t.text.length, t.space.length, t.radius.length]).toEqual([24, 2, 8, 8, 4]);
  expect(t.color[0]).toEqual({ name: 'color-bg', value: '#F3F0FF' });
});

test('other holds the rest', () => {
  const names = parseTokens(css).other.map(t => t.name);
  for (const n of ['weight-regular', 'leading-body', 'shadow-float', 'focus-ring']) expect(names).toContain(n);
});

test('values keep var() references', () => {
  expect(parseTokens(css).other.find(t => t.name === 'focus-ring')!.value).toContain('var(--color-surface)');
});

test('font faces are captured whole', () => {
  const faces = parseTokens(css).fontFaces;
  expect(faces.length).toBe(1);
  expect(faces[0].startsWith('@font-face')).toBe(true);
  expect(faces[0]).toContain('Bricolage Grotesque');
});

test('media blocks are ignored', () => {
  const t = parseTokens(':root{--color-a:#000}@media (prefers-color-scheme: dark){:root{--color-a:#fff}}');
  expect(t.color).toEqual([{ name: 'color-a', value: '#000' }]);
});

test('empty css gives empty groups', () => {
  expect(parseTokens('')).toEqual({ color: [], font: [], text: [], space: [], radius: [], other: [], fontFaces: [] });
});

test('a declaration after a comment is kept', () => {
  const t = parseTokens(':root {\n  /* Brand */\n  --color-primary: #123;\n  --color-bg: #fff;\n}');
  expect(t.color.map(x => x.name)).toEqual(['color-primary', 'color-bg']);
});
