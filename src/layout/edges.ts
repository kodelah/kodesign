import type { Config } from '../config/types';
import { LEFT, type FrameBox, type Layout } from './layout';
import { anchor, midpoint, type Pt, roundedPath, routePoints } from './route';

export interface EdgePath { kind: 'edge' | 'link'; d: string; alt: boolean; label?: string; labelAt?: Pt }

const EDGE_RADIUS = 24;
const LINK_RADIUS = 26;
const CORRIDOR = 84;
const RAIL = LEFT - 35;

export function edgePaths(config: Config, lay: Layout): EdgePath[] {
  const byFlow = new Map<string, Map<string, FrameBox>>();
  for (const f of lay.frames) {
    if (!byFlow.has(f.flow)) byFlow.set(f.flow, new Map());
    byFlow.get(f.flow)!.set(f.view, f);
  }
  const out: EdgePath[] = [];

  for (const g of config.groups) for (const flow of g.flows) {
    const frames = byFlow.get(flow.key)!;
    for (const e of flow.edges) {
      const sa = e.fromSide ?? 'right';
      const sb = e.toSide ?? 'left';
      const pts = routePoints(anchor(frames.get(e.from)!, sa), sa, anchor(frames.get(e.to)!, sb), sb);
      out.push({ kind: 'edge', d: roundedPath(pts, EDGE_RADIUS), alt: !!e.alt, label: e.label, labelAt: e.label ? midpoint(pts) : undefined });
    }
  }

  for (const link of config.links) {
    const from = [...byFlow.get(link.from)!.values()];
    const to = [...byFlow.get(link.to)!.values()];
    const fa = link.fromView ? byFlow.get(link.from)!.get(link.fromView)! : from[from.length - 1];
    const fb = link.toView ? byFlow.get(link.to)!.get(link.toView)! : to[0];
    const [x1, y1] = anchor(fa, 'bottom');
    const [x2, y2] = anchor(fb, 'left');
    const midY = lay.lanes.find(l => l.key === link.to)!.y - CORRIDOR;
    const pts: Pt[] = [[x1, y1], [x1, midY], [RAIL, midY], [RAIL, y2], [x2, y2]];
    out.push({ kind: 'link', d: roundedPath(pts, LINK_RADIUS), alt: true, label: link.label, labelAt: link.label ? [(x1 + x2) / 2, midY] : undefined });
  }
  return out;
}
