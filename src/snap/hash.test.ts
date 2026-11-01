import { expect, test } from 'bun:test';
import { cpSync, mkdtempSync, appendFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../config/load';
import { frameHash } from './hash';
test('frame hash is stable and covers app files, styles and size', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kd-hash-'));
  try {
    cpSync('test/fixtures/kopitiam', root, { recursive: true });
    const config = await loadConfig(root);
    const [flow, other] = config.groups[0].flows;
    const initial = frameHash(root, flow, config);
    expect(initial).toMatch(/^[0-9a-f]{12}$/);
    expect(frameHash(root, flow, config)).toBe(initial);
    expect(frameHash(root, other, config)).toBe(initial);
    appendFileSync(join(root, flow.app, 'index.html'), '<!-- changed -->');
    const appChanged = frameHash(root, flow, config);
    expect(appChanged).not.toBe(initial);
    appendFileSync(join(root, 'tokens.css'), '/* changed */');
    const cssChanged = frameHash(root, flow, config);
    expect(cssChanged).not.toBe(appChanged);
    flow.frame = { w: 1280, h: 2400 };
    expect(frameHash(root, flow, config)).not.toBe(cssChanged);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
