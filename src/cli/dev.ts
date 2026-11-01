import { renderUnicodeCompact } from 'uqr';
import { startDev, type DevOptions, type DevServer } from '../server/server';

export const LAN_WARNING = "warning: anyone on this network can read this project's files, review.md included, and add review notes";

export function parseDevArgs(args: string[]): { dir: string; hostname: string; port: number; allowedHosts: string[] } {
  let dir: string | undefined; let hostname = '127.0.0.1'; let port = 4321; const allowedHosts: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--host') hostname = '0.0.0.0';
    else if (arg === '--allow-host') {
      const value = args[++i];
      if (!value || value.startsWith('-')) throw new Error('--allow-host requires a host name');
      allowedHosts.push(value.toLowerCase());
    }
    else if (arg === '--port') {
      const value = args[++i];
      if (!value || !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) throw new Error('--port requires an integer from 1 to 65535');
      port = Number(value);
    } else if (arg.startsWith('-') || dir !== undefined) throw new Error('invalid dev arguments');
    else dir = arg;
  }
  return { dir: dir ?? process.cwd(), hostname, port, allowedHosts };
}
export async function runDev(dir: string, opts: DevOptions = {}): Promise<DevServer> {
  const server = await startDev(dir, opts);
  const out = opts.out ?? console.log;
  out(server.url);
  if (opts.hostname === '0.0.0.0') {
    const { networkInterfaces } = await import('node:os');
    const lan = Object.values(networkInterfaces()).flat().filter(a => a?.family === 'IPv4' && !a.internal).map(a => `http://${a!.address}:${new URL(server.url).port}`);
    for (const u of lan) out(u);
    if (lan[0]) for (const line of renderUnicodeCompact(lan[0]).split('\n')) out(line);
    out(LAN_WARNING);
  }
  return server;
}
