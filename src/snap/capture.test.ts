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

function stubCdp(attachDelay = 0, stallCleanup = false) {
  const listeners = new Map<string, Set<Function>>();
  let navigated!: () => void;
  const navigation = new Promise<void>(r => { navigated = r; });
  const stub = {
    on(event: string, fn: Function) {
      const set = listeners.get(event) ?? new Set(); listeners.set(event, set); set.add(fn);
      return () => { set.delete(fn); };
    },
    async send(method: string) {
      if (method === 'Target.createTarget') return { targetId: 't' };
      if (method === 'Target.attachToTarget') { await Bun.sleep(attachDelay); return { sessionId: 's' }; }
      if (method === 'Target.closeTarget' && stallCleanup) return new Promise(() => {});
      if (method === 'Target.getTargets') return { targetInfos: [] };
      if (method === 'Page.navigate') navigated();
      return {};
    },
    onClose(fn: Function) { return stub.on('closed', fn); },
  };
  return { cdp: stub as unknown as Cdp, navigation, listeners };
}
test('stalled cleanup is bounded after capture timeout', async () => {
  const stub = stubCdp(0, true);
  const result = capture(stub.cdp, { ...opts('about:blank'), timeoutMs: 30 }).catch(e => e.message);
  expect(await Promise.race([result, Bun.sleep(1400).then(() => 'hung')])).toMatch(/timeout after 30/);
});
test('late attachment does not install listeners after timeout', async () => {
  const stub = stubCdp(80);
  await expect(capture(stub.cdp, { ...opts('about:blank'), timeoutMs: 20 })).rejects.toThrow(/timeout/);
  await Bun.sleep(100);
  expect([...stub.listeners.values()].reduce((n, s) => n + s.size, 0)).toBe(0);
});
test('socket closure interrupts the page load wait', async () => {
  const stub = stubCdp();
  const result = capture(stub.cdp, { ...opts('about:blank'), timeoutMs: 500 }).catch(e => e.message);
  await stub.navigation;
  for (const fn of stub.listeners.get('closed') ?? []) fn();
  expect(await result).toMatch(/cdp closed/);
});
