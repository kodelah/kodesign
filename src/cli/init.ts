import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES = resolve(dirname(fileURLToPath(import.meta.url)), '../../templates');
// npm strips files named .gitignore from packages, so the template is stored without the dot
const FILES: [string, string][] = [
  ['tokens.css', 'tokens.css'],
  ['styles.css', 'styles.css'],
  ['screens/sample/index.html', 'screens/sample/index.html'],
  ['system/button.html', 'system/button.html'],
  ['review.md', 'review.md'],
  ['skill/SKILL.md', '.claude/skills/kodesign/SKILL.md'],
  // last, so a crash part way leaves no config and a re-run is allowed
  ['kodesign.config.js', 'kodesign.config.js'],
];
export const POINTER = 'Design project: read .claude/skills/kodesign/SKILL.md before changing screens, components, or review.md.';

function appendLine(file: string, line: string): 'created' | 'updated' | 'kept' {
  if (!existsSync(file)) { appendFileSync(file, `${line}\n`); return 'created'; }
  const text = readFileSync(file, 'utf8');
  if (text.split(/\r?\n/).includes(line)) return 'kept';
  appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`);
  return 'updated';
}

export function runInit(dir: string, out: (line: string) => void): number {
  if (existsSync(join(dir, 'kodesign.config.js'))) { out(`kodesign.config.js already exists in ${dir}`); return 1; }
  try { return write(dir, out); }
  catch (e) { out(`cannot create a project in ${dir}: ${(e as Error).message.split('\n')[0]}`); return 1; }
}

function write(dir: string, out: (line: string) => void): number {
  mkdirSync(dir, { recursive: true });
  for (const [from, to] of FILES) {
    const target = join(dir, to);
    if (existsSync(target)) { out(`kept ${to}`); continue; }
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(TEMPLATES, from), target);
    out(`created ${to}`);
  }
  out(`${appendLine(join(dir, '.gitignore'), readFileSync(join(TEMPLATES, 'gitignore'), 'utf8').trim())} .gitignore`);
  for (const name of ['CLAUDE.md', 'AGENTS.md']) out(`${appendLine(join(dir, name), POINTER)} ${name}`);
  out('next: kodesign dev');
  return 0;
}
