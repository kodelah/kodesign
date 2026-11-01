import { test, expect } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { projectPath } from './paths';

test('project paths reject traversal, hidden segments and escaping symlinks', () => {
  const root = mkdtempSync(join(tmpdir(), 'kodesign-path-'));
  try {
    mkdirSync(join(root, 'screens'));
    writeFileSync(join(root, 'screens', 'index.html'), 'ok');
    symlinkSync(tmpdir(), join(root, 'outside'));
    expect(projectPath(root, 'screens/index.html')).toBe(join(root, 'screens/index.html'));
    for (const path of ['%2e%2e/etc/passwd', 'screens/%2e%2e/index.html', '.secret', 'node_modules/a', 'outside/a', 'screens%2findex.html']) expect(projectPath(root, path)).toBeUndefined();
  } finally { rmSync(root, { recursive: true, force: true }); }
});
