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
