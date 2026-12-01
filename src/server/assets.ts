import { existsSync, readFileSync } from 'node:fs';
import { resolve, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '../web');
let built: Promise<Map<string, Blob>> | undefined;
export function viewerAssets(): Promise<Map<string, Blob>> {
  return built ??= build().catch(e => { built = undefined; throw e; });
}
async function build(): Promise<Map<string, Blob>> {
  const files = new Map<string, Blob>();
  if (!existsSync(resolve(web, 'main.tsx'))) {
    files.set('/', new Blob(['<!doctype html><title>kodesign</title><p>Viewer assets are not built yet.</p>'], { type: 'text/html' }));
    return files;
  }
  const result = await Bun.build({ entrypoints: [resolve(web, 'main.tsx')], target: 'browser', minify: true, naming: 'main.[ext]',
    // set here, not in tsconfig.json, because the npm package ships without one
    jsx: { runtime: 'automatic', importSource: 'preact' } });
  if (!result.success) throw new Error(result.logs.map(l => l.message).join('\n'));
  for (const output of result.outputs) files.set('/assets/' + basename(output.path), output);
  for (const name of ['style.css', 'system.css']) files.set('/assets/' + name, new Blob([readFileSync(resolve(web, name))], { type: 'text/css' }));
  const { readdirSync } = await import('node:fs');
  const types: Record<string, string> = { woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml' };
  for (const name of readdirSync(resolve(web, 'assets'))) { const type = types[name.split('.').pop()!]; if (type) files.set('/assets/' + name, new Blob([readFileSync(resolve(web, 'assets', name))], { type })); }
  const version = Bun.hash((await Promise.all([...files.values()].map(f => f.text()))).join('')).toString(36);
  files.set('/', new Blob([readFileSync(resolve(web, 'index.html'), 'utf8').replace(/\/assets\/[\w.-]+\.(?:js|css)/g, `$&?v=${version}`)], { type: 'text/html' }));
  return files;
}
