export class Cdp {
  private nextId = 0;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private listeners = new Map<string, Set<(params: any, sessionId?: string) => void>>();
  private closed = false;
  private closeListeners = new Set<() => void>();
  private constructor(private socket: WebSocket) {
    socket.addEventListener('message', e => {
      const msg = JSON.parse(String(e.data));
      if (msg.id) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p?.reject(new Error(msg.error.message)); else p?.resolve(msg.result);
      } else for (const fn of this.listeners.get(msg.method) ?? []) fn(msg.params, msg.sessionId);
    });
    socket.addEventListener('close', () => this.rejectPending());
    socket.addEventListener('error', () => this.close());
  }
  static connect(wsUrl: string): Promise<Cdp> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(wsUrl);
      socket.addEventListener('open', () => resolve(new Cdp(socket)), { once: true });
      socket.addEventListener('error', () => reject(new Error('cdp connection failed')), { once: true });
    });
  }
  send<T = unknown>(method: string, params: object = {}, sessionId?: string): Promise<T> {
    if (this.closed) return Promise.reject(new Error('cdp closed'));
    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      this.pending.set(id, { resolve, reject });
      try { this.socket.send(JSON.stringify({ id, method, params, sessionId })); }
      catch (e) { this.pending.delete(id); reject(e); }
    });
  }
  on(event: string, fn: (params: any, sessionId?: string) => void): () => void {
    let set = this.listeners.get(event);
    if (!set) this.listeners.set(event, set = new Set());
    set.add(fn);
    return () => { set.delete(fn); if (!set.size) this.listeners.delete(event); };
  }
  onClose(fn: () => void): () => void {
    if (this.closed) { fn(); return () => {}; }
    this.closeListeners.add(fn);
    return () => { this.closeListeners.delete(fn); };
  }
  private rejectPending() {
    if (this.closed) return;
    this.closed = true;
    for (const fn of this.closeListeners) fn();
    this.closeListeners.clear();
    for (const p of this.pending.values()) p.reject(new Error('cdp closed'));
    this.pending.clear();
  }
  close(): void { this.rejectPending(); this.socket.close(); }
}
