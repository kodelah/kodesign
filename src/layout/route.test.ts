import { expect, test } from 'bun:test';
import { anchor, midpoint, roundedPath, routePoints } from './route';

const box = { x: 70, y: 358, w: 390, h: 760 };

test('anchor sides', () => {
  expect(anchor(box, 'left')).toEqual([64, 738]);
  expect(anchor(box, 'right')).toEqual([466, 738]);
  expect(anchor(box, 'top')).toEqual([265, 352]);
  expect(anchor(box, 'bottom')).toEqual([265, 1124]);
});

test('same row is straight', () => {
  expect(routePoints([466, 738], 'right', [624, 738], 'left')).toEqual([[466, 738], [624, 738]]);
});

test('different rows is a Z', () => {
  const pts = routePoints([466, 738], 'right', [624, 1718], 'left');
  expect(pts.length).toBe(4);
  expect(pts[1][0]).toBe(545);
  expect(pts[2][0]).toBe(545);
});

test('loop-back dips under the lane', () => {
  const pts = routePoints([265, 1124], 'bottom', [825, 1124], 'bottom');
  expect(pts[1][1]).toBe(1184);
  expect(pts[2][1]).toBe(1184);
});

test('rounded path has one Q per corner', () => {
  const d = roundedPath([[0, 0], [50, 0], [50, 50], [100, 50]], 24);
  expect(d.match(/Q/g)?.length).toBe(2);
  expect(d.startsWith('M 0 0')).toBe(true);
});

test('degenerate segment emits L', () => {
  expect(roundedPath([[0, 0], [0, 0], [10, 0]], 24)).not.toContain('Q');
});

test('midpoint of a polyline', () => {
  expect(midpoint([[0, 0], [10, 0], [10, 10]])).toEqual([10, 0]);
});
