import { afterAll, beforeAll, expect, test } from 'bun:test';
import { type Browser, findChromium, launchChromium } from './chromium';
import { Cdp } from './cdp';

let browser: Browser;
let cdp: Cdp;
beforeAll(async () => {
  browser = await launchChromium(findChromium()!);
  cdp = await Cdp.connect(browser.wsUrl);
});
afterAll(async () => { cdp.close(); await browser.close(); });

test('Browser.getVersion answers', async () => {
  const v = await cdp.send<{ product: string }>('Browser.getVersion');
  expect(v.product).toMatch(/Chrome/);
});

test('unknown method rejects with the cdp message', async () => {
  await expect(cdp.send('Nope.nope')).rejects.toThrow(/wasn't found/);
});

test('events reach listeners and unsubscribe stops them', async () => {
  const seen: string[] = [];
  const off = cdp.on('Target.targetCreated', p => seen.push(p.targetInfo.targetId));
  await cdp.send('Target.setDiscoverTargets', { discover: true });
  const { targetId } = await cdp.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
  await Bun.sleep(50);
  expect(seen).toContain(targetId);
  off();
  const second = await cdp.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
  await Bun.sleep(50);
  expect(seen).not.toContain(second.targetId);
  await cdp.send('Target.closeTarget', { targetId });
  await cdp.send('Target.closeTarget', { targetId: second.targetId });
});

test('pending sends reject when the socket closes', async () => {
  const b = await launchChromium(findChromium()!);
  const c = await Cdp.connect(b.wsUrl);
  const pending = c.send('Browser.getVersion');
  c.close();
  await expect(pending).rejects.toThrow(/cdp closed/);
  await b.close();
});
