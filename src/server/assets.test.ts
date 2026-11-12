import { expect, test } from 'bun:test';
import { cpSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

test('the viewer builds without the repo tsconfig, as it does when installed from npm', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kd-assets-'));
  cpSync('src', join(dir, 'src'), { recursive: true });
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'));
  const { viewerAssets } = await import(join(dir, 'src/server/assets.ts'));
  const assets: Map<string, Blob> = await viewerAssets();
  expect(assets.has('/assets/main.js')).toBe(true);
  expect(await assets.get('/assets/main.js')!.text()).not.toContain('react/jsx');
  expect(await assets.get('/')!.text()).toMatch(/src="\/assets\/main\.js\?v=\w+"/);
  expect(await assets.get('/')!.text()).toMatch(/href="\/assets\/style\.css\?v=\w+"/);
}, 30000);
