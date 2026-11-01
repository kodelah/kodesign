import type { ViewerData, ViewerEvent, ReviewMutation } from '../server/types';
import type { Review } from '../review/types';

export async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? `${response.status} ${response.statusText}`);
  return response.json();
}
export const getViewer = () => json<ViewerData>('/api/config');
export const getReview = () => json<Review>('/api/review');
export const mutateReview = (mutation: ReviewMutation) => json<Review>('/api/review', { method: mutation.action === 'note' ? 'POST' : 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mutation) });
export function subscribe(onEvent: (event: ViewerEvent) => void, onConnection: (connected: boolean) => void) {
  let socket: WebSocket; let timer: ReturnType<typeof setTimeout>; let closed = false;
  const connect = () => {
    if (closed) return;
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`);
    socket.onopen = () => { onConnection(true); onEvent({type:'config'}); };
    socket.onmessage = e => { try { onEvent(JSON.parse(e.data)); } catch {} };
    socket.onclose = () => { onConnection(false); if (!closed) timer = setTimeout(connect, 1500); };
    socket.onerror = () => socket.close();
  };
  connect();
  return () => { closed = true; clearTimeout(timer); socket?.close(); };
}
