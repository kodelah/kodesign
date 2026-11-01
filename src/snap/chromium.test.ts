import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChromium } from './chromium';

const home = () => mkdtempSync(join(tmpdir(), 'kd-home-'));
const touch = (p: string) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, ''); return p; };

test('env override wins when the file exists', () => {
  const h = home();
  const bin = touch(join(h, 'mychrome'));
  expect(findChromium({ KODESIGN_CHROME: bin, PATH: '' }, h)).toBe(bin);
});

test('env override pointing nowhere is ignored', () => {
  const h = home();
  expect(findChromium({ KODESIGN_CHROME: join(h, 'nope'), PATH: '' }, h)).toBeUndefined();
});

test('playwright cache, highest build first', () => {
  const h = home();
  touch(join(h, '.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'));
  const want = touch(join(h, '.cache/ms-playwright/chromium-1248/chrome-linux64/chrome'));
  expect(findChromium({ PATH: '' }, h)).toBe(want);
});

test('headless shell is found after full chromium', () => {
  const h = home();
  const want = touch(join(h, '.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'));
  expect(findChromium({ PATH: '' }, h)).toBe(want);
});

test('nothing found gives undefined', () => {
  expect(findChromium({ PATH: '' }, home())).toBeUndefined();
});

import { chmodSync } from 'node:fs';
import { launchChromium } from './chromium';

test('launch resolves a devtools url and close kills it', async () => {
  const b = await launchChromium(findChromium()!);
  expect(b.wsUrl.startsWith('ws://')).toBe(true);
  await b.close();
  await b.close();
});

test('a binary that aborts rejects with its first stderr line', async () => {
  const h = home();
  const fake = join(h, 'fake.sh');
  writeFileSync(fake, '#!/bin/sh\necho "No usable sandbox" >&2\nexit 134\n');
  chmodSync(fake, 0o755);
  await expect(launchChromium(fake)).rejects.toThrow(/chromium exited: No usable sandbox/);
});

test('a binary that never prints rejects on timeout', async () => {
  const h = home();
  const fake = join(h, 'fake.sh');
  writeFileSync(fake, '#!/bin/sh\nsleep 30\n');
  chmodSync(fake, 0o755);
  await expect(launchChromium(fake, 300)).rejects.toThrow(/did not start/);
});

test('launch timeout kills a process that ignores TERM', async () => {
  const fake = join(home(), 'ignore.sh');
  writeFileSync(fake, '#!/bin/sh\ntrap "" TERM\nsleep 2\n'); chmodSync(fake, 0o755);
  const start = Date.now();
  await expect(launchChromium(fake, 100)).rejects.toThrow(/did not start/);
  expect(Date.now() - start).toBeLessThan(1000);
});
test('exit reports stderr without waiting for an inherited pipe', async () => {
  const fake = join(home(), 'abort.sh');
  writeFileSync(fake, '#!/bin/sh\necho "No usable sandbox" >&2\nsleep 1 &\nexit 134\n'); chmodSync(fake, 0o755);
  await expect(launchChromium(fake, 100)).rejects.toThrow(/chromium exited: No usable sandbox/);
});
