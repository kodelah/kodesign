import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Config, FlowDef } from '../config/types';

export function frameHash(root: string, flow: FlowDef, config: Config): string {
  const hash = new Bun.CryptoHasher('sha256');
  const app = join(root, flow.app);
  const files = (dir: string): string[] => readdirSync(join(app, dir), { withFileTypes: true }).flatMap(e => {
    const path = join(dir, e.name);
    return e.isDirectory() ? files(path) : [path];
  });
  const add = (name: string, path: string) => { hash.update(name + '\0'); hash.update(readFileSync(path)); hash.update('\0'); };
  for (const file of files('').sort()) add(file, join(app, file));
  for (const style of config.styles) add(style, join(root, style));
  const { w, h } = flow.frame ?? config.frame;
  hash.update(`${w}x${h}`);
  return hash.digest('hex').slice(0, 12);
}
