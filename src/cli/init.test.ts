import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { POINTER, runInit } from './init';
import { runCheck } from './check';
import { runSnap } from './snap';

const temp = () => mkdtempSync(join(tmpdir(), 'kd-init-'));
const quiet = () => {};
function files(dir: string, base = dir): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) Object.assign(out, files(p, base));
    else out[relative(base, p)] = readFileSync(p, 'utf8');
  }
  return out;
}

test('creates a project that passes check', async () => {
  const dir = temp();
  expect(runInit(dir, quiet)).toBe(0);
  const lines: string[] = [];
  expect(await runCheck(dir, l => lines.push(l))).toBe(0);
  expect(lines).toEqual(['ok: 2 frames, 1 flows, 1 components']);
});

test('the new project snaps with no failures', async () => {
  const dir = temp();
  runInit(dir, quiet);
  const lines: string[] = [];
  expect(await runSnap(dir, l => lines.push(l))).toBe(0);
  expect(lines.at(-1)).toBe('snapped 2, skipped 0, failed 0');
  const snap = (v: string) => readFileSync(join(dir, '.kodesign/snaps/sample', `${v}.webp`));
  expect(snap('welcome').equals(snap('home'))).toBe(false);
}, 30000);

test('refuses a second run and changes nothing', () => {
  const dir = temp();
  runInit(dir, quiet);
  const before = files(dir);
  const lines: string[] = [];
  expect(runInit(dir, l => lines.push(l))).toBe(1);
  expect(lines).toEqual([`kodesign.config.js already exists in ${dir}`]);
  expect(files(dir)).toEqual(before);
});

test('keeps user files and appends pointers once', () => {
  const dir = temp();
  writeFileSync(join(dir, 'CLAUDE.md'), '# Mine\n');
  writeFileSync(join(dir, '.gitignore'), 'node_modules/\n');
  writeFileSync(join(dir, 'styles.css'), '/* mine */');
  const lines: string[] = [];
  runInit(dir, l => lines.push(l));
  const claude = readFileSync(join(dir, 'CLAUDE.md'), 'utf8');
  expect(claude.startsWith('# Mine')).toBe(true);
  expect(claude.split(POINTER).length - 1).toBe(1);
  expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe('node_modules/\n.kodesign/\n');
  expect(readFileSync(join(dir, 'styles.css'), 'utf8')).toBe('/* mine */');
  expect(lines).toContain('kept styles.css');
  expect(lines).toContain('updated CLAUDE.md');
  expect(lines.at(-1)).toBe('next: kodesign dev');
});

test('pointer is not duplicated', () => {
  const dir = temp();
  writeFileSync(join(dir, 'AGENTS.md'), `${POINTER}\n`);
  const lines: string[] = [];
  runInit(dir, l => lines.push(l));
  expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).toBe(`${POINTER}\n`);
  expect(lines).toContain('kept AGENTS.md');
});

test('creates a missing directory', async () => {
  const dir = join(temp(), 'new', 'design');
  expect(runInit(dir, quiet)).toBe(0);
  expect(await runCheck(dir, quiet)).toBe(0);
});

test('the skill names every command and the review grammar', () => {
  const dir = temp();
  runInit(dir, quiet);
  const skill = readFileSync(join(dir, '.claude/skills/kodesign/SKILL.md'), 'utf8');
  expect(skill.startsWith('---\nname: kodesign\n')).toBe(true);
  for (const s of ['.scr[hidden]', 'KODESIGN_CHROME', 'kodesign check', 'kodesign snap', 'kodesign dev', 'review.md', '  - agent ', '/flow?frame=', 'data-screen-root', '?screen=', '?start=']) expect(skill).toContain(s);
  expect(skill).not.toContain('—');
});

test('a flag is not taken for a directory', () => {
  const r = Bun.spawnSync(['bun', 'bin/kodesign.ts', 'init', '--x'], { cwd: process.cwd() });
  expect(r.exitCode).toBe(2);
  expect(require('node:fs').existsSync('--x')).toBe(false);
});

test('a path that is a file gives one line and exit 1', () => {
  const file = join(temp(), 'taken');
  writeFileSync(file, 'x');
  const lines: string[] = [];
  expect(runInit(file, l => lines.push(l))).toBe(1);
  expect(lines.length).toBe(1);
  expect(lines[0]).toStartWith('cannot create a project in ');
});
