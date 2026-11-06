import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SYSTEM_CATEGORIES, type Config, type FrameDef } from './types';

export interface Problem { path: string; message: string }

export function resolveColumns(frames: FrameDef[]): Map<FrameDef, { row: number; col: number }> {
  const next: Record<number, number> = {};
  const out = new Map<FrameDef, { row: number; col: number }>();
  for (const f of frames) {
    const row = f.row ?? 0;
    const col = f.col ?? (next[row] ?? 0);
    next[row] = col + 1;
    out.set(f, { row, col });
  }
  return out;
}

export function checkConfig(config: Config, dir: string): Problem[] {
  const problems: Problem[] = [];
  const add = (path: string, message: string) => problems.push({ path, message });
  const exists = (rel: string) => existsSync(join(dir, rel));
  const flowKeys = new Set<string>();
  const frameIds = new Set<string>();
  const viewsByFlow = new Map<string, Set<string>>();

  config.groups.forEach((g, gi) => g.flows.forEach((flow, fi) => {
    const fp = `groups[${gi}].flows[${fi}]`;
    for (const field of ['key', 'title', 'app'] as const) if (typeof flow[field] !== 'string') add(fp, `flow is missing '${field}'`);
    if (typeof flow.key === 'string' && !/^[A-Za-z0-9_-]+$/.test(flow.key)) add(fp, 'flow key must contain only letters, digits, underscores or hyphens');
    if (flowKeys.has(flow.key)) add(fp, `duplicate flow key '${flow.key}'`);
    flowKeys.add(flow.key);
    if (typeof flow.app === 'string' && !exists(join(flow.app, 'index.html'))) add(fp, `missing ${flow.app}/index.html`);

    const views = new Set<string>();
    const cells = new Map<string, string>();
    const cols = resolveColumns(flow.frames);
    flow.frames.forEach((f, i) => {
      const p = `${fp}.frames[${i}]`;
      for (const field of ['id', 'name', 'view'] as const) if (typeof f[field] !== 'string') add(p, `frame is missing '${field}'`);
      if (typeof f.id === 'string' && /\s/.test(f.id)) add(p, 'frame id must not contain spaces');
      if (typeof f.view === 'string' && !/^[A-Za-z0-9_-]+$/.test(f.view)) add(p, 'frame view must contain only letters, digits, underscores or hyphens');
      if (frameIds.has(f.id)) add(p, `duplicate frame id '${f.id}'`);
      frameIds.add(f.id);
      if (views.has(f.view)) add(p, `duplicate view '${f.view}' in flow '${flow.key}'`);
      views.add(f.view);
      const { row, col } = cols.get(f)!;
      const cell = `${row}:${col}`;
      if (cells.has(cell)) add(p, `frame '${f.id}' sits on row ${row} col ${col} with '${cells.get(cell)}'`);
      cells.set(cell, f.id);
    });
    viewsByFlow.set(flow.key, views);

    flow.edges.forEach((e, i) => {
      for (const v of [e.from, e.to]) if (!views.has(v)) add(`${fp}.edges[${i}]`, `unknown view '${v}' in flow '${flow.key}'`);
    });
  }));

  config.links.forEach((l, i) => {
    const p = `links[${i}]`;
    for (const [key, view] of [[l.from, l.fromView], [l.to, l.toView]] as const) {
      const views = viewsByFlow.get(key);
      if (!views) add(p, `unknown flow '${key}'`);
      else if (view && !views.has(view)) add(p, `unknown view '${view}' in flow '${key}'`);
    }
  });

  config.system.forEach((s, i) => {
    if (!exists(s.file)) add(`system[${i}]`, `missing ${s.file}`);
    if (s.category !== undefined && !SYSTEM_CATEGORIES.includes(s.category)) add(`system[${i}]`, `category must be one of ${SYSTEM_CATEGORIES.join(', ')}`);
  });
  config.styles.forEach((s, i) => { if (!exists(s)) add(`styles[${i}]`, `missing ${s}`); });
  return problems;
}
