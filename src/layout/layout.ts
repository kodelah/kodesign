import { resolveColumns } from '../config/check';
import type { Config } from '../config/types';

export const LABEL = 38;
export const COL_GAP = 170;
export const ROW_GAP = 220;
export const FLOW_GAP = 240;
export const GROUP_HEAD = 250;
export const GROUP_BOTTOM = 120;
export const GROUP_GAP = 320;
export const TOP = 70;
export const LEFT = 70;
export const PANEL_PAD = 70;
const WORLD_BOTTOM = 260;

export interface Box { x: number; y: number; w: number; h: number }
export interface FrameBox extends Box { id: string; flow: string; view: string; name: string }
export interface LaneBox extends Box { key: string; title: string }
export interface GroupBox extends Box { id: string; title: string; screens: number }
export interface Layout { world: { w: number; h: number }; groups: GroupBox[]; lanes: LaneBox[]; frames: FrameBox[] }

export function layout(config: Config): Layout {
  const groups: GroupBox[] = [];
  const lanes: LaneBox[] = [];
  const frames: FrameBox[] = [];
  let laneY = TOP + GROUP_HEAD;
  let worldW = 0;

  for (const g of config.groups) {
    const top = laneY - GROUP_HEAD;
    let right = 0;
    let screens = 0;
    for (const flow of g.flows) {
      const { w: fw, h: fh } = flow.frame ?? config.frame;
      const stride = fw + COL_GAP;
      const rowPitch = fh + ROW_GAP;
      const cols = resolveColumns(flow.frames);
      let maxRow = 0;
      let maxCol = 0;
      for (const f of flow.frames) {
        const { row, col } = cols.get(f)!;
        maxRow = Math.max(maxRow, row);
        maxCol = Math.max(maxCol, col);
        frames.push({ id: f.id, flow: flow.key, view: f.view, name: f.name,
          x: LEFT + col * stride, y: laneY + row * rowPitch + LABEL, w: fw, h: fh });
      }
      const lane: LaneBox = { key: flow.key, title: flow.title,
        x: LEFT, y: laneY, w: maxCol * stride + fw, h: LABEL + fh + maxRow * rowPitch };
      lanes.push(lane);
      right = Math.max(right, lane.w);
      screens += flow.frames.length;
      laneY += lane.h + FLOW_GAP;
    }
    const bottom = laneY - FLOW_GAP + GROUP_BOTTOM;
    const box: GroupBox = { id: g.id, title: g.title, x: 0, y: top, w: right + 2 * PANEL_PAD, h: bottom - top, screens };
    groups.push(box);
    worldW = Math.max(worldW, box.w);
    laneY = bottom + GROUP_GAP + GROUP_HEAD;
  }

  const last = groups[groups.length - 1];
  return { world: { w: worldW + PANEL_PAD, h: (last ? last.y + last.h : 0) + WORLD_BOTTOM }, groups, lanes, frames };
}
