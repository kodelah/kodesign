import { readFileSync, statSync } from 'node:fs';
import type { Config } from '../config/types';
import { layout } from '../layout/layout';
import { edgePaths } from '../layout/edges';
import { snapshotPath } from './paths';
import type { ViewerData, SnapshotInfo } from './types';

export function viewerData(root: string, config: Config): ViewerData {
  const lay = layout(config);
  const snapshots: Record<string, SnapshotInfo> = {};
  for (const f of lay.frames) {
    const rel = `${f.flow}/${f.view}`;
    const read = (ext: string) => { const file = snapshotPath(root, rel + ext); return file ? readFileSync(file, 'utf8') : undefined; };
    const hash = read('.hash');
    const error = read('.error')?.split('\n')[0];
    const full = snapshotPath(root, rel + '.webp');
    const thumb = snapshotPath(root, rel + '.thumb.webp');
    const available = !!full && !!thumb;
    snapshots[f.id] = { available, hash: !error ? hash : undefined, error,
      version: full && available ? `${hash ?? 'old'}-${statSync(full).mtimeMs}` : '' };
  }
  return { config, layout: lay, edges: edgePaths(config, lay), snapshots };
}
