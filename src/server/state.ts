import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Config } from '../config/types';
import { layout } from '../layout/layout';
import { edgePaths } from '../layout/edges';
import { snapDir } from '../snap/store';
import type { ViewerData, SnapshotInfo } from './types';

export function viewerData(root: string, config: Config): ViewerData {
  const lay = layout(config);
  const snapshots: Record<string, SnapshotInfo> = {};
  for (const f of lay.frames) {
    const base = join(snapDir(root), f.flow, f.view);
    const read = (ext: string) => existsSync(base + ext) ? readFileSync(base + ext, 'utf8') : undefined;
    const hash = read('.hash');
    const error = read('.error')?.split('\n')[0];
    const available = existsSync(base + '.webp') && existsSync(base + '.thumb.webp');
    snapshots[f.id] = { available, hash: !error ? hash : undefined, error,
      version: available ? `${hash ?? 'old'}-${statSync(base + '.webp').mtimeMs}` : '' };
  }
  return { config, layout: lay, edges: edgePaths(config, lay), snapshots };
}
