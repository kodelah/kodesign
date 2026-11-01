import { realpathSync, statSync, existsSync } from 'node:fs';
import { join, relative, isAbsolute, sep, dirname } from 'node:path';

export function projectPath(root: string, encoded: string): string | undefined {
  try {
    const parts = encoded.split('/').map(decodeURIComponent);
    if (parts.some(p => !p || p.startsWith('.') || p === 'node_modules' || p.includes('/') || p.includes('\\') || p.includes('\0'))) return;
    const base = realpathSync(root);
    const file = realpathSync(join(base, ...parts));
    const rel = relative(base, file);
    if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel) || !statSync(file).isFile()) return;
    // Symlinks must not bypass hidden or dependency directory restrictions.
    if (rel.split(sep).some(p => p.startsWith('.') || p === 'node_modules')) return;
    return file;
  } catch { return; }
}

export function snapshotPath(root: string, encoded: string): string | undefined {
  try {
    const cache = join(root, '.kodesign', 'snaps');
    const rel = relative(realpathSync(root), realpathSync(cache));
    if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) return;
    return projectPath(cache, encoded);
  } catch { return; }
}

export function safeSnapshotDirectory(root: string, flow = ''): boolean {
  try {
    let ancestor = join(root, '.kodesign', 'snaps', flow);
    while (!existsSync(ancestor)) ancestor = dirname(ancestor);
    const rel = relative(realpathSync(root), realpathSync(ancestor));
    return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
  } catch { return false; }
}
