import { expect, test } from 'bun:test';
import { cpSync, mkdtempSync, writeFileSync, appendFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startDev } from './server';
async function waitFor(fn: () => boolean | Promise<boolean>, ms = 10000) {
  const until = Date.now() + ms;
  while (Date.now() < until) { if (await fn()) return; await Bun.sleep(30); }
  throw new Error('condition timed out');
}
test('captures HTTP screens, skips fresh cache and invalidates changed approvals', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kd-dev-http-')); cpSync('test/fixtures/kopitiam', root, { recursive: true });
  const server = await startDev(root, { port: 0, watch: false });
  const get = async () => (await fetch(server.url + '/api/config')).json();
  try {
    await server.idle();
    const first = await get(); expect(first.layout.frames).toHaveLength(12);
    expect(Object.values(first.snapshots).every((s: any) => s.available && s.hash)).toBe(true);
    const version = first.snapshots['K-02'].version;
    await server.refresh(); await server.idle();
    expect((await get()).snapshots['K-02'].version).toBe(version);
    const approved = await fetch(server.url + '/api/review', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'status', frame: 'K-02', status: 'approved' }) });
    expect(approved.status).toBe(200);
    appendFileSync(join(root, 'review.md'), '\nExternal agent prose.\n');
    appendFileSync(join(root, 'tokens.css'), '\n/* changed */');
    await server.refresh(); await server.idle();
    const review = await (await fetch(server.url + '/api/review')).json();
    expect(review.screens.find((s: any) => s.frame === 'K-02').status).toBe('review');
    expect(readFileSync(join(root, 'review.md'), 'utf8')).toContain('External agent prose.');
    expect((await get()).snapshots['K-02'].hash).not.toBe(first.snapshots['K-02'].hash);
  } finally { await server.close(); rmSync(root, { recursive: true, force: true }); }
}, 30000);
test('watcher recovers invalid config, observes nested new files and ignores cache', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kd-dev-watch-')); cpSync('test/fixtures/kopitiam', root, { recursive: true });
  const lines: string[] = [];
  const server = await startDev(root, { port: 0, chromium: '/missing/chrome', out: l => lines.push(l) });
  const events: any[] = [];
  const ws = new WebSocket(server.url.replace('http:', 'ws:') + '/ws');
  ws.addEventListener('message', e => events.push(JSON.parse(String(e.data))));
  try {
    await new Promise<void>((resolve, reject) => { ws.addEventListener('open', () => resolve()); ws.addEventListener('error', reject); });
    await server.idle(); expect(lines.filter(l => l.startsWith('no chromium found'))).toHaveLength(1);
    const file = join(root, 'kodesign.config.js'); const config = readFileSync(file, 'utf8');
    writeFileSync(file, 'export default {');
    await waitFor(() => events.some(e => e.type === 'error'));
    expect((await (await fetch(server.url + '/api/config')).json()).config.name).toBe('Kopitiam Demo');
    writeFileSync(file, config.replace('Kopitiam Demo', 'Recovered'));
    await waitFor(async () => (await (await fetch(server.url + '/api/config')).json()).config.name === 'Recovered');
    events.length = 0;
    mkdirSync(join(root, '.kodesign'), { recursive: true }); writeFileSync(join(root, '.kodesign/no-loop'), 'cache');
    await Bun.sleep(250); expect(events).toEqual([]);
    mkdirSync(join(root, 'screens/kopitiam/new'), { recursive: true }); writeFileSync(join(root, 'screens/kopitiam/new/view.html'), 'new');
    await waitFor(() => events.some(e => e.type === 'config'));
    events.length = 0; writeFileSync(join(root, 'review.md'), '# Review\n');
    await waitFor(() => events.some(e => e.type === 'review'));
    expect(lines.filter(l => l.startsWith('no chromium found'))).toHaveLength(1);
  } finally { ws.close(); await server.close(); rmSync(root, { recursive: true, force: true }); }
}, 15000);
test('missing browser serves shell and closes port cleanly', async () => {
  const root = mkdtempSync(join(tmpdir(), 'kd-dev-close-')); cpSync('test/fixtures/kopitiam', root, { recursive: true });
  const server = await startDev(root, { port: 0, chromium: '/missing', watch: false, out: () => {} });
  const port = Number(new URL(server.url).port);
  try {
    await server.idle(); expect((await fetch(server.url + '/flow')).status).toBe(200);
    await server.close(); await server.close();
    const another = Bun.serve({ hostname: '127.0.0.1', port, fetch: () => new Response('ok') });
    expect(await (await fetch(`http://127.0.0.1:${port}`)).text()).toBe('ok'); await another.stop(true);
  } finally { await server.close(); rmSync(root, { recursive: true, force: true }); }
});

