import type { Ref } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Icon } from './icons';
import { search, type Entry, type Section } from './outline';

interface Props { sections: Section[]; group?: string; entry?: string; inputRef?: Ref<HTMLInputElement>; onPick(section: Section, entry?: Entry): void; onFrame(id: string): void }

export function Counts({ entry }: { entry: Entry }) {
  return <span class="counts">{entry.phone > 0 && entry.phone}{entry.desktop > 0 && <span class="device"><Icon name="monitor" size={12} />{entry.desktop}</span>}</span>;
}

export function Jump({ sections, group, entry, inputRef, onPick, onFrame }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(new Set(group ? [group] : []));
  useEffect(() => { if (group) setOpen(new Set([group])); }, [group]);
  const total = sections.reduce((n, s) => n + s.screens, 0);
  const matches = search(sections, query);
  const toggle = (section: Section) => { setOpen(o => { const next = new Set(o); next.has(section.id) && section.id === group ? next.delete(section.id) : next.add(section.id); return next; }); onPick(section); };
  return <div class="jump">
    <label class="filter"><Icon name="search" size={14} /><input ref={inputRef} type="search" value={query} onInput={e => setQuery(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Enter' && matches[0]) { const m = matches[0]; m.frame ? onFrame(m.frame.id) : onPick(m.section, m.entry); } }} placeholder="Screen, flow or ID" aria-label="Filter screens and flows" /></label>
    {query.trim() ? <div class="jump-list">
      {!matches.length && <p class="jump-empty">No screens or flows match.</p>}
      {matches.map(m => m.frame
        ? <button class="row" onClick={() => onFrame(m.frame!.id)}><code>{m.frame.id}</code><span class="row-title">{m.frame.name}</span><span class="row-meta">{m.entry.title}</span></button>
        : <button class="row" onClick={() => onPick(m.section, m.entry)}><span class="tag">{m.section.tag}</span><span class="row-title">{m.entry.title}</span><Counts entry={m.entry} /></button>)}
    </div> : <div class="jump-list">
      <div class="jump-head"><span>Index</span><span>{total} screens</span></div>
      {sections.map(s => <div key={s.id}>
        <button class={`row group-row${s.id === group ? ' current' : ''}`} aria-expanded={open.has(s.id)} onClick={() => toggle(s)}><Icon name={open.has(s.id) ? 'down' : 'right'} size={12} /><span class="tag">{s.tag}</span><span class="row-title">{s.title}</span>{s.notes > 0 && <span class="badge">{s.notes}</span>}<span class="counts">{s.screens}</span></button>
        {open.has(s.id) && <div class="sub">{s.entries.map(e => <button key={e.key} class={`row${s.id === group && e.key === entry ? ' selected' : ''}`} aria-current={s.id === group && e.key === entry ? 'true' : undefined} onClick={() => onPick(s, e)}><span class="row-title">{e.title}</span>{e.notes > 0 && <span class="badge">{e.notes}</span>}<Counts entry={e} /></button>)}</div>}
      </div>)}
    </div>}
  </div>;
}
