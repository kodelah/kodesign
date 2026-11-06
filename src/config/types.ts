export type Side = 'left' | 'right' | 'top' | 'bottom';
export interface FrameSize { w: number; h: number }
export interface FrameDef { id: string; name: string; view: string; row?: number; col?: number; note?: string }
export interface EdgeDef { from: string; to: string; label?: string; alt?: boolean; fromSide?: Side; toSide?: Side }
export interface FlowDef { key: string; title: string; subtitle?: string; app: string; frame?: FrameSize; frames: FrameDef[]; edges: EdgeDef[] }
export interface GroupDef { id: string; title: string; flows: FlowDef[] }
export interface LinkDef { from: string; to: string; label?: string; fromView?: string; toView?: string }
export const SYSTEM_CATEGORIES = ['components', 'patterns', 'states'] as const;
export type SystemCategory = typeof SYSTEM_CATEGORIES[number];
export interface SystemDef { file: string; name: string; category?: SystemCategory }
export interface Config { name: string; frame: FrameSize; styles: string[]; groups: GroupDef[]; links: LinkDef[]; system: SystemDef[] }

export const DEFAULT_FRAME: FrameSize = { w: 390, h: 760 };

export function normalize(raw: unknown): Config {
  const r = (raw ?? {}) as Partial<Config>;
  return {
    ...r,
    name: r.name ?? '',
    frame: r.frame ?? DEFAULT_FRAME,
    styles: r.styles ?? [],
    links: r.links ?? [],
    system: r.system ?? [],
    groups: (r.groups ?? []).map(g => ({
      ...g,
      flows: (g.flows ?? []).map(f => ({ ...f, frames: f.frames ?? [], edges: f.edges ?? [] })),
    })),
  };
}
