import { expect, test } from 'bun:test';
import { type Config, normalize } from '../config/types';
import { layout } from './layout';

function configA(): Config {
  return normalize({
    name: 'A',
    groups: [{ id: 'g', title: 'G', flows: [{
      key: 'f', title: 'F', app: 'x',
      frames: [
        { id: 'a', name: 'A', view: 'a' },
        { id: 'b', name: 'B', view: 'b' },
        { id: 'c', name: 'C', view: 'c', row: 1, col: 0 },
      ],
    }] }],
  });
}

test('frames sit on the column and row grid', () => {
  const [a, b, c] = layout(configA()).frames;
  expect([a.x, a.y, a.w, a.h]).toEqual([70, 358, 390, 760]);
  expect([b.x, b.y]).toEqual([630, 358]);
  expect([c.x, c.y]).toEqual([70, 1338]);
  expect(a).toMatchObject({ id: 'a', flow: 'f', view: 'a', name: 'A' });
});

test('lane and group boxes wrap the frames', () => {
  const l = layout(configA());
  expect(l.lanes[0]).toEqual({ key: 'f', title: 'F', x: 70, y: 320, w: 950, h: 1778 });
  expect(l.groups[0]).toEqual({ id: 'g', title: 'G', x: 0, y: 70, w: 1090, h: 2148, screens: 3 });
});

test('world has a margin', () => {
  expect(layout(configA()).world).toEqual({ w: 1160, h: 2478 });
});

test('a second group starts below the first with the group gap', () => {
  const c = configA();
  c.groups.push({ id: 'h', title: 'H', flows: [{ key: 'g', title: 'G', app: 'x', frames: [{ id: 'd', name: 'D', view: 'd' }], edges: [] }] });
  const l = layout(c);
  expect(l.lanes[1].y).toBe(2788);
  expect(l.groups[1].y).toBe(2538);
});

test('a flow with its own frame size uses it', () => {
  const c = configA();
  c.groups[0].flows[0].frame = { w: 1280, h: 2400 };
  c.groups[0].flows[0].frames = [{ id: 'a', name: 'A', view: 'a' }, { id: 'b', name: 'B', view: 'b' }];
  const l = layout(c);
  expect(l.frames[1].x).toBe(70 + 1450);
  expect(l.frames[1].w).toBe(1280);
  expect(l.lanes[0].h).toBe(38 + 2400);
});

test('layout is deterministic', () => {
  expect(layout(configA())).toEqual(layout(configA()));
});
