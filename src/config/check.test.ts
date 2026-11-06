import { expect, test } from 'bun:test';
import { type Config, normalize } from './types';
import { checkConfig } from './check';

const DIR = 'test/fixtures/kopitiam';

function base(): Config {
  return normalize({
    name: 'T',
    styles: ['tokens.css'],
    system: [{ file: 'system/button.html', name: 'Button' }],
    groups: [{ id: 'g', title: 'G', flows: [{
      key: 'order', title: 'Order', app: 'screens/kopitiam',
      frames: [
        { id: 'K-01', name: 'A', view: 'a' },
        { id: 'K-02', name: 'B', view: 'b' },
        { id: 'K-03', name: 'C', view: 'c', row: 1 },
      ],
      edges: [{ from: 'a', to: 'b' }],
    }] }],
  });
}

test('valid config has no problems', () => {
  expect(checkConfig(base(), DIR)).toEqual([]);
});

test('edge to an unknown view', () => {
  const c = base();
  c.groups[0].flows[0].edges = [{ from: 'a', to: 'zzz' }];
  const p = checkConfig(c, DIR);
  expect(p.length).toBe(1);
  expect(p[0].path).toBe('groups[0].flows[0].edges[0]');
  expect(p[0].message).toContain('zzz');
});

test('link to an unknown flow', () => {
  const c = base();
  c.links = [{ from: 'order', to: 'nope' }];
  expect(checkConfig(c, DIR).map(p => p.path)).toEqual(['links[0]']);
});

test('link fromView not in flow', () => {
  const c = base();
  c.links = [{ from: 'order', to: 'order', fromView: 'zzz' }];
  expect(checkConfig(c, DIR).map(p => p.path)).toEqual(['links[0]']);
});

test('duplicate frame ids across flows', () => {
  const c = base();
  c.groups[0].flows.push({ key: 'two', title: 'Two', app: 'screens/kopitiam', frames: [{ id: 'K-01', name: 'X', view: 'x' }], edges: [] });
  expect(checkConfig(c, DIR).map(p => p.path)).toEqual(['groups[0].flows[1].frames[0]']);
});

test('duplicate views within a flow', () => {
  const c = base();
  c.groups[0].flows[0].frames[1].view = 'a';
  const p = checkConfig(c, DIR);
  expect(p.map(x => x.path)).toContain('groups[0].flows[0].frames[1]');
});

test('duplicate flow keys', () => {
  const c = base();
  c.groups[0].flows.push({ key: 'order', title: 'Two', app: 'screens/kopitiam', frames: [], edges: [] });
  expect(checkConfig(c, DIR).map(p => p.path)).toEqual(['groups[0].flows[1]']);
});

test('missing app index.html', () => {
  const c = base();
  c.groups[0].flows[0].app = 'screens/missing';
  const p = checkConfig(c, DIR);
  expect(p.length).toBe(1);
  expect(p[0].message).toContain('screens/missing/index.html');
});

test('missing system file', () => {
  const c = base();
  c.system = [{ file: 'system/nope.html', name: 'X' }];
  expect(checkConfig(c, DIR).map(p => p.path)).toEqual(['system[0]']);
});

test('missing style file', () => {
  const c = base();
  c.styles = ['nope.css'];
  expect(checkConfig(c, DIR).map(p => p.path)).toEqual(['styles[0]']);
});

test('two frames on the same row and column', () => {
  const c = base();
  c.groups[0].flows[0].frames[1].col = 0;
  const p = checkConfig(c, DIR);
  expect(p.length).toBe(1);
  expect(p[0].path).toBe('groups[0].flows[0].frames[1]');
  expect(p[0].message).toContain('col 0');
});

test('a frame without a view is reported', () => {
  const c = base();
  delete (c.groups[0].flows[0].frames[1] as Partial<{ view: string }>).view;
  const p = checkConfig(c, DIR).find(x => x.path === 'groups[0].flows[0].frames[1]')!;
  expect(p.message).toContain('view');
});

test('a flow without a key, title, or app is reported', () => {
  const c = base();
  const flow = c.groups[0].flows[0] as Partial<{ key: string; title: string; app: string }>;
  delete flow.key; delete flow.title; delete flow.app;
  const messages = checkConfig(c, DIR).map(x => x.message).join(' ');
  for (const field of ['key', 'title', 'app']) expect(messages).toContain(field);
});

test('unsafe view and flow names are reported', () => {
  for (const view of ['a b', 'a/b', '..', '']) {
    const c = base(); c.groups[0].flows[0].frames[0].view = view;
    expect(checkConfig(c, DIR).some(p => p.path.endsWith('frames[0]') && p.message.includes('view'))).toBe(true);
  }
  const c = base(); c.groups[0].flows[0].key = 'x/y';
  expect(checkConfig(c, DIR).some(p => p.path === 'groups[0].flows[0]' && p.message.includes('key'))).toBe(true);
});

test('a frame id with a space is reported', () => {
  const c = base();
  c.groups[0].flows[0].frames[0].id = 'K 01';
  expect(checkConfig(c, DIR).map(p => p.path)).toEqual(['groups[0].flows[0].frames[0]']);
});

test('unknown system category', () => {
  const c = base();
  c.system = [{ file: 'system/button.html', name: 'Button', category: 'widgets' as never }, { file: 'system/button.html', name: 'Button', category: 'patterns' }];
  expect(checkConfig(c, DIR).map(p => p.message)).toEqual(['category must be one of components, patterns, states']);
});
