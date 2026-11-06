import { useEffect, useRef, useState } from 'preact/hooks';
import type { ViewerData, ReviewMutation } from '../server/types';
import type { Review } from '../review/types';
import { mutateReview } from './api';
import { Notes } from './notes';
import { Icon } from './icons';

export function Sheet({data, review, id, notesOnly, order, context, focusNav, onSelect, onClose, onReview}: {data: ViewerData; review: Review; id: string; notesOnly: boolean; order: string[]; context: string; focusNav?: 'prev' | 'next'; onSelect(id: string, from?: 'prev' | 'next'): void; onClose(): void; onReview(review: Review): void}) {
  const flow = data.config.groups.flatMap(g => g.flows).find(f => f.frames.some(frame => frame.id === id));
  const frame = flow?.frames.find(f => f.id === id);
  const size = flow?.frame || data.config.frame;
  const screen = review.screens.find(s => s.frame === id);
  const notes = screen?.notes || []; const open = notes.filter(n => n.open).length;
  const index = order.indexOf(id); const prev = order[index - 1]; const next = order[index + 1];
  const snap = data.snapshots[id]; const valid = !!(snap?.available && snap.hash && !snap.error);
  const [scale, setScale] = useState(1); const [comment, setComment] = useState(false);
  const [pin, setPin] = useState<{x:number;y:number}>(); const [text, setText] = useState('');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const iframeKey = useRef<((e: KeyboardEvent) => void) | undefined>(undefined);
  const dialog = useRef<HTMLDivElement>(null); const container = useRef<HTMLDivElement>(null); const notesRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const previous = document.activeElement as HTMLElement | null; (dialog.current?.querySelector<HTMLElement>(focusNav ? `[aria-label="${focusNav === 'prev' ? 'Previous' : 'Next'} screen"]:not(:disabled)` : 'button') || dialog.current?.querySelector<HTMLElement>('button'))?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } else if (e.key === 'Tab') { const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href], iframe, summary, [tabindex="0"]') || []).filter(el => el.getClientRects().length); if (!items.length) return; const first = items[0], last = items[items.length-1]; if (e.shiftKey && (document.activeElement === first || !dialog.current?.contains(document.activeElement))) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } };
    iframeKey.current = key;
    const containFocus = () => { if (dialog.current && !dialog.current.contains(document.activeElement)) dialog.current.querySelector<HTMLElement>('button')?.focus(); };
    document.addEventListener('keydown', key); document.addEventListener('focusin', containFocus);
    return () => { iframeKey.current = undefined; document.removeEventListener('keydown', key); document.removeEventListener('focusin', containFocus); previous?.focus(); };
  }, []);
  useEffect(() => { const arrows = (e: KeyboardEvent) => { if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName)) return; if (e.key === 'ArrowLeft' && prev) onSelect(prev, 'prev'); else if (e.key === 'ArrowRight' && next) onSelect(next, 'next'); }; document.addEventListener('keydown', arrows); return () => document.removeEventListener('keydown', arrows); }, [prev, next]);
  useEffect(() => { const el = container.current; if (!el) return; const observer = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / size.w))); observer.observe(el); return () => observer.disconnect(); }, [size.w]);
  useEffect(() => { if (notesOnly) notesRef.current?.scrollIntoView({block:'start'}); }, [notesOnly]);
  if (!flow || !frame) return null;
  const url = `/project/${flow.app.split('/').map(encodeURIComponent).join('/')}/index.html?start=${encodeURIComponent(frame.view)}`;
  const image = `/snaps/${encodeURIComponent(flow.key)}/${encodeURIComponent(frame.view)}.webp?v=${encodeURIComponent(snap?.version || '')}`;
  const copyLink = async () => {
    const value = `${location.origin}/flow?frame=${encodeURIComponent(id)}`;
    if (navigator.clipboard?.writeText) { try { await navigator.clipboard.writeText(value); return; } catch {} }
    const input = document.createElement('textarea'); input.value = value; input.readOnly = true;
    input.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    const previous = document.activeElement as HTMLElement | null;
    dialog.current!.append(input);
    try { input.select(); if (!document.execCommand('copy')) throw new Error('Copy is unavailable in this browser.'); }
    finally { input.remove(); previous?.focus(); }
  };
  const mutate = async (mutation: ReviewMutation) => { setBusy(true); setError(''); try { onReview(await mutateReview(mutation)); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); } };
  return <div class="sheet-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}><div class="sheet" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div class="sheet-chrome"><div class="sheet-header"><button class="icon-button" aria-label="Close preview" onClick={onClose}><Icon name="close" size={18}/></button><div class="sheet-heading"><h1 id="sheet-title"><code>{frame.id}</code> {frame.name}</h1><small>{context}{index >= 0 && order.length > 1 ? ` · ${index + 1} of ${order.length}` : ''}</small>{frame.note && <p>{frame.note}</p>}</div><details class="sheet-more"><summary class="icon-button" aria-label="More options"><Icon name="more" size={18}/></summary><div class="sheet-menu"><a href={url} target="_blank" rel="noopener noreferrer">Open in new tab</a><button onClick={async () => { try { await copyLink(); setError(''); } catch (e) { setError(`Could not copy link: ${String(e)}`); } }}>Copy deep link</button>{valid ? <a href={image} download={`${frame.id}.webp`}>Download image</a> : <span aria-disabled="true">Download image</span>}</div></details></div>
    {error && <p class="sheet-error" role="alert">{error}</p>}
    </div><div class="sheet-body"><div class="preview-container" ref={container}><div class="preview-scaled" style={{width:size.w * scale,height:size.h * scale}}><div class="preview-frame" style={{width:size.w,height:size.h,transform:`scale(${scale})`}}><iframe title={`Live preview of ${frame.name}`} src={url} width={size.w} height={size.h} onLoad={e => { e.currentTarget.contentDocument?.addEventListener('keydown', event => { if (event.key === 'Escape') iframeKey.current?.(event); }); }}/></div>{comment && <div class="pin-overlay" role="button" tabIndex={0} aria-label="Select a position for a note" onClick={e => { const rect = e.currentTarget.getBoundingClientRect(); setPin({x:Math.round((e.clientX-rect.left)/rect.width*100),y:Math.round((e.clientY-rect.top)/rect.height*100)}); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPin({x:50,y:50}); } }}/>} {notes.map(note => note.pin && <a class="sheet-pin" href={`#note-${note.id}`} style={{left:`${note.pin.x}%`,top:`${note.pin.y}%`}} aria-label={`Note ${note.id}`}>{note.id}</a>)}{pin && <span class="sheet-pin pending" style={{left:`${pin.x}%`,top:`${pin.y}%`}}>+</span>}</div></div>
    {comment && pin && <form class="sheet-compose" onSubmit={async e => { e.preventDefault(); if (!text.trim()) return; if (await mutate({action:'note',frame:id,text:text.trim(),pin})) { setText(''); setPin(undefined); } }}><label for="sheet-note-input">Note</label><input id="sheet-note-input" value={text} onInput={e => setText(e.currentTarget.value)} placeholder="Write a note"/><button disabled={busy || !text.trim()}>Save note</button></form>}
    <div ref={notesRef}><Notes notes={notes} reopen={id => { void mutate({action:'reopen',id}); }}/></div></div>
    <div class="sheet-actions"><button class="icon-button" aria-label="Previous screen" disabled={!prev} onClick={() => prev && onSelect(prev, 'prev')}><Icon name="left" size={18}/></button><button class="primary grow" aria-pressed={comment} onClick={() => setComment(!comment)}><Icon name="notes" size={16}/>{comment ? 'Done commenting' : 'Comment'}</button><button onClick={() => notesRef.current?.scrollIntoView({block:'start', behavior:'smooth'})}>Notes{open > 0 && <span class="badge">{open}</span>}</button><button class="icon-button" aria-label="Next screen" disabled={!next} onClick={() => next && onSelect(next, 'next')}><Icon name="right" size={18}/></button></div>
  </div></div>;
}
