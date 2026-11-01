import { realpathSync, statSync } from 'node:fs';
import { join, relative, isAbsolute, sep } from 'node:path';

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
