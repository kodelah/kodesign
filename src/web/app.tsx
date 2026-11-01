import { useEffect, useRef, useState } from 'preact/hooks';
import type { ViewerData } from '../server/types';
import type { Review } from '../review/types';
import { getReview, getViewer, subscribe } from './api';
import { Canvas, type CanvasHandle } from './canvas';
import { FitIcon } from './icons';
export function App() {
  const [data, setData] = useState<ViewerData>(); const [review, setReview] = useState<Review>();
  const [error, setError] = useState(''); const [connected, setConnected] = useState(false);
  const [route, setRoute] = useState(location.pathname === '/system' ? 'system' : 'flow');
  const [zoom, setZoom] = useState(100); const canvas = useRef<CanvasHandle>(null);
  const [selection, setSelection] = useState<{id:string; notes:boolean}>();
  useEffect(() => {
    let active = true;
    const refresh = async () => { try { const [d,r] = await Promise.all([getViewer(),getReview()]); if (active) { setData(d); setReview(r); setError(''); } } catch (e) { if (active) setError(String(e)); } };
    refresh(); const stop = subscribe(event => { if (event.type === 'error') setError(event.message || 'Server error'); else refresh(); }, setConnected);
    const pop = () => setRoute(location.pathname === '/system' ? 'system' : 'flow'); window.addEventListener('popstate', pop);
    return () => { active = false; stop(); window.removeEventListener('popstate', pop); };
  }, []);
  const navigate = (next: 'flow'|'system') => { history.pushState({}, '', `/${next}`); setRoute(next); };
  const nav = <><button class={route === 'system' ? 'active' : ''} onClick={() => navigate('system')}>System</button><button class={route === 'flow' ? 'active' : ''} onClick={() => navigate('flow')}>Flow</button></>;
  return <div class="app"><header><strong>{data?.config.name || 'Kodesign'}</strong><nav class="desktop-nav" aria-label="Pages">{nav}</nav><div class="header-end">{!connected && <span class="connection">Reconnecting…</span>}<button class="fit" onClick={() => canvas.current?.fit()} aria-label="Fit all frames"><FitIcon/> {Math.round(zoom)}%</button></div></header>
    {error && <div class="notice" role="alert">{error} <button onClick={() => { getViewer().then(setData).catch(e => setError(String(e))); getReview().then(setReview).catch(e => setError(String(e))); }}>Retry</button></div>}
    {!data || !review ? <div class="empty">{error ? 'Could not load the project. Check that kodesign dev is running.' : 'Loading project…'}</div> : <>
      {/* Task 5 replaces this placeholder with the System page. Keep Canvas mounted to preserve its camera. */}
      <div class="stage" hidden={route !== 'flow'}><Canvas ref={canvas} data={data} review={review} onZoom={setZoom} onOpen={(id, notes = false) => setSelection({id, notes})}/></div>
      {route === 'system' && <div class="empty">System is coming soon.</div>}
      {/* Task 4 replaces this placeholder with Sheet using selection and setSelection. */}
      {selection && <div class="selection" role="status">{selection.id}{selection.notes ? ' · Notes' : ''} <span>Live preview is coming soon.</span><button onClick={() => setSelection(undefined)}>Close</button></div>}
    </>}
    <nav class="mobile-nav" aria-label="Pages">{nav}</nav></div>;
}
