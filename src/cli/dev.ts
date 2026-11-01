import { startDev, type DevOptions, type DevServer } from '../server/server';

export function parseDevArgs(args: string[]): { dir: string; hostname: string; port: number } {
  let dir: string | undefined; let hostname = '127.0.0.1'; let port = 4321;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--host') hostname = '0.0.0.0';
    else if (arg === '--port') {
      const value = args[++i];
      if (!value || !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) throw new Error('--port requires an integer from 1 to 65535');
      port = Number(value);
    } else if (arg.startsWith('-') || dir !== undefined) throw new Error('invalid dev arguments');
    else dir = arg;
  }
  return { dir: dir ?? process.cwd(), hostname, port };
}
export async function runDev(dir: string, opts: DevOptions = {}): Promise<DevServer> {
  const server = await startDev(dir, opts);
  const out = opts.out ?? console.log;
  out(server.url);
  if (opts.hostname === '0.0.0.0') {
    const { networkInterfaces } = await import('node:os');
    for (const addresses of Object.values(networkInterfaces())) for (const a of addresses ?? []) if (a.family === 'IPv4' && !a.internal) out(`http://${a.address}:${new URL(server.url).port}`);
  }
  return server;
}