test('browser disconnection fails captures while the HTTP server stays alive', async () => {
  const { chmodSync } = await import('node:fs');
  const { findChromium } = await import('../snap/chromium');
  const { Cdp } = await import('../snap/cdp');
  const root = mkdtempSync(join(tmpdir(), 'kd-dev-disconnect-'));
  mkdirSync(join(root, 'screens'));
  const hanging = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) });
  const reserve = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => new Response('') });
  const debugPort = reserve.port; await reserve.stop(true);
  const q = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
  const wrapper = join(root, 'chrome.sh');
  writeFileSync(wrapper, `#!/bin/bash\nargs=()\nfor arg in "$@"; do\nif [ "$arg" = '--remote-debugging-port=0' ]; then args+=('--remote-debugging-port=${debugPort}'); else args+=("$arg"); fi\ndone\nexec ${q(findChromium()!)} "\${args[@]}"\n`);
  chmodSync(wrapper, 0o755);
  writeFileSync(join(root, 'screens/index.html'), `<!doctype html><div data-screen-root>Waiting</div><iframe src="${hanging.url}"></iframe>`);
  writeFileSync(join(root, 'kodesign.config.js'), `export default {name:'Disconnect',groups:[{id:'g',title:'G',flows:[{key:'f',title:'F',app:'screens',frames:[{id:'A',name:'A',view:'a'}]}]}]}`);
  const server = await startDev(root, { port: 0, watch: false, chromium: wrapper, out: () => {} });
  let control: Awaited<ReturnType<typeof Cdp.connect>> | undefined;
  try {
    let ws = '';
    await waitFor(async () => {
      try { ws = (await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json()).webSocketDebuggerUrl; return !!ws; } catch { return false; }
    });
    control = await Cdp.connect(ws);
    await waitFor(async () => {
      const { targetInfos } = await control!.send<{ targetInfos: { url: string }[] }>('Target.getTargets');
      return targetInfos.some(t => t.url.includes('/project/screens/index.html'));
    });
    await control.send('Browser.close').catch(() => {});
    await server.idle();
    const data = await (await fetch(server.url + '/api/config')).json();
    expect(data.snapshots.A.error).toContain('cdp closed');
    expect((await fetch(server.url + '/api/review')).status).toBe(200);
  } finally { control?.close(); await server.close(); await hanging.stop(true); rmSync(root, { recursive: true, force: true }); }
}, 15000);

test('a pass over fresh snapshots hashes each flow once, not once per frame', async () => {
  const { mock } = await import('bun:test');
  const real = await import('../snap/hash');
  let calls = 0;
  const frameHash = real.frameHash;
  mock.module('../snap/hash', () => ({ frameHash: (...a: Parameters<typeof frameHash>) => { calls++; return frameHash(...a); } }));
  const root = mkdtempSync(join(tmpdir(), 'kd-dev-hash-')); cpSync('test/fixtures/kopitiam', root, { recursive: true });
  const server = await startDev(root, { port: 0, watch: false });
  try {
    await server.idle();
    calls = 0;
    await server.refresh(); await server.idle();
    // 3 flows: one update after validation and one after the pass, plus the per-target hashes in targets()
    expect(calls).toBeLessThanOrEqual(3 * 2 + 12);
  } finally { await server.close(); rmSync(root, { recursive: true, force: true }); mock.restore(); }
}, 30000);
