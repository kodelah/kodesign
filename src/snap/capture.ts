import { Cdp } from './cdp';

export class CaptureError extends Error {}
export interface CaptureOpts { url: string; w: number; h: number; timeoutMs?: number }
export interface Captured { full: Uint8Array; thumb: Uint8Array }
export async function capture(cdp: Cdp, opts: CaptureOpts): Promise<Captured> {
  const timeoutMs = opts.timeoutMs ?? 10000;
  let targetId: string | undefined;
  let sessionId: string | undefined;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const off: (() => void)[] = [];
  const errors: string[] = [];
  let loaded!: () => void;
  const load = new Promise<void>(resolve => { loaded = resolve; });
  const send = <T = any>(method: string, params: object = {}) => {
    if (stopped) throw new CaptureError('capture stopped');
    return cdp.send<T>(method, params, sessionId);
  };
  let rejectClosed!: (e: Error) => void;
  const closed = new Promise<never>((_, reject) => { rejectClosed = reject; });
  off.push(cdp.onClose(() => rejectClosed(new Error('cdp closed'))));
  const cleanup = async () => {
    if (!targetId) return;
    let cleanupTimer: ReturnType<typeof setTimeout>;
    let expired = false;
    try {
      await Promise.race([(async () => {
        await cdp.send('Target.closeTarget', { targetId });
        // Chrome acknowledges close before removing the target from its list.
        while (!expired) {
          const { targetInfos } = await cdp.send<{ targetInfos: { targetId: string }[] }>('Target.getTargets');
          if (!targetInfos.some(t => t.targetId === targetId)) return;
          await Bun.sleep(10);
        }
      })(), new Promise<void>(resolve => { cleanupTimer = setTimeout(() => { expired = true; resolve(); }, 1000); })]);
    } catch { /* Browser shutdown handles cleanup after a connection failure. */ }
    finally { expired = true; clearTimeout(cleanupTimer!); }
  };
  const work = async (): Promise<Captured> => {
    const target = await cdp.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
    targetId = target.targetId;
    if (stopped) { await cleanup(); throw new CaptureError('capture stopped'); }
    ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
    if (stopped) throw new CaptureError('capture stopped');
    const on = (event: string, fn: (p: any) => void) => off.push(cdp.on(event, (p, s) => { if (s === sessionId) fn(p); }));
    on('Page.loadEventFired', loaded);
    on('Runtime.exceptionThrown', p => errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text));
    on('Runtime.consoleAPICalled', p => { if (p.type === 'error') errors.push(p.args.map((a: any) => a.value ?? a.description ?? '').join(' ')); });
    on('Log.entryAdded', p => { if (p.entry.level === 'error') errors.push(p.entry.text + (p.entry.url ? ` ${p.entry.url}` : '')); });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: opts.w, height: opts.h, deviceScaleFactor: 2, mobile: false });
    const nav = await send('Page.navigate', { url: opts.url });
    if (nav.errorText) throw new CaptureError(nav.errorText);
    await load;
    const ready = await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => new Promise(r => requestAnimationFrame(() => r(true))))', awaitPromise: true });
    if (ready.exceptionDetails) throw new CaptureError(ready.exceptionDetails.text);
    if (errors.length) throw new CaptureError(errors[0]);
    const shot = async (scale: number) => {
      const result = await send('Page.captureScreenshot', { format: 'webp', quality: 85, clip: { x: 0, y: 0, width: opts.w, height: opts.h, scale } });
      return new Uint8Array(Buffer.from(result.data, 'base64'));
    };
    const full = await shot(1);
    const thumb = await shot(0.25);
    if (errors.length) throw new CaptureError(errors[0]);
    return { full, thumb };
  };
  try {
    return await Promise.race([work(), closed, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new CaptureError(`timeout after ${timeoutMs} ms`)), timeoutMs);
    })]);
  } finally {
    stopped = true;
    clearTimeout(timer!);
    for (const unsubscribe of off) unsubscribe();
    loaded();
    await cleanup();
  }
}
