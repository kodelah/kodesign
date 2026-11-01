import { afterAll, beforeAll, expect, test } from 'bun:test';
import { cpSync, mkdtempSync, readFileSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadConfig } from '../config/load';
import { type Browser, findChromium, launchChromium } from './chromium';
import { Cdp } from './cdp';
import { targets, fileUrl, snapTargets, snapDir } from './store';
let browser: Browser; let cdp: Cdp;
const roots: string[] = [];
const project = (fixture = 'kopitiam') => { const root = mkdtempSync(join(tmpdir(), 'kd-store-')); roots.push(root); cpSync(`test/fixtures/${fixture}`, root, { recursive: true }); return root; };
const listFor = async (root: string) => targets(await loadConfig(root), root, (app, view) => fileUrl(root, app, view));
beforeAll(async () => { browser = await launchChromium(findChromium()!); cdp = await Cdp.connect(browser.wsUrl); });
afterAll(async () => { cdp?.close(); await browser?.close(); for (const root of roots) rmSync(root, { recursive: true, force: true }); });
test('targets, cache freshness, force and tab cleanup', async () => {
  const root = project(); const list = await listFor(root);
  expect(list).toHaveLength(12);
  expect(list[0].url).toEndWith('/screens/kopitiam/index.html?screen=splash');
  expect(list[0].hash).toMatch(/^[0-9a-f]{12}$/);
  const run = (force = false) => snapTargets(cdp, root, list, { force });
  expect((await run()).map(r => r.status)).toEqual(Array(12).fill('snapped'));
  const menu = join(snapDir(root), 'order/menu');
  for (const ext of ['.webp', '.thumb.webp', '.hash']) expect(existsSync(menu + ext)).toBe(true);
  expect(readFileSync(menu + '.hash', 'utf8')).toBe(list[1].hash);
  const callbacks: string[] = [];
  expect((await snapTargets(cdp, root, list, { onResult: r => callbacks.push(r.status) })).every(r => r.status === 'skipped')).toBe(true);
  expect(callbacks).toHaveLength(12);
  expect((await run(true)).every(r => r.status === 'snapped')).toBe(true);
  writeFileSync(menu + '.hash', 'deadbeefdead');
  const stale = await run();
  expect(stale[1].status).toBe('snapped');
  expect(stale.filter(r => r.status === 'skipped')).toHaveLength(11);
  const { targetInfos } = await cdp.send<{ targetInfos: { type: string; url: string }[] }>('Target.getTargets');
  expect(targetInfos.filter(t => t.type === 'page' && t.url.includes('index.html'))).toEqual([]);
}, 30000);
test('failure writes errors, invalidates hash, preserves images and recovers', async () => {
  const root = project('broken'); const list = await listFor(root);
  const results = await snapTargets(cdp, root, list);
  expect(results.map(r => r.status)).toEqual(['failed', 'failed']);
  const boom = join(snapDir(root), 'throws/boom');
  expect(readFileSync(boom + '.error', 'utf8')).toContain('boom');
  expect(existsSync(boom + '.hash')).toBe(false);
  list[0].url = fileUrl(resolve('test/fixtures/kopitiam'), 'screens/kopitiam', 'menu');
  expect((await snapTargets(cdp, root, [list[0]], { force: true }))[0].status).toBe('snapped');
  expect(existsSync(boom + '.error')).toBe(false);
  const old = readFileSync(boom + '.webp');
  list[0].url = fileUrl(root, 'screens/throws', 'boom');
  expect((await snapTargets(cdp, root, [list[0]], { force: true }))[0].status).toBe('failed');
  expect(readFileSync(boom + '.webp')).toEqual(old);
  expect(existsSync(boom + '.hash')).toBe(false);
});
test('closed connection fails every remaining target', async () => {
  const c = await Cdp.connect(browser.wsUrl); c.close();
  const root = project();
  const result = await snapTargets(c, root, await listFor(root));
  expect(result).toHaveLength(12);
  expect(result.every(r => r.status === 'failed' && r.error?.includes('cdp closed'))).toBe(true);
});

test('publication waits for another process holding the frame lock', async () => {
  const root = project(); const list = (await listFor(root)).slice(0, 1);
  const base = join(snapDir(root), list[0].flow, list[0].view);
  const { mkdirSync } = await import('node:fs');
  mkdirSync(base + '.lock', { recursive: true });
  const pending = snapTargets(cdp, root, list);
  try {
    await Bun.sleep(1200);
    expect(existsSync(base + '.hash')).toBe(false);
  } finally { rmSync(base + '.lock', { recursive: true, force: true }); }
  expect((await pending)[0].status).toBe('snapped');
});

test('overlapping processes publish matching images and hash', async () => {
  const root = project(); const original = (await listFor(root))[0];
  const a = { ...original, w: 100, h: 120, hash: 'aaaaaaaaaaaa' };
  const b = { ...original, w: 160, h: 180, hash: 'bbbbbbbbbbbb' };
  const script = `import { Cdp } from './src/snap/cdp'; import { snapTargets } from './src/snap/store';
    const [root, ws, json] = Bun.argv.slice(-3); const c = await Cdp.connect(ws);
    try { const [result] = await snapTargets(c, root, [JSON.parse(json)], { force: true });
      if (result.status !== 'snapped') throw new Error(result.error); } finally { c.close(); }`;
  const children = [a, b].map(t => Bun.spawn(['bun', '-e', script, root, browser.wsUrl, JSON.stringify(t)], { stdout: 'ignore', stderr: 'pipe' }));
  for (const child of children) {
    const err = await new Response(child.stderr).text();
    expect({ exit: await child.exited, err }).toEqual({ exit: 0, err: '' });
  }
  const base = join(snapDir(root), original.flow, original.view);
  const final = readFileSync(base + '.hash', 'utf8') === a.hash ? a : b;
  const { webpSize } = await import('../../test/webp');
  expect(webpSize(readFileSync(base + '.webp'))).toEqual({ w: final.w * 2, h: final.h * 2 });
  expect(webpSize(readFileSync(base + '.thumb.webp'))).toEqual({ w: final.w / 2, h: final.h / 2 });
  expect(existsSync(base + '.lock')).toBe(false);
}, 30000);

test('a frame that times out under load is retried once and reported once', async () => {
  let hits = 0;
  const server = Bun.serve({ port: 0, fetch: req => new URL(req.url).pathname !== '/' ? new Response(null, { status: 204 }) : ++hits === 1 ? new Promise<Response>(() => {}) : new Response('<!doctype html><p>ok</p>', { headers: { 'content-type': 'text/html' } }) });
  const root = mkdtempSync(join(tmpdir(), 'kd-retry-')); roots.push(root);
  const reported: string[] = [];
  try {
    const [r] = await snapTargets(cdp, root, [{ flow: 'f', view: 'v', url: `http://127.0.0.1:${server.port}/`, w: 100, h: 100, hash: 'abc' }], { timeoutMs: 500, onResult: x => reported.push(x.status) });
    expect(r.status).toBe('snapped');
    expect(reported).toEqual(['snapped']);
    expect(hits).toBe(2);
  } finally { server.stop(true); }
}, 15000);
