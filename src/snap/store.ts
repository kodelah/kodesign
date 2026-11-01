import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Config } from '../config/types';
import { capture } from './capture';
import { Cdp } from './cdp';
import { frameHash } from './hash';

export interface SnapTarget { flow: string; view: string; url: string; w: number; h: number; hash: string }
export type SnapStatus = 'snapped' | 'skipped' | 'failed';
export interface SnapResult { flow: string; view: string; status: SnapStatus; error?: string }
export const snapDir = (root: string): string => join(root, '.kodesign', 'snaps');
export const fileUrl = (root: string, app: string, view: string): string => pathToFileURL(join(root, app, 'index.html')).href + '?screen=' + encodeURIComponent(view);
export function targets(config: Config, root: string, toUrl: (app: string, view: string) => string): SnapTarget[] {
  return config.groups.flatMap(g => g.flows.flatMap(flow => {
    const hash = frameHash(root, flow, config);
    return flow.frames.map(f => ({ flow: flow.key, view: f.view, url: toUrl(flow.app, f.view), ...flow.frame ?? config.frame, hash }));
  }));
}
function atomic(path: string, data: string | Uint8Array) {
  const temp = `${path}.${crypto.randomUUID()}.tmp`;
  try { writeFileSync(temp, data); renameSync(temp, path); }
  finally { rmSync(temp, { force: true }); }
}
async function frameLock(base: string): Promise<() => void> {
  const lock = base + '.lock';
  const deadline = Date.now() + 30000;
  while (true) {
    try {
      mkdirSync(lock);
      return () => rmdirSync(lock);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      // shortcut: a killed writer leaves a lock; remove it manually after confirming no writer is active.
      if (Date.now() >= deadline) throw new Error(`snapshot locked: ${lock}`);
      await Bun.sleep(25);
    }
  }
}
export async function snapTargets(cdp: Cdp, root: string, list: SnapTarget[], opts: { force?: boolean; concurrency?: number; timeoutMs?: number; onResult?: (r: SnapResult) => void } = {}): Promise<SnapResult[]> {
  const results: SnapResult[] = new Array(list.length);
  const queue = list.map((_, i) => i);
  const timedOut: number[] = [];
  let retrying = false;
  const worker = async () => {
    while (queue.length) {
      const i = queue.shift()!;
      const t = list[i];
      const dir = join(snapDir(root), t.flow);
      const base = join(dir, t.view);
      let result: SnapResult;
      let unlock: (() => void) | undefined;
      mkdirSync(dir, { recursive: true });
      try {
        unlock = await frameLock(base);
        if (!opts.force && existsSync(base + '.hash') && readFileSync(base + '.hash', 'utf8') === t.hash && existsSync(base + '.webp') && existsSync(base + '.thumb.webp')) {
          result = { flow: t.flow, view: t.view, status: 'skipped' };
        } else {
          const image = await capture(cdp, { url: t.url, w: t.w, h: t.h, timeoutMs: opts.timeoutMs });
          rmSync(base + '.hash', { force: true });
          atomic(base + '.webp', image.full);
          atomic(base + '.thumb.webp', image.thumb);
          atomic(base + '.hash', t.hash);
          rmSync(base + '.error', { force: true });
          result = { flow: t.flow, view: t.view, status: 'snapped' };
        }
      } catch (e) {
        const error = (e instanceof Error ? e.message : String(e)).split('\n')[0];
        if (unlock) {
          rmSync(base + '.hash', { force: true });
          atomic(base + '.error', error);
        }
        result = { flow: t.flow, view: t.view, status: 'failed', error };
      }
      finally { unlock?.(); }
      results[i] = result;
      // a timeout on the first pass is usually load from the other tabs, so it gets one quiet retry before being reported
      if (!retrying && result.status === 'failed' && result.error?.startsWith('timeout after')) { timedOut.push(i); continue; }
      opts.onResult?.(result);
    }
  };
  const concurrency = Math.max(1, Math.min(4, Math.floor(opts.concurrency || 4)));
  await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, worker));
  retrying = true; queue.push(...timedOut);
  await worker();
  return results;
}
