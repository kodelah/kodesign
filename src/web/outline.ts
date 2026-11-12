import type { Config } from '../config/types';
import type { Review } from '../review/types';

export interface Tile { id: string; name: string; flow: string; view: string; w: number; h: number; notes: number }
export interface Entry { key: string; title: string; keys: string[]; phone: number; desktop: number; notes: number; frames: Tile[] }
export interface Section { id: string; tag: string; title: string; screens: number; notes: number; entries: Entry[] }
export interface Match { section: Section; entry: Entry; frame?: Tile }

export const DESKTOP_WIDTH = 600;
export const tag = (id: string) => (id.length <= 3 ? id : id.slice(0, 2)).toUpperCase();

export function outline(config: Config, review: Review): Section[] {
  const open = new Map(review.screens.map(s => [s.frame, s.notes.filter(n => n.open).length]));
  return config.groups.map(group => {
    const entries: Entry[] = [];
    for (const flow of group.flows) {
      const size = flow.frame ?? config.frame;
      const frames = flow.frames.map(f => ({ id: f.id, name: f.name, flow: flow.key, view: f.view, w: size.w, h: size.h, notes: open.get(f.id) || 0 }));
      const notes = frames.reduce((n, f) => n + f.notes, 0);
      const desktop = size.w > DESKTOP_WIDTH;
      const parent = entries.find(e => flow.title.startsWith(e.title + ' · '));
      if (parent) {
        parent.keys.push(flow.key); parent.frames.push(...frames); parent.notes += notes;
        parent[desktop ? 'desktop' : 'phone'] += frames.length;
      } else entries.push({ key: flow.key, title: flow.title, keys: [flow.key], phone: desktop ? 0 : frames.length, desktop: desktop ? frames.length : 0, notes, frames });
    }
    return { id: group.id, tag: tag(group.id), title: group.title, entries,
      screens: entries.reduce((n, e) => n + e.frames.length, 0), notes: entries.reduce((n, e) => n + e.notes, 0) };
  });
}

export function search(sections: Section[], query: string, limit = 40): Match[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: Match[] = [];
  for (const section of sections) for (const entry of section.entries) {
    if (entry.title.toLowerCase().includes(q) || section.title.toLowerCase().includes(q)) out.push({ section, entry });
    for (const frame of entry.frames) if (frame.id.toLowerCase().includes(q) || frame.name.toLowerCase().includes(q)) out.push({ section, entry, frame });
  }
  return out.slice(0, limit);
}

export function locate(sections: Section[], frameId: string): Match | undefined {
  for (const section of sections) for (const entry of section.entries) {
    const frame = entry.frames.find(f => f.id === frameId);
    if (frame) return { section, entry, frame };
  }
}

export function link(search: string) {
  const q = new URLSearchParams(search); const view = q.get('view');
  return { page: q.get('page') || '', screen: q.get('screen') || q.get('frame') || '', view: view === 'grid' ? 'grid' : view === 'canvas' || view === 'free' ? 'canvas' : '' };
}
