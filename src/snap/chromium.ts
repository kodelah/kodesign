import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PLAYWRIGHT_BINS = [
  'chrome-linux64/chrome',
  'chrome-linux/chrome',
  'chrome-headless-shell-linux64/chrome-headless-shell',
  'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
  'chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium',
  'chrome-headless-shell-mac-arm64/chrome-headless-shell',
  'chrome-headless-shell-mac-x64/chrome-headless-shell',
];
const PATH_NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'brave-browser', 'microsoft-edge'];
const MAC_APPS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
];

function playwrightCandidates(home: string): string[] {
  const cache = join(home, '.cache', 'ms-playwright');
  if (!existsSync(cache)) return [];
  const build = (name: string) => Number(/^chromium(?:_headless_shell)?-(\d+)$/.exec(name)?.[1] ?? -1);
  const dirs = readdirSync(cache).filter(d => build(d) >= 0)
    .sort((a, b) => build(b) - build(a) || (a.includes('headless') ? 1 : -1));
  return dirs.flatMap(d => PLAYWRIGHT_BINS.map(b => join(cache, d, b)));
}

export function findChromium(env: Record<string, string | undefined> = process.env, home: string = homedir()): string | undefined {
  const candidates = [
    ...(env.KODESIGN_CHROME ? [env.KODESIGN_CHROME] : []),
    ...playwrightCandidates(home),
    ...PATH_NAMES.map(n => Bun.which(n, { PATH: env.PATH ?? '' })).filter((p): p is string => !!p),
    ...MAC_APPS,
  ];
  return candidates.find(p => existsSync(p));
}

export interface Browser { wsUrl: string; close(): Promise<void> }
export async function launchChromium(bin: string, timeoutMs = 10000): Promise<Browser> {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const profile = mkdtempSync(join(tmpdir(), 'kodesign-chrome-'));
  let proc: ReturnType<typeof Bun.spawn>;
  try {
    proc = Bun.spawn([bin, '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdout: 'ignore', stderr: 'pipe' });
  } catch (e) { rmSync(profile, { recursive: true, force: true }); throw e; }
  let closing: Promise<void> | undefined;
  const close = () => closing ??= (async () => {
    proc.kill();
    let killTimer: ReturnType<typeof setTimeout>;
    try {
      await Promise.race([proc.exited, new Promise<void>(resolve => {
        killTimer = setTimeout(() => { proc.kill('SIGKILL'); resolve(); }, 100);
      })]);
      await proc.exited;
    } finally { clearTimeout(killTimer!); }
    rmSync(profile, { recursive: true, force: true });
  })();
  let timer: ReturnType<typeof setTimeout>;
  try {
    const wsUrl = await new Promise<string>((resolve, reject) => {
      let stderr = '';
      timer = setTimeout(() => reject(new Error(`chromium did not start in ${timeoutMs} ms`)), timeoutMs);
      const read = (async () => {
        for await (const chunk of proc.stderr as ReadableStream<Uint8Array>) {
          stderr += new TextDecoder().decode(chunk);
          const match = /DevTools listening on (ws:\/\/\S+)/.exec(stderr);
          if (match) resolve(match[1]);
        }
      })();
      proc.exited.then(async () => { await Promise.race([read, Bun.sleep(10)]); reject(new Error(`chromium exited: ${stderr.split('\n')[0]}`)); });
      read.catch(reject);
    });
    return { wsUrl, close };
  } catch (e) { await close(); throw e; }
  finally { clearTimeout(timer!); }
}
