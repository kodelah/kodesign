import { expect, test } from 'bun:test';
import { cpSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runSnap } from './snap';
async function project(fixture: string, fn: (root: string) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), 'kd-cli-'));
  try { cpSync(`test/fixtures/${fixture}`, root, { recursive: true }); await fn(root); }
  finally { rmSync(root, { recursive: true, force: true }); }
}
test('snaps the fixture project twice', async () => {
  await project('kopitiam', async root => {
    const lines: string[] = [];
    expect(await runSnap(root, l => lines.push(l))).toBe(0);
    expect(lines.at(-1)).toBe('snapped 12, skipped 0, failed 0');
    lines.length = 0;
    expect(await runSnap(root, l => lines.push(l))).toBe(0);
    expect(lines.at(-1)).toBe('snapped 0, skipped 12, failed 0');
  });
}, 30000);
test('reports failures and exits 1', async () => {
  await project('broken', async root => {
    const lines: string[] = [];
    expect(await runSnap(root, l => lines.push(l))).toBe(1);
    expect(lines.some(l => /^failed throws\/boom: .*boom/.test(l))).toBe(true);
    expect(lines.at(-1)).toBe('snapped 0, skipped 0, failed 2');
  });
});
test('no chromium prints the hint', async () => {
  const lines: string[] = [];
  expect(await runSnap('test/fixtures/kopitiam', l => lines.push(l), { chromium: '/nope/chrome' })).toBe(1);
  expect(lines).toHaveLength(1);
  expect(lines[0]).toStartWith('no chromium found');
});
test('a broken config stops before launching', async () => {
  await project('kopitiam', async root => {
    const file = join(root, 'kodesign.config.js');
    writeFileSync(file, readFileSync(file, 'utf8').replace("to: 'menu'", "to: 'zzz'"));
    const lines: string[] = [];
    expect(await runSnap(root, l => lines.push(l))).toBe(1);
    expect(lines.join('\n')).toContain("unknown view 'zzz'");
    expect(lines.some(l => l.startsWith('snapped '))).toBe(false);
  });
});
