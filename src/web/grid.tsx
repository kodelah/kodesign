import { useEffect, useRef } from 'preact/hooks';
import type { ViewerData } from '../server/types';
import { Counts } from './jump';
import { DESKTOP_WIDTH, type Section, type Tile } from './outline';

export const thumb = (data: ViewerData, f: Tile) => `/snaps/${encodeURIComponent(f.flow)}/${encodeURIComponent(f.view)}.thumb.webp?v=${encodeURIComponent(data.snapshots[f.id]?.version || '')}`;

export function TileImage({ data, tile }: { data: ViewerData; tile: Tile }) {
  const snap = data.snapshots[tile.id];
  return <div class="tile-image" style={{ aspectRatio: `${tile.w} / ${Math.min(tile.h, tile.w * 2.2)}` }}>
    {snap?.available ? <img src={thumb(data, tile)} alt="" loading="lazy" draggable={false} /> : <span class="tile-empty">{snap?.error ? snap.error.split('\n')[0] : tile.name}</span>}
  </div>;
}

export function Grid({ data, section, entry, frame, onOpen }: { data: ViewerData; section?: Section; entry?: string; frame?: string; onOpen(id: string): void }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tile = frame ? root.current?.querySelector<HTMLElement>(`[data-tile="${CSS.escape(frame)}"]`) : undefined;
    const target = entry ? root.current?.querySelector<HTMLElement>(`[data-entry="${CSS.escape(entry)}"]`) : undefined;
    if (tile) tile.scrollIntoView({ block: 'center' }); else if (target) target.scrollIntoView({ block: 'start' }); else root.current?.scrollTo({ top: 0 });
  }, [section?.id, entry, frame]);
  if (!section) return <div class="grid" ref={root}><p class="canvas-empty">No frames yet. Add frames to kodesign.config.js, then run <code>kodesign check</code>.</p></div>;
  return <div class="grid" ref={root}>
    {section.entries.map(e => <section class="grid-entry" data-entry={e.key} key={e.key} aria-label={e.title}>
      <h2><span>{e.title}</span><Counts entry={e} /></h2>
      <div class="tiles">{e.frames.map(f => <button class={`tile${f.w > DESKTOP_WIDTH ? ' wide' : ''}${data.snapshots[f.id]?.error ? ' failed' : ''}`} data-tile={f.id} key={f.id} onClick={() => onOpen(f.id)} aria-label={`Open ${f.id} ${f.name}`}>
        <TileImage data={data} tile={f} />
        <span class="tile-label"><code>{f.id}</code><span>{f.name}</span>{f.notes > 0 && <span class="badge">{f.notes}</span>}</span>
      </button>)}</div>
    </section>)}
  </div>;
}
