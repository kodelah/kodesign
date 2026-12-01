import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfig } from '../config/load';
import { checkConfig } from '../config/check';
import { parseReview } from '../review/parse';
import { targets, snapTargets } from '../snap/store';
import { findChromium, launchChromium, type Browser } from '../snap/chromium';
import { Cdp } from '../snap/cdp';
import { projectPath, snapshotPath, safeSnapshotDirectory } from './paths';
import { viewerData } from './state';
import { readReview, mutateReview, invalidateApprovals, ReviewError } from './review';
import { watchProject } from './watch';
import { viewerAssets } from './assets';
import type { ViewerData, ViewerEvent } from './types';

export interface DevOptions { port?: number; hostname?: string; allowedHosts?: string[]; chromium?: string; watch?: boolean; snapshots?: boolean; out?: (line: string) => void }
export interface DevServer { url: string; refresh(): Promise<void>; idle(): Promise<void>; close(): Promise<void> }
export async function startDev(root: string, opts: DevOptions = {}): Promise<DevServer> {
  root = resolve(root);
  const validated = async () => {
    const config = await loadConfig(root);
    const problems = checkConfig(config, root);
    if (problems.length) throw new Error(`${problems[0].path}: ${problems[0].message}`);
    return viewerData(root, config);
  };
  let data: ViewerData = await validated();
  let stopped = false; let dirty = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let browser: Browser | undefined; let cdp: Cdp | undefined; let attempted = false;
  const clients = new Set<Bun.ServerWebSocket<undefined>>();
  const out = opts.out ?? console.log;
  const broadcast = (event: ViewerEvent) => { if (!stopped) for (const client of clients) if (client.readyState === 1) client.send(JSON.stringify(event)); };
  const error = (e: unknown) => { const message = (e instanceof Error ? e.message : String(e)).split('\n')[0]; out(message); broadcast({ type: 'error', message }); };
  const update = () => {
    data = viewerData(root, data.config);
    if (invalidateApprovals(root, data)) broadcast({ type: 'review' });
  };
  update();
  const allowed = new Set(opts.allowedHosts ?? []);
  const hostAllowed = (h: string) => h === 'localhost' || /^[\d.]+$|^\[/.test(h) || allowed.has(h);
  // compared by host, not scheme, because a proxy in front terminates https
  const originAllowed = (origin: string | null, url: URL) => { if (!origin) return true; try { const o = new URL(origin); return o.host === url.host || allowed.has(o.hostname); } catch { return false; } };
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  const fail = (message: string, status = 400) => json({ error: message }, status);
  const server = Bun.serve<undefined>({
    hostname: opts.hostname ?? '127.0.0.1', port: opts.port ?? 4321, maxRequestBodySize: 65536,
    websocket: { open(ws) { clients.add(ws); }, close(ws) { clients.delete(ws); }, message() {} },
    async fetch(req, server) {
      const url = new URL(req.url); const path = url.pathname;
      // a DNS name in Host means a rebinding page unless the owner named it, for a proxy such as tailscale serve
      if (!hostAllowed(url.hostname)) return fail('host not allowed', 403);
      try {
        if (path === '/favicon.ico') return new Response(null, { status: 204 });
        if (path === '/manifest.webmanifest') return Response.json({
          name: `${data.config.name} design`, short_name: data.config.name, start_url: '/', scope: '/', display: 'standalone',
          background_color: '#101012', theme_color: '#101012',
          icons: [192, 512].map(n => ({ src: `/assets/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any maskable' })),
        }, { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-cache' } });
        if (path === '/ws') {
          if (!originAllowed(req.headers.get('origin'), url)) return fail('foreign origin', 403);
          if (server.upgrade(req, { data: undefined })) return;
          return fail('websocket upgrade required');
        }
        if (path === '/api/config' && req.method === 'GET') { data = viewerData(root, data.config); return json(data); }
        if (path === '/api/review') {
          if (req.method === 'GET') return json(parseReview(readReview(root)));
          if (req.method !== 'POST' && req.method !== 'PATCH') return fail('invalid method');
          if (!originAllowed(req.headers.get('origin'), url)) return fail('foreign origin', 403);
          if (!req.headers.get('content-type')?.startsWith('application/json')) return fail('JSON content type required');
          let body: unknown;
          try { body = await req.json(); } catch { return fail('invalid JSON'); }
          data = viewerData(root, data.config);
          const review = mutateReview(root, data, req.method, body);
          broadcast({ type: 'review' });
          return json(review, req.method === 'POST' ? 201 : 200);
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') return fail('invalid method');
        if (path.startsWith('/project/')) {
          const file = projectPath(root, path.slice(9));
          return file ? new Response(Bun.file(file), { headers: { 'Cache-Control': 'no-store' } }) : new Response('Not found', { status: 404 });
        }
        if (path.startsWith('/snaps/')) {
          const rel = path.slice(7);
          const file = /^[\w-]+\/[\w-]+(?:\.thumb)?\.webp$/.test(rel) ? snapshotPath(root, rel) : undefined;
          return file ? new Response(Bun.file(file), { headers: { 'Cache-Control': 'no-cache' } }) : new Response('Not found', { status: 404 });
        }
        if (['/', '/flow', '/system', '/notes'].includes(path) || path.startsWith('/assets/')) {
          const assets = await viewerAssets();
          const asset = assets.get(path.startsWith('/assets/') ? path : '/');
          if (asset) return new Response(asset, { headers: { 'Cache-Control': 'no-cache' } });
        }
        return new Response('Not found', { status: 404 });
      } catch (e) { return fail((e as Error).message.split('\n')[0], e instanceof ReviewError ? e.status : 500); }
    },
  });
  const host = server.hostname === '0.0.0.0' ? '127.0.0.1' : server.hostname;
  const url = `http://${host}:${server.port}`;
  async function captureStale() {
    if (opts.snapshots === false || stopped) return;
    if (!safeSnapshotDirectory(root) || data.config.groups.some(g => g.flows.some(f => !safeSnapshotDirectory(root, f.key)))) throw new Error('snapshot cache must stay inside the project root');
    if (!attempted) {
      attempted = true;
      const bin = opts.chromium ?? findChromium();
      if (!bin || !existsSync(bin)) { out('no chromium found: install Chrome, Chromium, Brave, or Edge, or set KODESIGN_CHROME to a binary'); return; }
      browser = await launchChromium(bin);
      if (stopped) { await browser.close(); return; }
      cdp = await Cdp.connect(browser.wsUrl);
    }
    if (!cdp || stopped) return;
    const list = targets(data.config, root, (app, view) => `${url}/project/${app.split('/').map(encodeURIComponent).join('/')}/index.html?screen=${encodeURIComponent(view)}`);
    await snapTargets(cdp, root, list, { onResult(result) {
      if (stopped || result.status === 'skipped') return;
      broadcast({ type: 'snap', frame: data.layout.frames.find(f => f.flow === result.flow && f.view === result.view)?.id });
    } });
    if (!stopped) update();
  }
  function refresh(): Promise<void> {
    if (stopped) return Promise.resolve();
    dirty = true;
    if (!running) running = (async () => {
      while (dirty && !stopped) {
        dirty = false;
        try { data = await validated(); update(); broadcast({ type: 'config' }); await captureStale(); }
        catch (e) { error(e); }
      }
    })().finally(() => { running = undefined; });
    return running;
  }
  let unwatch: (() => void) | undefined;
  try {
    if (opts.watch !== false) unwatch = watchProject(root, () => data.config, kind => {
      if (stopped) return;
      if (kind === 'review') {
        try { update(); broadcast({ type: 'review' }); } catch (e) { error(e); }
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(() => { timer = undefined; void refresh(); }, 100);
    });
  } catch (e) { await server.stop(true); throw e; }
  void refresh();
  let closing: Promise<void> | undefined;
  return {
    url, refresh,
    async idle() { while (timer || running) { if (running) await running; else await Bun.sleep(15); } },
    close() {
      return closing ??= (async () => {
        stopped = true; clearTimeout(timer); timer = undefined; unwatch?.();
        for (const client of clients) client.close();
        cdp?.close(); await browser?.close(); await running;
        await server.stop(true);
      })();
    },
  };
}
