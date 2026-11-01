import { checkConfig } from '../config/check';
import { loadConfig } from '../config/load';

export async function runCheck(dir: string, out: (line: string) => void): Promise<number> {
  let config;
  try {
    config = await loadConfig(dir);
  } catch (e) {
    out((e as Error).message);
    return 1;
  }
  const problems = checkConfig(config, dir);
  for (const p of problems) out(`${p.path}: ${p.message}`);
  if (problems.length) return 1;
  const flows = config.groups.flatMap(g => g.flows);
  const frames = flows.reduce((n, f) => n + f.frames.length, 0);
  out(`ok: ${frames} frames, ${flows.length} flows, ${config.system.length} components`);
  return 0;
}
