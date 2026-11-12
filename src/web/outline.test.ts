import { expect, test } from 'bun:test';
import { normalize } from '../config/types';
import { link, locate, outline, search, tag } from './outline';

const config = normalize({
  frame: { w: 390, h: 844 },
  groups: [
    { id: 'p6', title: 'Finish', flows: [
      { key: 'roles', title: 'Editors and roles', app: 'a', frames: [{ id: 'P6-15', name: 'Empty', view: 's15' }, { id: 'P6-16', name: 'Pending', view: 's16' }] },
      { key: 'roles-desk', title: 'Editors and roles · desktop', app: 'a', frame: { w: 1280, h: 800 }, frames: [{ id: 'P6-26', name: 'Owner desktop', view: 's26' }] },
      { key: 'kopi-order', title: 'Kopi · Order', app: 'a', frames: [{ id: 'K-1', name: 'Menu', view: 'm' }] },
      { key: 'kopi-loyal', title: 'Kopi · Loyalty', app: 'a', frames: [{ id: 'K-2', name: 'Stamps', view: 's' }] },
    ] },
    { id: 'marketing', title: 'Marketing site', flows: [{ key: 'landing', title: 'Landing', app: 'a', frame: { w: 1280, h: 2400 }, frames: [{ id: 'L-01', name: 'Landing', view: 'home' }] }] },
  ],
});
const review = { nextId: 3, screens: [{ frame: 'P6-16', name: 'Pending', status: 'draft' as const, line: 1, notes: [
  { id: 1, open: true, text: 'a', replies: [], line: 2 }, { id: 2, open: false, text: 'b', replies: [], line: 3 }] }] };

test('folds a desktop flow into the flow it extends and counts devices and open notes', () => {
  const [p6, marketing] = outline(config, review);
  expect(p6.entries.map(e => e.title)).toEqual(['Editors and roles', 'Kopi · Order', 'Kopi · Loyalty']);
  expect(p6.entries[0]).toMatchObject({ keys: ['roles', 'roles-desk'], phone: 2, desktop: 1, notes: 1 });
  expect(p6.entries[0].frames.map(f => f.id)).toEqual(['P6-15', 'P6-16', 'P6-26']);
  expect(p6).toMatchObject({ tag: 'P6', screens: 5, notes: 1 });
  expect(marketing).toMatchObject({ tag: 'MA', screens: 1 });
  expect(marketing.entries[0]).toMatchObject({ phone: 0, desktop: 1 });
});

test('searches flows and screens by id or name', () => {
  const sections = outline(config, review);
  expect(search(sections, 'p6-2').map(m => m.frame?.id)).toEqual(['P6-26']);
  expect(search(sections, 'loyal').map(m => m.frame?.id ?? m.entry.title)).toEqual(['Kopi · Loyalty']);
  expect(search(sections, '  ')).toEqual([]);
  expect(locate(sections, 'P6-26')?.entry.title).toBe('Editors and roles');
  expect(tag('p12')).toBe('P12');
});

test('link reads page, screen and view from the address', () => {
  expect(link('?page=p6&screen=P6-16&view=grid')).toEqual({ page: 'p6', screen: 'P6-16', view: 'grid' });
  expect(link('?frame=K-1&view=free')).toEqual({ page: '', screen: 'K-1', view: 'canvas' });
  expect(link('?view=canvas').view).toBe('canvas');
  expect(link('?view=zoom').view).toBe('');
  expect(link('')).toEqual({ page: '', screen: '', view: '' });
});
