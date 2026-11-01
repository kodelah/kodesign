import { expect, test } from 'bun:test';
import { loadConfig } from '../config/load';
import { normalize } from '../config/types';
import { edgePaths } from './edges';
import { layout } from './layout';

const fixture = await loadConfig('test/fixtures/kopitiam');
const lay = layout(fixture);
const paths = edgePaths(fixture, lay);

test('one path per edge plus one per link', () => {
  expect(paths.length).toBe(14);
  expect(paths.filter(p => p.kind === 'link').length).toBe(2);
});

test('a labelled edge has a label at its midpoint', () => {
  const p = paths.find(p => p.label === 'Order now')!;
  const [splash, menu] = lay.frames;
  expect(p.labelAt![0]).toBeGreaterThan(splash.x + splash.w);
  expect(p.labelAt![0]).toBeLessThan(menu.x);
  expect(p.labelAt![1]).toBe(splash.y + splash.h / 2);
});

test('alt edges are marked', () => {
  expect(paths.find(p => p.label === 'Add more')!.alt).toBe(true);
  expect(paths.find(p => p.label === 'Order now')!.alt).toBe(false);
});

test('links run through the corridor above the target lane', () => {
  const link = paths.find(p => p.label === 'Order complete · earn a stamp')!;
  const loyalty = lay.lanes.find(l => l.key === 'loyalty')!;
  expect(link.labelAt![1]).toBe(loyalty.y - 84);
  expect(link.alt).toBe(true);
});

test('a link with no views uses last and first frames', () => {
  const c = normalize({ name: 'x', groups: [{ id: 'g', title: 'G', flows: [
    { key: 'a', title: 'A', app: 'x', frames: [{ id: '1', name: '1', view: 'one' }, { id: '2', name: '2', view: 'two' }] },
    { key: 'b', title: 'B', app: 'x', frames: [{ id: '3', name: '3', view: 'three' }] },
  ] }], links: [{ from: 'a', to: 'b' }] });
  const l = layout(c);
  const [p] = edgePaths(c, l);
  const two = l.frames[1];
  expect(p.d.startsWith(`M ${two.x + two.w / 2} ${two.y + two.h + 6}`)).toBe(true);
});
