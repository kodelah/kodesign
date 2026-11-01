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
