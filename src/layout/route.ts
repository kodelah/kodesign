import type { Side } from '../config/types';
import type { Box } from './layout';

export type Pt = [number, number];
const GAP = 6;
const LOOP_DIP = 60;

export function anchor(b: Box, side: Side): Pt {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  if (side === 'left') return [b.x - GAP, cy];
  if (side === 'right') return [b.x + b.w + GAP, cy];
  if (side === 'top') return [cx, b.y - GAP];
  return [cx, b.y + b.h + GAP];
}

export function routePoints(a: Pt, sa: Side, b: Pt, sb: Side): Pt[] {
  const [x1, y1] = a;
  const [x2, y2] = b;
  if (sa === 'right' && sb === 'left') {
    if (Math.abs(y2 - y1) < 2) return [a, b];
    const mx = (x1 + x2) / 2;
    return [a, [mx, y1], [mx, y2], b];
  }
  if (sa === 'bottom' && sb === 'bottom') {
    const dip = Math.max(y1, y2) + LOOP_DIP;
    return [a, [x1, dip], [x2, dip], b];
  }
  if (sa === 'bottom' && sb === 'left') return [a, [x1, y2], b];
  if (sa === 'right' && sb === 'bottom') return [a, [x2, y1], b];
  if (sa === 'bottom' && sb === 'top') {
    if (Math.abs(x2 - x1) < 2) return [a, b];
    const my = (y1 + y2) / 2;
    return [a, [x1, my], [x2, my], b];
  }
  const mx = (x1 + x2) / 2;
  return [a, [mx, y1], [mx, y2], b];
}

export function roundedPath(pts: Pt[], r: number): string {
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [cx, cy] = pts[i];
    const [nx, ny] = pts[i + 1];
    const l1 = Math.hypot(cx - px, cy - py);
    const l2 = Math.hypot(nx - cx, ny - cy);
    if (!l1 || !l2) { d += ` L ${cx} ${cy}`; continue; }
    const rr = Math.min(r, l1 / 2, l2 / 2);
    d += ` L ${cx - (cx - px) / l1 * rr} ${cy - (cy - py) / l1 * rr}`
      + ` Q ${cx} ${cy} ${cx + (nx - cx) / l2 * rr} ${cy + (ny - cy) / l2 * rr}`;
  }
  const [ex, ey] = pts[pts.length - 1];
  return `${d} L ${ex} ${ey}`;
}

export function midpoint(pts: Pt[]): Pt {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let left = lens.reduce((s, l) => s + l, 0) / 2;
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i]) {
      const t = lens[i] ? left / lens[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
    }
    left -= lens[i];
  }
  return pts[pts.length - 1];
}
