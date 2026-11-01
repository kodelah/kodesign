import { useEffect, useRef, useState } from 'preact/hooks';
import type { ViewerData } from '../server/types';
import type { Review } from '../review/types';
import { getReview, getViewer, subscribe } from './api';
import { Canvas, type CanvasHandle } from './canvas';
import { FitIcon } from './icons';
import { Sheet } from './sheet';
import { System } from './system';
export function App() {
  const [data, setData] = useState<ViewerData>(); const [review, setReview] = useState<Review>();
  const [error, setError] = useState(''); const [connected, setConnected] = useState(false);
  const [route, setRoute] = useState(location.pathname === '/system' ? 'system' : 'flow');
  const zoom = useRef<HTMLSpanElement>(null); const canvas = useRef<CanvasHandle>(null);
  const [systemRevision, setSystemRevision] = useState(0);
  const [selection, setSelection] = useState<{id:string; notes:boolean}>();
  useEffect(() => {
    let active = true; let sequence = 0;
    const refresh = async () => { const request = ++sequence; try { const [d,r] = await Promise.all([getViewer(),getReview()]); if (active && request === sequence) { setData(d); setReview(r); setError(''); } } catch (e) { if (active && request === sequence) setError(String(e)); } };
    refresh(); const stop = subscribe(event => { if (event.type === 'error') { sequence++; setError(event.message || 'Server error'); } else { if (event.type === 'config') setSystemRevision(n => n + 1); refresh(); } }, setConnected);
    const pop = () => setRoute(location.pathname === '/system' ? 'system' : 'flow'); window.addEventListener('popstate', pop);
    return () => { active = false; stop(); window.removeEventListener('popstate', pop); };
  }, []);
  const navigate = (next: 'flow'|'system') => { history.pushState({}, '', `/${next}`); setRoute(next); };
  const nav = <><button class={route === 'system' ? 'active' : ''} onClick={() => navigate('system')}>System</button><button class={route === 'flow' ? 'active' : ''} onClick={() => navigate('flow')}>Flow</button></>;
  return <div class="app"><header><strong>{data?.config.name || 'Kodesign'}</strong><nav class="desktop-nav" aria-label="Pages">{nav}</nav><div class="header-end">{!connected && <span class="connection">Reconnecting…</span>}<button class="fit" hidden={route !== 'flow'} onClick={() => canvas.current?.fit()} aria-label="Fit all frames"><FitIcon/> <span ref={zoom}>100%</span></button></div></header>
    {error && <div class="notice" role="alert">{error} <button onClick={() => { getViewer().then(setData).catch(e => setError(String(e))); getReview().then(setReview).catch(e => setError(String(e))); }}>Retry</button></div>}
    {!data || !review ? <div class="empty">{error ? 'Could not load the project. Check that kodesign dev is running.' : 'Loading project…'}</div> : <>
      <div class="stage" hidden={route !== 'flow'}><Canvas ref={canvas} data={data} review={review} onZoom={value => { if (zoom.current) zoom.current.textContent = `${Math.round(value)}%`; }} onOpen={(id, notes = false) => setSelection({id, notes})}/></div>
      {route === 'system' && <System config={data.config} revision={systemRevision}/>}
      {selection && <Sheet key={selection.id} data={data} review={review} id={selection.id} notesOnly={selection.notes} onClose={() => setSelection(undefined)} onReview={setReview}/> }
    </>}
    <nav class="mobile-nav" aria-label="Pages">{nav}</nav></div>;
}
