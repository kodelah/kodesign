import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ViewerData } from '../server/types';
import type { Review } from '../review/types';
import { getReview, getViewer, subscribe } from './api';
import { Canvas, type CanvasHandle } from './canvas';
import { Grid } from './grid';
import { Icon, type IconName } from './icons';
import { Inbox } from './inbox';
import { Jump } from './jump';
import { link, locate, outline, type Entry, type Section } from './outline';
import { Sheet } from './sheet';
import { System } from './system';

type Route = 'flow' | 'system' | 'notes';
const ROUTES: [Route, string, IconName][] = [['flow', 'Flow', 'flow'], ['system', 'System', 'system'], ['notes', 'Notes', 'notes']];
const routeOf = (path: string): Route => path === '/system' ? 'system' : path === '/notes' ? 'notes' : 'flow';
const stored = (key: string) => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const store = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch {} };

function useMedia(query: string) {
  const [match, setMatch] = useState(() => matchMedia(query).matches);
  useEffect(() => { const m = matchMedia(query); const on = () => setMatch(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, [query]);
  return match;
}

export function App() {
  const [data, setData] = useState<ViewerData>(); const [review, setReview] = useState<Review>();
  const [error, setError] = useState(''); const [connected, setConnected] = useState(false);
  const [route, setRoute] = useState<Route>(routeOf(location.pathname));
  const [theme, setTheme] = useState(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const narrow = useMedia('(max-width: 760px)');
  const [url] = useState(() => link(location.search));
  const [chosenView, setChosenView] = useState(url.view || stored('kodesign-view'));
  const view = chosenView || (narrow ? 'grid' : 'canvas');
  const setView = (next: string) => { setChosenView(next); store('kodesign-view', next); };
  const [pick, setPick] = useState<{group?: string; entry?: string; frame?: string}>({group: url.page || stored('kodesign-group') || undefined});
  const [indexOpen, setIndexOpen] = useState(false);
  const [crumb, setCrumb] = useState<string[]>([]);
  const zoom = useRef<HTMLSpanElement>(null); const canvas = useRef<CanvasHandle>(null); const filter = useRef<HTMLInputElement>(null);
  const [systemRevision, setSystemRevision] = useState(0);
  const [selection, setSelection] = useState<{id:string; notes:boolean; from?:'prev'|'next'}>();
  useEffect(() => {
    let active = true; let sequence = 0;
    const refresh = async () => { const request = ++sequence; try { const [d,r] = await Promise.all([getViewer(),getReview()]); if (active && request === sequence) { setData(d); setReview(r); setError(''); } } catch (e) { if (active && request === sequence) setError(String(e)); } };
    refresh(); const stop = subscribe(event => { if (event.type === 'error') { sequence++; setError(event.message || 'Server error'); } else { if (event.type === 'config') setSystemRevision(n => n + 1); refresh(); } }, setConnected);
    const pop = () => setRoute(routeOf(location.pathname)); window.addEventListener('popstate', pop);
    return () => { active = false; stop(); window.removeEventListener('popstate', pop); };
  }, []);
  const toggleTheme = () => { const next = theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = next; store('kodesign-theme', next); setTheme(next); };
  useEffect(() => { if (pick.group) store('kodesign-group', pick.group); }, [pick.group]);
  const sections = useMemo(() => data && review ? outline(data.config, review) : [], [data, review]);
  const linked = useRef(false);
  useEffect(() => { if (linked.current || !sections.length) return; linked.current = true; const m = locate(sections, url.screen); if (m) setPick({group:m.section.id, entry:m.entry.key, frame:m.frame?.id}); }, [sections]);
  const section = sections.find(s => s.id === pick.group) || sections[0];
  const entry = section?.entries.find(e => e.key === pick.entry);
  const navigate = (next: Route) => { if (next !== route) { history.pushState({}, '', `/${next}`); setRoute(next); } };
  const choose = (s: Section, e?: Entry) => { setPick({group:s.id, entry:e?.key}); if (e) setIndexOpen(false); if (view === 'canvas') e ? canvas.current?.focusKeys(e.keys) : canvas.current?.focusGroup(s.id); };
  const openFrame = (id: string, notes = false) => { const m = locate(sections, id); if (m) setPick({group:m.section.id, entry:m.entry.key}); setIndexOpen(false); setSelection({id, notes}); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); navigate('flow'); if (narrow) setIndexOpen(true); else setTimeout(() => filter.current?.focus()); } else if (e.key === 'Escape' && indexOpen) setIndexOpen(false); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });
  const located = selection ? locate(sections, selection.id) : undefined;
  const openNotes = sections.reduce((n, s) => n + s.notes, 0);
  const nav = ROUTES.map(([id, label, icon]) => <button class={route === id ? 'active' : ''} aria-current={route === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon name={icon} size={narrow ? 20 : 15}/><span>{label}</span>{id === 'notes' && openNotes > 0 && <span class="badge">{openNotes}</span>}</button>);
  const viewToggle = <div class="seg" role="group" aria-label="Flow view"><button class={view === 'canvas' ? 'active' : ''} aria-pressed={view === 'canvas'} aria-label="Canvas view" onClick={() => setView('canvas')}><Icon name="canvas" size={15}/></button><button class={view === 'grid' ? 'active' : ''} aria-pressed={view === 'grid'} aria-label="Grid view" onClick={() => setView('grid')}><Icon name="grid" size={15}/></button></div>;
  const flowCrumb = section && <><span class="tag">{section.tag}</span><span>{section.title}</span>{entry && <><Icon name="right" size={13}/><b>{entry.title}</b></>}</>;
  const jump = <Jump sections={sections} group={section?.id} entry={entry?.key} inputRef={filter} onPick={choose} onFrame={id => openFrame(id)} />;
  return <div class="app">
    <header inert={indexOpen || undefined}>
      <strong class="project"><span class="logo" aria-hidden="true">{(data?.config.name || 'K').slice(0, 1).toUpperCase()}</span><span>{data?.config.name || 'Kodesign'}</span></strong>
      {!narrow && <nav class="seg desktop-nav" aria-label="Pages">{nav}</nav>}
      {!narrow && <div class="crumb">{route === 'flow' ? flowCrumb : route === 'system' ? crumb.map((c, i) => <>{i > 0 && <Icon name="right" size={13}/>}{i === crumb.length - 1 ? <b>{c}</b> : <span>{c}</span>}</>) : <b>Open notes</b>}</div>}
      <div class="header-end">
        {!connected && <span class="connection">Reconnecting…</span>}
        {route === 'flow' && !narrow && <button class="search-button" onClick={() => filter.current?.focus()}><Icon name="search" size={14}/><span>Jump to a screen or flow</span><kbd>⌘K</kbd></button>}
        {route === 'flow' && view === 'canvas' && <button class="fit" onClick={() => canvas.current?.fit()} aria-label="Fit all frames"><Icon name="fit" size={14}/> <span ref={zoom}>100%</span></button>}
        {route === 'flow' && viewToggle}
        {route === 'flow' && narrow && <button class="icon-button" aria-label="Jump to a screen or flow" onClick={() => setIndexOpen(true)}><Icon name="search" size={18}/></button>}
        <button class="icon-button" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={narrow ? 18 : 15}/></button>
      </div>
    </header>
    {error && <div class="notice" role="alert">{error} <button onClick={() => { getViewer().then(setData).catch(e => setError(String(e))); getReview().then(setReview).catch(e => setError(String(e))); }}>Retry</button></div>}
    {!data || !review ? <div class="empty">{error ? 'Could not load the project. Check that kodesign dev is running.' : 'Loading project…'}</div> : <div class="body" inert={indexOpen || undefined}>
      {route === 'flow' && !narrow && <aside class="sidebar" aria-label="Index">{jump}</aside>}
      <div class="main">
        {route === 'flow' && narrow && section && <div class="where-bar">
          <button class="where" onClick={() => setIndexOpen(true)} aria-label={`Current group ${section.title}. Open index`}><span class="tag">{section.tag}</span><b>{section.title}</b><small>{section.screens} screens</small><Icon name="updown" size={16}/></button>
          <div class="chips">{section.entries.map(e => <button class={`chip${e.key === entry?.key ? ' on' : ''}`} onClick={() => choose(section, e)}>{e.title}<i>{e.frames.length}</i></button>)}</div>
        </div>}
        <div class="stage" hidden={route !== 'flow' || view !== 'canvas'}><Canvas ref={canvas} data={data} review={review} initialGroup={section?.id} onGroup={id => setPick(p => p.group === id ? p : {group:id})} onZoom={value => { if (zoom.current) zoom.current.textContent = `${Math.round(value)}%`; }} onOpen={(id, notes = false) => openFrame(id, notes)}/></div>
        {route === 'flow' && view === 'grid' && <Grid data={data} section={section} entry={entry?.key} frame={pick.frame} onOpen={id => openFrame(id)} />}
        {route === 'system' && <System config={data.config} revision={systemRevision} narrow={narrow} onCrumb={setCrumb}/>}
        {route === 'notes' && <Inbox data={data} review={review} sections={sections} onOpen={id => openFrame(id, true)} />}
      </div>
    </div>}
    {indexOpen && <div class="index-backdrop" onClick={e => { if (e.target === e.currentTarget) setIndexOpen(false); }}><div class="index-sheet" role="dialog" aria-modal="true" aria-label="Jump to"><div class="handle" aria-hidden="true"/><div class="index-head"><h2>Jump to</h2><button class="icon-button" aria-label="Close index" onClick={() => setIndexOpen(false)}><Icon name="close" size={18}/></button></div><IndexFocus>{jump}</IndexFocus></div></div>}
    {selection && data && review && <Sheet key={selection.id} data={data} review={review} id={selection.id} notesOnly={selection.notes} focusNav={selection.from} order={located?.entry.frames.map(f => f.id) || [selection.id]} context={located ? `${located.section.tag} · ${located.entry.title}` : ''} onSelect={(id, from) => setSelection({id, notes:false, from})} onClose={() => setSelection(undefined)} onReview={setReview}/>}
    {narrow && <nav class="mobile-nav" aria-label="Pages" inert={indexOpen || undefined}>{nav}</nav>}
  </div>;
}

function IndexFocus({ children }: { children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const previous = document.activeElement as HTMLElement | null; ref.current?.querySelector('input')?.focus(); return () => previous?.focus(); }, []);
  return <div ref={ref} class="index-body">{children}</div>;
}
