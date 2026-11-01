export interface Camera { x: number; y: number; scale: number }
interface Point { x: number; y: number }
interface Size { w: number; h: number }
interface Bounds extends Point, Size {}

// A small minimum allows fit-all to accommodate large projects.
const MIN_SCALE = 0.001;
const MAX_SCALE = 8;
const clamp = (n: number) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number.isFinite(n) ? n : 1));

export function fit(bounds: Bounds, viewport: Size): Camera {
  const w = Math.max(0, Number.isFinite(viewport.w) ? viewport.w : 0);
  const h = Math.max(0, Number.isFinite(viewport.h) ? viewport.h : 0);
  const bw = Math.max(1, Number.isFinite(bounds.w) ? bounds.w : 1);
  const bh = Math.max(1, Number.isFinite(bounds.h) ? bounds.h : 1);
  const scale = clamp(Math.min(w / bw, h / bh));
  return { x: (w - bw * scale) / 2 - (Number.isFinite(bounds.x) ? bounds.x : 0) * scale,
    y: (h - bh * scale) / 2 - (Number.isFinite(bounds.y) ? bounds.y : 0) * scale, scale };
}

export function zoomAt(camera: Camera, point: Point, scale: number): Camera {
  const next = clamp(scale);
  const old = clamp(camera.scale);
  return { x: point.x - (point.x - camera.x) * next / old,
    y: point.y - (point.y - camera.y) * next / old, scale: next };
}

export function pan(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x + dx, y: camera.y + dy };
}
