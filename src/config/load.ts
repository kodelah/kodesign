import { resolve } from 'node:path';
import { type Config, normalize } from './types';

export const CONFIG_FILE = 'kodesign.config.js';

export async function loadConfig(dir: string): Promise<Config> {
  const file = resolve(dir, CONFIG_FILE);
  try {
    // the query defeats the module cache so a watcher can reload edits
    const mod: { default?: unknown } = await import(`${file}?t=${Date.now()}`);
    if (typeof mod.default !== 'object' || mod.default === null) throw new Error('default export must be an object');
    return normalize(mod.default);
  } catch (e) {
    throw new Error(`${CONFIG_FILE}: ${(e as Error).message.split('\n')[0].replace(/\?t=\d+/, '')}`);
  }
}
