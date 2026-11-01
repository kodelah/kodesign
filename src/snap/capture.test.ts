import { afterAll, beforeAll, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Browser, findChromium, launchChromium } from './chromium';
import { Cdp } from './cdp';
import { capture, CaptureError } from './capture';
import { webpSize } from '../../test/webp';
let browser: Browser;
let cdp: Cdp;
beforeAll(async () => { browser = await launchChromium(findChromium()!); cdp = await Cdp.connect(browser.wsUrl); });
afterAll(async () => { cdp?.close(); await browser?.close(); });
const url = (fixture: string, app: string, view: string) => pathToFileURL(resolve('test/fixtures', fixture, 'screens', app, 'index.html')).href + '?screen=' + view;
const opts = (u: string) => ({ url: u, w: 390, h: 760 });
test('full and thumb tiers have the expected pixel sizes', async () => {
  const result = await capture(cdp, opts(url('kopitiam', 'kopitiam', 'menu')));
  expect(webpSize(result.full)).toEqual({ w: 780, h: 1520 });
  expect(webpSize(result.thumb)).toEqual({ w: 195, h: 380 });
});
test('different views give different bytes', async () => {
  const a = await capture(cdp, opts(url('kopitiam', 'kopitiam', 'menu')));
  const b = await capture(cdp, opts(url('kopitiam', 'kopitiam', 'cart')));
  expect(a.full).not.toEqual(b.full);
});
test('a throwing script fails the capture', async () => {
  const pending = capture(cdp, opts(url('broken', 'throws', 'boom')));
  await expect(pending).rejects.toBeInstanceOf(CaptureError);
  await expect(pending).rejects.toThrow(/boom/);
});
test('a missing stylesheet fails the capture', async () => {
  await expect(capture(cdp, opts(url('broken', 'missing-css', 'nocss')))).rejects.toThrow(/nope\.css/);
});
test('a refused connection fails the capture', async () => {
  const server = Bun.serve({ port: 0, fetch: () => new Response('') });
  const u = server.url.href;
  await server.stop(true);
  await expect(capture(cdp, opts(u))).rejects.toThrow(/ERR_CONNECTION_REFUSED/);
});
test('a page that never loads times out and closes its tab', async () => {
  const server = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) });
  try {
    await expect(capture(cdp, { ...opts(server.url.href), timeoutMs: 500 })).rejects.toThrow(/timeout after 500 ms/);
    const { targetInfos } = await cdp.send<{ targetInfos: { type: string; url: string }[] }>('Target.getTargets');
    expect(targetInfos.filter(t => t.type === 'page' && t.url === server.url.href)).toEqual([]);
  } finally { await server.stop(true); }
});
