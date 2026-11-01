import { expect, test } from 'bun:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_FRAME, normalize } from './types';
import { loadConfig } from './load';

test('loads the fixture and applies defaults', async () => {
  const c = await loadConfig('test/fixtures/kopitiam');
  expect(c.name).toBe('Kopitiam Demo');
  expect(c.frame).toEqual({ w: 390, h: 760 });
  expect(c.groups[0].flows[0].edges.length).toBe(7);
  expect(c.groups[0].flows[1].edges.length).toBe(2);
  expect(c.links.length).toBe(2);
});

test('normalize fills every optional list', () => {
  const c = normalize({ name: 'x', groups: [{ id: 'g', title: 'G', flows: [{ key: 'f', title: 'F', app: 'a', frames: [] }] }] });
  expect(c).toEqual({
    name: 'x', frame: DEFAULT_FRAME, styles: [], links: [], system: [],
    groups: [{ id: 'g', title: 'G', flows: [{ key: 'f', title: 'F', app: 'a', frames: [], edges: [] }] }],
  });
});

test('missing config throws a one-line error', async () => {
  await expect(loadConfig('test/fixtures/nope')).rejects.toThrow(/^kodesign\.config\.js: /);
});

test('a config with no default export throws a one-line error', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kodesign-'));
  writeFileSync(join(dir, 'kodesign.config.js'), 'export const x = 1;\n');
  await expect(loadConfig(dir)).rejects.toThrow(/^kodesign\.config\.js: default export must be an object$/);
});

test('a config with the wrong shape throws a one-line error', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kodesign-'));
  writeFileSync(join(dir, 'kodesign.config.js'), "export default { name: 'x', groups: 'oops' };\n");
  await expect(loadConfig(dir)).rejects.toThrow(/^kodesign\.config\.js: [^\n]+$/);
});
