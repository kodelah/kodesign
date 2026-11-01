import { expect, test } from 'bun:test';
import { fit, zoomAt, pan } from './camera';

test('fit centres bounds and handles empty viewport', () => {
  expect(fit({x: 0,y: 0,w: 100,h: 100}, {w: 400,h: 200})).toEqual({x: 100,y: 0,scale: 2});
  expect(Object.values(fit({x:0,y:0,w:0,h:0}, {w:0,h:0})).every(Number.isFinite)).toBe(true);
});
test('zoom preserves the world point and clamps', () => {
  const c = zoomAt({x: 10,y: 20,scale: 1}, {x: 50,y: 60}, 2);
  expect(c).toEqual({x: -30,y: -20,scale: 2});
  expect(zoomAt(c,{x:0,y:0},1e9).scale).toBe(8);
  expect(zoomAt(c,{x:0,y:0},0).scale).toBe(0.001);
});
test('pan translates', () => expect(pan({x:1,y:2,scale:3},4,-1)).toEqual({x:5,y:1,scale:3}));
test('fit centres an offset frame and a large world', () => {
  const frame = fit({x:100,y:200,w:200,h:400}, {w:800,h:600});
  expect(frame.x + (100 + 100) * frame.scale).toBe(400);
  expect(frame.y + (200 + 200) * frame.scale).toBe(300);
  const world = fit({x:0,y:0,w:100000,h:10000}, {w:1000,h:500});
  expect(world.scale).toBe(0.01);
  expect(world.x + 50000 * world.scale).toBe(500);
});
