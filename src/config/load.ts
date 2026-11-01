import { resolve } from 'node:path';
import { type Config, normalize } from './types';

export const CONFIG_FILE = 'kodesign.config.js';

export async function loadConfig(dir: string): Promise<Config> {
  const file = resolve(dir, CONFIG_FILE);
  let mod: { default?: unknown };
  try {
    // the query defeats the module cache so a watcher can reload edits
    mod = await import(`${file}?t=${Date.now()}`);
  } catch (e) {
    throw new Error(`${CONFIG_FILE}: ${(e as Error).message.replace(/\?t=\d+/, '')}`);
  }
  return normalize(mod.default);
}
