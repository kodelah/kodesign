import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkConfig } from '../config/check';
import { loadConfig } from '../config/load';
import { findChromium, launchChromium } from '../snap/chromium';
import { Cdp } from '../snap/cdp';
import { targets, fileUrl, snapTargets } from '../snap/store';

export async function runSnap(dir: string, out: (line: string) => void, opts: { force?: boolean; chromium?: string } = {}): Promise<number> {
  dir = resolve(dir);
  try {
    const config = await loadConfig(dir);
    const problems = checkConfig(config, dir);
    for (const p of problems) out(`${p.path}: ${p.message}`);
    if (problems.length) return 1;
    const bin = opts.chromium ?? findChromium();
    if (!bin || !existsSync(bin)) {
      out('no chromium found: install Chrome, Chromium, Brave, or Edge, or set KODESIGN_CHROME to a binary');
      return 1;
    }
    const list = targets(config, dir, (app, view) => fileUrl(dir, app, view));
    const browser = await launchChromium(bin);
    let cdp: Cdp | undefined;
    try {
      cdp = await Cdp.connect(browser.wsUrl);
      const results = await snapTargets(cdp, dir, list, { force: opts.force, onResult: r => {
        out(`${r.status} ${r.flow}/${r.view}${r.error ? ': ' + r.error : ''}`);
      } });
      const count = (status: string) => results.filter(r => r.status === status).length;
      out(`snapped ${count('snapped')}, skipped ${count('skipped')}, failed ${count('failed')}`);
      return count('failed') ? 1 : 0;
    } finally { cdp?.close(); await browser.close(); }
  } catch (e) { out((e instanceof Error ? e.message : String(e)).split('\n')[0]); return 1; }
}
