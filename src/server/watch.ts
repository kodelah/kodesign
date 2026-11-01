import { watch } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import type { Config } from '../config/types';

export function watchProject(root: string, config: () => Config, change: (kind: 'review' | 'config') => void) {
  const watcher = watch(root, { recursive: true }, (_, filename) => {
    if (!filename) return;
    const path = filename.toString().split(sep).join('/');
    if (path.split('/').some(p => p.startsWith('.') || p === 'node_modules')) return;
    if (path === 'review.md') { change('review'); return; }
    const c = config();
    const watched = ['kodesign.config.js', 'screens', 'system', ...c.styles, ...c.groups.flatMap(g => g.flows.map(f => f.app)), ...c.system.map(s => s.file)]
      .map(p => relative(root, resolve(root, p)).split(sep).join('/'));
    if (watched.some(p => path === p || path.startsWith(p + '/'))) change('config');
  });
  watcher.on('error', () => change('config'));
  return () => watcher.close();
}
